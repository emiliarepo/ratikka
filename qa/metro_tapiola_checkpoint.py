"""Real Continue across eight-stop, twelve-stop and local Tapiola journeys.

Requires complete prior city archives. Preview writes must never replace a
legacy checkpoint, even when it reads that checkpoint for migration.
"""
from argparse import ArgumentParser
from contextlib import contextmanager
import math
from pathlib import Path
from tempfile import TemporaryDirectory

from browser import ROOT, chromium
from metro_checkpoint import action, capture, load, restore, test_site

LEGACY = 'ratikka.v1.session'
PRIVATE = LEGACY + '-tapiola-preview'
ASSET = 'metro-tapiola-preview.rc'


@contextmanager
def install_fixture(full, rc):
    with TemporaryDirectory(prefix='ratikka-tapiola-checkpoint-') as name:
        city = Path(name)
        for obj in full.iterdir():
            if obj.name != ASSET:
                (city/obj.name).symlink_to(obj.resolve(), target_is_directory=obj.is_dir())
        (city/ASSET).symlink_to(rc.resolve())
        yield city


def read(page, key):
    return page.evaluate('key=>JSON.parse(localStorage.getItem(key))', key)


def preview(browser, host, previous):
    # Existing checkpoint helper assumes ordinary '?qa'; redirect the initial
    # page's URL once to explicit experiment without changing its storage origin.
    count, state, old, xyz = previous
    page = browser.new_page(storage_state=state, viewport={'width': 1280, 'height': 800})
    page.set_default_timeout(30000)
    from fleet_menu import ready
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('response', lambda r: errors.append((r.status,r.url)) if r.status >= 400 else None)
    try:
        page.goto(host+'/?qa&metro-preview=tapiola', wait_until='domcontentloaded')
        ready(page)
        page.wait_for_function('ratikka.subway?.data.stations.length===13')
        assert read(page, LEGACY) == old and read(page, PRIVATE) is None
        page.evaluate("""()=>{
          const c=ratikka.subway,restore=c.restore.bind(c)
          c.restore=state=>{
            const ok=restore(state)
            if(ok){
              const j=ratikka.metro.journey
              window.resumed={save:j.save(),pose:j.route.pose(j.train.s)}
            }
            return ok
          }
        }""")
        action(page, 'continue')
        page.wait_for_function('window.resumed&&ratikka.playing&&ratikka.metro?.journey.mode==="ride"')
        result = page.evaluate('window.resumed')
        resumed = result['save']
        drift = math.dist([result['pose'][k] for k in ('x','y','z')],[xyz[k] for k in ('x','y','z')])
        assert drift < .025 and resumed['train']['runId'] == old['train']['runId'], (drift, resumed, old)
        assert resumed['direction'] == old['direction'] and resumed['time'] == old['time']
        action(page, 'pause')
        private = read(page, PRIVATE)
        assert private['train']['runId'] == old['train']['runId'] and read(page, LEGACY) == old
        action(page, 'home')
        ready(page)
        assert read(page, PRIVATE) == private and read(page, LEGACY) == old
        page.evaluate('window.resumed=null')
        action(page, 'continue')
        page.wait_for_function('window.resumed&&ratikka.playing&&ratikka.metro?.journey.mode==="ride"')
        assert page.evaluate('window.resumed.save.train.runId') == private['train']['runId']
        # A renderer reload resumes the private checkpoint, not a dormant
        # surface session or the still-untouched baseline save.
        page.reload(wait_until='domcontentloaded')
        ready(page)
        page.wait_for_function('ratikka.subway?.data.stations.length===13')
        action(page, 'continue')
        page.wait_for_function('ratikka.playing&&ratikka.metro?.journey.mode==="ride"')
        assert page.evaluate('ratikka.metro.journey.train.run.id') == private['train']['runId']
        assert read(page, LEGACY) == old
        assert not errors, errors[:4]
        resume_normal = page.context.storage_state()
    finally:
        page.close()
    # Ordinary launch in same browser origin still reads the original state,
    # even with the experimental bytes available on the server.
    normal = load(browser, host, errors, state=resume_normal)
    try:
        assert normal.evaluate('ratikka.subway.data.stations.length') == 12
        assert read(normal, LEGACY) == old
        assert not errors, errors[:4]
    finally:
        normal.close()
    print(f'{count} → 13: {old["train"]["runId"]}, {drift:.4f} m drift; legacy save unchanged', flush=True)


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('--web', type=Path, default=ROOT/'web')
    parser.add_argument('--prior-eight', required=True, type=Path)
    parser.add_argument('--prior-twelve', required=True, type=Path)
    parser.add_argument('--preview', required=True, type=Path)
    args = parser.parse_args()
    with test_site(args.web) as (host,mount), chromium() as client:
        for expected, prior in ((8,args.prior_eight),(12,args.prior_twelve)):
            mount(prior)
            old = capture(client,host)
            assert old[0] == expected
            restore(client,host,old)
            with install_fixture(args.prior_twelve,args.preview) as city:
                mount(city)
                preview(client,host,old)


if __name__ == '__main__':
    main()
