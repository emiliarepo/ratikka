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
from qa.street_scan.compare import blocked, compared, listed, moved, rails
from qa.world.ways import T, load, mapped

HERE = Path(__file__).resolve().parent
DAWN = HERE.parents[1]/'.local/dawn/node_modules/webgpu/index.js'

# Fewer pixels than this are an edge or a sliver that nobody notices.
FEW = {'inside of a house': 24, 'gap under a house': 8, 'spike of ground': 12, 'nothing below': 20,
       'ground across': 12, 'house across': 12, 'wall across': 10, 'thing across': 4, 'step in the way': 0, 'low headroom': 0}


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
    """Rows of the scan, its cost, and x, z, height, number of the way, step, and where the step is, for every place."""
    with tempfile.TemporaryDirectory() as folder:
        file, stands = Path(folder)/'job.json', Path(folder)/'stands.bin'
        file.write_text(json.dumps(dict(job, stands=None if 'eyes' in job else str(stands))))
        run = subprocess.run(['nice', '-n', '15', 'node', '--max-old-space-size=700', '--single-threaded-gc', str(HERE/'scan.mjs'), str(city), str(file), str(library) if library else '', *map(str, pause)],
                             stdout=subprocess.PIPE, text=True, check=True)
        places = np.fromfile(stands, '<f4').reshape(-1, 7) if stands.exists() else None
    rows = [json.loads(line) for line in run.stdout.splitlines()]
    assert rows and rows[-1]['t'] == 'done', 'scan.mjs stopped early'
    return rows[:-1], rows[-1], places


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


def robbed(rows):
    """Houses with walls that the game does not draw, because a cut names the wrong triangle. The size is in square metres."""
    out = [dict(kind='wall not drawn', x=r['at'][0], y=r['at'][1], z=r['at'][2], size=r['area'], pixels=0, distance=12., eye=r['eye'], what=r['house'], views=r['triangles'])
           for r in rows if r['t'] == 'house']
    return sorted(out, key=lambda f: -f['size'])


class Source:
    """What the map source says about a place. It decides what is a fault. The older city does not."""
    def __init__(self, rows):
        rows = [(i, t, p) for i, t, p in rows if t.get('railway') not in ('platform', 'abandoned', 'razed', 'disused', 'proposed') and ('highway' in t or 'railway' in t)]
        self.rows, self.tree = rows, sh.STRtree([sh.LineString(p) for *_, p in rows])

    def near(self, x, z, reach):
        return [self.rows[n][:2] for n in self.tree.query(sh.Point(x, z), 'dwithin', reach)]

    @staticmethod
    def below(tags):
        return tags.get('tunnel', 'no') != 'no' or tags.get('covered', 'no') != 'no' or tags.get('layer', '0').startswith('-')

    def buried(self, rows, reach=4.):
        """Earth on a track that the source has in the open. A track without a mapped one beside it is left out."""
        out = []
        for r in sorted((r for r in rows if r['t'] == 'track'), key=lambda r: -r['size']):
            x, y, z = r['at']
            tracks = [t for _, t in self.near(x, z, reach) if 'railway' in t]
            if tracks and not any(map(self.below, tracks)) and all(np.hypot(f['x']-x, f['z']-z) > 20 for f in out):
                out.append(dict(kind='earth on a track', x=x, y=y, z=z, size=r['size'], pixels=0, distance=8., eye=r['eye'], what=r['track'], views=1))
        return out

    def note(self, way, x, z, reach=8.):
        others = [t for i, t in self.near(x, z, reach) if i != way]
        out = ['below a mapped bridge'] if any(t.get('bridge', 'no') != 'no' for t in others) else []
        return ', '.join(out+['over a mapped tunnel'] if any(map(self.below, others)) else out) or 'neither below a mapped bridge nor over a tunnel'


def gathered(rows, doors=None, reach=6.):
    """One finding for each place, with the clearest view of it first."""
    kinds = defaultdict(list)
    for r in rows:
        if r['t'] != 'hit':
            continue
        if r['pixels'] < FEW[r['fault']] or r['fault'] in ('spike of ground', 'thing across') and not drawn(r.get('material')):
            continue
        if doors and r['fault'] == 'house across' and doors.at(r['way'], r['at'][0], r['at'][2]):
            continue
        kinds[r['fault']].append(r)
    out = []
    for fault, found in kinds.items():
        found.sort(key=lambda r: (-r['pixels'], -r['size']))
        grid = {}
        # A low span can grow along the same path. Keep each metre for comparison.
        samples = set()
        for r in found:
            x, _, z = r['at']
            i, k = int(x//reach), int(z//reach)
            near = [f for a in (-1, 0, 1) for b in (-1, 0, 1) for f in grid.get((i+a, k+b), ()) if np.hypot(f['x']-x, f['z']-z) < reach]
            if fault == 'low headroom':
                sample = r['way'], x, z
                if sample in samples:
                    continue
                samples.add(sample)
            elif near:
                near[0]['views'] += 1
                continue
            f = dict(kind=fault, x=x, y=r['at'][1], z=z, size=r['size'], pixels=r['pixels'], distance=r['distance'], eye=r['eye'], what=r['way'], views=1)
            grid.setdefault((i, k), []).append(f)
            out.append(f)
    return sorted(out, key=lambda f: (-f['pixels'], -f['size']))


def scanned(args, source):
    """The report of a city, and what a comparison needs of it."""
    if not args.library.exists():
        sys.exit('Dawn for Node is missing: npm install --prefix .local/dawn webgpu@0.6.2')
    cells = {tuple(map(int, k.split('_'))) for k in json.loads((args.city/'city.json').read_bytes())['cells']}
    if args.cells:
        cells &= {tuple(map(int, c.split('_'))) for c in args.cells}
    ways = load(args.map)
    walks, around = lines(ways, cells), rails(args.city)
    rows, cost, places = look(args.city.resolve(), dict(ways=walks, step=args.step), args.library.resolve(), args.pause)
    if args.raw:
        args.raw.write_text(json.dumps(rows))
    found = robbed(rows)+source.buried(rows)+gathered(rows, Doors(ways))
    kinds = {w[0]: w[1] for w in ways}
    here = dict(ways=[w[0] for w in walks], kinds=[kinds[w[0]] for w in walks], places=places, **around)
    report = dict(cost=cost, cells=sorted(cells), findings=found)
    if args.json:
        args.json.write_text(json.dumps(report)+'\n')
        np.savez_compressed(args.json.with_suffix('.npz'), **here)
    return report, here


def main():
    ap = argparse.ArgumentParser(prog='qa.street_scan', description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('city', type=Path, help='a city, or an earlier report of one')
    ap.add_argument('--cells', nargs='+', help='only these tiles, as -2_-2')
    ap.add_argument('--map', type=Path, default=OSM, help='mapped ways, features.jsonl of the source cache')
    ap.add_argument('--step', type=float, default=10., help='metres between two places to look from')
    ap.add_argument('--library', type=Path, default=DAWN, help='index.js of the webgpu package')
    ap.add_argument('--pause', type=Path, nargs='+', default=[], help='wait while one of these files exists')
    ap.add_argument('--json', type=Path)
    ap.add_argument('--raw', type=Path, help='keep every view that shows something')
    ap.add_argument('--against', type=Path, nargs='+', help='report of an older city, to list only what is new, then those of cities in between')
    ap.add_argument('--strict', action='store_true', help='end with 1 when --against finds something new that is more than a changed height')
    ap.add_argument('--top', type=int, default=5)
    argv = [' '+a if a[:1] == '-' and a[1:2].isdigit() else a for a in sys.argv[1:]]
    args = ap.parse_args(argv)
    if args.against and (missing := [p for p in args.against if not p.with_suffix('.npz').exists()]):
        sys.exit(f'The .npz file is missing beside {missing[0]}')
    source = Source(mapped(args.map))
    if args.city.suffix == '.json':
        report, here = json.loads(args.city.read_bytes()), np.load(args.city.with_suffix('.npz'))
    else:
        report, here = scanned(args, source)
    print(json.dumps(report['cost']))
    found = report['findings']
    if args.against:
        old = [np.load(p.with_suffix('.npz')) for p in args.against]
        shut, opened = blocked([*old, here])
        print(f'\nWays that were free and have a step of over 1 m now: {len(shut)}\n'+listed(shut))
        if old[1:]:
            print(f'\nThe same in a city in between, and free again now: {len(opened)}\n'+listed(opened))
        table, found = compared(report, json.loads(args.against[0].read_bytes()), moved(here, old[0], source))
        found = [*shut, *found]
        if args.json:
            args.json.with_suffix('.new.json').write_text(json.dumps(dict(findings=found))+'\n')
        print(f'\n{table}\n\nNew:')
    for kind, count in Counter(f['kind'] for f in found).most_common():
        print(f'\n{kind}: {count}')
        for f in [f for f in found if f['kind'] == kind][:args.top]:
            print(f"  {str(f['pixels'])+' pixels, ' if f['pixels'] else ''}size {f['size']}, at {f['x']}, {f['y']}, {f['z']} from {f['distance']} m, seen {f['views']} times, {f['what']}{'. '+f['note'] if 'note' in f else ''}")
    return int(args.strict and bool(args.against) and any(f['kind'] not in ('way raised', 'way lowered') for f in found))


if __name__ == '__main__':
    sys.exit(main())
