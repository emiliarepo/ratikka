"""Keep poles, parked cars, crowns and bushes out of the space of passing trains and trams.

The compiler keeps a trunk three metres from a tram track, but a crown is often wider than that, and only this pass
knows the finished lines of the Metro and the trains. A plant that reaches into a passing vehicle moves back on soft
ground, or else gets the higher and slimmer crown of a pruned street tree, or gets a little smaller. It goes only when
a vehicle would drive through it all the same. Also clear generated plants from landmark steps in tiles kept from an earlier bake.

    python scripts/track_trees.py STAGE [--count]
"""
from base64 import b64decode
from collections import Counter
from concurrent.futures import ProcessPoolExecutor
import hashlib
import json
from multiprocessing import get_context
import os
from pathlib import Path
import sys

import numpy as np
from scipy.spatial import cKDTree
import shapely as sh

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
os.environ.setdefault('RATIKKA_LINES', '12,13,11,2,3,5,7,9,1,1T,5T,4,10,6,8,15')

from compiler import far_view, landmark_steps  # noqa: E402
from compiler.layout import FLOWERS, GRASS, GROUND, SHRUB, SOIL, WOOD  # noqa: E402
from scripts.city_release_v3 import marker  # noqa: E402
from scripts.compact_tiles import unpack_heights  # noqa: E402
from scripts.retaining_walls import packed, read, write  # noqa: E402

T = 192
# Half the width of a vehicle with room for its swing in a curve, and its lowest and highest point above the rail.
SPACE = dict(tram=(1.7, .3, 3.9), metro=(1.75, .3, 3.8), train=(1.75, .3, 4.4))
# The body of a tram and half of its swing come this much closer to a crown before the tree has to go.
TIGHT = .3
WIDEST = max(half for half, _, _ in SPACE.values())
MOVE = 2.       # A plant moves at most this far
STEP = .25
SMALLEST = .67  # Of its height for a surveyed tree. A dwarf in an avenue looks wrong
YOUNG = .45     # and for one that the compiler planted
SOFT = (GROUND, GRASS, WOOD, SHRUB, FLOWERS, SOIL)
STREET = 'street '    # Before the name of a kind: the same tree, pruned for the traffic below
UNDERGROWTH = ('bush', 'grass', 'flower')
# How far each kind reaches from its trunk in each twentieth of its height, for a plant one metre high and wide.
# tests/flora-variety.test.mts compares it with the drawn plants.
# Below the crown stands a trunk.
TRUNK = .03
CROWNS = {kind: np.maximum(row, TRUNK) for kind, row in json.loads((ROOT/'compiler/crowns.json').read_text()).items()}
# Bound drawn() over every seed for a 30 m tree, including the independent
# depth stretch. The shorter undergrowth (at most 2 m) fits well inside it.
FAR = WIDEST + 30 * 1.17 * 1.14 * 1.32 * max(row.max() for kind, row in CROWNS.items() if kind not in UNDERGROWTH)
WORD = 2**32


def drawn(kind, height, seed):
    """Width and height of a plant, as src/town/flora draws it."""
    state, chance = seed*2654435761 % WORD, []
    for _ in range(2):
        state = (state*1664525+1013904223) % WORD
        chance.append(state/WORD)
    mix = ((seed % WORD) ^ 0x9e3779b9)*2654435761 % WORD
    age, form, depth = ((mix >> n & 255)/255 for n in (0, 8, 16))
    if kind == 'bush':
        # The renderer thins gaps between thickets. Reserve full size at every root.
        wide, tall, deep = .88+.39*form, .68+.58*age, .87+.38*depth
    elif kind in UNDERGROWTH:
        wide, tall, deep = .9+.2*form, .92+.16*age, .9+.2*depth
    else:
        wide, tall, deep = .78+.4*age+.14*form, .9+.18*age, .78+.4*age+.14*depth
    base = height*(.84+chance[0]*.33)
    return max(base*wide, base*(.86+chance[1]*.28)*deep), height*tall


class Tracks:
    """Points a metre apart on every line with passing vehicles."""
    def __init__(self, lines):
        """Rows of (name, kind of vehicle, points as x, y, z)."""
        self.names = [name for name, _, _ in lines]
        self.points = np.concatenate([np.asarray(p, float) for _, _, p in lines])
        self.owner = np.repeat(np.arange(len(lines)), [len(p) for _, _, p in lines])
        self.space = np.array([SPACE[kind] for _, kind, _ in lines])[self.owner]
        self.tree = cKDTree(self.points[:, ::2])

    @classmethod
    def of(cls, city):
        paths, lines = read(city/'paths.rc'), []
        for key, route in paths['routes'].items():
            # Some rows only name the route whose points they share.
            if 'points' in route:
                lines.append((key, 'train' if route.get('vehicle') else 'tram', np.array(route['points'], float)[:, :3]))
        for key, turn in paths['turns'].items():
            if turn.get('via'):
                lines.append((key, 'tram', np.array(turn['via'], float)[:, :3]))
        # The supplements hold the newer ends of the Metro. Their points start with the distance.
        metro = [('metro', read(city/'trunk/metro.rc')['directions'])]
        metro += [(name, json.loads((city/f'{name}.json').read_bytes())) for name in ('mellunmaki', 'vuosaari', 'matinkyla', 'kivenlahti')]
        for name, rows in metro:
            rows = rows if isinstance(rows, list) else rows.get('directions') or rows['tracks']
            lines += [(name, 'metro', np.array(row['points'], float)[:, 1:4]) for row in rows]
        return cls(lines)

    def tiles(self):
        around = self.points[:, None, ::2]+np.array([(a, b) for a in (-FAR, FAR) for b in (-FAR, FAR)])
        return {(int(i), int(k)) for i, k in np.unique((around//T).reshape(-1, 2), axis=0)}

    def obstructed(self, prop):
        """Lines whose vehicles would touch a pole or a parked car at this level."""
        from compiler.kerbside import footprint
        kind, x, y, z, yaw, scale, *_ = prop
        pole = kind == 'light'
        top = y+(8 if pole else 1.7)*scale
        near = self.tree.query_ball_point((x, z), WIDEST+(.25 if pole else 2.6))
        if not near:
            return set()
        body = sh.Point(x, z) if pole else footprint((x, z), yaw)
        return {self.names[self.owner[j]] for j in near
                if self.points[j, 1]+self.space[j, 2] > y and self.points[j, 1]+self.space[j, 1] < top
                and body.dwithin(sh.Point(self.points[j, ::2]), self.space[j, 0]+.2)}

    def reach(self, plant, at=None, height=None, kind=None):
        """How far a plant at `at` (x, y, z) reaches into a passing vehicle, by point of a track."""
        x, y, z = plant[:3] if at is None else at
        kind = kind or plant[4]
        width, tall = drawn(kind, height or plant[3], plant[5])
        near = np.array(self.tree.query_ball_point((x, z), CROWNS[kind].max()*width+WIDEST), dtype=int)
        rail = self.points[near]
        half, low, high = self.space[near].T
        foot = y+np.arange(20)*tall/20
        beside = ((foot[:, None] < rail[:, 1]+high) & (foot[:, None]+tall/20 > rail[:, 1]+low))
        crown = np.where(beside, (CROWNS[kind]*width)[:, None], -FAR).max(axis=0)
        return near, crown+half-np.hypot(rail[:, 0]-x, rail[:, 2]-z)

    def clear(self, plant, at=None, height=None, kind=None, spare=0.):
        return self.reach(plant, at, height, kind)[1].max(initial=-FAR) <= spare


# Rings of places around a trunk, the nearest first.
AROUND = [(float(r*np.cos(a)), float(r*np.sin(a))) for r in np.arange(STEP, MOVE+STEP/2, STEP) for a in np.arange(16)*np.pi/8]


class Ground:
    """Where a plant of a tile may stand."""
    def __init__(self, tile):
        self.x, self.z = tile['i']*T, tile['k']*T
        self.factor = tile['factor']
        side = T*self.factor+2
        self.kinds = np.frombuffer(b64decode(tile['ground']), 'u1').reshape(side, side)
        self.h = unpack_heights(tile['hPlanes'])*.01
        self.houses = sh.STRtree([sh.Polygon(part[0]) for b in tile['buildings'] for part in b['rings'] if part and len(part[0]) > 2])
        self.props = np.array([(p[1], p[3]) for p in tile['props']]).reshape(-1, 2)

    def soft(self, x, z):
        """Whether the ground around a trunk is soil or green. A planted strip can be narrow."""
        for a, b in ((0, 0), (.3, 0), (-.3, 0), (0, .3), (0, -.3)):
            row, column = (int(v*self.factor)+1 for v in (z+b-self.z, x+a-self.x))
            if not (0 <= row < len(self.kinds) and 0 <= column < len(self.kinds)) or self.kinds[row, column] not in SOFT:
                return False
        return True

    def height(self, x, z):
        u, w = x-self.x, z-self.z
        i, k = min(int(u), T-1), min(int(w), T-1)
        p, q, h = u-i, w-k, self.h[k:k+2, i:i+2]
        if p+q <= 1:
            return h[0, 0]+p*(h[0, 1]-h[0, 0])+q*(h[1, 0]-h[0, 0])
        return h[1, 1]+(1-p)*(h[1, 0]-h[1, 1])+(1-q)*(h[0, 1]-h[1, 1])

    def takes(self, x, z, trunks):
        # A tile only holds plants on its own ground.
        return (0 < x-self.x < T and 0 < z-self.z < T and self.soft(x, z)
                and not len(self.houses.query(sh.Point(x, z), predicate='dwithin', distance=1.3))
                and np.hypot(*(self.props-(x, z)).T).min(initial=9) > .8
                and np.hypot(*(trunks-(x, z)).T).min(initial=9) > 2)


def place(plant, tracks, ground, trunks):
    """What happens to a plant that reaches in, and the plant with room for the vehicles, or None.

    A plant in paving never moves. The first way that leaves enough room wins, so the smallest loss comes first."""
    x, y, z = here = plant[:3]
    spots = []
    if ground.soft(x, z):
        for a, b in AROUND:
            u, w = round(x+a, 2), round(z+b, 2)
            if ground.takes(u, w, trunks):
                # A plant that floats or sinks a little keeps doing so.
                v = round(float(y+ground.height(u, w)-ground.height(x, z)), 2)
                if abs(v-y) < 1:
                    spots.append((u, v, w))
    height, kind = plant[3:5]
    pruned = [STREET+kind] if STREET+kind in CROWNS else []
    shares = np.arange(.95, (SMALLEST if len(plant) > 6 else YOUNG)-.001, -.04)
    lower = [round(height*float(share), 2) for share in shares]
    ways = (('moved', [kind], [height], spots), ('pruned', pruned, [height], [here]), ('pruned and moved', pruned, [height], spots),
            ('smaller', [kind], lower, [here]), ('pruned and smaller', pruned, lower, [here]),
            ('smaller and moved', [kind], lower, spots), ('pruned, smaller and moved', pruned, lower, spots))
    for spare in (0., TIGHT):
        if spare and tracks.clear(plant, spare=spare):
            return 'stays', plant
        for what, kinds, heights, places in ways:
            for k in kinds:
                for h in heights:
                    for at in places:
                        if tracks.clear(plant, at, h, k, spare):
                            return what, [*at, h, k, *plant[5:]]
    return 'left out', None


def fit(tile, tracks):
    """Make room in a tile. Returns rows of (what happened, lines, plant before, plant after)."""
    ground, rows, out = None, [], []
    plants = tile['plants']
    flights = landmark_steps.BY_TILE.get((tile['i'], tile['k']))
    near = tracks.tree.query([(p[0], p[2]) for p in plants])[0] if plants else []
    for n, (plant, distance) in enumerate(zip(plants, near)):
        if distance < FAR:
            points, deep = tracks.reach(plant)
            if deep.max(initial=-FAR) > 0:
                ground = ground or Ground(tile)
                trunks = np.array([(p[0], p[2]) for m, p in enumerate([*out, *plants[n+1:]]) if p[4] not in UNDERGROWTH]
                                  if plant[4] not in UNDERGROWTH else []).reshape(-1, 2)
                what, after = place(plant, tracks, ground, trunks)
                if after is not plant:
                    rows.append((what, sorted({tracks.names[k] for k in tracks.owner[points[deep > 0]]}), plant, after))
                    plant = after
        if plant is not None:
            if flights and landmark_steps.on_steps(plant, flights):
                rows.append(('steps', [], plant, None))
            else:
                out.append(plant)
    tile['plants'] = out
    # The lamp register predates the final commuter and Metro lines. A pole on a
    # bridge above the train or below a high viaduct can stay.
    kept = []
    for prop in tile['props']:
        if prop[0] in ('light', 'parked_car'):
            hit = tracks.obstructed(prop)
            if hit:
                rows.append((prop[0]+' removed', sorted(hit), prop, None))
                continue
        kept.append(prop)
    tile['props'] = kept
    return rows


TRACKS = None


def convert(job):
    city, name = job
    tile = read(city/f'tiles/{name}.rc')
    rows = fit(tile, TRACKS)
    if not rows:
        return name, rows, None, None
    from compiler.bake import distant_trees
    return name, rows, packed(tile), distant_trees(tile['i'], tile['k'], tile['plants'])


def rooms(stage, jobs=2):
    """Yield (tile, rows, packed tile, distant trees) for every tile that changes."""
    global TRACKS
    city = Path(stage)/'city'
    TRACKS = Tracks.of(city)
    names = [f'{i}_{k}' for i, k in sorted(TRACKS.tiles() | landmark_steps.BY_TILE.keys()) if (city/f'tiles/{i}_{k}.rc').exists()]
    # The workers fork, so they share the tracks.
    with ProcessPoolExecutor(jobs, mp_context=get_context('fork')) as pool:
        yield from (row for row in pool.map(convert, [(city, n) for n in names], chunksize=16) if row[1])


def apply(stage, jobs=2):
    """Write the plants that change into a stage. Returns how many moved, got smaller and went."""
    stage = Path(stage)
    release, counts = json.loads((stage/'release.json').read_bytes()), Counter()
    horizon = far_view.whole(stage/'city')

    def put(name, data):
        write(stage/f'city/{name}', data)
        release['files'][name] = hashlib.sha256(data).hexdigest()
    for name, rows, data, far in rooms(stage, jobs):
        counts.update(what for what, *_ in rows)
        put(f'tiles/{name}.rc', data)
        horizon['crowns'].pop(name, None)
        if far:
            horizon['crowns'][name] = far
    if counts:
        far_view.save(stage/'city', horizon, release['files'])
    write(stage/'release.json', marker(release['files']))
    return counts


def main():
    stage = Path(sys.argv[1])
    if '--count' not in sys.argv:
        print(dict(apply(stage)))
        return
    lines, total = {}, Counter()
    for _, rows, _, _ in rooms(stage):
        for what, names, *_ in rows:
            total[what] += 1
            for name in {n.split('-')[0] for n in names}:
                lines.setdefault(name, Counter())[what] += 1
    for name, counts in sorted(lines.items(), key=lambda row: -row[1].total()):
        print(name, counts.total(), dict(counts))
    print('all', total.total(), dict(total))


if __name__ == '__main__':
    main()
