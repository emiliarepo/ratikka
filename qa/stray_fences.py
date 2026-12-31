"""Find the fences of a finished stage or pack that stand where nobody would put one.

    python -m qa.stray_fences STAGE FEATURES.jsonl [--out worst.json]

It reads only the packed tiles, never the plan of scripts/fences.py, so it also finds the mistakes of that plan. It walks
every fence in quarter metres and counts what stands in the way of a tram or a train, on a carriageway, across a pavement, in front
of a door, in water, and in the air or in the ground. Then it adds up the same along each tram line and along the ten
streets where most people of the game walk.
"""
import argparse
from base64 import b64decode
from collections import Counter, defaultdict
from concurrent.futures import ProcessPoolExecutor
import json
from pathlib import Path
import sys

import numpy as np
from scipy.ndimage import distance_transform_edt, map_coordinates
import shapely as sh

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from compiler.geo import T  # noqa: E402
from compiler.layout import (ASPHALT_CYCLE, ASPHALT_WALK, CAST_ROAD, CROSSING, CYCLE, PAVE, ROAD, ROADSETTS, SETT, STONE, STOP, TRAM, WATER)  # noqa: E402
from scripts.compact_tiles import heights  # noqa: E402
from scripts.retaining_walls import read  # noqa: E402

UNSEEN, PORTAL, MASONRY = 0, 11, range(7, 11)
CARRIAGE = [ASPHALT_CYCLE, CAST_ROAD, CROSSING, CYCLE, ROAD, ROADSETTS, STOP, TRAM]
WALKED = [ASPHALT_WALK, PAVE, SETT, STONE]
EVERY = .25
BESIDE = 30.    # Along a line or a street, metres to each side
WEIGHT = {'tram': 100, 'road': 20, 'pavement': 12, 'door': 15, 'water': 10, 'air': 6, 'ground': 4}


def fences(tile):
    """(kind, height, points) of the fences that a tile draws."""
    for kind, high, _, flat in tile.get('enclosures', ()):
        if kind not in (UNSEEN, PORTAL):
            yield kind, high/100, np.cumsum(np.reshape(flat, (-1, 2)), axis=0)/100+(tile['i']*T, tile['k']*T)


def sweep(points):
    """Half of what a tram fills, for each point of its line: its side, its mirrors and what it swings out in a bend."""
    a, b, c = points[:-10], points[5:-5], points[10:]
    area = np.abs((b-a)[:, 0]*(c-a)[:, 1]-(b-a)[:, 1]*(c-a)[:, 0])
    bend = 2*area/np.maximum(np.hypot(*(b-a).T)*np.hypot(*(c-b).T)*np.hypot(*(c-a).T), 1e-6)
    return 1.6+np.pad(np.minimum(bend, 1/15)*7, 5, mode='edge')


def tile_faults(job):
    path, trams, doors = job
    tile = read(path)
    rows = list(fences(tile))
    if not rows:
        return [], 0.
    f, origin = tile['factor'], np.array((tile['i']*T, tile['k']*T))
    ground = np.frombuffer(b64decode(tile['ground']), 'u1').reshape(T*f+2, T*f+2)
    level = heights(tile)/100
    # Metres to the nearest ground that is no carriageway, and to the nearest carriageway.
    deep = distance_transform_edt(np.isin(ground, CARRIAGE))/f
    kerb, at = distance_transform_edt(~np.isin(ground, CARRIAGE), return_indices=True)
    tram = sh.STRtree(sh.points(trams[:, :2])) if len(trams) else None

    def cell(p):
        q = np.clip(((p-origin)*f).astype(int), 0, T*f-1)+1
        return q[:, 1], q[:, 0]

    def high(p):
        return map_coordinates(level, np.clip(p-origin, 0, T).T[::-1], order=1)
    out, total = [], 0.
    for kind, tall, points in rows:
        for a, b in zip(points, points[1:]):
            long = float(np.hypot(*(b-a)))
            if long < .05:
                continue
            total += long
            way = (b-a)/long
            n = max(2, int(np.ceil(long/EVERY))+1)
            s = np.linspace(0, long, n)
            p = a+s[:, None]*way
            c = cell(p)
            found = {'water': ground[c] == WATER, 'road': deep[c]*f > max(.75*f, 1.2)}
            near = kerb[c]/f
            toward = np.column_stack((at[1][c]-c[1], at[0][c]-c[0])).astype(float)
            toward /= np.maximum(np.hypot(*toward.T), 1e-6)[:, None]
            found['pavement'] = np.isin(ground[c], WALKED) & (near < 1.6) & (near > 0) & (np.abs(toward@way) > .7)
            if tram is not None:
                hit, which = tram.query(sh.points(p), predicate='dwithin', distance=2.2)
                close = np.zeros(n, bool)
                close[hit[np.hypot(*(p[hit]-trams[which, :2]).T) < trams[which, 2]]] = True
                found['tram'] = close
            if len(doors):
                off = p[:, None]-doors[None, :, :2]
                out_of = (off*doors[None, :, 2:]).sum(2)
                along = np.abs(off[..., 0]*doors[None, :, 3]-off[..., 1]*doors[None, :, 2])
                found['door'] = ((out_of > .4) & (out_of < 2.2) & (along < .6)).any(1)
            # The game draws straight bays between posts about two and a half metres apart, and walls in three metres.
            bay = long/max(1, round(long/2.6))
            stops = np.arange(0, long+bay/2, bay)
            y = high(p)-np.interp(s, stops, high(a+stops[:, None]*way))
            found['air'], found['ground'] = y < (-.3 if kind in MASONRY else -.22), y > .4*min(tall, 1.5)
            for why, mask in found.items():
                if mask.any():
                    spot = p[np.flatnonzero(mask)[mask.sum()//2]]
                    out.append((why, round(float(mask.sum()*long/(n-1)), 2), kind, *(round(float(v), 1) for v in spot), *(round(float(v), 2) for v in way)))
    return out, total


def busiest(city, features, many=10):
    """The named streets where most people of the game walk, as shapes."""
    names = defaultdict(list)
    with open(features) as rows:
        for row in rows:
            if '"highway"' in row and '"name"' in row:
                name, tags, points = json.loads(row)
                if name[0] == 'w' and tags.get('highway') not in (None, 'platform', 'bus_stop') and len(points) > 1:
                    names[tags['name']].append(sh.LineString((np.asarray(points, float)-(25497000, 6673000))*(1, -1)))
    spots, people = [], []
    for loop in read(city/'walkers.rc')['loops']:
        if loop['busy'] > 0 and len(loop['points']) > 1:
            line = sh.LineString([p[:2] for p in loop['points']])
            on = sh.line_interpolate_point(line, np.arange(2.5, line.length, 5.))
            spots.append(on)
            people += [loop['busy']]*len(on)
    tree, people, score, shapes = sh.STRtree(np.concatenate(spots)), np.array(people), Counter(), {}
    for name, found in names.items():
        shapes[name] = sh.union_all(found)
        score[name] = float(people[tree.query(shapes[name], predicate='dwithin', distance=14)].sum())
    return {name: shapes[name].buffer(14) for name, _ in score.most_common(many)}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('stage', type=Path)
    parser.add_argument('features', type=Path)
    parser.add_argument('--out', type=Path)
    parser.add_argument('--jobs', type=int, default=2)
    args = parser.parse_args()
    city = args.stage/'city'
    paths = read(city/'paths.rc')
    # The other trains of a line share its points, all but the last metres into the station.
    lines = {name: (r.get('vehicle'), np.array([(p[0], p[2]) for p in r['points']])) for name, r in paths['routes'].items() if 'points' in r}
    routes = {name: p for name, (vehicle, p) in lines.items() if vehicle != 'sm5'}
    trams = np.concatenate([np.column_stack((p, sweep(p) if name in routes else np.full(len(p), 2.1))) for name, (_, p) in lines.items()])
    trams = np.unique(np.round(trams, 1), axis=0)
    doors = []
    for house in json.loads((city/'fronts.json').read_bytes()).values():
        for front in house:
            a, b = np.reshape(front['wall'], (2, 2))
            u = (b-a)/max(np.hypot(*(b-a)), 1e-6)
            # A front runs with its street on this side.
            doors += [(*(a+u*d['x']), -u[1], u[0]) for d in front.get('doors', ())]
            doors += [(*(a+u*d['x']), u[1], -u[0]) for d in front.get('doors', ())]
    doors = np.array(doors)

    def in_tile(rows, i, k):
        x, z = rows[:, 0]-i*T, rows[:, 1]-k*T
        return rows[(x > -3) & (x < T+3) & (z > -3) & (z < T+3)]
    cells = [tuple(map(int, c.split('_'))) for c in json.loads((city/'city.json').read_bytes())['cells']]
    jobs = ((city/f'tiles/{i}_{k}.rc', in_tile(trams, i, k), in_tile(doors, i, k)) for i, k in cells)
    faults, total = [], 0.
    with ProcessPoolExecutor(args.jobs) as pool:
        for found, length in pool.map(tile_faults, jobs, chunksize=32):
            faults += found
            total += length

    def told(rows):
        length, places = Counter(), Counter()
        for why, long, *_ in rows:
            length[why] += long
            places[why] += 1
        return ', '.join(f'{why} {places[why]} ({length[why]:.0f} m)' for why in WEIGHT if places[why]) or 'none'
    print(f'{total/1000:.0f} km of fences. Whole region: {told(faults)}')
    spots = sh.STRtree(sh.points([(q[3], q[4]) for q in faults])) if faults else None
    seen = {}
    shapes = {f'tram {name}': sh.LineString(p).simplify(.2).buffer(BESIDE) for name, p in routes.items()} | busiest(city, args.features)
    for name, shape in shapes.items():
        hit = spots.query(shape, predicate='contains') if spots else []
        print(f'{name}: {told([faults[n] for n in hit])}')
        for n in hit:
            seen.setdefault(int(n), name)
    worst = sorted(range(len(faults)), key=lambda n: -WEIGHT[faults[n][0]]*min(faults[n][1], 6)*(3 if n in seen else 1))
    rows = [dict(zip(('why', 'metres', 'kind', 'x', 'z', 'u', 'v'), faults[n]), along=seen.get(n)) for n in worst]
    if args.out:
        args.out.write_text('\n'.join(map(json.dumps, rows)))
    return 1 if any(q['why'] == 'tram' for q in rows) else 0


if __name__ == '__main__':
    sys.exit(main())
