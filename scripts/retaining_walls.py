"""Add retaining walls to the tiles of a finished stage. See compiler/retaining.py.

It runs last, on the heights that every other pass has left behind. A tile gets
`shift` (sideways moves of ground points), `retaining` (the walls to draw) and an
outline per wall that stops walkers.

    python scripts/retaining_walls.py STAGE TILE...      # or --all
"""
from base64 import b64decode, b64encode
from concurrent.futures import ProcessPoolExecutor
from functools import lru_cache
import gzip
import hashlib
import json
import os
from pathlib import Path
import sys

import numpy as np
from rasterio.features import rasterize
from rasterio.transform import Affine
from scipy.ndimage import binary_closing, binary_opening, maximum_filter
from scipy.spatial import cKDTree
import shapely as sh

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from compiler.crossings import grade  # noqa: E402
from compiler.layout import ROCK, ROADSETTS, SETT  # noqa: E402
from compiler.retaining import HALO, PAVED, build, clear_houses, flatten_specks, straighten, trim, within  # noqa: E402
from compiler.regional_ground import reseat  # noqa: E402
from scripts.city_release_v3 import marker  # noqa: E402
from scripts.compact_tiles import fold, unpack_heights  # noqa: E402

T = 192
SIZE = T+1+2*HALO
CUT = 25.     # A railway cutting can leave fins of ground this far from a track
RAIL = 2.6    # Beside a track the cutting or the platform has a face of its own
FRONT, BACK = .3, .3  # The body of a wall, from its line
WET = -160
STAIR = 2.5   # Ground beside a stair that belongs to it
UNDER = .2    # A wall that runs under a deck ends this far below its surface
DROP = .7     # A walkway above a drop of this much has a guard
TRENCH = 2.4  # and a concrete parapet where a street runs in a trench below it
RAILING, PARAPET, PAINTED = 1, 2, 3
EAST_PASILA = sh.box(-600, -3640, -80, -2950)  # Handrails in the colour of each block


def read(path):
    return json.loads(gzip.decompress(path.read_bytes()))


def packed(data):
    return gzip.compress(json.dumps(data, ensure_ascii=False, separators=(',', ':'), allow_nan=False).encode(),
                         compresslevel=7, mtime=0)


def encode(dx, dz):
    """Moves of a tile as (point, east, south) in centimetres, four bytes each."""
    a, b = (np.rint(np.asarray(v)*100).astype('i1') for v in (dx, dz))
    n = np.flatnonzero((a != 0) | (b != 0))
    out = np.zeros(len(n), dtype=[('n', '<u2'), ('x', 'i1'), ('z', 'i1')])
    out['n'], out['x'], out['z'] = n, a.flat[n], b.flat[n]
    return b64encode(out.tobytes()).decode()


class Stage:
    def __init__(self, city, keep=()):
        self.city = Path(city)
        # Tiles that must stay as they are, and the strip beside them where a change would reach over.
        self.keep = {(i, k): sh.box(i*T, k*T, i*T+T, k*T+T).buffer(6, join_style='mitre') for i, k in keep}
        self.tile = lru_cache(maxsize=60)(self.load)
        paths = read(self.city/'paths.rc')
        rails = [sh.LineString(np.asarray(q['points'])[:, [0, 2]]).buffer(RAIL)
                 for q in paths.get('rata', {}).get('lines', []) if len(q['points']) > 1]
        # A train that runs only part of a line refers to the whole one.
        self.trams = np.concatenate([np.asarray(q['points'])[:, :3] for q in paths['routes'].values() if 'of' not in q])
        self.tram = cKDTree(self.trams[:, [0, 2]])
        self.rails = sh.STRtree(rails)
        decks = [c for c in paths['crossings'] if len(c.get('outline') or ()) > 2]
        self.decks = sh.STRtree([sh.Polygon(c['outline']) for c in decks])
        self.axes = [np.asarray(c['axis'], float) for c in decks]

    def load(self, i, k):
        path = self.city/f'tiles/{i}_{k}.rc'
        if not path.exists():
            return None
        tile = read(path)
        f = tile['factor']
        n = f*T+2
        paint = np.frombuffer(b64decode(tile['ground']), 'u1').reshape(n, n)[1+f//2:-1:f, 1+f//2:-1:f]
        houses = [(sh.Polygon(poly[0]).buffer(0), b['base']) for b in tile['buildings'] for poly in b.get('rings') or ()
                  if len(poly[0]) > 2]
        solid = [shape for shape, _ in houses]
        # Quays draw their own masonry.
        solid += [sh.LineString([(a[0], a[2]), (b[0], b[2])]).buffer(2.5) for _, _, a, b, *_ in tile.get('quays') or ()]
        # A stair is drawn on the ground it was fitted to.
        solid += [sh.LineString([s['axis'][:2], s['axis'][2:4]]).buffer(s['axis'][4]/2, cap_style='flat').buffer(STAIR)
                  for s in tile.get('steps') or ()]
        return unpack_heights(tile['hPlanes']), np.pad(paint, ((0, 1), (0, 1)), 'edge'), solid, houses

    def over(self, wall, reach):
        """Points of a wall near a deck that carries on from its top, with the height of the deck there."""
        at, deck = self.decks.query(sh.points(wall[:, :2]), predicate='dwithin', distance=reach)
        for n in np.unique(deck):
            p = at[deck == n]
            y = grade(self.axes[n], wall[p, :2])
            near = np.abs(y-wall[p, 3]) < 1
            yield p[near], y[near]

    def crossed(self, wall):
        """Points of a wall where a deck carries on from its top."""
        out = np.zeros(len(wall), bool)
        for p, _ in self.over(wall, .6):
            out[p] = True
        return out

    def window(self, i, k):
        """Heights in metres, paint and the points that a wall may use, for a tile with a rim from its neighbours."""
        h = np.full((SIZE, SIZE), WET)
        paint = np.zeros(h.shape, 'u1')
        solid, kept, houses = [], [], []
        for b in (-1, 0, 1):
            for a in (-1, 0, 1):
                if (i+a, k+b) in self.keep:
                    kept.append(self.keep[i+a, k+b])
                found = self.tile(i+a, k+b)
                if found is None:
                    continue
                x, z = a*T+HALO, b*T+HALO
                x0, z0, x1, z1 = max(0, x), max(0, z), min(SIZE, x+T+1), min(SIZE, z+T+1)
                h[z0:z1, x0:x1] = found[0][z0-z:z1-z, x0-x:x1-x]
                # Shared edge points take the tile that paints them, so both neighbours agree.
                x1, z1 = min(SIZE, x+T), min(SIZE, z+T)
                paint[z0:z1, x0:x1] = found[1][z0-z:z1-z, x0-x:x1-x]
                solid += found[2]
                houses += found[3]
        x, z = i*T-HALO, k*T-HALO
        area = sh.box(x, z, x+SIZE, z+SIZE)
        def burn(shapes):
            return rasterize(shapes, out_shape=h.shape, transform=Affine.translation(x-.5, z-.5), fill=0,
                             default_value=1, dtype='u1') > 0
        cut = [self.rails.geometries[n].buffer(CUT-RAIL) for n in self.rails.query(area, predicate='dwithin', distance=CUT)]
        if cut:
            near = burn(cut) & ~maximum_filter(h == WET, 15)
            if solid:
                near &= ~burn(solid)
            if kept:
                near &= ~burn(kept)
            h = trim(h/100, near, paint)*100
        # The lowest floor wins, so the highest is burnt first.
        houses = [q for q in sorted(houses, key=lambda q: -q[1]) if not q[0].is_empty and q[0].intersects(area)]
        if houses:
            floor = rasterize(houses, out_shape=h.shape, transform=Affine.translation(x-.5, z-.5), fill=np.inf,
                              dtype='f4')
            fresh = clear_houses(h/100, floor)*100
            h = np.where(burn(kept), h, fresh) if kept else fresh
        fresh = flatten_specks(h/100, paint)*100
        h = np.where(burn(kept), h, fresh) if kept else fresh
        solid += [*kept, *(self.rails.geometries[n] for n in self.rails.query(area, predicate='intersects'))]
        free = (h != WET) & ~(maximum_filter(paint == ROCK, 5))
        if solid:
            free &= ~burn(solid)
        return h/100, paint, free


def guards(wall, paint, open_=None):
    """Stretches of a wall as (points, guard). The guard keeps people from falling off, 0 where nobody walks above.

    `open_` marks points where a bridge or a stair carries on over the wall."""
    u = np.gradient(wall[:, :2], axis=0)
    n = np.column_stack((-u[:, 1], u[:, 0]))/np.maximum(np.hypot(*u.T), 1e-6)[:, None]

    def paved(out):
        at = np.clip(np.rint(wall[:, :2]+n*out).astype(int), 0, SIZE-1)
        return np.isin(paint[at[:, 1], at[:, 0]], PAVED)
    drop = wall[:, 3]-wall[:, 2]
    on = (paved(-1.) | paved(-1.8)) & (drop > DROP)
    on = binary_opening(binary_closing(np.pad(on, 9, 'edge'), np.ones(7)), np.ones(5))[9:-9]
    if open_ is not None:
        on &= ~open_
    kind = PARAPET if np.median(drop) > TRENCH and paved(1.2).mean() > .5 else RAILING
    cut = np.r_[0, np.flatnonzero(on[1:] != on[:-1])+1, len(wall)-1]
    return [(wall[a:b+1], kind if on[a] else 0) for a, b in zip(cut, cut[1:]) if b > a]


def outline(points):
    """The body of a wall in plan."""
    line = sh.LineString(points)
    body = sh.union_all([line.buffer(FRONT, cap_style='flat', join_style='mitre', single_sided=True),
                         line.buffer(-BACK, cap_style='flat', join_style='mitre', single_sided=True)]).buffer(.01)
    return body if body.geom_type == 'Polygon' else None


def finish(stage, i, k):
    """`shift`, `retaining`, the outlines of a tile, and its ground in centimetres where that changes."""
    h, paint, free = stage.window(i, k)
    walls, dx, dz, fresh = build(h, paint, free)
    inner = np.s_[HALO:-HALO, HALO:-HALO]
    origin = np.array([i*T-HALO, k*T-HALO, 0, 0])
    rows, blocks = [], []
    stone = np.isin(paint, (SETT, ROADSETTS))
    for wall in walls:
        # A coping stays below the floor of a tram that runs over it.
        d, n = stage.tram.query(wall[:, :2]+origin[:2], distance_upper_bound=1.8)
        close = np.isfinite(d)
        rail = stage.trams[n[close], 1]
        wall[close, 3] = np.where(np.abs(rail-wall[close, 3]) < 1.5, np.minimum(wall[close, 3], rail-.2), wall[close, 3])
        # Nor does it lie across the path on a deck.
        crossed = stage.crossed(wall+origin)
        for p, y in stage.over(wall+origin, BACK):
            wall[p, 3] = np.minimum(wall[p, 3], y-UNDER)
        # Granite goes with setts, concrete with the rest. The whole wall decides, so it is one material.
        at = np.clip(np.rint(wall[:, :2]).astype(int), 1, SIZE-2)
        kind = int(np.mean([stone[z-1:z+2, x-1:x+2].any() for x, z in at]) > .5)
        painted = EAST_PASILA.contains(sh.Point(wall[0, :2]+origin[:2]))
        for part, fence in guards(wall, paint, crossed):
            fence = PAINTED if fence == PARAPET and painted else fence
            for piece in within(part, T):
                piece = straighten(piece, .06)+origin
                rows.append([kind, [round(float(v), 2) for v in piece.ravel()], *([fence] if fence else [])])
        for piece in within(wall, T):
            body = outline(straighten(piece, .06)[:, :2]+origin[:2])
            # Outlines have no height, so a wall below a deck may not stop those on the deck.
            if body is not None and not len(stage.decks.query(body, predicate='intersects')):
                ring = [[round(x, 2), round(z, 2)] for x, z in body.exterior.coords[:-1]]
                blocks.append([f'rw{i}_{k}_{len(blocks)}', [ring]])
    # Nothing rises over a tram track.
    z, x = np.nonzero(fresh > h)
    if len(z):
        by = np.isfinite(stage.tram.query(np.column_stack((x, z))+origin[:2], distance_upper_bound=2)[0])
        fresh[z[by], x[by]] = h[z[by], x[by]]
    ground = np.rint(fresh[inner]*100).astype('<i2')
    if np.array_equal(ground, stage.tile(i, k)[0]):
        ground = None
    return encode(dx[inner], dz[inner]), rows, blocks, ground


def convert(job):
    """New bytes of the tiles that change."""
    city, names, keep = job
    stage, out = Stage(city, keep), {}
    for name in names:
        shift, rows, blocks, ground = finish(stage, *map(int, name.split('_')))
        tile = read(stage.city/f'tiles/{name}.rc')
        if not shift and not rows and ground is None and 'shift' not in tile:
            continue
        for key, value in (('shift', shift), ('retaining', rows)):
            tile.pop(key, None)
            if value:
                tile[key] = value
        if ground is not None:
            before = unpack_heights(tile['hPlanes'])
            reseat(tile['i'], tile['k'], before/100, ground/100, tile['plants'], tile['props'])
            tile['hPlanes'] = fold(ground)
        tile['walls'] = [w for w in tile.get('walls', []) if not w[0].startswith('rw')]+blocks
        length = sum(np.hypot(*np.diff(np.reshape(r[1], (-1, 4))[:, :2], axis=0).T).sum() for r in rows)
        out[name] = packed(tile), float(length)
    return out


def apply(stage, names, jobs=2, keep=()):
    """Write the walls of the named tiles into a stage. Returns metres of wall and bytes added.

    Walls stay clear of the tiles in `keep`, which are left as they are."""
    stage = Path(stage)
    release = json.loads((stage/'release.json').read_bytes())
    names = sorted((n for n in names if tuple(map(int, n.split('_'))) not in keep), key=lambda n: tuple(int(v)//8 for v in n.split('_')))
    blocks = [(str(stage/'city'), names[n:n+64], tuple(keep)) for n in range(0, len(names), 64)]
    length = size = 0
    with ProcessPoolExecutor(min(jobs, len(blocks) or 1)) as pool:
        # Read everything before the first write, since tiles read their neighbours.
        results = [row for out in pool.map(convert, blocks) for row in out.items()]
    for name, (data, metres) in results:
        path = stage/f'city/tiles/{name}.rc'
        size += len(data)-path.stat().st_size
        length += metres
        # A trial shares its files with the stage, so never write into one.
        part = path.with_suffix('.part')
        part.write_bytes(data)
        os.replace(part, path)
        release['files'][f'tiles/{name}.rc'] = hashlib.sha256(data).hexdigest()
    part = stage/'release.part'
    part.write_bytes(marker(release['files']))
    os.replace(part, stage/'release.json')
    return length, size


def main():
    stage, names = Path(sys.argv[1]), sys.argv[2:]
    if names == ['--all']:
        names = json.loads((stage/'city/city.json').read_bytes())['cells']
    length, size = apply(stage, names)
    print(f'{len(names)} tiles, {length:.0f} m of wall, {size/1024:.1f} kB more')


if __name__ == '__main__':
    main()
