"""Who owns each point of the ground, and which pass wrote it last.

The map decides the owner. `docs/height-order.md` holds the plan. This module measures
and changes no height: after each pass it compares the ground with what was there before,
and counts the points that the pass changed although a stronger owner holds them.

`Heights` lives through one bake and saves its records in `heights.zip` in the folder of
the city. They are for the stage and for people, and never go into a release.
"""
import hashlib
import json
import zipfile
import zlib

import numpy as np
import shapely as sh

from .burn import burn

# Weakest first. A pass may write its own rank and everything before it.
OWNERS = ('soil', 'stair', 'path', 'street', 'opening', 'platform', 'track', 'authored')
SOIL, STAIR, PATH, STREET, OPENING, PLATFORM, TRACK, AUTHORED = range(len(OWNERS))
WAYS = (STAIR, PATH, STREET)
FILE = 'heights.zip'
FINE = 200       # Steps in a metre. A smaller change is not a write
STEP = 1.        # Nobody walks or drives over more than this from one point to the next
SPOT = 32        # Metres. Points this close together are one place in a report
PATCH = 40       # Unpaved points of a street in one place that are worth a look
LISTED = 40      # Places listed for a pass
STRIP = 256      # Rows compared at a time
BED = {True: 1.9, False: 2.8}  # Half the ground of a tram track and of a railway
AROUND = 1.5     # A platform also owns this much beside it
RAILS = ('rail', 'subway', 'light_rail', 'tram', 'narrow_gauge')


def fine(h):
    return np.rint(h*FINE).astype('i2')


def places(rows, cols, size, x0, z0):
    """The worst places of many points: [x, z, points, metres], by the most metres."""
    if not len(rows):
        return []
    spot, group = np.unique(np.column_stack((rows, cols))//SPOT, axis=0, return_inverse=True)
    group = group.ravel()
    count, most = np.bincount(group), np.zeros(len(spot))
    np.maximum.at(most, group, size)
    order = np.argsort(-most, kind='stable')
    # Name the worst point itself, so that somebody can go and look.
    worst = np.lexsort((-size, group))[np.r_[0, np.cumsum(count)[:-1]]]
    return [[int(cols[worst[n]]+x0), int(rows[worst[n]]+z0), int(count[n]), round(float(most[n]), 2)]
            for n in order]


def cliffs(was, now, way, unit, end):
    """Points of a way before row `end` with a new step to the next point: rows, columns, metres."""
    found = []
    for axis in (0, 1):
        old, new = (np.abs(np.diff(h.astype('i4'), axis=axis))/unit for h in (was, now))
        a, b = (way[:-1], way[1:]) if axis == 0 else (way[:, :-1], way[:, 1:])
        r, c = np.nonzero((new > STEP) & (old <= STEP) & a & b)
        mine = r < end
        found.append((r[mine], c[mine], new[r, c][mine]))
    return [np.concatenate(q) for q in zip(*found)]


class Tally:
    """What one pass changed, added up over parts of the city."""
    def __init__(self, name, rank):
        self.name, self.rank = name, rank
        self.points, self.most = np.zeros(len(OWNERS), 'i8'), np.zeros(len(OWNERS))
        self.over, self.steps = [], []

    def add(self, was, now, owner, unit, x0, z0, edge=0):
        """Compare whole-number heights, `unit` to a metre. The last `edge` rows only close the steps."""
        end = len(was)-edge
        moved = was != now
        r, c = np.nonzero(moved[:end])
        if moved.any():
            self.steps += places(*cliffs(was, now, np.isin(owner, WAYS), unit, end), x0, z0)
        if not len(r):
            return r, c
        who, size = owner[r, c], np.abs(now[r, c].astype('i4')-was[r, c])/unit
        self.points += np.bincount(who, minlength=len(OWNERS))
        np.maximum.at(self.most, who, size)
        # An authored place outranks all, so what it takes from others is listed instead.
        hit = (who > self.rank) if self.rank < AUTHORED else (who > SOIL) & (who < AUTHORED)
        self.over += places(r[hit], c[hit], size[hit], x0, z0)
        return r, c

    def row(self):
        def worst(rows):
            return sorted(rows, key=lambda q: -q[3])[:LISTED]
        return dict(name=self.name, owner=OWNERS[self.rank],
                    points={OWNERS[n]: int(p) for n, p in enumerate(self.points) if p},
                    most={OWNERS[n]: round(float(self.most[n]), 2) for n, p in enumerate(self.points) if p},
                    refused=int(self.points[self.rank+1:].sum()), places=worst(self.over),
                    stepPlaces=len(self.steps), steps=worst(self.steps))


class Packed:
    """A grid kept compressed in strips of rows. Neighbours are alike, so little is left."""
    def __init__(self):
        self.strips, self.first = [], []

    def put(self, n, rows):
        """Replace strip n, or add it at the end."""
        steps = np.diff(rows, axis=1, prepend=rows[:, :1]*0)
        # The low bytes hold the noise. Apart from them, the high ones vanish.
        raw = steps.view('u1').reshape(len(rows), -1, rows.itemsize)
        data = rows.dtype, rows.shape, zlib.compress(np.moveaxis(raw, 2, 0).tobytes(), 1)
        if n == len(self.strips):
            self.strips.append(data)
            self.first.append(rows[0].copy())
        else:
            self.strips[n], self.first[n] = data, rows[0].copy()

    def get(self, n, edge=False):
        """Strip n, with the first row of the next one if there is one and `edge` asks for it."""
        dtype, shape, data = self.strips[n]
        raw = np.frombuffer(zlib.decompress(data), 'u1').reshape(dtype.itemsize, *shape)
        steps = np.moveaxis(raw, 0, 2).copy().view(dtype)[..., 0]
        rows = np.cumsum(steps, axis=1, dtype=dtype)
        return np.vstack((rows, self.first[n+1])) if edge and n+1 < len(self.first) else rows

    def size(self):
        return sum(len(data) for *_, data in self.strips)

    def all(self):
        return np.concatenate([self.get(n) for n in range(len(self.strips))])


class Heights:
    """The owner and the last writer of each point of `land.h`.

    The grid has 759 million points, so all is packed, and a pass opens only the strips that it changed."""
    def __init__(self, land):
        self.land, self.width = land, land.h.shape[1]
        self.owner, self.writer, self.was, self.seen = Packed(), Packed(), Packed(), []
        for n, (a, b) in enumerate(self.spans()):
            for grid in (self.owner, self.writer):
                grid.put(n, np.zeros((b-a, self.width), 'u1'))
            self.was.put(n, fine(land.h[a:b]))
            self.seen.append(self.mark(a, b))
        self.passes, self.openings, self.unpaved = [dict(name='survey', owner='soil')], [], []

    def spans(self):
        return [(a, min(a+STRIP, len(self.land.h))) for a in range(0, len(self.land.h), STRIP)]

    def mark(self, a, b):
        return zlib.crc32(np.ascontiguousarray(self.land.h[a:b]))

    def claim(self, rows):
        """Give the ground under each (shape, owner) to that owner, unless a stronger one holds it."""
        from .terrain import VERTICES
        rows = sorted((q for q in rows if not q[0].is_empty), key=lambda q: q[1])
        if not rows:
            return
        low, high = sh.bounds([g for g, _ in rows]).T[[1, 3]]-VERTICES.f
        for n, (a, b) in enumerate(self.spans()):
            near = np.flatnonzero((low < b+2) & (high > a-2))
            if len(near):
                held = burn([rows[q] for q in near], np.zeros((b-a, self.width), 'u1'),
                            VERTICES @ VERTICES.translation(0, a))
                self.owner.put(n, np.maximum(self.owner.get(n), held))

    def owners(self, rows, cols):
        """Owner of each of a few points that lie close together."""
        out, strips = np.empty(len(rows), 'u1'), rows//STRIP
        for n in np.unique(strips):
            here = strips == n
            out[here] = self.owner.get(n)[rows[here] % STRIP, cols[here]]
        return out

    def owner_at(self, row, col):
        return int(self.owner.get(row//STRIP)[row % STRIP, col])

    def wrote(self, name, rank):
        """Book every change since the last call on this pass."""
        number = len(self.passes)
        if number > 255:
            raise ValueError('Too many passes for one byte')
        tally, spans = Tally(name, rank), self.spans()
        marks = [self.mark(*q) for q in spans]
        new = [m != old for m, old in zip(marks, self.seen)]
        for n, (a, b) in enumerate(spans):
            # A change in the first row of the next strip can make a step at the seam.
            if not new[n] and not (n+1 < len(new) and new[n+1]):
                continue
            was, owner = self.was.get(n, True), self.owner.get(n, True)
            now = fine(self.land.h[a:a+len(was)])
            r, c = tally.add(was, now, owner, FINE, self.land.x0, self.land.z0+a, len(was)-(b-a))
            if len(r):
                writer = self.writer.get(n)
                writer[r, c] = number
                self.writer.put(n, writer)
                self.was.put(n, now[:b-a])
                if rank == AUTHORED:
                    owner[r, c] = AUTHORED
                    self.owner.put(n, owner[:b-a])
        self.seen = marks
        self.passes.append(tally.row())
        return self.passes[-1]

    def bare(self, ground, wild):
        """Places where a street on the map is drawn as grass, earth or another of the `wild` surfaces."""
        found = []
        for n, (a, b) in enumerate(self.spans()):
            r, c = np.nonzero((self.owner.get(n) == STREET) & np.isin(ground[a:b], wild) & ~self.land.water[a:b])
            found += [q[:3] for q in places(r, c, np.ones(len(r)), self.land.x0, self.land.z0+a) if q[2] >= PATCH]
        self.unpaved = sorted(found, key=lambda q: -q[2])
        return len(found)

    def close(self):
        """No pass writes after this. The copy of the ground can go."""
        self.was = self.seen = None

    def save(self, folder, keys):
        """Write the tiles `keys` of (i, k), each with the hash of its heights as packed."""
        from .geo import T
        from .objects import centimetres
        path, open_strips = folder/FILE, {}
        with zipfile.ZipFile(path, 'w', zipfile.ZIP_DEFLATED, compresslevel=1) as out:
            out.writestr('passes.json', json.dumps(dict(owners=OWNERS, passes=self.passes, openings=self.openings,
                                                        unpaved=self.unpaved), separators=(',', ':')))
            for i, k in sorted(keys, key=lambda q: q[::-1]):
                z, x = k*T-self.land.z0, i*T-self.land.x0
                need = range(z//STRIP, (z+T)//STRIP+1)
                open_strips = {n: open_strips.get(n) or (self.owner.get(n), self.writer.get(n)) for n in need}
                rows = np.s_[z-need[0]*STRIP:z-need[0]*STRIP+T+1]
                parts = [np.concatenate([q[part][:, x:x+T+1] for q in open_strips.values()])[rows] for part in (0, 1)]
                out.writestr(f'{i}_{k}', digest(centimetres(self.land.h[z:z+T+1, x:x+T+1])) +
                             parts[0].tobytes()+parts[1].tobytes())
        return path.stat().st_size


def digest(encoded):
    """Hash of the packed heights of a tile, the text in its field `h`."""
    return hashlib.sha256(encoded.encode()).digest()


class Saved:
    """The records of a finished bake."""
    def __init__(self, path):
        self.file = zipfile.ZipFile(path)
        self.about = json.loads(self.file.read('passes.json'))

    def tile(self, name, encoded=None):
        """Owner and last writer of each point. Without a record of these heights, all is authored."""
        from .geo import T
        side = T+1
        data = self.file.read(name) if name in self.file.NameToInfo else b''
        if not data or encoded is not None and data[:32] != digest(encoded):
            return np.full((side, side), AUTHORED, 'u1'), np.zeros((side, side), 'u1')
        return np.frombuffer(data, 'u1', offset=32).reshape(2, side, side)


def on_ground(f):
    """A way that lies on the ground, not on a deck, in a tunnel or on another floor.

    A layer alone says only that it passes above or below something. It still lies on the ground there."""
    return (all(f.get(tag) in (None, 'no') for tag in ('bridge', 'tunnel', 'indoor')) and
            f.get('covered') != 'yes' and f.get('level', '0') in ('0', '0.0'))


def mapped(city):
    """What the map says about the ground: tracks, platforms, streets, paths and stairs."""
    from .graded_streets import PATHS, ROADS
    from .layout import width
    from .north import bridge_mask
    for r in city.land.routes:
        free = np.flatnonzero(~bridge_mask(city.land.bridges, r))
        for run in np.split(free, np.flatnonzero(np.diff(free) > 1)+1):
            if len(run) > 1:
                yield sh.LineString(r.xy[run]).buffer(BED[True], cap_style='flat'), TRACK
    for f in city.tracks:
        if not f.get('operating') and f.get('railway') in RAILS and on_ground(f):
            yield f.g.buffer(BED[f.get('railway') == 'tram'], cap_style='flat'), TRACK
    for f in city.platforms:
        if not city.bridges.touches(f.g):
            yield f.g.buffer(AROUND), PLATFORM
    for f in city.streets:
        rank = {'Ajorata': STREET, 'Kevyt liikenne': PATH}.get(f.get('paatyyppi'))
        if rank is not None:
            yield f.g, rank
    for f in city.ways:
        kind = (f.get('highway') or '').removesuffix('_link')
        rank = STREET if kind in ROADS else PATH if kind in PATHS else STAIR if kind == 'steps' else None
        line = f.g.geom_type in ('LineString', 'MultiLineString')
        if f.get('railway') in RAILS and line and on_ground(f):
            yield f.g.buffer(BED[f.get('railway') == 'tram'], cap_style='flat'), TRACK
        elif rank is not None and on_ground(f):
            if not line:
                yield f.g, rank
            elif f.get('area') == 'yes' and f.g.is_ring:
                yield sh.Polygon(f.g), rank
            else:
                yield f.g.buffer(width(f, f.get('highway'))/2), rank


def report(passes):
    """One line for each pass that wrote on ground of a stronger owner, or took it, or left a step on a way."""
    for p in passes:
        others = {n: c for n, c in p.get('points', {}).items() if n not in ('soil', p['owner'])}
        if p.get('refused') or p['owner'] == 'authored' and others or p.get('stepPlaces'):
            word = 'took' if p['owner'] == 'authored' else 'also changed'
            rows = ', '.join(f'{c} {n} up to {p["most"][n]} m' for n, c in others.items()) or 'nothing'
            yield (f'{p["name"]} ({p["owner"]}): {sum(p["points"].values())} points, {word} {rows}, '
                   f'{p["stepPlaces"]} places with a new step on a way')
