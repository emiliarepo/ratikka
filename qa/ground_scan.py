"""Measure the ground of a finished city and rank the faults by how often a player sees them.

    PYTHONPATH=. python -m qa.ground_scan STAGE/city --json .local/scan.json

Reads the packed tiles, the rails and decks in paths.rc and the mapped ways of
the source cache. It takes three minutes of processor time over four workers.
Every number is a lead, not a verdict: look at the place before changing anything.
"""
import argparse
from base64 import b64decode
from collections import Counter, defaultdict
from concurrent.futures import ProcessPoolExecutor
from functools import lru_cache
import gzip
import json
import os
from multiprocessing import get_context
from pathlib import Path
import tempfile
import time

import numpy as np
from scipy.ndimage import map_coordinates
from scipy.spatial import cKDTree
import shapely as sh

from compiler import junatie, pasilansilta

ROOT = Path(__file__).resolve().parents[1]
T = 192
OSM = ROOT/'.local/sources/extent/osm/features.jsonl'
STEP = 4.
# Widths for ways without a surveyed or tagged one, as compiler.layout has them.
ROADS = {'motorway': 8., 'trunk': 8., 'primary': 8.2, 'secondary': 7., 'tertiary': 6.6, 'residential': 5.4,
         'unclassified': 5., 'living_street': 4., 'busway': 6.9, 'service': 3.5}
PATHS = {'cycleway': 2.65, 'footway': 1.9, 'pedestrian': 3.8, 'path': 1.3}
GROUP = {**dict.fromkeys(ROADS, 'road'), 'service': 'service road', 'cycleway': 'cycle path', 'footway': 'footway',
         'pedestrian': 'footway', 'path': 'footway'}
# Cross fall and grade that a street of each kind never has, in per cent.
CROSS = {'road': 6, 'service road': 8, 'cycle path': 6, 'footway': 8, 'tram street': 6}
GRADE = {'road': 12, 'service road': 16, 'cycle path': 14, 'footway': 20, 'tram street': 9}
PAVED = np.isin(np.arange(256), (6, 7, 8, 10, 11, 12, 18, 19, 22, 23, 24, 25))
SOIL = np.isin(np.arange(256), (0, 1, 2, 3, 5, 9, 14, 15))
WATER = 255
# Room that a train and its wire need over the sleepers.
TRAIN = 5.2
CELL = 48
# The client draws these bridges from its own models.
DRAWN = frozenset(json.loads((ROOT/'compiler/overrides/drawn_decks.json').read_bytes())['ways'])


# --- The packed lattice -------------------------------------------------------

def shell(b, i, k):
    tri = np.frombuffer(b64decode(b['tri']), '<i4' if b.get('wide') else '<i2').reshape(-1, 3)
    return tri[:, 1].min()/100.


def corners(b, i, k):
    tri = np.frombuffer(b64decode(b['tri']), '<i4' if b.get('wide') else '<i2').reshape(-1, 3, 3)
    return tri*.01+[i*T+T/2, 0, k*T+T/2]


def raised(tri, height):
    """Where a body hangs over the ground by design: its underside in metres, or None, and whether posts carry it."""
    normal = np.cross(tri[:, 1]-tri[:, 0], tri[:, 2]-tri[:, 0])
    down = normal[:, 1] < -1e-6
    if not down.any():
        return None, False
    y, share = tri[down][:, :, 1].mean(axis=1), -normal[down, 1]
    order = np.argsort(y)
    under = float(y[order][np.searchsorted(np.cumsum(share[order]), share.sum()/2)])
    points = tri.reshape(-1, 3)
    ground = height(points[:, 0], points[:, 2])
    if under-np.nanmedian(ground) < 1.5:
        return None, False
    return under, bool(((points[:, 1] < under-1) & (points[:, 1] < ground+.25)).any())


def carried(shape, tri, height, others):
    """Whether a body that ends over the ground is held there.

    An open roof or a raised part stands on its posts, or along a quarter of its rim on houses that reach
    it. Any other body is held only where houses stand around it, as inside a landmark that draws the walls.
    `others` are the shape, foot, top and lowest ground of the houses beside."""
    under, posts = raised(tri, height)
    if posts:
        return True
    low = tri[:, :, 1].min() if under is None else under
    walls = [g for g, foot, top, ground in others if foot <= ground+.25 and top >= low-.35 and g.dwithin(shape, .7)]
    if not walls:
        return False
    rim = shape.boundary
    return rim.intersection(sh.union_all(walls).buffer(.7)).length >= (.9 if under is None else .25)*rim.length


def unheld(city, lat, floating):
    """The floating bodies that nothing holds. Only the tiles around them are read again."""
    @lru_cache(64)
    def bodies(i, k):
        path = city/f'tiles/{i}_{k}.rc'
        out = {}
        for b in json.loads(gzip.decompress(path.read_bytes()))['buildings'] if path.exists() else ():
            rings = [sh.Polygon(r[0]).buffer(0) for r in b['rings'] if r and len(r[0]) > 3]
            if rings and len(b['tri']):
                rim = np.concatenate([np.asarray(r[0]) for r in b['rings'] if r])
                out[b['id']] = (sh.union_all(rings), corners(b, i, k), b['top'], np.nanmin(lat.at(*rim.T)))
        return out

    kept = []
    for x, z, gap, ident in sorted(floating, key=lambda f: (f[1]//T, f[0]//T)):
        i, k = int(x//T), int(z//T)
        near = {key: body for u in (-1, 0, 1) for v in (-1, 0, 1) for key, body in bodies(i+u, k+v).items()}
        me = near.pop(ident, None)
        others = [(g, tri[:, :, 1].min(), top, ground) for g, tri, top, ground in near.values()
                  if me and g.dwithin(me[0], .7)]
        if not me or not carried(me[0], me[1], lat.at, others):
            kept.append((x, z, gap, ident))
    return kept


def tile(job):
    """Unpack one tile into the shared lattice and measure its buildings against its own ground."""
    city, *rest = job
    return unpack(json.loads(gzip.decompress((city/f'tiles/{job[-1]}.rc').read_bytes())), *rest)


def mapping(file, kind, shape, mode='r+'):
    """Map an open file without a name. The processes of a pool inherit it, so nothing stays on the disk when a scan is stopped."""
    with os.fdopen(os.dup(file), 'r+b') as stream:
        return np.memmap(stream, kind, mode, shape=shape)


# Only for the processes of a pool, which work on one city. The number of a file is given out again after it is closed.
lattice = lru_cache(4)(mapping)


def unpack(t, files, shape, x0, z0, key, h=None):
    from scripts.compact_tiles import unpack_heights
    i, k = map(int, key.split('_'))
    h, f, n = unpack_heights(t['hPlanes']) if h is None else h, t['factor'], t['factor']*T+2
    g = np.frombuffer(b64decode(t['ground']), 'u1').reshape(n, n)[1+f//2:-1:f, 1+f//2:-1:f]
    x, z = i*T-x0, k*T-z0
    lattice(files[0], '<i2', shape)[z:z+T+1, x:x+T+1] = h
    lattice(files[1], 'u1', shape)[z:z+T, x:x+T] = g
    out, shapes = [], []
    for b in t['buildings']:
        ring = max((r[0] for r in b['rings'] if r), key=len, default=None)
        if ring is None or b['kind'] == 'small':
            continue
        shapes.append(sh.to_wkb(sh.Polygon(ring).buffer(0)))
        p = np.asarray(ring)-(i*T, k*T)
        near = p[((p >= 0) & (p <= T)).all(axis=1)]
        if len(near) < 3:
            continue
        y = map_coordinates(h/100., near[:, ::-1].T, order=1)
        y = y[y > .3]
        if len(y):
            foot = shell(b, i, k)
            out.append((float(p[:, 0].mean()+i*T), float(p[:, 1].mean()+k*T), b['id'], foot-float(y.min()),
                        float(np.median(y))-b['base']))
    return out, shapes, [h[0].tobytes(), h[-1].tobytes(), h[:, 0].tobytes(), h[:, -1].tobytes()]


class Lattice:
    """Heights and paint of the whole city. `keys` limits it to some tiles.

    `read` may return more than tile() does, which is kept in `extra`. The tile is then unpacked only once."""
    def __init__(self, city, folder, workers, keys=None, read=tile):
        meta = json.loads((city/'city.json').read_bytes())
        # Row by row, because neighbours in a row share the pages of the files.
        self.keys = sorted(keys or meta['cells'], key=lambda k: tuple(map(int, k.split('_')))[::-1])
        self.x0, self.z0, x1, z1 = meta['bounds']
        self.shape = z1-self.z0+1, x1-self.x0+1
        # A new file reads as zero, and only tiles that exist take room on the disk. It has no name from the start.
        self.streams = [tempfile.TemporaryFile(dir=folder) for _ in range(2)]
        self.files = [s.fileno() for s in self.streams]
        for stream, size in zip(self.streams, (2, 1)):
            stream.truncate(self.shape[0]*self.shape[1]*size)
        jobs = [(city, self.files, self.shape, self.x0, self.z0, key) for key in self.keys]
        self.buildings, shapes, rims, self.extra = [], [], {}, []
        with ProcessPoolExecutor(workers, mp_context=get_context('fork')) as pool:
            for key, (rows, rings, rim, *more) in zip(self.keys, pool.map(read, jobs, chunksize=32)):
                self.extra += more
                self.buildings += rows
                shapes += rings
                rims[tuple(map(int, key.split('_')))] = rim
        self.houses = sh.STRtree(sh.from_wkb(shapes))
        self.seams = sum(rims[k][1] != rims[k[0], k[1]+1][0] for k in rims if (k[0], k[1]+1) in rims)
        self.seams += sum(rims[k][3] != rims[k[0]+1, k[1]][2] for k in rims if (k[0]+1, k[1]) in rims)
        self.h = mapping(self.files[0], '<i2', self.shape, 'r')
        self.g = mapping(self.files[1], 'u1', self.shape, 'r')
        self.known = np.zeros(((z1-self.z0)//T+1, (x1-self.x0)//T+1), bool)
        for i, k in rims:
            self.known[k-self.z0//T, i-self.x0//T] = True

    def at(self, x, z):
        """Metres of the drawn triangles, NaN outside the city."""
        u, v = np.asarray(x)-self.x0, np.asarray(z)-self.z0
        ok = (u >= 0) & (v >= 0) & (u < self.shape[1]-1) & (v < self.shape[0]-1)
        u, v = np.where(ok, u, 0), np.where(ok, v, 0)
        i, j = u.astype(int), v.astype(int)
        ok &= self.known[j//T, i//T]
        s, t = u-i, v-j
        a, b, c, d = (self.h[j+q, i+p].astype(float) for q, p in ((0, 0), (0, 1), (1, 0), (1, 1)))
        # The client splits every cell from the east corner to the south corner.
        upper = a+s*(b-a)+t*(c-a)
        lower = d+(1-s)*(c-d)+(1-t)*(b-d)
        return np.where(ok, np.where(s+t <= 1, upper, lower)/100., np.nan)

    def open(self, x, z):
        """Points clear of buildings. Ground under a house shows to nobody."""
        out = np.ones(len(x), bool)
        out[self.houses.query(sh.points(x, z), predicate='dwithin', distance=1.5)[0]] = False
        return out

    def sees(self, eyes, x, z):
        """The first of the eyes (x, y, z) that has a point in view, over the ground and between the houses."""
        y = float(self.at(x, z))+.5
        for a, b, c in eyes:
            t = np.linspace(.04, .94, 30)
            if (self.at(a+(x-a)*t, c+(z-c)*t) > b+(y-b)*t).any():
                continue
            if not len(self.houses.query(sh.LineString([(a, c), (a+(x-a)*.94, c+(z-c)*.94)]), predicate='intersects')):
                return round(float(a), 1), round(float(b), 1), round(float(c), 1)
        return None


# --- Steep, torn and jagged faces ---------------------------------------------

def strip(job):
    """Steep lattice cells of one band of tiles, by what they are painted."""
    files, shape, x0, z0, row, known = job
    h = mapping(files[0], '<i2', shape, 'r')[row*T:row*T+T+1].astype(np.int32)
    g = np.asarray(mapping(files[1], 'u1', shape, 'r')[row*T:row*T+T, :-1])
    q = np.stack((h[:-1, :-1], h[:-1, 1:], h[1:, :-1], h[1:, 1:]))
    span = q.max(axis=0)-q.min(axis=0)
    wet = (q == -160).any(axis=0) | (g == WATER)
    z, x = np.nonzero((span > 100) & ~wet & np.repeat(known, T)[:span.shape[1]])
    if not len(z):
        return np.empty((0, 5))
    q, span, g = q[:, z, x], span[z, x], g[z, x]
    high = (q > (q.max(axis=0)+q.min(axis=0))/2).sum(axis=0)
    kind = np.where(PAVED[g], 1, np.where(SOIL[g], 2, 3))
    # One corner against three is a tooth: the face turns between two cells.
    return np.column_stack((x+x0+.5, z+z0+row*T+.5, span/100., kind, (high != 2) & (span > 150)))


# --- Streets and tracks -------------------------------------------------------

def number(value, default):
    try:
        return float(str(value).split()[0].replace(',', '.'))
    except (ValueError, IndexError):
        return default


def width(tags, kind):
    if kind in PATHS:
        return min(12, max(1, number(tags.get('width'), PATHS[kind])))
    lanes = number(tags.get('lanes'), 0)
    return min(24, max(3, number(tags.get('width'), 0) or (lanes*3.3+.6 if lanes else ROADS[kind])))


def ways(path):
    """Mapped streets, paths and tracks in local metres."""
    with path.open() as source:
        for line in source:
            if line[2] != 'w' or ('"highway"' not in line and '"railway"' not in line):
                continue
            ident, tags, points = json.loads(line)
            if len(points) > 1:
                yield ident, tags, (np.asarray(points)-(25497000, 6673000))*(1, -1)


def stations(p, step):
    d = np.hypot(*np.diff(p, axis=0).T)
    s = np.r_[0, np.cumsum(d)]
    if s[-1] < 1:
        return None
    at = np.linspace(0, s[-1], max(2, int(s[-1]/step)+1))
    xy = np.column_stack([np.interp(at, s, c) for c in p.T])
    a, b = (np.column_stack([np.interp(at+o, s, c) for c in p.T]) for o in (-1.5, 1.5))
    u = (b-a)/np.maximum(np.hypot(*(b-a).T), 1e-6)[:, None]
    return xy, u, at


def street_rows(source):
    rows, kinds, owners, bridges = [], [], [], []
    for ident, tags, p in source:
        kind = tags.get('highway', '').removesuffix('_link')
        if kind not in GROUP or tags.get('area') == 'yes' or tags.get('indoor') not in (None, 'no'):
            continue
        if tags.get('bridge') not in (None, 'no'):
            if tags.get('tunnel') in (None, 'no') and tags.get('covered') in (None, 'no'):
                bridges.append((ident, tags, p))
            continue
        if tags.get('tunnel') not in (None, 'no') or tags.get('covered') == 'yes' or tags.get('layer', '0') != '0' \
                or tags.get('level', '0') not in ('0', '0.0'):
            continue
        found = stations(p, STEP)
        if found is None:
            continue
        xy, u, at = found
        rows.append(np.column_stack((xy, u, np.full(len(xy), width(tags, kind)/2), at)))
        kinds.append(np.full(len(xy), len(owners)))
        owners.append((ident, GROUP[kind], tags.get('name', '')))
    return np.concatenate(rows), np.concatenate(kinds), owners, bridges


def flags(lat, rows, decks):
    """Cross fall, grade and edge steps of street stations, clear of decks and water."""
    x, z, u, v, half, _ = rows.T
    lo, hi = (lat.at(x-v*half*q, z+u*half*q) for q in (-.8, .8))
    lo, hi = (np.where(y < .3, np.nan, y) for y in (lo, hi))
    cross = np.abs(hi-lo)/(1.6*half)*100
    ahead, behind = lat.at(x+u*2, z+v*2), lat.at(x-u*2, z-v*2)
    grade = np.abs(ahead-behind)/4*100
    step = np.zeros(len(x))
    for sign in (-1, 1):
        edge = [lat.at(x-v*(half+o)*sign, z+u*(half+o)*sign) for o in (0, 1, 2)]
        for a, b in zip(edge, edge[1:]):
            step = np.fmax(step, np.where((a > .3) & (b > .3), np.abs(a-b), 0))
    near = sh.STRtree(decks).query(sh.points(x, z), predicate='dwithin', distance=6)[0] if len(decks) else np.empty(0, int)
    ok = np.isfinite(cross) & np.isfinite(grade)
    ok[np.unique(near)] = False
    return ok, cross, grade, step


def crossed(tags):
    """Streets and tracks in the open that lie on the ground."""
    kind = tags.get('highway', '').removesuffix('_link')
    return (kind in GROUP or tags.get('railway') in ('rail', 'subway')) and tags.get('area') != 'yes' and all(
        tags.get(k) in (None, 'no') for k in ('bridge', 'tunnel', 'covered', 'indoor')) and tags.get('layer', '0') <= '0'


def listed(rows):
    return [[round(float(v), 2) for v in r[:3]]+list(r[3:]) for r in sorted(rows, key=lambda r: -r[2])]


def deck_shapes(paths):
    out = [sh.Polygon(c['outline']).buffer(0) for c in paths['crossings'] if len(c.get('outline') or ()) > 2]
    for b in paths['bridges']:
        p = np.asarray(b['points'])
        n = np.column_stack((-p[:, 4], p[:, 3]))
        out.append(sh.Polygon(np.vstack((p[:, [0, 2]]-n*b['left'], (p[:, [0, 2]]+n*b['right'])[::-1]))).buffer(0))
    # Three bridges with a model of their own.
    if ring := (paths.get('yard') or {}).get('outline'):
        out.append(sh.Polygon([(r[0], r[-1]) for r in ring]).buffer(0))
    if rows := (paths.get('pasila') or {}).get('rows'):
        rows = np.asarray(rows)
        out.append(sh.Polygon(pasilansilta.world(np.vstack((rows[:, [0, 1]], rows[::-1][:, [0, 13]])))).buffer(.5))
    if model := paths.get('junatie'):
        out += [junatie.shape(np.asarray(model[k])).buffer(.5) for k in ('road', 'ramp', 'spur') if k in model]
    return out


def missing_decks(lat, bridges, decks):
    """Mapped bridges that the city draws as ground: no deck there, and the ground dips below the banks."""
    tree, out = sh.STRtree(decks), []
    for ident, tags, p in bridges:
        line = sh.LineString(p)
        if line.length < 4:
            continue
        found = [decks[n] for n in tree.query(line, predicate='intersects')]
        bare = line.difference(sh.union_all(found)) if found else line
        if bare.length < .6*line.length:
            continue
        xy, *_ = stations(p, 2.)
        y = lat.at(*xy.T)
        if not np.isfinite(y).all():
            continue
        sag = np.interp(np.arange(len(y)), [0, len(y)-1], [y[0], y[-1]])-y
        n = int(np.argmax(sag))
        out.append((*xy[n], float(sag[n]), ident, tags.get('name', ''), tags['highway']))
    return out


class Decks:
    """Height of the top and the underside of every drawn deck."""
    def __init__(self, crossings):
        self.rows = [c for c in crossings if len(c.get('outline') or ()) > 2 and len(c.get('axis') or ()) == 8]
        self.tree = sh.STRtree([sh.Polygon(c['outline']).buffer(.05) for c in self.rows])

    def at(self, p, way=None):
        """(top, underside) of each deck over a point, or only of the one that carries a way."""
        for n in self.tree.query(sh.Point(p), predicate='intersects'):
            if way and way not in self.rows[n]['members']:
                continue
            x, z, u, v, length, a, b, rise = self.rows[n]['axis']
            t = min(1., max(0., ((p[0]-x)*u+(p[1]-z)*v)/max(length, .01)))
            top = a+(b-a)*t+4*rise*t*(1-t)
            yield top, top-(self.rows[n].get('depth') or .4)


def loose_ends(lat, bridges, others, decks):
    """Ends of bridges that do not meet the street they lead to, as (x, z, step, way, name, kind)."""
    streets, out = defaultdict(list), []
    for ident, tags, p in others:
        for a, b in ((p[0], p[1]), (p[-1], p[-2])):
            streets[tuple(np.rint(a*50).astype(int))].append((a, b))
    for ident, tags, p in bridges:
        for a, b in ((p[0], p[1]), (p[-1], p[-2])):
            inside = a+(b-a)*min(1, .3/max(np.hypot(*(b-a)), .01))
            tops = [top for top, _ in decks.at(inside, ident)]
            for q, r in streets.get(tuple(np.rint(a*50).astype(int)), ()):
                # The slab overlaps its bank by most of a metre.
                reach = np.hypot(*(r-q))
                out_there = q+(r-q)*min(1, 1.6/max(reach, .01))
                if not tops or next(decks.at(out_there), None):
                    continue
                y = float(lat.at(*out_there))
                step = min((top-y for top in tops), key=abs)
                if np.isfinite(y) and abs(step) > .5:
                    out.append((*a, abs(step), ident, tags.get('name', ''), tags['highway']))
                    break
    return out


def low_decks(lat, bridges, others, decks, tracks):
    """Places where a deck leaves too little room over a street or a track below it."""
    lines = [sh.LineString(p) for _, _, p in others]
    tree, out = sh.STRtree(lines), []
    for ident, tags, p in bridges:
        over = sh.LineString(p)
        for n in tree.query(over, predicate='crosses'):
            _, low, _ = others[n]
            for point in sh.get_parts(over.intersection(lines[n])):
                if point.geom_type != 'Point':
                    continue
                at = point.x, point.y
                need = tracks if low.get('railway') else 2.1 if low['highway'].removesuffix('_link') in PATHS else 3.6
                room = [under-float(lat.at(*at)) for _, under in decks.at(at, ident)]
                if room and np.isfinite(room).all() and min(room) < need:
                    out.append((*at, need-min(room), ident, tags.get('name', ''), low.get('highway') or low['railway']))
    return out


def buried(lat, lines, decks):
    """Ground above the sleepers of every open track that the city draws."""
    out = []
    for name, points in lines:
        p = np.asarray(points, dtype=float)[:, :3]
        s = np.r_[0, np.cumsum(np.hypot(*np.diff(p[:, [0, 2]], axis=0).T))]
        if s[-1] < 2:
            continue
        at = np.arange(0, s[-1], 2.)
        x, y, z = (np.interp(at, s, c) for c in p.T)
        d = np.column_stack((np.gradient(x), np.gradient(z))) if len(at) > 1 else np.ones((1, 2))
        d /= np.maximum(np.hypot(*d.T), 1e-6)[:, None]
        over = np.full(len(at), -9.)
        for q in (-.76, 0, .76):
            over = np.fmax(over, lat.at(x-d[:, 1]*q, z+d[:, 0]*q)-y)
        # More than a bank on the track is a hall or a tunnel mouth.
        out += [(a, b, float(c), name) for a, b, c in zip(x, z, over) if .02 < c < 3]
    return out


# --- What a player sees -------------------------------------------------------

class Audience:
    """How much of a normal game is spent in sight of a point: stops and stations, then the lines, then the rest."""
    def __init__(self, paths, tracks, doors, at):
        lines, stops, eyes = [], list(doors), []
        for r in (r for r in paths['routes'].values() if 'points' in r):
            p = np.asarray(r['points'])
            lines.append(p[::8, [0, 2]])
            eyes.append(p[::12, :3]+(0, 2.4, 0))
            stops += [(s['x'], s['z']) for s in r['stops']]
        for p in tracks:
            if len(p):
                lines.append(p)
                y = at(*p.T)
                eyes.append(np.column_stack((p[:, 0], y+3, p[:, 1]))[np.isfinite(y)])
        self.eyes = np.concatenate(eyes)
        self.near = cKDTree(self.eyes[:, [0, 2]])
        self.line, self.stop = cKDTree(np.concatenate(lines)), cKDTree(np.array(stops))

    def weigh(self, x, z):
        p = np.column_stack((x, z))
        a, b = self.line.query(p)[0], self.stop.query(p)[0]
        return np.maximum.reduce([np.full(len(p), .05), np.interp(a, [0, 40, 90, 200], [1, 1, .4, .05]),
                                  np.interp(b, [0, 60, 120, 250], [1.6, 1.6, .5, .05])])

    def views(self, x, z):
        """Eyes of passengers 15 to 90 m away, the nearest first."""
        found = np.array(self.near.query_ball_point((x, z), 90), dtype=int)
        far = np.hypot(*(self.eyes[found][:, [0, 2]]-(x, z)).T)
        found = found[np.argsort(far)][np.sort(far) > 15]
        return self.eyes[found[np.linspace(0, len(found)-1, min(len(found), 12)).astype(int)]]


def worst(finds, audience, count, sees=None):
    """Group findings into 48 m cells and take the heaviest, no two within 120 m.

    sees(eyes, x, z) gives the eye of a passenger who has the place in view. One behind a house counts for a tenth."""
    cells = defaultdict(lambda: defaultdict(list))
    for name, scale, rows in finds:
        if not len(rows):
            continue
        rows = np.asarray([r[:3] for r in rows], dtype=float)
        w = audience.weigh(rows[:, 0], rows[:, 1])
        for (x, z, size), seen in zip(rows, w):
            cells[int(x//CELL), int(z//CELL)][name].append((x, z, size, seen*min(1, size/scale)))
    ranked = []
    for found in cells.values():
        # A long row of the same fault is one sight, so each kind counts at most as ten.
        score = sum(min(10, sum(r[3] for r in rows)) for rows in found.values())
        lead = max(found, key=lambda n: min(10, sum(r[3] for r in found[n])))
        # Not the average of the points: that can lie between two faults.
        x, z, *_ = max(found[lead], key=lambda r: r[3]*r[2])
        ranked.append((score, x, z, {n: [len(r), round(max(q[2] for q in r), 2)] for n, r in found.items()}, lead, None))
    ranked.sort(key=lambda r: -r[0])
    if sees:
        ranked = [(*r[:-1], sees(audience.views(*r[1:3]), *r[1:3])) for r in ranked[:40*count]]
        ranked = [r if r[-1] else (r[0]/10, *r[1:]) for r in ranked]
        ranked.sort(key=lambda r: -r[0])
    out = []
    for score, x, z, what, lead, eye in ranked:
        if all(np.hypot(x-o['x'], z-o['z']) > 120 for o in out):
            out.append(dict(rank=len(out)+1, score=round(score, 1), x=round(x, 1), z=round(z, 1), lead=lead, eye=eye,
                            found=what))
        if len(out) == count:
            break
    return out


def scan(city, osm, workers=4, count=30, cache=None, info=print):
    start = time.monotonic()

    def say(*values):
        info(f'{time.monotonic()-start:5.1f}s', *values, flush=True)
    paths = json.loads(gzip.decompress((city/'paths.rc').read_bytes()))
    lat = Lattice(city, cache, workers)
    say(len(lat.keys), 'tiles')
    with ProcessPoolExecutor(workers, mp_context=get_context('fork')) as pool:
        faces = np.concatenate(list(pool.map(strip, [
            (lat.files, lat.shape, lat.x0, lat.z0, r, lat.known[r]) for r in range((lat.shape[0]-1)//T)], chunksize=2)))
    faces = faces[lat.open(*faces[:, :2].T)]
    say(len(faces), 'steep cells outside buildings')
    mapped = list(ways(osm))
    rows, owner, owners, bridges = street_rows(mapped)
    decks = deck_shapes(paths)
    ok, cross, grade, step = flags(lat, rows, decks)
    say(len(rows), 'street stations')
    kind = np.array([o[1] for o in owners])[owner]
    x, z = rows[:, 0], rows[:, 1]
    trams = [r for r in paths['routes'].values() if r.get('vehicle') != 'sm5' and 'points' in r]
    rail = cKDTree(np.concatenate([np.asarray(r['points'])[:, [0, 2]] for r in trams]))
    kind = np.where((kind == 'road') & (rail.query(rows[:, :2], distance_upper_bound=6)[0] < 6), 'tram street', kind)
    table, finds = {}, []
    for name in CROSS:
        here = ok & (kind == name)
        c, g, s = cross[here], grade[here], step[here]
        tilted, steep, stepped = c > CROSS[name], g > GRADE[name], s > .5
        table[name] = dict(km=round(here.sum()*STEP/1000), crossOver=round(100*tilted.mean(), 2),
                           crossP95=round(float(np.percentile(c, 95)), 1), crossOver15=round(100*(c > 15).mean(), 2),
                           gradeOver=round(100*steep.mean(), 2), edgeStep=round(100*stepped.mean(), 2),
                           kmTilted=round(tilted.sum()*STEP/1000, 1), kmStepped=round(stepped.sum()*STEP/1000, 1))
        at = np.column_stack((x[here], z[here]))
        finds += [(f'{name} tilts', 15, np.column_stack((at[tilted], c[tilted]))),
                  (f'{name} too steep', 2*GRADE[name], np.column_stack((at[steep], g[steep]))),
                  (f'{name} has a step at its edge', 1.5, np.column_stack((at[stepped], s[stepped])))]
    paved, soil, rock = (faces[faces[:, 3] == n] for n in (1, 2, 3))
    finds += [('paving on a cliff', 2, paved), ('soil or grass cliff', 3, soil[soil[:, 2] > 2]),
              ('jagged edge', 2, faces[faces[:, 4] == 1])]
    rata = [(q.get('id') or 'main line', q['points']) for q in paths['rata']['lines'] if len(q['points']) > 1]
    covered = buried(lat, [*rata, *((k, r['points']) for k, r in paths['routes'].items()
                                     if r.get('vehicle') != 'sm5' and 'of' not in r)], decks)
    finds.append(('ground over a track', .3, covered))
    gaps = [r for r in missing_decks(lat, bridges, decks) if r[2] > 1.2 and r[3] not in DRAWN]
    finds.append(('bridge without a deck', 1, gaps))
    floating = unheld(city, lat, [(a, b, gap, i) for a, b, i, gap, _ in lat.buildings if gap > .25])
    sunk = [(a, b, deep, i) for a, b, i, _, deep in lat.buildings if deep > 1.5]
    finds += [('building floats', 1, floating), ('building sunk', 3, sunk)]
    slabs = Decks(paths['crossings'])
    below = [w for w in mapped if crossed(w[1])]
    ends = loose_ends(lat, bridges, below, slabs)
    low = low_decks(lat, bridges, below, slabs, TRAIN)
    finds += [('bridge ends in a step', 1, ends), ('bridge too low', 1, low)]
    say(len(covered), 'track samples under ground,', len(gaps), 'bridges without a deck,', len(ends),
        'bridge ends with a step,', len(low), 'low bridges')
    open_track = [p for _, t, p in mapped if t.get('railway') in ('subway', 'rail') and
                  t.get('tunnel') in (None, 'no') and not t.get('service') and
                  (t['railway'] == 'subway' or t.get('usage') == 'main')]
    doors = [(s['x'], s['z']) for r in paths['routes'].values() for s in r['stops']]
    audience = Audience(paths, open_track, doors, lat.at)
    seen = {name: int((audience.weigh(*np.asarray([r[:2] for r in rows]).T) >= .4).sum()) if len(rows) else 0
            for name, _, rows in finds}
    report = dict(tiles=len(lat.keys), seams=lat.seams, streets=table,
                  counts={name: dict(all=len(rows), seen=seen[name]) for name, _, rows in finds},
                  steepCells=dict(paved=len(paved), soil=len(soil), other=len(rock),
                                  teeth=int(faces[:, 4].sum()), over3m=int((faces[:, 2] > 3).sum())),
                  buildings=len(lat.buildings), places=worst(finds, audience, count, lat.sees),
                  lists=dict(decks=listed(gaps),
                             ends=listed(ends), low=listed(low),
                             tracks=dict(Counter(r[3] for r in covered).most_common(60)),
                             floating=sorted(([round(v, 2) for v in r[:3]]+[r[3]] for r in floating), key=lambda r: -r[2])[:200],
                             sunk=sorted(([round(v, 2) for v in r[:3]]+[r[3]] for r in sunk), key=lambda r: -r[2])[:200]))
    say('Done')
    return report


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('city', type=Path)
    parser.add_argument('--osm', type=Path, default=OSM)
    parser.add_argument('--workers', type=int, default=4)
    parser.add_argument('--places', type=int, default=30)
    parser.add_argument('--cache', type=Path, help='folder for a temporary lattice of up to 2 GB')
    parser.add_argument('--json', type=Path)
    args = parser.parse_args()
    report = scan(args.city, args.osm, args.workers, args.places, args.cache)
    if args.json:
        args.json.write_text(json.dumps(report, indent=1))
    print(json.dumps({k: v for k, v in report.items() if k not in ('places', 'lists')}, indent=1))
    for p in report['places']:
        print(p['rank'], p['score'], p['x'], p['z'], p['lead'], json.dumps(p['found']))


if __name__ == '__main__':
    main()
