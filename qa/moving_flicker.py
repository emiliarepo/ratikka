"""Film moving vehicles and people in the real client and measure flicker on them.

Run python -m qa.moving_flicker CITY [--web web] [--shots saloon cars] [--settings light ultra] [--webgl] [--out DIR].
CITY holds release.json beside city/. The camera is fixed to the body, so
its paint, seats and walls should keep their brightness from frame to frame.
Shots of the ground stand almost still and measure the whole picture.
"""
import argparse
from base64 import b64decode
from pathlib import Path
import subprocess
import time

from qa.browser import ROOT, chromium
from qa.regional_selector import pinned_city

SETTINGS = {
    'light': dict(quality=0, ultra=False),
    'balanced': dict(quality=1, ultra=False),
    'high': dict(quality=2, ultra=False),
    'ultra': dict(quality=2, ultra=True),
    # The same picture on a touch screen, where the game updates the street less often.
    'phone': dict(quality=1, ultra=False),
}
COMMON = dict(shadows=True, reflections=True, optics=True, resolution=1, reduced=False, season='summer', weather='clear',
              live=False, muted=True)
# The bridge at Nihti lies in open sun from morning to evening.
BRIDGE = dict(mode='drive', key='12-0', s=4385)
# Line 11 crosses it too, with the older trams. The bar tram keeps to the city and Pitkäsilta.
OLDER = dict(key='11-0', s=1825)
RING = dict(x=-4120, y=18, z=-7219)
ELSEWHERE = dict(mode='drive', key='15-0', s=11600, view='exterior')
SEAT = dict(yaw=-2.45, pitch=.02)


def aboard(stock, seat=None, **start):
    ride = {**BRIDGE, 'stock': stock, **start}
    return {
        'saloon '+stock: dict(start={**ride, 'view': 'saloon', **({} if seat is None else {'seat': seat})}, look=SEAT, speed=12),
        'cab '+stock: dict(start={**ride, 'view': 'cab'}, look=dict(pitch=-.3), speed=12),
    }


WINTER = dict(speed=.05, whole=True, jump=8, low=10*3600, settings=dict(season='winter'))
SHOTS = {
    **aboard('x54', 24), **aboard('x34', 24, **OLDER), **aboard('valmet', 12, **OLDER), **aboard('sparakoff', key='3-0', s=3880),
    **aboard('sm5', 24, key='P-0', s=2380),
    'saloon metro': dict(start=dict(BRIDGE), metro=dict(station='Kulosaari', view='saloon', seconds=50), look=dict(yaw=.9)),
    'cab metro': dict(start=dict(BRIDGE), metro=dict(station='Kulosaari', view='cab', seconds=50)),
    'own tram': dict(start={**BRIDGE, 'view': 'exterior'}, speed=12, follow='own', area=[.7, .8],
                     rig=dict(eye=[20, 9, 6], aim=[6, 0, 2.6], fov=40)),
    'passing tram': dict(start=dict(mode='walk', key='4-0', index=8), warm=5, follow='tram', area=[.7, .8],
                         rig=dict(eye=[20, 9, 6], aim=[6, 0, 2.6], fov=40)),
    # Beyond 75 m on Light and 150 m elsewhere, trams once moved in every second frame.
    'far tram': dict(start=dict(BRIDGE, view='exterior'), warm=5, patience=400, follow='tram', area=[.5, .8],
                     rig=dict(eye=[-170, 6, 14], aim=[0, 0, 1.8], fov=2.6)),
    'passing train': dict(start=dict(mode='drive', key='P-0', s=2380, view='exterior'), speed=25, follow='own', area=[.6, .8],
                          rig=dict(eye=[38, 12, 4], aim=[20, 0, 2.4], fov=34)),
    'street cars': dict(start=dict(mode='walk', key='4-0', index=8), low=16*3600, warm=20, follow='car', area=[.24, .25],
                        rig=dict(eye=[-10, 0, 3], aim=[0, 0, .8], fov=30)),
    'ring cars': dict(start=ELSEWHERE, near=RING, low=16*3600, warm=20, follow='car', area=[.24, .25],
                      rig=dict(eye=[-14, 0, 4], aim=[0, 0, .8], fov=26)),
    # Arms and legs swing, so slow the walk down.
    'walking': dict(start=dict(mode='walk', key='4-0', index=8), hz=120, warm=20, follow='person', area=[.4, .9],
                    rig=dict(eye=[3, 1.5, 1.6], aim=[0, 0, .9], fov=46)),
    # Tiles that load over ground which has already been drawn from afar. The coarse ground once stayed there and flickered
    # through the snow. The tram barely moves, so nothing else in the picture should change.
    'snow by line 11': dict(start=dict(mode='drive', key='11-0', s=5652, view='exterior'), before=dict(mode='drive', key='11-0', s=5000, view='exterior'),
                            follow='own', rig=dict(eye=[0, -3, 4], aim=[2, -12, 0], fov=50), **WINTER),
    'snow by line 15': dict(start=dict(ELSEWHERE), before={**ELSEWHERE, 's': 11000},
                            follow='own', rig=dict(eye=[0, 6, 4], aim=[2, 14, 0], fov=50), **WINTER),
    'photo': dict(start={**BRIDGE, 'view': 'exterior'}, speed=12, photo=True),
}
TIMES = {'low sun': 19.6*3600, 'midday': 12*3600}
FRAMES, HZ = 17, 60
# Brightness steps of 255 that count as a jump, and the share of the body that may flicker.
JUMP, LIMIT = 20, .003


def script():
    subprocess.run(['node_modules/.bin/tsc', '-p', 'tsconfig.browser-tools.json'], cwd=ROOT, check=True)
    return (ROOT/'.local/browser-tools/qa/page/flicker.js').read_text().removeprefix('"use strict";\n').rstrip().removesuffix(';')


def film(page, shot, time_of_day, settings):
    """Every setting films the same stretch, from the same second."""
    hour = shot.get('low', TIMES[time_of_day]) if time_of_day == 'low sun' else TIMES[time_of_day]
    shot = {**shot, 'start': {**shot['start'], 'time': hour}}
    settings = {**settings, **shot.get('settings', {})}
    page.evaluate('s=>{Object.assign(ratikka.settings,s);ratikka.stage.resize()}', {**COMMON, **settings})
    page.evaluate('s=>flicker.start(s)', shot)
    page.evaluate('s=>flicker.set(s)', {**COMMON, **settings})
    return page.evaluate('a=>flicker.film(...a)', [FRAMES, shot.get('hz', HZ), shot.get('area', [1, 1]), shot.get('jump', JUMP)])


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('city', type=Path)
    parser.add_argument('--web', type=Path, default=ROOT/'web')
    parser.add_argument('--shots', nargs='+', default=['all'], help='shots whose names contain one of these')
    parser.add_argument('--settings', nargs='+', choices=SETTINGS, default=list(SETTINGS))
    parser.add_argument('--times', nargs='+', choices=TIMES, default=list(TIMES))
    parser.add_argument('--webgl', action='store_true', help='use the WebGL 2 fallback, as GitHub does')
    parser.add_argument('--out', type=Path, help='save the first frame and the marked flicker of each shot')
    args = parser.parse_args()
    if args.out:
        args.out.mkdir(parents=True, exist_ok=True)
    names = [n for n in SHOTS if args.shots == ['all'] or any(part in n for part in args.shots)]
    failures, errors = [], []
    with pinned_city(args.city, args.web) as url, chromium() as browser:
        tool, pages = script(), {}

        def screen(touch):
            if touch not in pages:
                page = pages[touch] = browser.new_page(viewport=dict(width=960, height=540), is_mobile=touch, has_touch=touch)
                page.set_default_timeout(60_000)
                page.on('pageerror', lambda error: errors.append(str(error)))
                page.goto(url+('/?qa&webgl' if args.webgl else '/?qa'), wait_until='domcontentloaded')
                page.wait_for_function('window.__ratikkaSmoke && window.ratikka?.subway')
                page.evaluate(tool)
            return pages[touch]
        for name in names:
            for hour in args.times:
                row, began = [], time.monotonic()
                for setting in args.settings:
                    page = screen(setting == 'phone')
                    result = film(page, SHOTS[name], hour, SETTINGS[setting])
                    row.append(f"{setting} {100*result['flicker']:.2f}")
                    label = f'{name}, {hour}, {setting}'
                    if result['body'] < .01:
                        failures.append(f'{label}: nothing in view')
                    if result['flicker'] > LIMIT:
                        failures.append(f"{label}: {100*result['flicker']:.1f}% flickers")
                    failures += [f'{label}: still shadow of {stray}' for stray in result['strays'][:3]]
                    if args.out:
                        for marked in (False, True):
                            path = args.out/f"{label.replace(', ', '-').replace(' ', '_')}{'-marked' if marked else ''}.jpg"
                            path.write_bytes(b64decode(page.evaluate('m=>flicker.picture(0,m)', marked)))
                print(f"{name:16} {hour:8} {'  '.join(row)}  % of the body ({time.monotonic()-began:.0f} s)", flush=True)
    assert not errors, errors
    if failures:
        raise SystemExit('\n'.join(['', *dict.fromkeys(failures)]))
    print('No moving body flickers.')


if __name__ == '__main__':
    main()
