"""Exercise the title, release history and Continue against the playable game."""
from pathlib import Path
import argparse
import re

from browser import ROOT, OUT, chromium, serve


def check(page, url, folder):
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.set_default_timeout(60000)
    page.goto(url + '/?qa', wait_until='domcontentloaded')
    page.wait_for_function('window.__ratikkaSmoke?.startsWith("PASS")')
    page.locator('#load').wait_for(state='hidden')
    menu = page.locator('#menu')
    more = menu.locator('[data-do=more]')
    button = page.locator('#page [data-do=changes]')
    back = page.locator('#page [data-do=close]')
    title = page.locator('#heading')
    version = re.search(r'^## \D*(\d+\.\d+\.\d+)', (ROOT / 'CHANGELOG.md').read_text(), re.M).group(1)
    folder.mkdir(exist_ok=True, parents=True)

    def verify():
        assert title.inner_text() == 'What’s new'
        assert page.locator('.releases article h3').first.inner_text() == 'Version ' + version
        assert page.locator('.releases article h3').last.inner_text() == 'Version 1.0.0'
        assert menu.is_visible() and menu.evaluate('el => el.inert')
        assert page.locator('.releases').evaluate('el => el.scrollWidth <= el.clientWidth')

    page.locator('#journeys [data-do=trip]').first.focus()
    more.click()
    button.focus()
    page.keyboard.press('Enter')
    verify()
    assert title.evaluate('el => el === document.activeElement')
    page.keyboard.press('Escape')
    assert button.evaluate('el => el === document.activeElement')
    page.keyboard.press('Escape')
    assert more.evaluate('el => el === document.activeElement')
    assert page.locator('#journeys .on').get_attribute('data-do') == 'trip'
    page.evaluate("ratikka.start({mode:'ride',key:'12-0',time:43200,index:0})")
    page.locator('#load').wait_for(state='hidden')
    page.keyboard.press('KeyP')
    page.locator('[data-do=home]:visible').click()
    page.locator('#load').wait_for(state='hidden')
    menu.wait_for()
    saved = page.evaluate('ratikka.saved')
    assert saved and saved['key'] == '12-0'
    resume = page.locator('#journeys [data-do=continue]')
    for width, height in [(1440,900), (1024,640), (844,390), (568,320), (390,844), (320,568)]:
        page.set_viewport_size(dict(width=width, height=height))
        resume.wait_for()
        assert more.is_visible()
        page.evaluate('document.fonts.ready')
        for label in ('menu','changes'):
            if label == 'changes':
                more.tap()
                button.tap()
                verify()
            page.screenshot(path=folder/f'{width}-{label}.png', animations='disabled')
        back.tap()
        assert menu.is_visible()
        assert page.evaluate('ratikka.saved') == saved
        for target in [more, resume]:
            box = target.bounding_box()
            assert box and 0 <= box['x'] <= width-box['width'] and 0 <= box['y'] <= height-box['height'], box
            target.tap(trial=True, timeout=2500)
        print(width, height, version, 'PASS', flush=True)
    resume.tap()
    page.wait_for_function('ratikka.playing && ratikka.game.key==="12-0"')
    assert not errors, errors


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('web', nargs='?', default=ROOT/'web', type=Path)
    args = parser.parse_args()
    with serve(args.web) as url, chromium() as browser:
        check(browser.new_page(has_touch=True), url, OUT/'releases')
