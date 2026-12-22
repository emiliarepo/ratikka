"""Check Now in Helsinki on the title and in the planner, with a made-up weather station.

.venv/bin/python -m qa.now STAGE [--out DIR]
"""
import argparse
import json
from datetime import datetime, timezone
from pathlib import Path

from qa.browser import chromium
from qa.immersion import pinned_city

ROOT = Path(__file__).resolve().parents[1]
# UTC start, station readings, expected line and settings.
CASES = {
    'winter-night': ('2026-12-22T20:32', dict(t2m=-4, n_man=8, wawa=71), 'Now in Helsinki 22:32 · light snow', ['winter', 'snow']),
    'winter-noon': ('2026-12-22T10:32', dict(t2m=-4, n_man=1, wawa=0), 'Now in Helsinki 12:32 · clear', ['winter', 'clear']),
    'offline': ('2026-12-22T14:05', None, 'Now in Helsinki 16:05', ['winter', 'overcast']),
    'summer-evening': ('2027-06-20T18:30', dict(t2m=19, n_man=4, wawa=0), 'Now in Helsinki 21:30 · partly cloudy', ['summer', 'clouds']),
}
OLD = {'quality': 1, 'muted': True, 'season': 'autumn', 'weather': 'rain'}


def readings(at, values):
    return ''.join(f'<BsWfs:Time>{at}:00Z</BsWfs:Time><BsWfs:ParameterName>{k}</BsWfs:ParameterName>'
                   f'<BsWfs:ParameterValue>{v}</BsWfs:ParameterValue>' for k, v in values.items())


def open_title(context, url, at, values, errors, saved=None):
    page = context.new_page()
    page.set_default_timeout(90000)
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.clock.set_fixed_time(datetime.fromisoformat(at).replace(tzinfo=timezone.utc))
    calls = []

    def answer(route):
        calls.append(route.request)
        if values is None:
            route.abort()
        else:
            route.fulfill(body=readings(at, values), content_type='text/xml',
                          headers={'Access-Control-Allow-Origin': '*'})
    page.route('https://opendata.fmi.fi/**', answer)
    # The menu check does not need sound, and this also proves old settings load.
    page.add_init_script("if(!localStorage.getItem('ratikka.v1.preferences'))"
                         f"localStorage.setItem('ratikka.v1.preferences',JSON.stringify({json.dumps(saved or {'muted': True})}))")
    page.goto(url, wait_until='domcontentloaded')
    page.wait_for_function('window.__ratikkaSmoke?.startsWith("PASS")')
    return page, calls


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('stage', type=Path)
    parser.add_argument('--out', type=Path, default=ROOT/'.local/now')
    args = parser.parse_args()
    args.out.mkdir(parents=True, exist_ok=True)
    errors = []
    prefs = "JSON.parse(localStorage.getItem('ratikka.v1.preferences'))"
    with pinned_city(args.stage.resolve(), ROOT/'web') as url, chromium() as browser:
        def shot(page, name):
            page.wait_for_timeout(700)
            page.screenshot(path=args.out/f'{name}.png')
            print(name, flush=True)
        for name, (at, values, line, sky) in CASES.items():
            context = browser.new_context(viewport=dict(width=1440, height=900), has_touch=True)
            page, calls = open_title(context, url, at, values, errors)
            assert page.inner_text('#now') == line, page.inner_text('#now')
            assert len(calls) == 1, len(calls)
            shot(page, name)
            page.set_viewport_size(dict(width=390, height=844))
            shot(page, name+'-phone')
            page.set_viewport_size(dict(width=667, height=375))
            shot(page, name+'-landscape')
            page.set_viewport_size(dict(width=1440, height=900))
            if name == 'winter-night':
                page.click('#journeys [data-do=drive]')
                page.click('[data-sub=when]')
                now = page.locator('#real')
                assert now.is_checked() and not page.locator('#time,[data-do=season]').count()
                shot(page, 'plan-now')
                now.focus()
                page.keyboard.press('Space')
                assert not now.is_checked() and page.input_value('#time') == '22:32'
                assert page.get_attribute('[data-do=season][aria-pressed=true]', 'data-value') == sky[0]
                page.click('[data-do=weather][data-value=rain]')
                page.fill('#time', '17:30')
                page.keyboard.press('Tab')
                shot(page, 'plan-own')
                page.set_viewport_size(dict(width=390, height=844))
                shot(page, 'plan-own-phone')
                page.keyboard.press('Escape')
                page.keyboard.press('Escape')
                assert page.inner_text('#now') == '17:30 · winter · rain'
                page.reload()
                page.wait_for_function('window.__ratikkaSmoke?.startsWith("PASS")')
                assert page.inner_text('#now') == '17:30 · winter · rain' and len(calls) == 1
                page.locator('#journeys [data-do=drive]').tap()
                page.locator('[data-sub=when]').tap()
                page.locator('#page .switch').tap()
                assert now.is_checked()
                shot(page, 'plan-now-phone')
                page.locator('#page [data-do=close]').tap()
                page.wait_for_function('l=>document.querySelector("#now").textContent===l', arg=line)
                page.set_viewport_size(dict(width=1440, height=900))
                page.click('#menu [data-do=settings]')
                shot(page, 'settings')
                page.keyboard.press('Escape')
                page.click('#journeys [data-do=drive]')
                page.click('[data-main]')
                page.locator('#load').wait_for(state='hidden')
                shot(page, 'first-trip')
                assert page.evaluate(prefs+'.live')
            context.close()
        # A sky picked in an older edition stays, and nothing is asked.
        context = browser.new_context(viewport=dict(width=1440, height=900))
        page, calls = open_title(context, url, '2026-12-22T10:32', dict(n_man=1), errors, OLD)
        assert page.inner_text('#now') == '12:32 · autumn · rain' and not calls
        shot(page, 'kept-choice')
        context.close()
    assert not errors, errors[:5]
    print('PASS')


if __name__ == '__main__':
    main()
