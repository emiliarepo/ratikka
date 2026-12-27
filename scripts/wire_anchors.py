"""Fit tram cross-spans to a finished city. Run python scripts/wire_anchors.py SOURCE_STAGE NEW_STAGE."""
import argparse
from collections import defaultdict
from itertools import chain
import gzip
import hashlib
import json
from math import atan2, cos, sin
from pathlib import Path
import sys

import numpy as np
import shapely as sh

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from compiler import pasilansilta, short_paths
from compiler.layout import ROAD, ROADSETTS, CAST_ROAD, ASPHALT_CYCLE, CYCLE, STOP, CROSSING, PAVE, ASPHALT_WALK
from compiler.contact import Clearance, line
from compiler.crossings import grade
from compiler.geo import T, Layer, pack
from scripts.compact_tiles import heights

REACH = 35.  # One normal support spacing on the line
HEIGHT = 8.05


class Walls:
    def __init__(self, houses):
        self.tree = sh.STRtree([g.boundary for g, _, _ in houses])
        self.heights = [(a, b) for _, a, b in houses]

    def hit(self, origin, direction, height):
        ray = sh.LineString([origin, origin+direction*REACH])
        at = sh.Point(origin)
        hits = []
        for i in self.tree.query(ray, predicate='intersects'):
            bottom, top = self.heights[i]
            if bottom <= height <= top:
                hits.append(at.distance(ray.intersection(self.tree.geometries[i])))
        return min(hits, default=None)


def pose(route, s):
    """Match Route.pose, which interpolates the bearing over two samples either side."""
    p = route['points']
    t = s*(len(p)-1)/route['length']
    i = min(int(t), len(p)-2)
    def bearing(j):
        a, b = p[max(j-2, 0)], p[min(j+2, len(p)-1)]
        return atan2(b[0]-a[0], a[2]-b[2])
    a, b = bearing(i), bearing(i+1)
    angle = a+(t-i)*atan2(sin(b-a), cos(b-a))
    x, y, z = np.array(p[i])*(1-t+i)+np.array(p[i+1])*(t-i)
    return np.array([x, z]), y, np.array([cos(angle), sin(angle)])


def anchor(walls, origin, direction, height, outer, clear, used, setback=12):
    for turn in (0, .15, -.15, .3, -.3, .5, -.5, .7, -.7):
        x, z = direction
        ray = np.array([x*cos(turn)-z*sin(turn), z*cos(turn)+x*sin(turn)])
        hit = walls.hit(origin, ray, height)
        if hit is not None:
            if hit*cos(turn) > outer+.25:
                x, z = origin+ray*hit
                return [round(x, 4), round(height, 4), round(z, 4)], None
            continue
        # Allow room for the traffic lanes beside the tracks. On bridges
        # prefer a nearer site within reach of a single arm.
        distances = np.arange((outer+2.25)/cos(turn), REACH, .25 if not turn else .5)
        for d in sorted(distances, key=lambda d: abs(d-outer-setback)):
            x, z = (origin+ray*d).round(4)
            y = clear(x, z)
            if y is not None and not used.query(sh.Point(x, z), predicate='dwithin', distance=3).size:
                return [x, round(height, 4), z], [x, round(y, 4), z]
    return None, None


def deck_at(paths, origin, y, tree, decks):
    at = sh.Point(origin)
    for i in tree.query(at, predicate='intersects'):
        deck = decks[i]
        h = float(grade(deck['axis'], origin[None])[0])
        if y+2 < h < y+10:
            return h-deck.get('depth', .55), None
        if abs(h-y) < 1:
            occupied = [sh.polygons(np.asarray(tri).reshape(-1, 3, 3)[:, :, [0, 2]]) for kind, source, tri in deck['faces']
                        if source != 'infill' and kind in (ROAD, ROADSETTS, CAST_ROAD, ASPHALT_CYCLE, CYCLE, STOP, CROSSING, PAVE, ASPHALT_WALK)]
            lanes = sh.STRtree(np.concatenate(occupied) if occupied else [])
            def surface(x, z):
                if lanes.query(sh.Point(x, z), predicate='dwithin', distance=.25).size:
                    return None
                if tree.geometries[i].contains(sh.Point(x, z)):
                    return float(grade(deck['axis'], np.array([[x, z]]))[0])
            return None, surface
    if paths.get('pasila'):
        rows = np.array(paths['pasila']['rows'])
        u, v = pasilansilta.local(origin)
        if rows[0, 0] <= u <= rows[-1, 0] and abs(v) < 15 and abs(np.interp(u, rows[:, 0], rows[:, 19])-y) < 1:
            def surface(x, z):
                a, b = pasilansilta.local([x, z])
                if not rows[0, 0] <= a <= rows[-1, 0]:
                    return None
                j = min(int(a-rows[0, 0]), len(rows)-2)
                row = rows[j]+(rows[j+1]-rows[j])*(a-rows[j, 0])
                # pasilansilta.sections: two cycle tracks and two carriageways.
                for left in (2, 3, 9, 11):
                    if row[left]-.25 <= b <= row[left+1]+.25:
                        return None
                if row[1] < b < row[13]:
                    return float(np.interp(b, row[1:14], row[14:27]))
            return None, surface
    return None, None


def traffic_lanes(modes, ways=(), access=()):
    """The directed graph includes turns that the individual road fragments omit."""
    for mode, radius in [('cycle', .75), ('bus', 1.6), ('car', 1.35)]:
        lanes = [line(p) for edge in modes.get(mode, ()) for p in [edge['p'], *(q for _, q in edge['next'])]
                 if len(p) > 1]
        yield sh.STRtree(lanes), radius

    # Motor traffic now follows delta-coded roads. Reserve the full carriageway
    # at the same nominal 3.35 m per lane used by the client before paving loads.
    roads = defaultdict(list)
    for row in chain(ways, access):
        count = row[2]+row[3]
        points = np.cumsum(np.reshape(row[6:], (-1, 2)), axis=0)/10
        roads[count].append(sh.LineString(points))
    for count, lines in roads.items():
        yield sh.STRtree(lines), count*3.35/2


def fit(city, paths):
    if not paths.get('contact') and not paths.get('contactNetwork'):
        return 0
    network = paths.get('contactNetwork', {})
    routes = {k: paths['routes'][k] for k in network.get('shared', ('12-0', '12-1'))}
    rows = paths.get('contact', [])+network.get('rows', [])
    used = [sh.Point(x, z) for row in rows for x, _, z in row['bases']]
    sites, cells = [], set()
    for row in rows:
        if row['bases'] or row.get('anchors') or 'roof' in row:
            continue
        contacts = row.get('contacts') or [(k, row[f]) for k, f in [('12-0','s'), ('12-1','reverse')] if row[f] is not None]
        key, s = contacts[0]
        origin, y, normal = pose(routes[key], s)
        others = [pose(routes[k], t)[0]-origin for k, t in contacts]
        sites.append((row, key, s, origin, y, normal, others))
        i, k = np.floor(origin/T).astype(int)
        cells.update(f'{i+a}_{k+b}' for a in (-1, 0, 1) for b in (-1, 0, 1))
    if not sites:
        return 0
    houses, walks = [], []
    def load(name):
        tile = json.load(gzip.open(city/'tiles'/f'{name}.rc'))
        for h in tile['buildings']:
            for rings in h.get('rings', []):
                if rings and len(rings[0]) >= 3:
                    houses.append((sh.Polygon(rings[0], rings[1:]).buffer(0), h['base'], h['top']))
        walks.extend(line(p) for _, p in tile['paths'] if len(p)>1)
        return tile, heights(tile)
    names = sorted(cells.intersection(json.loads((city/'city.json').read_bytes())['cells']))
    region = sh.union_all(sh.buffer(sh.points([site[3] for site in sites]), REACH+15))
    index = Clearance(dict(paths, routes=routes), names, Layer([]), Layer([]), load=load, region=region)
    walls = Walls(houses)
    traffic = json.load(gzip.open(city/'traffic.rc'))
    lanes = [(sh.STRtree(walks), 1.2), *traffic_lanes(traffic['modes'], traffic['ways'], traffic['access'])]
    free, through, fixed, poles = set(), set(), set(), 0
    decks = [d for d in paths['crossings'] if d.get('axis') and d.get('outline')]
    tree = sh.STRtree([sh.Polygon(d['outline']).buffer(0) for d in decks])
    existing = sh.STRtree(used)
    added = []
    new_poles = sh.STRtree(added)
    roofs = arms = 0
    for row, key, s, origin, y, normal, others in sites:
        roof, surface = deck_at(paths, origin, y, tree, decks)
        def clear(x, z):
            p = sh.Point(x, z)
            if any(t.query(p, predicate='dwithin', distance=d).size for t, d in lanes):
                return None
            if new_poles.query(p, predicate='dwithin', distance=3).size:
                return None
            if surface:
                h = surface(x, z)
                if h is None or abs(h-y) > 1:
                    return None
                for name, layer, _, distance in index.layers:
                    if name in ('rail', 'platform', 'lane', 'crossing', 'fixture') and layer.query(p, predicate='dwithin', distance=distance).size:
                        return None
                return h
            return index.check(s, x, z, y, key)[1]
        ends, bases = [], []
        for sign in (-1, 1):
            direction = sign*normal
            hit = walls.hit(origin, direction, y+HEIGHT)
            if hit is None or hit > 24.05:
                free.add(row['id'])
            elif hit < 23.95:
                through.add(row['id'])
            if roof is not None:
                continue
            end, base = anchor(walls, origin, direction, y+HEIGHT, max(p@direction for p in others), clear, existing,
                               setback=6 if surface else 12)
            if end:
                ends.append(end)
            if base:
                bases.append(base)
        if roof is not None:
            row['roof'] = round(roof, 4)
            roofs += 1
            fixed.add(row['id'])
        else:
            if len(ends) == 2:
                row['anchors'] = ends
            elif len(bases) == 1 and all(np.linalg.norm(np.array(bases[0])[::2]-origin-p)<=9 for p in others):
                arms += 1
            else:
                centre = origin+np.mean(others, axis=0)
                h = clear(*centre) if len(others) == 2 else None
                if h is None or existing.query(sh.Point(centre), predicate='dwithin', distance=3).size:
                    print('No safe wire support at', row['id'])
                    continue
                row['median'] = True
                bases = [[round(centre[0], 4), round(h, 4), round(centre[1], 4)]]
            row['bases'] = bases
            added.extend(sh.Point(x, z) for x, _, z in bases)
            if bases:
                new_poles = sh.STRtree(added)
            poles += len(bases)
            fixed.add(row['id'])
    print(f'{len(sites)} supports, {len(free)} free, {len(through)} through walls, {len(free & through)} both. '
          f'Fixed {len(fixed)} including {len(free & fixed)} free and {len(through & fixed)} through walls. '
          f'{poles} new poles, {arms} single arms and {roofs} overhead attachments.')
    return len(fixed)


def apply(city, files):
    paths = json.load(gzip.open(city/'paths.rc'))
    if not fit(city, paths):
        return
    pack(city/'paths.rc', paths)
    files['paths.rc'] = hashlib.sha256((city/'paths.rc').read_bytes()).hexdigest()


if __name__ == '__main__':
    from scripts.area_bake import Trial
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', type=Path)
    parser.add_argument('output', type=Path)
    args = parser.parse_args()
    trial = Trial(args.source.resolve(), args.output.resolve())
    files = trial.files['files']
    apply(trial.output/'city', files)
    short_paths.save(trial.output/'city', files)
    trial.seal()
