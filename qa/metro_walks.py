"""Walk Metro entrances in the running game: street, door, stairs or lift, train, and back.

Write the ways first, without a browser:
    node qa/metro_entrances.mjs STAGE --routes --out ways.json
Then run this as often as needed. Each run stops after --minutes and the next one goes on from there:
    python -m qa.metro_walks STAGE ways.json --out .local/metro-walks --minutes 4
Every result is a line of results.jsonl beside the pictures. See docs/metro.md#checks.
"""
from argparse import ArgumentParser
from base64 import b64decode
import json
import os
from pathlib import Path
from time import monotonic

from playwright.sync_api import TimeoutError as PlaywrightTimeout

from qa.browser import ROOT, chromium, hardware
from qa.regional_rooms import expose_player, wait_for_start
from qa.regional_selector import pinned_city


def helpers(page):
    """The page helpers import the game by its path in the repository."""
    page.route('**/qa/page/*.mjs', lambda route: route.fulfill(
        path=ROOT / 'qa/page' / route.request.url.split('/qa/page/')[1], content_type='text/javascript'))
    page.route('**/web/**', lambda route: route.fulfill(
        path=ROOT / 'web' / route.request.url.split('/web/')[1], content_type='text/javascript'))


def timed(page, script, arg, minutes):
    """The driver keeps time even while walking occupies the page's main thread.
    The script returns a result object on success and failure, so it runs only once.
    """
    try:
        result = page.wait_for_function(script, arg=arg, timeout=minutes * 60_000)
    except PlaywrightTimeout:
        # A losing Promise.race still moves the player and takes pictures during the next walk.
        page.close()
        return {'ok': False, 'error': f'timeout after {minutes} minutes'}
    try:
        return result.json_value()
    finally:
        result.dispose()


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('stage', type=Path)
    parser.add_argument('ways', type=Path)
    parser.add_argument('--out', type=Path, default=ROOT / '.local/metro-walks')
    parser.add_argument('--station', default='', help='Finnish names, separated by commas')
    limit = parser.add_mutually_exclusive_group()
    limit.add_argument('--minutes', type=float, default=4)
    limit.add_argument('--complete', dest='minutes', action='store_const', const=float('inf'),
                       help='Walk the whole part, including the transfer, in a single job')
    parser.add_argument('--part', default='1/1', help='Every n-th walk, such as 2/20')
    parser.add_argument('--again', action='store_true', help='Repeat what failed before')
    args = parser.parse_args()
    ways = json.loads(args.ways.read_text())
    names = [n.lower() for n in args.station.split(',') if n]
    args.out.mkdir(parents=True, exist_ok=True)
    log = args.out / 'results.jsonl'
    done = {}
    for line in log.read_text().splitlines() if log.exists() else []:
        row = json.loads(line)
        if row['city'] == ways['city']:
            done[row['entrance'], row['mode']] = row['ok']
    part, of = map(int, args.part.split('/'))
    rows = [r for r in ways['rows'][part - 1::of]
            if (not names or any(r['fi'].lower().startswith(n) for n in names))
            and ((r['entrance'], r['mode']) not in done or args.again and not done[r['entrance'], r['mode']])]
    print(len(rows), 'walks to go')
    began, failed, count = monotonic(), 0, 0
    with pinned_city(args.stage.resolve(), ROOT / 'web') as url, chromium() as browser:
        errors = []
        folder = args.out

        def save(name, data):
            (folder / f'{name}.jpg').write_bytes(b64decode(data.split(',')[1]))

        def start():
            # Keep all views on the software renderer, with fewer pixels to draw.
            width = 480 if os.environ.get('CI') else 960
            page = browser.new_page(viewport={'width': width, 'height': width * 5 // 8})
            page.on('pageerror', lambda error: errors.append(error.stack))
            expose_player(page)
            helpers(page)
            page.expose_function('saveWalk', save)
            page.goto(url, wait_until='commit')
            wait_for_start(page)
            print(hardware(page), f'ready after {monotonic() - began:.0f} s', flush=True)
            return page

        page = start()
        for row in rows:
            if monotonic() - began > args.minutes * 60:
                break
            if page.is_closed():
                page = start()
            folder = args.out / f"{row['fi']} {row['label']} {row['entrance'][-4:]} {row['mode']}".replace('/', '-')
            folder.mkdir(exist_ok=True)
            at = monotonic()
            result = timed(page, """async ({row,hz})=>{
              const {walkEntrance}=await import('/qa/page/metro-street.mjs')
              try{return {ok:true,...await walkEntrance(player,row,hz,saveWalk)}}
              catch(error){return {ok:false,error:String(error.message),stack:String(error.stack).slice(0,600)}}
            }""", {'row': row, 'hz': 60 if row['mode'] == 'lift' else 15}, 12)
            if errors:
                result = {**result, 'ok': False, 'error': errors[0][:600]}
                errors.clear()
            count += 1
            failed += not result['ok']
            line = {'city': ways['city'], 'fi': row['fi'], 'label': row['label'], 'entrance': row['entrance'],
                    'mode': row['mode'], **result, 'took': round(monotonic() - at, 1)}
            with log.open('a') as file:
                file.write(json.dumps(line, ensure_ascii=False) + '\n')
            print('ok  ' if result['ok'] else 'FAIL', row['fi'], row['label'], row['mode'],
                  {k: v for k, v in line.items() if k in ('metres', 'run', 'error', 'took')}, flush=True)
        central = part == 1 and [r for r in ways['rows'] if r['fi'] == 'Rautatientori' and r['mode'] == 'stairs']
        if central and monotonic() - began < args.minutes * 60:
            if page.is_closed():
                page = start()
            change = timed(page, """async rows=>{
              const {changeToTrain}=await import('/qa/page/metro-street.mjs')
              try{return await changeToTrain(player,rows)??{error:'no train platform near'}}
              catch(error){return {error:String(error.message)}}
            }""", central, 20)
            count += 1
            failed += 'error' in change
            print('FAIL' if 'error' in change else 'ok  ', 'Rautatientori to the trains', change, flush=True)
    print(f'{count} walked, {failed} failed')
    raise SystemExit(bool(failed))


if __name__ == '__main__':
    main()
