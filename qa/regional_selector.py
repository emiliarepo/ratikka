"""Exercise a staged regional release without QA flags."""
from argparse import ArgumentParser
from contextlib import contextmanager
from hashlib import sha256
from pathlib import Path
from tempfile import TemporaryDirectory

from qa.browser import ROOT, chromium, serve
from scripts.city_release_v3 import CANDIDATE, PRODUCER


@contextmanager
def pinned_city(stage, web):
    assert sha256((stage / 'release.json').read_bytes()).hexdigest() == CANDIDATE
    with TemporaryDirectory() as folder:
        root = Path(folder)
        for path in web.iterdir():
            if path.name not in {'city', 'index.html'} and not path.name.startswith('.'):
                (root / path.name).symlink_to(path)
        pin = root / 'city' / 'r' / CANDIDATE
        pin.mkdir(parents=True)
        for path in (stage / 'city').iterdir():
            (pin / path.name).symlink_to(path)
        (pin / 'release.json').symlink_to(stage / 'release.json')
        html = (web / 'index.html').read_text()
        if 'name="ratikka-city"' not in html:
            html = html.replace('<head>', f'<head><meta name="ratikka-city" content="{CANDIDATE}">'
                                f'<meta name="ratikka-city-producer" content="{PRODUCER}">')
        assert CANDIDATE in html and PRODUCER in html
        (root / 'index.html').write_text(html)
        with serve(root) as url:
            yield url


def check(stage, web, rooms=False, legacy=False):
    with pinned_city(stage, web) as url, chromium() as browser:
        page = browser.new_page(viewport={'width': 1050, 'height': 750})
        page.set_default_timeout(90000)
        errors = []
        page.on('pageerror', lambda error: errors.append(error.stack))
        page.on('response', lambda r: errors.append(r.url) if r.status >= 400 else None)
        if rooms or legacy:
            from qa.regional_rooms import check_rooms, expose_player
            expose_player(page)
            page.goto(url, wait_until='commit')
            if rooms:
                check_rooms(page)
            if legacy:
                from qa.regional_legacy import check_legacy
                check_legacy(page, url)
            assert not errors, errors
            return
        page.goto(url, wait_until='commit')
        page.click('#menu [data-do=ride]')
        page.click('#route-dir')
        for key in ('12', 'I', 'P', 'M1', 'M2'):
            assert page.locator(f'.line-list [data-line="{key}"]').count() == 1, key
        page.click('.line-list [data-line=M1]')
        page.click('#screen [data-do=launch]')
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
    args = parser.parse_args()
    check(args.stage.resolve(), args.web.resolve(), args.rooms, args.legacy)
