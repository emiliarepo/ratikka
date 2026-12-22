"""Headless release gate for the production journey planner and saved trams."""
import argparse
from datetime import datetime, timezone

from playwright.sync_api import Page, sync_playwright

from browser import ROOT, chromium, serve
from trip import chosen

LABELS = {'x54': 'Artic X54', 'x34': 'Artic X34', 'valmet': 'Valmet MLNRV II'}
LINES = '1 1T 2 3 4 5 5T 6 7 8 9 10 11 12 13'.split()


def choose(page: Page, line: str) -> None:
    page.get_by_role('searchbox', name='Find a line, stop or place').fill(line)
    page.locator(f'.trip-found [data-line="{line}"]').click()
    assert chosen(page).split('-')[0] == line
    assert page.locator('[data-main]').is_visible(), line


def layout(page: Page) -> None:
    page.evaluate('document.fonts.ready.then(() => true)')
    bad = page.locator('#page.deep .trip-row, #page.deep .trip-row span, #page.deep .stepper').evaluate_all("""
        nodes => nodes.filter(e => {
            const r = e.getBoundingClientRect(), parent = e.parentElement.getBoundingClientRect()
            return !r.width || !r.height || r.left < 0 || r.right > innerWidth ||
                r.left < parent.left - 1 || r.right > parent.right + 1 ||
                e.scrollWidth > e.clientWidth || e.scrollHeight > e.clientHeight + 1
        }).map(e => [e.className, e.innerText, e.clientWidth, e.scrollWidth, e.clientHeight, e.scrollHeight])
    """)
    assert not bad, (page.viewport_size, bad)


def select(page: Page, model: str) -> None:
    if not page.locator('#page.deep').count():
        page.locator('[data-sub=vehicle]').click()
    page.locator(f'[data-do=model][data-value={model}]').click()
    assert page.locator('[data-do=model][aria-pressed=true]').get_attribute('data-value') == model
    layout(page)


def directory(page: Page, small: bool, directions: int | None, long: str) -> None:
    routes = page.evaluate('Object.fromEntries(Object.entries(ratikka.stage.routes).filter(([k])=>/^\\d+T?-/.test(k)).map(([k,r])=>[k,r.longTram===true]))')
    lines = LINES + (['15'] if '15-0' in routes else [])
    assert set(routes) == {f'{line}-{i}' for line in lines for i in range(2)}, routes
    assert directions is None or len(routes) == directions, len(routes)
    print(len(routes), 'directions, long platforms', [k for k in routes if routes[k]], flush=True)
    for line in lines:
        if small and line not in ('4', '5', '5T', '11', '12', '15'):
            continue
        choose(page, line)
        extended = all(routes[f'{line}-{i}'] for i in range(2))
        if line in ('4', '5') and long != 'auto':
            assert extended == (long == 'yes'), line
        models = [] if line in ('12', '15') else ['x34', 'valmet']
        if line in ('11', '13') or (line in ('4', '5') and extended):
            models.insert(0, 'x54')
        keys = set()
        for i in range(2):
            page.locator('[data-do=way]').nth(i).click()
            key = chosen(page)
            keys.add(key)
            if line == '15':
                destination = 'Keilaniemi' if key == '15-0' else 'Itäkeskus'
                assert destination in page.locator('[data-do=way][aria-pressed=true]').inner_text()
                assert ('Itäkeskus' if key == '15-0' else 'Keilaniemi') in page.locator('[data-sub=from]').inner_text()
            page.locator('[data-sub=vehicle]').click()
            actual = page.locator('[data-do=model] span').all_inner_texts()
            assert actual == [LABELS[m] for m in models or ['x54']], (key, actual)
            if models:
                select(page, 'x34')
                assert page.locator('#number').input_value() == '441'
                if 'x54' in models:
                    select(page, 'x54')
                    assert page.locator('#number').input_value() == '638'
            page.keyboard.press('Escape')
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
    key = chosen(page)
    for width, height, theme in [(320, 568, 'light'), (375, 667, 'dark'), (1280, 800, 'dark')]:
        page.set_viewport_size(dict(width=width, height=height))
        page.emulate_media(color_scheme=theme)
        for model, number in [('x34', '472'), ('valmet', '71'), ('x54', '647')]:
            select(page, model)
            find('#number').select_option(number)
        select(page, 'x34')
        assert find('#number').input_value() == '472'
        assert 'Fleet number' in find('#page').inner_text()
        page.get_by_role('button', name='Fleet number down').click()
        assert find('#number').input_value() == '471'
        find('#number').select_option('472')
        press('Escape')
        assert find('[data-sub=vehicle] b').inner_text() == 'Artic X34 472'
    find('[data-mode=drive]').click()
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
    find('.options [data-do=trip]').click()
    choose(page, '4')
    select(page, 'valmet')
    select(page, 'x34')
    press('Escape')
    key = chosen(page)
    find('[data-sub=from]').click()
    find('[data-do=stop][data-value="2"]').click()
    assert find('#trip-next').inner_text().startswith('Next tram')
    shown = find('#trip-next b').first.inner_text()
    find('[data-mode=ride]').click()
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
