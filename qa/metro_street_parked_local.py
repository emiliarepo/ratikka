"""Drive and park a real Line 3 tram, enter Central on foot, then reboard it.

The sidewalk waypoints leave space for the actual parked body's rear and
sides. They steer real keyboard input; nothing sets the avatar position.
This is a loopback continuity witness, not a station-layout or release gate.
"""
from argparse import ArgumentParser
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlparse
import json

from browser import chromium
from fleet_menu import ready, choose, select
from metro_street_threshold import CENTRAL, INSTALL, ANGLE, route_walk, wait_key

APPROACH = [
    (-296.02, 4.26, -70.74), (-299.34, 4.14, -79.68), (-306.15, 4.25, -86.28),
    (-312.78, 4.18, -93.67), (-317.91, 4.10, -95.63),
]
RETURN = [
    (-313.29, 4.17, -93.70), (-311.80, 4.22, -92.11), (-311.15, 4.31, -82.21),
    (-305.94, 4.31, -74.02), (-299.39, 4.28, -66.56),
]
TRAM = '({key:ratikka.game.key,number:ratikka.game.number,s:ratikka.game.train.s})'


def walk(page, path):
    return route_walk(page, [
        dict(name=f'pavement-{i}', point=point, radius=.23, heightTolerance=.17)
        for i, point in enumerate(path)
    ], lambda _: None)


def test(browser, base, out, joint=False):
    page = browser.new_page(viewport=dict(width=1320, height=820))
    page.clock.set_fixed_time(datetime(2026, 12, 17, 10, 0, tzinfo=timezone.utc))
    page.add_init_script('localStorage.setItem("ratikka.v1.preferences",JSON.stringify({quality:0,muted:true}));')
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    shot = lambda name: page.screenshot(path=out / f'parked-{name}.png') if out else None
    try:
        page.goto(base + '/?qa&central-street' + ('&central-kaivotalo&central-tram-island&koivusaari-street' if joint else ''), wait_until='domcontentloaded')
        ready(page)
        page.wait_for_function('ratikka.subway?.data.stations.length===16')
        page.locator('#journeys [data-do=drive]').click()
        choose(page, '3')
        page.locator('[data-do=swap]').click()
        select(page, 'x34')
        page.locator('#station').select_option(label='Päärautatieasema')
        page.get_by_role('button', name='Start driving').click()
        page.wait_for_function('ratikka.playing&&ratikka.game.mode==="drive"&&!ratikka.loading')
        original = page.evaluate(TRAM)
        assert original['key'] == '3-1', original
        page.locator('#world').focus()
        page.keyboard.press('Space')
        page.wait_for_function('ratikka.game.interaction()==="exit"')
        page.keyboard.press('e')
        page.wait_for_function('ratikka.game.walker&&ratikka.game.parked')
        position = page.evaluate('ratikka.game.walker')
        shot('alighted')
        page.evaluate(INSTALL, CENTRAL)
        walk(page, APPROACH)
        angle = f'()=>({ANGLE})(streetQA.e.bearing+Math.PI,streetQA.snapshot().pose.bearing)'
        turn = page.evaluate(angle)
        if abs(turn) > .047:
            wait_key(page, 'ArrowRight' if turn > 0 else 'ArrowLeft', f'()=>Math.abs(({angle})())<.035')
        wait_key(page, 'w', '()=>{const q=streetQA.snapshot();return q.metro&&q.pose.y<streetQA.e.y-.24}')
        shot('under-street')
        wait_key(page, 's', '()=>{const q=streetQA.snapshot();return !q.metro&&q.offset>1.3}')
        retained = page.evaluate('streetQA.retained()')
        assert retained == {'separation': True, 'parked': True}, retained
        walk(page, [*RETURN, (position['x'], position['y'], position['z'])])
        page.wait_for_function('ratikka.game.boardable()?.parked')
        shot('same-cab')
        page.keyboard.press('e')
        page.wait_for_function('ratikka.game.mode==="drive"')
        final = page.evaluate(TRAM)
        assert original == final, (original, final)
        assert not errors, errors
        print(json.dumps(dict(original=original, final=final, retained=retained)), flush=True)
    finally:
        page.close()


if __name__ == '__main__':
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('base')
    parser.add_argument('--out', type=Path)
    parser.add_argument('--joint',action='store_true')
    args = parser.parse_args()
    base = args.base.rstrip('/')
    url = urlparse(base)
    assert url.scheme == 'http' and url.hostname in ('127.0.0.1', 'localhost') and not url.path
    if args.out:
        args.out.mkdir(parents=True, exist_ok=True)
    with chromium() as browser:
        test(browser, base, args.out,args.joint)
