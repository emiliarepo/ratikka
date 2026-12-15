"""Headless release gate for the production journey planner and saved trams."""
import argparse
from datetime import datetime, timezone

from playwright.sync_api import Page, sync_playwright

from browser import ROOT, chromium, serve

LABELS = {'x54': 'Artic X54', 'x34': 'Artic X34', 'valmet': 'Valmet MLNRV II'}
LINES = '1 1T 2 3 4 5 5T 6 7 8 9 10 11 12 13'.split()


def choose(page: Page, line: str, query: str = '') -> None:
    page.locator('#route-dir').click()
    page.get_by_role('searchbox', name='Find a line or stop').fill(query or line)
    page.locator(f'dialog[open] [data-line="{line}"]').click()
    assert page.locator('#route-dir').evaluate('e=>e.value').split('-')[0] == line
    assert page.locator('[data-do=launch]').is_visible(), line


def layout(page: Page) -> None:
    page.evaluate('document.fonts.ready.then(() => true)')
    bad = page.locator('.select-stock, .fleet-choice, .car-choice, .car-choice span').evaluate_all("""
        nodes => nodes.filter(e => {
            const r = e.getBoundingClientRect(), parent = e.parentElement.getBoundingClientRect()
            return !r.width || !r.height || r.left < 0 || r.right > innerWidth ||
                r.left < parent.left - 1 || r.right > parent.right + 1 ||
                e.scrollWidth > e.clientWidth || e.scrollHeight > e.clientHeight + 1
        }).map(e => [e.className, e.innerText, e.clientWidth, e.scrollWidth, e.clientHeight, e.scrollHeight])
    """)
    assert not bad, (page.viewport_size, bad)


def select(page: Page, model: str) -> None:
    button = page.locator(f'.car-choice[data-stock={model}]')
    button.click()
    assert page.locator('.car-choice[aria-pressed=true]').get_attribute('data-stock') == model
    layout(page)


def directory(page: Page, small: bool, directions: int | None, long: str) -> None:
    routes = page.evaluate('Object.fromEntries(Object.entries(ratikka.stage.routes).map(([k,r])=>[k,r.longTram===true]))')
    lines = LINES + (['15'] if '15-0' in routes else [])
    assert set(routes) == {f'{line}-{i}' for line in lines for i in range(2)}, routes
    assert directions is None or len(routes) == directions, len(routes)
    print(len(routes), 'directions, long platforms', [k for k in routes if routes[k]], flush=True)
    for line in lines:
        if small and line not in ('4', '5', '5T', '11', '12', '15'):
            continue
        choose(page, line, 'Itäkeskus' if line == '15' else '')
        if line == '15':
            choose(page, line, 'Keilaniemi')
        extended = all(routes[f'{line}-{i}'] for i in range(2))
        if line in ('4', '5') and long != 'auto':
            assert extended == (long == 'yes'), line
        models = [] if line in ('12', '15') else ['x34', 'valmet']
        if line in ('11', '13') or (line in ('4', '5') and extended):
            models.insert(0, 'x54')
        keys = set()
        for i in range(2):
            if i:
                page.locator('[data-do=swap]').click()
            field = page.locator('#route-dir')
            key = field.evaluate('e=>e.value')
            keys.add(key)
            if line == '15':
                destination = 'Keilaniemi' if key == '15-0' else 'Itäkeskus'
                assert destination in field.locator('strong').inner_text()
                assert ('Itäkeskus' if key == '15-0' else 'Keilaniemi') in field.locator('small').inner_text()
            actual = page.locator('.car-choice span').all_inner_texts()
            assert actual == [LABELS[m] for m in models], (key, actual)
            if models:
                select(page, 'x34')
                assert page.locator('#number').input_value() == '441'
                if 'x54' in models:
                    select(page, 'x54')
                    assert page.locator('#number').input_value() == '638'
            else:
                assert 'Artic X54' in page.locator('.stock').inner_text()
        assert keys == {line+'-0', line+'-1'}, keys


def ready(page: Page) -> None:
    page.wait_for_function('window.__ratikkaSmoke?.startsWith("PASS")')
    page.locator('#load').wait_for(state='hidden')


def playing(page: Page, mode: str, key: str, number: int) -> None:
    page.locator('#load').wait_for(state='hidden')
    page.wait_for_function('ratikka.playing')
    state = page.evaluate('[ratikka.game,ratikka.saved].map(g=>[g.mode,g.key,g.stock,g.number])')
    assert state == [[mode, key, 'x34', number]] * 2, state
    print(page.viewport_size, state[0], flush=True)


def check(page: Page, url: str, small: bool, args: argparse.Namespace) -> None:
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.set_default_timeout(45000)
    page.clock.set_fixed_time(datetime(2026, 12, 14, 15, 32, tzinfo=timezone.utc))
    page.goto(url+'/?qa', wait_until='domcontentloaded')
    ready(page)
    find = page.locator
    press = page.keyboard.press
    find('#journeys [data-do=drive]').click()
    directory(page, small, args.directions, args.long)
    choose(page, '11')
    key = find('#route-dir').evaluate('e=>e.value')
    for width, height, theme in [(320, 568, 'light'), (375, 667, 'dark'), (1280, 800, 'dark')]:
        page.set_viewport_size(dict(width=width, height=height))
        page.emulate_media(color_scheme=theme)
        assert find('.fleet-choice').get_attribute('aria-label') == 'Tram model'
        assert 'Fleet number' in find('.select-stock').inner_text()
        for model, number in [('x34', '472'), ('valmet', '71'), ('x54', '647')]:
            select(page, model)
            find('#number').select_option(number)
        select(page, 'x34')
        assert find('#number').input_value() == '472'
    page.get_by_role('button', name='Start driving').click()
    playing(page, 'drive', key, 472)
    page.reload(wait_until='domcontentloaded')
    ready(page)
    find('#journeys [data-do=continue]').click()
    playing(page, 'drive', key, 472)
    press('Space')
    page.wait_for_function('ratikka.game.interaction()==="exit"')
    press('e')
    playing(page, 'walk', key, 472)
    page.wait_for_function('ratikka.game.boardable()?.parked')
    press('e')
    playing(page, 'drive', key, 472)
    if not small:
        press('Space')
        page.wait_for_function('ratikka.game.train.doors===0')
        start = page.evaluate('ratikka.game.train.s')
        page.keyboard.down('w')
        try:
            page.wait_for_function('s=>ratikka.game.train.s>s+1', arg=start)
        finally:
            page.keyboard.up('w')
    press('p')
    page.set_viewport_size(dict(width=320, height=568))
    find('.options [data-do=ride]').click()
    choose(page, '4')
    select(page, 'valmet')
    select(page, 'x34')
    key = find('#route-dir').evaluate('e=>e.value')
    find('#station').select_option('2')
    assert 'Scheduled tram' in find('.departure').inner_text() and 'Arrival' in find('.departure').inner_text()
    shown = find('.departure b').first.inner_text()
    page.get_by_role('button', name='Take a seat').click()
    playing(page, 'ride', key, 441)
    departure, start, uid = page.evaluate("""() => {
        const g=ratikka.game
        return [g.ride.run.depart[2]+g.ride.offset,g.train.s,g.ride.uid]
    }""")
    print('Line 4 departure', shown, uid, flush=True)
    assert shown.endswith(f'{int(departure//3600)%24:02}:{int(departure//60)%60:02}'), (shown, departure)
    page.reload(wait_until='domcontentloaded')
    ready(page)
    find('#journeys [data-do=continue]').click()
    playing(page, 'ride', key, 441)
    assert page.evaluate('ratikka.game.ride.uid') == uid
    press('x')
    press('x')
    page.wait_for_function('s=>ratikka.game.train.s>s+1', arg=start)
    assert not errors, errors
    print('PASS', page.context.browser.browser_type.name, flush=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--directions', type=int, choices=[30, 32])
    parser.add_argument('--long', choices=['auto', 'yes', 'no'], default='auto')
    parser.add_argument('--webkit', action='store_true')
    args = parser.parse_args()
    with serve(ROOT/'web') as url:
        with chromium() as browser:
            check(browser.new_page(), url, False, args)
        if args.webkit:
            with sync_playwright() as pw:
                with pw.webkit.launch(headless=True) as browser:
                    check(browser.new_page(has_touch=True), url, True, args)
