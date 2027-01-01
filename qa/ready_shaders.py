"""List the shaders that a phone needs for its first picture, so that it can build them while the player still chooses.

Run python -m qa.ready_shaders STAGE OUT [--web web] [--starts tram-winter ...]. It starts the phone page as a player does, once
for each of STARTS, and keeps the orders that the page gives to the graphics device. The same build gives the same texts on any
machine, so GitHub can record them without a graphics card. See src/render/ready-made.ts for the page that reads the list.
"""
import argparse
import gzip
import json
from pathlib import Path
import time

from qa.browser import PATIENCE, chromium
from qa.regional_selector import pinned_city
from qa.trip import go, press

WINTER, SUMMER = dict(season='winter', time=77400, weather='clear'), dict(season='summer', time=43200, weather='clear')
RAIN = dict(season='autumn', time=61200, weather='rain')
# One file for each start, named after the list that it belongs to (listFor in src/render/ready-made.ts) and its line.
DAYS = {'winter': (WINTER, '12 6 4'), 'summer': (SUMMER, '12 6 4'), 'rain': (RAIN, '12 6'), 'train': (WINTER, 'P I')}
STARTS = {f'{name}.{line}': (line, day) for name, (day, lines) in DAYS.items() for line in lines.split()}
PHONE = dict(viewport=dict(width=390, height=844), device_scale_factor=2, is_mobile=True, has_touch=True)


def record(stage, web, name):
    line, day = STARTS[name]
    chosen = json.dumps(dict(graphics=1, live=False, muted=True, **day))
    with pinned_city(stage, web) as url, chromium() as browser:
        page = browser.new_context(**PHONE).new_page()
        page.set_default_timeout(150_000 * PATIENCE)
        page.add_init_script(f'localStorage["ratikka.v1.preferences"]??={json.dumps(chosen)}')
        page.add_init_script(f'({Path(__file__).with_name("orders.mjs").read_text()})()')
        page.goto(url, wait_until='commit')
        page.locator('#menu [data-do=trip]').first.tap()
        press(page, f'.line-tile[data-line="{line}"]', True)
        go(page, 'ride', touch=True)
        page.wait_for_function('document.querySelector("#load").hidden&&document.body.dataset.mode!=="menu"')
        return page.evaluate('orders')


def pack(given):
    """Each order once, in the order of the page, and each text once."""
    texts, orders = {}, {}
    for order in given:
        for stage in ('vertex', 'fragment'):
            if stage in order:
                order[stage]['module'] = texts.setdefault(order[stage]['module'], len(texts))
        orders.setdefault(json.dumps(order, sort_keys=True), order)
    return dict(texts=list(texts), orders=list(orders.values()))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('stage', type=Path)
    parser.add_argument('out', type=Path, help='folder for one file per start')
    parser.add_argument('--web', type=Path, default=Path('web'))
    parser.add_argument('--starts', nargs='+', choices=STARTS, default=list(STARTS))
    args = parser.parse_args()
    args.out.mkdir(parents=True, exist_ok=True)
    for name in args.starts:
        began = time.monotonic()
        made = pack(record(args.stage, args.web, name))
        data = json.dumps(made, separators=(',', ':')).encode()
        (args.out / f'{name}.json').write_bytes(data)
        print(f'{name}: {len(made["orders"])} orders in {time.monotonic() - began:.0f} s, {len(data) // 1000} kB, {len(gzip.compress(data)) // 1000} kB packed', flush=True)


if __name__ == '__main__':
    main()
