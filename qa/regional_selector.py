"""Exercise a staged regional release without QA flags."""
from argparse import ArgumentParser
from contextlib import contextmanager
from hashlib import sha256
import os
from pathlib import Path
from tempfile import TemporaryDirectory

from qa.browser import ROOT, chromium, link, serve
from scripts.city_release_v3 import PRODUCER, reviewed


def admit(root, web, revision):
    """Let the client under `root` open a trial. `web` stays as it is."""
    name = Path('stations/metro/admission/release.js')
    text = (web / name).read_text()
    known = 'reviewedRegional = ['
    assert text.count(known) == 1
    # Links stand in for all that lies beside the changed file.
    for folder in reversed(name.parents[:-1]):
        (root / folder).unlink()
        (root / folder).mkdir()
        for path in (web / folder).iterdir():
            link(root / folder / path.name, path)
    (root / name).unlink()
    (root / name).write_text(text.replace(known, f"{known}'{revision}', "))


@contextmanager
def pinned_city(stage, web, small=None, trial=False):
    """`small` is a minimap.rc that the stage does not have yet. `trial` opens a stage that nobody has reviewed."""
    if os.environ.get('RATIKKA_TURN') == 'quick':
        raise SystemExit('The quick line is for pictures without a city. Take a browser turn.')
    stage, web = stage.resolve(), web.resolve()
    revision = sha256((stage / 'release.json').read_bytes()).hexdigest()
    assert trial or reviewed(revision), 'Stage is not a reviewed release'
    with TemporaryDirectory() as folder:
        root = Path(folder)
        for path in web.iterdir():
            if path.name not in {'city', 'index.html'} and not path.name.startswith('.'):
                link(root / path.name, path)
        if trial:
            admit(root, web, revision)
        pin = root / 'city' / 'r' / revision
        pin.mkdir(parents=True)
        for path in (stage / 'city').iterdir():
            link(pin / path.name, path)
        link(pin / 'release.json', stage / 'release.json')
        if small:
            link(pin / 'minimap.rc', small.resolve())
        html = (web / 'index.html').read_text()
        if 'name="ratikka-city"' not in html:
            html = html.replace('<head>', f'<head><meta name="ratikka-city" content="{revision}">'
                                f'<meta name="ratikka-city-producer" content="{PRODUCER}">')
        assert revision in html and PRODUCER in html
        (root / 'index.html').write_text(html)
        with serve(root) as url:
            yield url


def check_ring(page):
    from qa.ring_rail import OUT, remaining_calls
    (OUT / 'ring').mkdir(parents=True, exist_ok=True)
    page.wait_for_function('window.player?.subway?.cityJourney')
    page.evaluate('window.ratikka = window.player; true')
    for key in ('12-0', '12-1', 'I-0', 'P-0'):
        result = page.evaluate("""async key=>{
          const a=window.player,g=a.game,run=g.table.next(key,0,28800)[0].run
          await a.start({key,mode:'drive',time:run.start-20,number:36})
          for(const hz of [15,60])for(let i=0;i<5;i++)a.stage.frame(1/hz,{})
          return [g.stock,g.key,trouble()]
        }""", key)
        assert result == ['x54' if key.startswith('12-') else 'sm5', key, None], result
    for key in ('I-0', 'P-0'):
        assert page.evaluate('key=>ratikka.game.routes[key].serviceCount', key) == 26
        remaining_calls(page, key)
        wrong = page.evaluate('trouble()')
        assert not wrong, wrong
        print(key, 'passed scheduled boarding, door and reboarding checks')


def check(stage, web, rooms=False, legacy=False, ring=False, coast=False, missing=None, part='1/1', shaders=False):
    with pinned_city(stage, web) as url, chromium() as browser:
        if shaders:
            from qa.settled_shaders import check_shaders
            check_shaders(browser, url)
            return
        # These walk and count, and nobody looks at the picture. A software renderer draws a small one much sooner.
        small = rooms or coast
        page = browser.new_page(viewport={'width': 320, 'height': 240} if small else {'width': 1050, 'height': 750})
        page.set_default_timeout(90000)
        errors = []
        page.on('pageerror', lambda error: errors.append(error.stack))
        page.on('response', lambda r: errors.append(r.url) if r.status >= 400 else None)
        if rooms or legacy or ring or coast or missing:
            from qa.regional_rooms import check_missing_room, check_rooms, expose_player, wait_for_start
            expose_player(page)
            if missing:
                check_missing_room(page, url, missing)
                assert not errors, errors
                return
            page.goto(url, wait_until='commit')
            wait_for_start(page)
            if ring:
                check_ring(page)
            if coast:
                from qa.coast_walk import check_coast
                check_coast(page, part)
            if rooms:
                check_rooms(page, part)
            if legacy:
                from qa.regional_legacy import check_legacy
                check_legacy(page, url)
            assert not errors, errors
            return
        page.goto(url, wait_until='commit')
        page.click('#menu [data-do=trip]')
        page.wait_for_selector('.line-tile[data-line=M1]')
        for key in ('12', 'I', 'P', 'M1', 'M2'):
            assert page.locator(f'.line-tile[data-line="{key}"]').count() == 1, key
        page.click('.line-tile[data-line=M1]')
        page.click('#screen [data-mode=ride]')
        for attempt in range(2):
            if attempt:
                page.reload(wait_until='commit')
                page.click('#menu [data-do=continue]')
            page.locator('#load').wait_for(state='hidden')
            page.wait_for_function("document.body.innerText.toUpperCase().includes('VUOSAARI')")
            print(page.inner_text('body')[:160])
        assert not errors, errors


if __name__ == '__main__':
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('stage', type=Path)
    parser.add_argument('--web', type=Path, default=ROOT / 'web')
    parser.add_argument('--rooms', action='store_true', help='Check physical room crossings and line 12')
    parser.add_argument('--legacy', action='store_true', help='Resume V2 Metro checkpoints in the regional client')
    parser.add_argument('--ring', action='store_true', help='Check all I/P calls alongside the regional Metro')
    parser.add_argument('--coast', action='store_true', help='Walk the stations of the coast line, with their stairs and lifts')
    parser.add_argument('--shaders', action='store_true', help='On a phone page by the water, no shape may stay without its shader')
    parser.add_argument('--part', default='1/1', help='Only this share of --coast or --rooms, such as 2/4')
    parser.add_argument('--missing', metavar='URL_GLOB',
                        help="Block a Metro file, such as '**/stations/metro/kaitaa/access.js', and check the rest of the game")
    args = parser.parse_args()
    check(args.stage.resolve(), args.web.resolve(), args.rooms, args.legacy, args.ring, args.coast, args.missing, args.part, args.shaders)
