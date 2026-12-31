"""Run the walking, door and clearance probes over a city and turn their rows into findings."""
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
import json
from pathlib import Path
import subprocess
import tempfile

import numpy as np

from .ways import T, joints, load, mouths, pieces

HERE = Path(__file__).resolve().parent
# Ends of a car park or a yard, not places where a street is closed.
SOLID = {'wall': 'wall', 'railing': 'railing', 'quay railing': 'railing', 'road barrier': 'road barrier', 'fence': 'fence', 'house': 'house',
         'step': 'step in the ground', 'water': 'water', 'outline': 'other outline', 'barrier': 'something the game draws',
         'platform fittings': 'platform fittings', 'side of a deck': 'side of a bridge'}
SMALL = ('light', 'bin', 'seat', 'rack', 'parked_car', 'tree', 'station')


def node(*args):
    # Tiles come and go quickly. More room for young objects and one thread to clean up save a quarter of the processor time.
    run = subprocess.run(['node', '--max-old-space-size=3000', '--max-semi-space-size=64', '--single-threaded-gc', str(HERE/'measure.mjs'), *map(str, args)],
                         stdout=subprocess.PIPE, text=True, check=True)
    rows = [json.loads(line) for line in run.stdout.splitlines()]
    assert rows and rows[-1]['t'] == 'done', 'measure.mjs stopped early'
    return rows


def finding(group, kind, severity, x, z, size, unit, what, y=None, **more):
    return dict(group=group, kind=kind, severity=severity, x=round(float(x), 1), z=round(float(z), 1),
                y=None if y is None else round(float(y), 1), size=round(float(size), 2), unit=unit, what=what, **more)


def walked(rows, below):
    """Findings from the walks. A path that is closed matters more than a yard."""
    for r in rows:
        kind, why, size = r['kind'], r['why'], r['size']
        if below.get(r['way']) == 'passage':
            kind = 'passage'
        yard = kind in ('service road', 'passage')
        hard = why in ('wall', 'railing', 'quay railing', 'road barrier', 'fence') or why == 'water' and size > .5 or why == 'step' and size > 1
        severity = 'minor' if yard and not hard else 'medium' if yard or not hard else 'severe'
        if why == 'step' and kind == 'steps' and size < 1:
            severity = 'minor'
        if r.get('mouth'):
            kind += ' into an underpass'
        x, y, z = r['at']
        yield finding('get through', f'{kind} closed by {SOLID[why]}', severity, x, z, size, 'm' if why == 'step' else '', r['way'], y,
                      **({'by': r['by']} if r.get('by') else {}))


def joined(rows):
    """Bridge ends where nobody gets through. Medium, because two cities are compared joint by joint in `report.shut`."""
    for r in rows:
        x, y, z = r['at']
        yield finding('get through', f"end of a bridge closed by {SOLID[r['why']]}", 'medium', x, z, r['size'], 'm' if r['why'] == 'step' else '',
                      r['way']+(', on the way back' if r['back'] else ''), y, joint=[round(v, 1) for v in r['joint']],
                      **({'by': r['by']} if r.get('by') else {}))


def stepped(rows):
    for r in rows:
        x, y, z = r['at']
        why = SOLID.get(r['why'], r['why'])
        yield finding('get through', f"door of a {r['mode']} closed by {why}" if why != 'no platform' else f"no platform at the door of a {r['mode']}",
                      'severe', x, z, r['size'], '', f"{r['stop']}, line {r['line']}, door {r['door']+1}", y, **({'by': r['by']} if r.get('by') else {}))


def trapped(rows):
    for r in rows:
        where = 'metro entrance' if r['mode'] == 'metro' else f"{r['mode']} platform"
        x, y, z = r['at']
        yield finding('get through', f'no way from a {where} to a street', 'severe', x, z, r['spots']*.16, 'm² to walk on', f"{r['stop']}, line {r['line']}", y,
                      **({'by': r['by']} if r.get('by') else {}), stops=[round(v, 1) for v in r['nearest']], why=r.get('why'))


def cleared(rows):
    """One finding for each obstacle and stretch of track."""
    groups = defaultdict(list)
    for r in rows:
        what = r['what'].split()[0] if not r['what'].startswith(('road barrier', 'quay railing')) else 'railing'
        if what == 'zebra':
            continue
        groups[r['mode'], what, r['what']].append(r)
    for (mode, kind, name), found in groups.items():
        at = np.array([r['at'] for r in found])
        left = np.ones(len(at), bool)
        order = np.argsort([-r['size'] for r in found])
        for n in order:
            if not left[n]:
                continue
            near = left & (np.hypot(at[:, 0]-at[n, 0], at[:, 2]-at[n, 2]) < 25)
            left &= ~near
            r = found[n]
            # Less than 90 cm from the middle of the track, a platform or its glass is inside the train.
            small = kind in SMALL and not (kind == 'station' and mode == 'train' and r['size'] > .6)
            severity = 'minor' if small and r['size'] < .3 else 'medium' if small or r['size'] < .3 or mode == 'lorry' and kind in ('railing', 'ground') and r['size'] < .8 else 'severe'
            yield finding('vehicle clearance', f'{kind} in the way of a {mode}', severity, at[n, 0], at[n, 2], r['size'], 'm',
                          f"line {r['line']}, {name}" if mode != 'lorry' else f"{r['line']}, {name}", at[n, 1], length=int(2*near.sum()))


def unreadable(ends):
    """Tiles that the game cannot open. A player sees a hole of 192 m."""
    for key, why in sorted(dict(row for e in ends for row in e['broken']).items()):
        i, k = map(int, key.split('_'))
        yield finding('get through', 'tile that the game cannot open', 'severe', (i+.5)*T, (k+.5)*T, 1, '', f'{key}: {why}')


def scan(city, source, cells=None, workers=3):
    """Groups 1 and 2 of a city, and whether stops can be reached, as findings and totals. `cells` limits it to a few tiles."""
    city = Path(city).resolve()
    known = {tuple(map(int, k.split('_'))) for k in json.loads((city/'city.json').read_bytes())['cells']}
    area = known if cells is None else known & set(cells)
    rows = load(source) if source.exists() else []
    below = {w[0]: w[2] for w in rows}
    # The surface over an underpass is walked by the streets that cross it.
    todo = pieces([w for w in rows if w[2] != 'underpass'], area)
    into = mouths(rows, area)
    ends_of_bridges = joints(rows, area)
    # A stop near the edge of the tiles still needs its street.
    near = area if cells is None else {(i+a, k+b) for i, k in area for a in range(-2, 3) for b in range(-2, 3)}
    roads = [w[4] for w in pieces([w for w in rows if w[1] == 'road' and not w[2]], near)]
    with tempfile.TemporaryDirectory() as folder, ThreadPoolExecutor(workers) as pool:
        file = Path(folder)/'job.json'
        file.write_text(json.dumps(dict(ways=[w[:6] for w in todo], mouths=into, joints=ends_of_bridges, roads=roads,
                                        cells=None if cells is None else [f'{i}_{k}' for i, k in sorted(area)])))
        parts = list(pool.map(lambda n: node(city, file, n, workers), range(workers)))
    ends, sort = [p[-1] for p in parts], defaultdict(list)
    for r in [r for p in parts for r in p[:-1]]:
        sort[r['t']].append(r)
    total = lambda name: {k: sum(e[name].get(k, 0) for e in ends) for k in sorted({k for e in ends for k in e[name]})}
    totals = {'ways': len({w[0] for w in todo}), 'mouths of underpasses': len(into), 'ends of bridges': len(ends_of_bridges), 'doors': sum(e['doors'] for e in ends), 'places to get out from': sum(e['places'] for e in ends),
              'missing': ends[0]['missing'], 'walked km': {k: round(v, 1) for k, v in total('km').items()},
              'clearance km': {k: round(v*2/1000) for k, v in total('samples').items()}, 'spent': [e['spent'] for e in ends]}
    totals['tiles never opened'] = len({f'{i}_{k}' for i, k in area}-{k for e in ends for k in e['opened']}-{k for e in ends for k, _ in e['broken']})
    out = [*unreadable(ends), *walked(sort['stop'], below), *stepped(sort['door']), *cleared(sort['clear']), *trapped(sort['reach'])]
    # A joint counts in the tile where it lies, also when the step is a few metres on in the next.
    return [f for f in out if (int(f['x']//T), int(f['z']//T)) in area]+[*joined(sort['joint'])], totals
