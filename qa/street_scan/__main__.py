"""Look at every street of a built city on the graphics chip, without a browser, and list places that look broken.

    PYTHONPATH=. python -m qa.street_scan CITY --json .local/looks.json
    PYTHONPATH=. python -m qa.street_scan CITY --cells 20_0 19_0
    PYTHONPATH=. python -m qa.street_scan NEW --json .local/new.json --against .local/looks.json

Needs Dawn for Node, which the game itself does not use: npm install --prefix .local/dawn webgpu@0.6.2
See docs/street-scan.md for what it finds and how far to trust it.
"""
import argparse
from collections import Counter, defaultdict
import json
from pathlib import Path
import subprocess
import sys
import tempfile

import numpy as np
import shapely as sh

from qa.ground_scan import OSM, PAVED
from qa.world.report import unmatched
from qa.world.ways import T, load

HERE = Path(__file__).resolve().parent
DAWN = HERE.parents[1]/'.local/dawn/node_modules/webgpu/index.js'

# Fewer pixels than this are an edge or a sliver that nobody notices.
FEW = {'inside of a house': 24, 'gap under a house': 8, 'spike of ground': 12, 'nothing below': 20,
       'ground across': 12, 'house across': 12, 'wall across': 10, 'thing across': 4}


def lines(rows, cells):
    """Ways without small bends, in pieces that start in one of the tiles. Below the ground nobody is shown round."""
    out = []
    for ident, _, below, bridge, _, _, flat in rows:
        if below:
            continue
        p = np.reshape(flat, (-1, 2))
        if len(p) > 2:
            p = sh.get_coordinates(sh.LineString(p).simplify(.2))
        inside = [tuple(c) in cells for c in (p//T).astype(int).tolist()]
        start = None
        for n in range(len(p)):
            near = inside[n] or n+1 < len(p) and inside[n+1] or n > 0 and inside[n-1]
            if near and start is None:
                start = n
            if start is not None and (not near or n == len(p)-1):
                out.append([ident, bridge, p[start:n+bool(near)].round(2).ravel().tolist()])
                start = None
    return [w for w in out if len(w[2]) > 2]


def look(city, job, library, pause):
    with tempfile.TemporaryDirectory() as folder:
        file = Path(folder)/'job.json'
        file.write_text(json.dumps(job))
        run = subprocess.run(['nice', '-n', '15', 'node', '--max-old-space-size=700', '--single-threaded-gc', str(HERE/'scan.mjs'), str(city), str(file), str(library), *map(str, pause)],
                             stdout=subprocess.PIPE, text=True, check=True)
    rows = [json.loads(line) for line in run.stdout.splitlines()]
    assert rows and rows[-1]['t'] == 'done', 'scan.mjs stopped early'
    return rows[:-1], rows[-1]


class Doors:
    """Where a way may lead into a house: at its ends, and at a passage through one. The same distance as the world check."""
    REACH = 2.6

    def __init__(self, rows):
        ends = {}
        passages = []
        for ident, _, below, _, _, _, flat in rows:
            ends.setdefault(ident, []).extend((flat[:2], flat[-2:]))
            if below == 'passage' and len(flat) > 2:
                passages.append(sh.LineString(np.reshape(flat, (-1, 2))))
        self.ends = ends
        self.passages = sh.STRtree(passages)

    def at(self, way, x, z):
        return (any(np.hypot(a-x, b-z) < self.REACH for a, b in self.ends.get(way, ()))
                or len(self.passages.query(sh.Point(x, z), 'dwithin', self.REACH)) > 0)


def drawn(material):
    """Paving or gravel. Many forest paths of the map are not drawn, and trees may stand there."""
    return material is not None and bool(PAVED[material] or material == 9)


def compared(new, old):
    """A table of both reports, and the new findings. One that only moved a little is known."""
    both = {tuple(c) for c in new['cells']} & {tuple(c) for c in old['cells']}
    here = [[f for f in r['findings'] if (int(f['x']//T), int(f['z']//T)) in both] for r in (new, old)]
    fresh, gone = unmatched(here[0], here[1]), unmatched(here[1], here[0])
    count = [Counter(f['kind'] for f in rows) for rows in (here[1], here[0], gone, fresh)]
    lines = ['| Finding | Before | After | Gone | New |', '| --- | ---: | ---: | ---: | ---: |']
    for kind in sorted(count[0]+count[1], key=lambda k: -(count[0]+count[1])[k]):
        lines.append(' | '.join([f'| {kind}', *(str(c[kind]) for c in count)])+' |')
    return '\n'.join(lines), fresh


def gathered(rows, doors=None, reach=6.):
    """One finding for each place, with the clearest view of it first."""
    kinds = defaultdict(list)
    for r in rows:
        if r['pixels'] < FEW[r['fault']] or r['fault'] in ('spike of ground', 'thing across') and not drawn(r.get('material')):
            continue
        if doors and r['fault'] == 'house across' and doors.at(r['way'], r['at'][0], r['at'][2]):
            continue
        kinds[r['fault']].append(r)
    out = []
    for fault, found in kinds.items():
        found.sort(key=lambda r: -r['pixels'])
        grid = {}
        for r in found:
            x, _, z = r['at']
            i, k = int(x//reach), int(z//reach)
            near = [f for a in (-1, 0, 1) for b in (-1, 0, 1) for f in grid.get((i+a, k+b), ()) if np.hypot(f['x']-x, f['z']-z) < reach]
            if near:
                near[0]['views'] += 1
                continue
            f = dict(kind=fault, x=x, y=r['at'][1], z=z, size=r['size'], pixels=r['pixels'], distance=r['distance'], eye=r['eye'], what=r['way'], views=1)
            grid.setdefault((i, k), []).append(f)
            out.append(f)
    return sorted(out, key=lambda f: -f['pixels'])


def main():
    ap = argparse.ArgumentParser(prog='qa.street_scan', description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('city', type=Path)
    ap.add_argument('--cells', nargs='+', help='only these tiles, as -2_-2')
    ap.add_argument('--map', type=Path, default=OSM, help='mapped ways, features.jsonl of the source cache')
    ap.add_argument('--step', type=float, default=10., help='metres between two places to look from')
    ap.add_argument('--library', type=Path, default=DAWN, help='index.js of the webgpu package')
    ap.add_argument('--pause', type=Path, nargs='+', default=[], help='wait while one of these files exists')
    ap.add_argument('--json', type=Path)
    ap.add_argument('--raw', type=Path, help='keep every view that shows something')
    ap.add_argument('--against', type=Path, help='report of an older city, to list only what is new')
    ap.add_argument('--top', type=int, default=5)
    argv = [' '+a if a[:1] == '-' and a[1:2].isdigit() else a for a in sys.argv[1:]]
    args = ap.parse_args(argv)
    if not args.library.exists():
        sys.exit('Dawn for Node is missing: npm install --prefix .local/dawn webgpu@0.6.2')
    cells = {tuple(map(int, k.split('_'))) for k in json.loads((args.city/'city.json').read_bytes())['cells']}
    if args.cells:
        cells &= {tuple(map(int, c.split('_'))) for c in args.cells}
    ways = load(args.map)
    rows, cost = look(args.city.resolve(), dict(ways=lines(ways, cells), step=args.step), args.library.resolve(), args.pause)
    if args.raw:
        args.raw.write_text(json.dumps(rows))
    found = gathered(rows, Doors(ways))
    report = dict(cost=cost, cells=sorted(cells), findings=found)
    if args.json:
        args.json.write_text(json.dumps(report)+'\n')
    print(json.dumps(cost))
    if args.against:
        table, found = compared(report, json.loads(args.against.read_bytes()))
        print(f'\n{table}\n\nNew:')
    for kind, count in Counter(f['kind'] for f in found).most_common():
        print(f'\n{kind}: {count}')
        for f in [f for f in found if f['kind'] == kind][:args.top]:
            print(f"  {f['pixels']:5} pixels, size {f['size']}, at {f['x']}, {f['y']}, {f['z']} from {f['distance']} m, seen {f['views']} times, {f['what']}")


if __name__ == '__main__':
    main()
