"""Lift the road and path bridges that hang too low over the trains.

The first bake reads bridge levels from the banks, before it knows the final
railway heights. Run this when the tracks are final:

    python -m compiler.over_tracks PBF CITY RAIL

A lifted slab falls back to its old level at an even grade along the bridge and
the bridges joined to it. Where an end stays above its bank, more slabs follow
the mapped path until they reach the ground.
"""
import argparse
from collections import defaultdict
import gzip
import json
from pathlib import Path

import numpy as np
import osmium
import shapely as sh

from .crossings import grade
from .geo import T, pack
from .layout import ROAD
from .regional_rail import PROJECT, ground, xz
from .road_decks import PATHS, ROADS, slices, triangles

ROOM = 5.  # From the railhead to the underside. The contact wire hangs in it
SIDE = 1.6  # Half a train
THIN = .7  # Slab over the trains. A thicker one would need a longer climb
LOST = 2.  # A slab lower than this over the rails was read from the wrong ground
FALL = {True: .06, False: .1}  # Streets and paths
LIP = .3  # Ground this close below a slab's end is its bank
STEEP = {True: .15, False: .17}  # The last slab before a bank
SEAM = .5  # Slabs that touch at the same level carry on into each other
CHUNK = 12.
STEP = .05


def tracks(paths, scenic=False):
    """Every metre of the tracks that trains run on, or of all tracks."""
    out = []
    for line in paths['rata']['lines']:
        if line.get('scenic') and not scenic:
            continue
        p = np.asarray(line['points'], float)[:, :3]
        s = np.r_[0, np.cumsum(np.hypot(*np.diff(p[:, ::2], axis=0).T))]
        t = np.linspace(0, s[-1], max(2, int(s[-1])+1))
        out.append(np.column_stack([np.interp(t, s, p[:, i]) for i in range(3)]))
    return np.vstack(out or [np.empty((0, 3))])


def base(deck):
    return deck['way'].split('/')[0]


def under(deck, shape, rails):
    """Track points below or inside a slab."""
    near = shape.buffer(SIDE)
    x0, z0, x1, z1 = near.bounds
    p = rails[(rails[:, 0] > x0) & (rails[:, 0] < x1) & (rails[:, 2] > z0) & (rails[:, 2] < z1)]
    p = p[sh.contains_xy(near, p[:, 0], p[:, 2])]
    # A bridge below the tracks is none of ours.
    return p[grade(np.asarray(deck['axis']), p[:, ::2]) > p[:, 1]]


def joined(decks, shapes):
    """Sets of slabs that touch at one level."""
    tree, parent = sh.STRtree(shapes), list(range(len(decks)))

    def root(n):
        while parent[n] != n:
            parent[n] = n = parent[parent[n]]
        return n
    for a, b in zip(*tree.query(shapes, predicate='dwithin', distance=.3)):
        if a < b:
            p = np.array([shapes[a].intersection(shapes[b].buffer(.4)).representative_point().coords[0]])
            if abs(float(grade(decks[a]['axis'], p)[0]-grade(decks[b]['axis'], p)[0])) < SEAM:
                parent[root(a)] = root(b)
    out = defaultdict(list)
    for n in range(len(decks)):
        out[root(n)].append(n)
    return list(out.values())


def tips(deck):
    x, z, u, v, length = deck['axis'][:5]
    return np.array([[x, z], [x+u*length, z+v*length]])


def ahead(deck, end):
    """A point just past one end."""
    return sh.Point(tips(deck)[end]+np.array(deck['axis'][2:4])*(1.5 if end else -1.5))


def raise_to(deck, ends):
    """Move a slab's two ends. Everything on it follows."""
    old = np.asarray(deck['axis'], float)
    new = old.copy()
    new[5:7] = ends

    def up(p):
        p = np.asarray(p, float).reshape(-1, 2)
        return grade(new, p)-grade(old, p)
    for face in deck['faces']:
        q = np.asarray(face[2], float).reshape(-1, 3)
        q[:, 1] += up(q[:, ::2])
        face[2] = q.round(3).reshape(-1).tolist()
    for rim in (deck['rim'], *deck.get('flanks', ())):
        for p in rim:
            p[1] = round(p[1]+float(up(p[:3:2])[0]), 3)
    for p in deck['supports']:
        p[1] = round(p[1]+float(up(p[:3:2])[0]), 3)
    deck['axis'] = [*deck['axis'][:5], *(round(float(y), 3) for y in ends), *deck['axis'][7:]]


def drop_lost(rows, rails):
    """Leave out slabs that a train would hit whatever they are, and close the railings beside them."""
    lost = []
    # A slab in one piece has no slash in its name, and its other half is w1/0+1.
    whole = {deck['way'] for deck in rows if '/' not in deck['way']}
    for deck in rows:
        if deck.get('source') == 'road' and (deck['way'] in whole or '+' in deck['way'] and base(deck) in whole):
            shape = sh.Polygon(deck['outline']).buffer(0)
            p = under(deck, shape, rails)
            if len(p) and (grade(np.asarray(deck['axis']), p[:, ::2])-p[:, 1]-deck['depth']).min() < LOST:
                lost.append((deck, shape))
    for gone, shape in lost:
        rows.remove(gone)
        for deck in rows:
            rim = deck.get('rim') or []
            if deck.get('source') != 'road' or sh.Polygon(deck['outline']).distance(shape) > .5:
                continue
            others = [sh.Polygon(d['outline']) for d in rows if d is not deck and
                      sh.Polygon(d['outline']).distance(shape) < 5]
            u = np.array(deck['axis'][2:4])
            for a, b in zip(rim, rim[1:]):
                d = np.array([b[0]-a[0], b[2]-a[2]])
                side = sh.LineString([a[:3:2], b[:3:2]])
                if abs(d@u) > .8*np.linalg.norm(d) and side.distance(shape) < .5 and \
                        all(side.distance(g) > .3 for g in others):
                    a[3] = 1
    return [d['way'] for d, _ in lost]


def raise_stair(stair, top):
    """Raise the last tread to the landing, keeping the foot fixed and each tread horizontal."""
    low, high = stair['axis'][5:7]
    stair['axis'][6] = round(float(top), 3)

    def level(y):
        return round(float(low+(y-low)*(top-low)/(high-low)), 3)
    for _, _, face in stair['faces']:
        face[1::3] = [level(y) for y in face[1::3]]
    for p in stair['rim']:
        p[1] = level(p[1])


def lift(rows, rails, height):
    """Raise the slabs over the trains. Returns the raised ways and the ends left above their banks."""
    decks = [d for d in rows if d.get('source') == 'road' and not d.get('meshLevels')]
    shapes = [sh.Polygon(d['outline']).buffer(0) for d in decks]
    stairs = [d for d in rows if d.get('source') == 'stair' and d['axis'][6] > d['axis'][5]]
    tops = sh.STRtree([sh.Point(tips(d)[1]) for d in stairs])
    changed, high = set(), []
    for group in joined(decks, shapes):
        road = any(ROAD in decks[n]['kinds'] for n in group)
        fall = FALL[road]
        needs, low_slabs, ways = [], set(), set()
        for n in group:
            p = under(decks[n], shapes[n], rails)
            if len(p):
                low = grade(np.asarray(decks[n]['axis']), p[:, ::2])-p[:, 1]-min(decks[n]['depth'], THIN)
                if low.min() < ROOM:
                    low_slabs.add(n)
                    needs.append((shapes[n], p[:, 1].max()+ROOM+min(decks[n]['depth'], THIN)))
                if (low+min(decks[n]['depth'], THIN)-decks[n]['depth']).min() < ROOM:
                    ways.add(base(decks[n]))
        for n in group:
            if base(decks[n]) in ways:
                decks[n]['depth'] = min(decks[n]['depth'], THIN)
        for n in group if needs else ():
            old = np.array(decks[n]['axis'][5:7])
            wanted = [max(top-fall*slab.distance(sh.Point(q)) for slab, top in needs) for q in tips(decks[n])]
            new = np.maximum(old, wanted)
            on = height(tips(decks[n])) > old-LIP
            loose = [end for end in (0, 1) if not any(m != n and shapes[m].distance(ahead(decks[n], end)) < .3 for m in group)]
            loose = sorted({*loose, *np.nonzero(on)[0].tolist()})
            # A landing at the head of a stair has no bank to meet. Keep it level over the rails.
            landings = defaultdict(list)
            if n in low_slabs and ROAD not in decks[n]['kinds']:
                ends = tips(decks[n])
                for m in tops.query(shapes[n], predicate='dwithin', distance=.2):
                    stair = stairs[m]
                    distance = np.linalg.norm(ends-tips(stair)[1], axis=1)
                    end = int(distance.argmin())
                    if end in loose and distance[end] < 2 and abs(old[end]-stair['axis'][6]) < SEAM:
                        landings[end].append(stair)
            for end in loose:
                if end in landings:
                    new[end] = max(new)
                    continue
                # A little steeper, and the end stays on its bank.
                if (len(loose) == 1 or n not in low_slabs) and abs(new[1-end]-old[end]) <= STEEP[road]*decks[n]['axis'][4]:
                    new[end] = old[end]
            if (new-old).max() < .01:
                continue
            raise_to(decks[n], new)
            changed.add(decks[n]['way'])
            for end, flights in landings.items():
                for stair in flights:
                    raise_stair(stair, new[end])
                    changed.add(stair['way'])
            high += [(decks[n], end, fall) for end in loose if end not in landings and new[end]-old[end] > STEP]
    return changed, high


def streets(pbf):
    """Mapped ways on the ground, by the nodes at their ends."""
    ends = defaultdict(list)

    class Survey(osmium.SimpleHandler):
        def way(self, w):
            if w.tags.get('highway', '').removesuffix('_link') in (*PATHS, *ROADS) and len(w.nodes) > 1 and \
                    w.tags.get('bridge', 'no') == 'no' and w.tags.get('tunnel', 'no') == 'no':
                p = np.asarray(xz([PROJECT.transform(n.lon, n.lat) for n in w.nodes]), float)
                for q in (p, p[::-1]):
                    ends[tuple(q[0].round())].append((f'w{w.id}', q))
    Survey().apply_file(pbf, locations=True)
    return ends


def onward(ends, start, u, reach):
    """The mapped way that carries straight on from a point."""
    line, seen = [np.asarray(start, float)], set()
    while sum(np.hypot(*(b-a)) for a, b in zip(line, line[1:])) < reach:
        at = line[-1].round()
        found = [(way, q) for dx in (-1, 0, 1) for dz in (-1, 0, 1)
                 for way, q in ends.get((at[0]+dx, at[1]+dz), ()) if way not in seen]

        def turn(row):
            d = row[1][1]-row[1][0]
            return d@u/max(np.linalg.norm(d), .01)
        best = max(found, key=turn, default=None)
        if best is None or turn(best) < .5:
            break
        seen.add(best[0])
        line += list(best[1][1:])
        u = line[-1]-line[-2]
        u = u/max(np.linalg.norm(u), .01)
    return sh.LineString(line) if len(line) > 1 else None


def ramp(deck, end, fall, ends, height):
    """Slabs from a raised bridge end down to the ground along its path."""
    x = np.asarray(deck['axis'], float)
    u = x[2:4]*(1 if end else -1)
    line, top = onward(ends, tips(deck)[end], u, 150), x[5+end]
    if line is None:
        return None
    half = sh.Polygon(deck['outline']).area/x[4]/2
    s = np.arange(0, line.length, 1.)
    q = sh.get_coordinates(sh.line_interpolate_point(line, s))
    n = np.gradient(q, axis=0)[:, ::-1]*(-1, 1)
    n /= np.maximum(np.linalg.norm(n, axis=1), .01)[:, None]
    centre = height(q)
    land = np.minimum(centre, np.minimum(height(q-n*half), height(q+n*half)))
    down = np.nonzero(top-fall*s < land-.08)[0]
    if not len(down):
        return None
    stop = max(s[down[0]], 2.)
    # The last slab reaches half a width beyond its axis, at the end
    # height. On a rising bank it is this edge that must meet the path.
    if np.interp(stop+half, s, centre) > top-fall*stop+LIP:
        gap = top-fall*(s-half)-centre
        meets = np.flatnonzero((gap[:-1] > 0) & (gap[1:] <= 0))
        if len(meets):
            i = meets[0]
            stop = max(2., s[i]+gap[i]/(gap[i]-gap[i+1])-half)
    corners = [line.project(sh.Point(p)) for p in line.coords[1:-1]]
    at = [0.]
    for v in sorted([c for c in corners if c < stop-3]):
        if v-at[-1] > 3:
            at.append(v)
    at = np.array([*at, stop])
    at = np.unique(np.concatenate([np.linspace(a, b, max(1, round((b-a)/CHUNK))+1) for a, b in zip(at, at[1:])]))
    kind = max(deck['faces'], key=lambda f: len(f[2]))
    out = []
    for i, (piece, a, b, v) in enumerate(slices(line, at, half)):
        axis = [*a.round(2), *v.round(6), round(float(np.hypot(*(b-a))), 3),
                *(round(float(top-fall*t), 3) for t in at[i:i+2]), 0.]
        ring = np.asarray(piece.exterior.coords).round(2)
        d = np.diff(ring, axis=0)
        rail = np.abs(d@v) > .8*np.linalg.norm(d, axis=1)
        rim = np.column_stack((ring[:, 0], grade(axis, ring).round(2), ring[:, 1], np.r_[rail, False]))
        gap = top-fall*at[i]-float(height(a[None])[0])
        out.append(dict(
            way=f'{base(deck)}/ramp{end}-{i}', name=deck['name'], source='road', axis=axis, ties=False, depth=.45,
            outline=ring[:-1].tolist(), rim=rim.tolist(), members=deck['members'], kinds=deck['kinds'],
            faces=[[kind[0], kind[1], triangles(piece, axis)]],
            supports=[[*np.round([a[0], axis[5], a[1], *v], 3).tolist(), True]] if gap > 1.6 else []))
    return out


def surface(city, rail):
    """Height of the ground at points, with the tiles the railway changed."""
    first, rest = ground(rail, city), ground(city)

    def height(points):
        out = []
        for x, z in np.atleast_2d(points):
            cut = (rail/'tiles'/f'{int(x//T)}_{int(z//T)}.rc').exists()
            out.append((first if cut else rest)(x, z))
        return np.array(out)
    return height


def fit(paths, height, ends):
    rails, rows = tracks(paths), paths['crossings']
    lost = drop_lost(rows, tracks(paths, scenic=True))
    changed, high = lift(rows, rails, height)
    left = []
    for deck, end, fall in high:
        more = ramp(deck, end, fall, ends, height)
        if more is None:
            left.append(deck['way'])
        else:
            rows += more
    return changed, lost, [(d['way'], e) for d, e, _ in high], left


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    for name in ('pbf', 'city', 'rail'):
        parser.add_argument(name, type=Path)
    args = parser.parse_args()
    target = args.rail/'paths.rc'
    with gzip.open(target) as src:
        paths = json.load(src)
    changed, lost, high, left = fit(paths, surface(args.city, args.rail), streets(args.pbf))
    print('Lifted over the trains:', *sorted(changed))
    print('Left out:', *lost)
    print('Ramps:', *high)
    print('Ends with a step:', *left)
    pack(target, paths)


if __name__ == '__main__':
    main()
