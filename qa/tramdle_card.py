"""Check the title-screen Tramdle link against actual responsive layouts."""
import argparse
from pathlib import Path

from browser import ROOT, chromium, serve


SIZES = [(1440, 900), (1024, 640), (941, 621), (940, 621), (844, 390),
         (667, 375), (568, 320), (430, 932), (390, 844), (320, 568)]


def check(url, browser):
    page = browser.new_page(has_touch=True)
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.goto(url + '/?qa', wait_until='domcontentloaded')
    page.wait_for_function('window.__ratikkaSmoke?.startsWith("PASS")')
    page.locator('#load').wait_for(state='hidden')
    link = page.get_by_role('link', name='Play Tramdle, Helsinki’s daily transit puzzle')
    card = page.locator('#tramdle')
    for w, h in SIZES:
        page.set_viewport_size(dict(width=w, height=h))
        page.evaluate('document.fonts.ready')
        assert card.is_visible() == (w >= h), (w, h)
        assert page.locator('#changes').is_visible(), (w, h)
        assert page.locator('#journeys [data-do=ride]').is_visible(), (w, h)
        if w >= h:
            assert link.get_attribute('href') == 'https://tramdle.emiliarepo.dev/'
            expanded = w > 940 and h > 620
            assert card.locator('.tramdle-pills').is_visible() == expanded
            assert card.locator('.tramdle-copy').is_visible() == expanded
            assert card.evaluate('''card => {
              const a = card.getBoundingClientRect();
              return a.top >= 0 && a.left >= 0 && a.right <= innerWidth && a.bottom <= innerHeight &&
                a.height >= 44 && card.scrollWidth <= card.clientWidth &&
                ['#changes', '#journeys', '#foot', '#stationary'].every(sel => {
                  const b = document.querySelector(sel).getBoundingClientRect();
                  return a.right <= b.left || a.left >= b.right || a.bottom <= b.top || a.top >= b.bottom;
                });
            }'''), (w, h)
            link.tap(trial=True)
        else:
            assert link.count() == 0  # Hidden controls are absent from the accessibility tree.
        print(f'{w}x{h}: {"full" if w > 940 and h > 620 and w >= h else "compact" if w >= h else "hidden"}', flush=True)
    assert not errors, errors


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('web', nargs='?', default=ROOT / 'web', type=Path)
    args = parser.parse_args()
    with serve(args.web) as url, chromium() as browser:
        check(url, browser)
