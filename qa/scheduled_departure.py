"""Check that the journey planner keeps the schedule and hint apart."""
import argparse
from pathlib import Path

from browser import ROOT, chromium, serve
from metro_planner import select_metro


def check(page, url):
    page.goto(url + '/?qa', wait_until='domcontentloaded')
    page.wait_for_function('window.__ratikkaSmoke?.startsWith("PASS")', timeout=60000)
    page.locator('#load').wait_for(state='hidden')
    select_metro(page, 'drive', 0, time='22:42')
    page.select_option('#day', '1')  # Tuesday
    rows = page.locator('#scheduled-departure .departure')
    hint = page.locator('#scheduled-departure .hint')
    assert '22:53' in rows.inner_text() and '23:08' in rows.inner_text()
    assert 'just before this scheduled departure' in hint.inner_text()
    for width, height in ((1620, 930), (1440, 860), (844, 390), (390, 844), (320, 568)):
        page.set_viewport_size(dict(width=width, height=height))
        hint.scroll_into_view_if_needed()
        for clock in rows.locator('b').all():
            assert hint.bounding_box()['y'] >= clock.bounding_box()['y'] + clock.bounding_box()['height'] + 4, (width, height)
        print(f'{width} × {height}: schedule and hint are separate', flush=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('web', nargs='?', default=ROOT/'web', type=Path)
    with serve(parser.parse_args().web) as url, chromium() as browser:
        check(browser.new_page(), url)
