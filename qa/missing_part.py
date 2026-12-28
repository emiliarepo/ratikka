"""Open the game while one of its files is missing, as when a new version has just replaced it.

    python -m qa.missing_part [webkit|chromium] [--web WEB] [--city CITY]

The first load is cured by one reload, is never cured, or misses a part that loads during a ride.
A file can also never answer, without any error.
WEB can also be a packaged site from scripts/package_site.py, where the scripts are joined.
"""
import argparse
from contextlib import contextmanager
from pathlib import Path
from tempfile import TemporaryDirectory

from qa.browser import PATIENCE, ROOT, chromium, serve, sync_playwright
from qa.story import Story

READY = 'window.__ratikkaSmoke?.startsWith("PASS")'


@contextmanager
def webkit():
    with sync_playwright() as pw:
        browser = pw.webkit.launch()
        try:
            yield browser
        finally:
            browser.close()


def files(web):
    """The page, and a script that it names, one that it loads before the menu and one that a ride can ask for."""
    if not (web/'app').is_dir():
        return '/', 'main.js', 'core/route.js', 'ui/inspect.js'
    return '/play/', *(next((web/'app').glob(name)).relative_to(web).as_posix()
                       for name in ('main-*.js', 'app-*.js', 'inspect-*.js'))


class Visit:
    """A tab, with the times it loaded the page and the files that answer 404."""
    latest: 'Visit | None' = None

    def __init__(self, browser, base):
        self.page = browser.new_page(viewport=dict(width=1280, height=800))
        self.story = Story(self.page)
        Visit.latest = self
        self.page.set_default_timeout(90000*PATIENCE)
        self.base, self.missing, self.cured, self.loads = base, None, False, 0
        self.silent, self.held = None, []
        self.page.on('request', self.count)
        self.page.route('**/*.js', self.answer)

    def count(self, request):
        self.loads += request.is_navigation_request()

    def answer(self, route):
        if self.silent and route.request.url.endswith('/'+self.silent):
            return self.held.append(route)
        gone = self.missing and route.request.url.endswith('/'+self.missing) and not (self.cured and self.loads > 1)
        return route.fulfill(status=404, headers={'Cache-Control': 'no-store'}) if gone else route.continue_()

    def open(self, missing, cured=False):
        self.missing, self.cured = missing, cured
        self.page.goto(self.base+'?qa', wait_until='commit')

    def again(self, button):
        """Press a button that loads the page again, and wait for the new page."""
        was = self.page.evaluate('performance.timeOrigin')
        self.page.click(button)
        self.page.wait_for_function('was=>performance.timeOrigin!==was', arg=was)

    def told(self, box, loads, words='A part of the game is missing'):
        """The page says so in plain words, and stays as it is."""
        self.page.wait_for_selector(box, state='visible')
        assert words in self.page.inner_text(box), self.page.inner_text(box)
        self.page.wait_for_timeout(4000)
        assert self.loads == loads, f'{self.loads} loads instead of {loads}'


def check(browser, base, out, start, app, later):
    # The inline handler retries the entry once. An app import gets six retries over 117 seconds.
    for file, attempts in ((start, 2), (app, 7)):
        tab = Visit(browser, base)
        tab.open(file, cured=True)
        tab.page.wait_for_function(READY)
        assert tab.loads == 2 and tab.page.is_hidden('#problem'), tab.loads
        assert tab.page.evaluate("sessionStorage.getItem('ratikka.refetched')") is None
        print('cured by one reload:', file, flush=True)
        tab.page.close()

        tab = Visit(browser, base)
        tab.open(file)
        tab.page.set_default_timeout(180000*PATIENCE)
        tab.told('#problem', attempts)
        tab.page.screenshot(path=out/f'never-{'start' if file == start else 'part'}.png')
        tab.again('#problem button')
        tab.told('#problem', attempts+1)
        tab.missing = None
        tab.page.click('#problem button')
        tab.page.wait_for_function(READY)
        print('never cured, then back:', file, flush=True)
        tab.page.close()

    # A new tab: a weak Mac loses its graphics after five loads in one tab, and the game then reloads by itself.
    tab = Visit(browser, base)
    tab.open(None)
    tab.page.wait_for_function(READY)
    page = tab.page
    page.evaluate("ratikka.start({key:'12-0',mode:'ride',time:36000,index:0})")
    page.wait_for_function('ratikka.playing&&!ratikka.loading')
    page.wait_for_selector('#load', state='hidden')
    tab.missing, tab.cured = later, False
    loads, clock = tab.loads, page.evaluate('ratikka.game.clock')
    page.evaluate("void ratikka.action('inspect')")
    tab.told('#missing', loads)
    page.screenshot(path=out/'ride.png')
    # Slow pictures slow the ride down, but it has to go on.
    page.wait_for_function('was=>ratikka.playing&&ratikka.game.clock>was+2', arg=clock)
    assert page.is_visible('#missing')
    page.click('#later')
    assert page.is_hidden('#missing')
    page.evaluate("void ratikka.action('inspect')")
    page.wait_for_selector('#missing', state='visible')
    tab.missing = None
    tab.again('#missing button')
    page.wait_for_function(READY)
    assert tab.loads == loads+1 and page.evaluate('!!ratikka.saved'), 'The ride is not saved'
    print('a ride goes on without a part, and only the button reloads', flush=True)
    page.close()


def silent(browser, base, start):
    """One file never answers. The page waits 20 seconds before it says so."""
    tab, again = Visit(browser, base), 'close the browser completely'
    page = tab.page
    tab.silent = start
    tab.open(None)
    page.wait_for_timeout(15000)
    assert page.is_hidden('#problem'), 'Too early'
    tab.told('#problem', 1, 'has not started yet')
    assert again not in page.inner_text('#problem')
    tab.again('#problem button')
    tab.told('#problem', 2, again)
    # The file comes after all.
    tab.silent = None
    tab.held[-1].continue_()
    page.wait_for_selector('#problem', state='hidden')
    page.wait_for_function(READY)
    record = page.evaluate("localStorage['ratikka.v1.trace']")
    assert tab.loads == 2 and '2x that the game did not start' in record, record
    print('a file that never answers:', start, flush=True)
    page.close()


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('browser', choices=['webkit', 'chromium'], nargs='?', default='webkit')
    parser.add_argument('--silent', action='store_true', help='only the file that never answers')
    parser.add_argument('--web', type=Path, default=ROOT/'web')
    parser.add_argument('--city', type=Path, help='a city to use instead of the one in web/')
    args = parser.parse_args()
    out = ROOT/'.local/captures/missing-part'/args.browser
    out.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory() as tmp:
        web = args.web.resolve()
        if args.city:
            for file in web.iterdir():
                if file.name != 'city':
                    (Path(tmp)/file.name).symlink_to(file)
            (Path(tmp)/'city').symlink_to(args.city.resolve())
            web = Path(tmp)
        path, *names = files(web)
        with serve(web) as base, (webkit if args.browser == 'webkit' else chromium)() as browser:
            try:
                if not args.silent:
                    check(browser, base+path, out, *names)
                silent(browser, base+path, names[0])
            except Exception:
                if Visit.latest:
                    print('page loads:', Visit.latest.loads, 'missing file:', Visit.latest.missing, flush=True)
                    Visit.latest.story.tell()
                raise


if __name__ == '__main__':
    main()
