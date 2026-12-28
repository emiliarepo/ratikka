"""Give paths and streets of a stage a ramp where the ground jumps. See compiler/ramps.py.

It runs before and after scripts/retaining_walls.py, which holds up the sides of a ramp.

    python scripts/ramp_ground.py STAGE TILE...      # or --all
"""
from concurrent.futures import ProcessPoolExecutor
import hashlib
import json
from multiprocessing import get_context
import os
from pathlib import Path
import sys

import numpy as np
from rasterio.features import rasterize
from rasterio.transform import Affine
from scipy.ndimage import grey_opening
import shapely as sh
import shapely.affinity

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
os.environ.setdefault('RATIKKA_LINES', '12,13,11,2,3,5,7,9,1,1T,5T,4,10,6,8,15')

from compiler.geo import GEODATA  # noqa: E402
from compiler.layout import PATH_WIDTH, ROAD_WIDTH, width  # noqa: E402
from compiler.ramps import REACH, junctions, path_mouths, ramps  # noqa: E402
from compiler.retaining import FIN, STEP as EDGE  # noqa: E402
from compiler.regional_ground import move  # noqa: E402
from scripts.city_release_v3 import marker  # noqa: E402
from scripts.compact_tiles import unpack_heights  # noqa: E402
from scripts.remember import Near, code, default, keys, reuse  # noqa: E402
from scripts.retaining_walls import WET, layers, packed, read, seams, write  # noqa: E402

T = 192
SIDE = 4      # Tiles worked on together, each way, with one more around them
STEP = 40     # Points of a track in one piece of its ground, so that the search near a block stays short
TRAM = 2.2    # The ground under a tram stays
TRAIN = 4.    # and that beside a train, with the foot of the slope next to it
NEAR = 1.     # The ground of a stair, a tunnel and a covered way stays, this far beside it
DECK = .7     # and so does what a bridge or a slab covers, this far around
WALL = .8     # The foot of a retaining wall and of a house stay, this far around
HOUSE = 2.    # and the ground this far from a house stays nearly as it is
WAYS = SOLID = None


def mapped(source):
    """Streets and paths on the ground as (tree of lines, half widths, whether each is a street, ids), and around
    those that pass above, below or by a stair the area that a ramp must leave alone."""
    lines, half, road, ids, apart = [], [], [], [], []
    with source.open() as rows:
        for row in rows:
            if row[2] != 'w' or '"highway"' not in row:
                continue
            ident, tags, points = json.loads(row)
            kind = tags.get('highway', '').removesuffix('_link')
            if len(points) < 2 or kind not in PATH_WIDTH and kind not in ROAD_WIDTH and kind != 'bridleway' or tags.get('area') == 'yes':
                continue
            line = sh.LineString((np.asarray(points)-(25497000, 6673000))*(1, -1))
            if (kind == 'steps' or tags.get('layer', '0') != '0' or
                    any(tags.get(k, 'no') != 'no' for k in ('bridge', 'indoor', 'tunnel', 'covered'))):
                apart.append(line.buffer(width(tags, kind)/2+NEAR))
                continue
            lines.append(line)
            half.append(width(tags, kind)/2)
            road.append(kind in ROAD_WIDTH)
            ids.append(ident)
    return (sh.STRtree(lines), np.array(half), np.array(road), ids), apart


def rails(paths, train=TRAIN):
    """Every track as (points with their heights, half the width of its ground)."""
    for reach, lines in ((TRAM, [q for q in paths['routes'].values() if 'of' not in q]), (train, paths.get('rata', {}).get('lines', []))):
        for q in lines:
            yield np.asarray(q['points'], float)[:, :3], reach


def beds(paths, train=TRAIN):
    """The ground of trams and trains, which keeps its height, and the lowest level of the track on each piece."""
    out, low = [], []
    for at, reach in rails(paths, train):
        for n in range(0, len(at)-1, STEP):
            out.append(sh.LineString(at[n:n+STEP+1, [0, 2]]).buffer(reach))
            low.append(at[n:n+STEP+1, 1].min())
    return sh.STRtree(out), np.array(low)


def trim_wall(before, after, wall):
    """Lower a point held up by a wall if a ramp cut away the last square of bank supporting it."""
    level = grey_opening(after, size=(2, 2))
    old = before-grey_opening(before, size=(2, 2))
    peak = wall & (before == after) & (old < EDGE) & (after-level > FIN)
    return np.where(peak, level, after)


def convert(job, restored=False):
    """New bytes of the tiles of one block that get a ramp, and the ramps in them."""
    city, names, keep, doors = job
    city, cells = Path(city), [tuple(map(int, n.split('_'))) for n in names]
    lo = np.min(cells, axis=0)-1
    size = (np.max(cells, axis=0)+2-lo)[::-1]*T+1
    h, solid, houses = np.full(size, WET/100), [], []
    shifted = np.zeros(size, bool)
    walls = []
    for k in range(size[0]//T):
        for i in range(size[1]//T):
            path = city/f'tiles/{lo[0]+i}_{lo[1]+k}.rc'
            if path.exists():
                tile = read(path)
                part = np.s_[k*T:k*T+T+1, i*T:i*T+T+1]
                if tile.get('shift'):
                    ground = layers(tile)
                    h[part] = ground[..., 0]/100
                    shifted[part] = ground[..., 1:].any(axis=2)
                else:
                    h[part] = unpack_heights(tile['hPlanes'])/100
                    shifted[part] = False
                walls += [(sh.LineString(np.reshape(r[1], (-1, 4))[:, :2]).buffer(WALL), 1) for r in tile.get('retaining') or ()]
                houses += [sh.Polygon(p[0]) for b in tile['buildings'] for p in b.get('rings') or () if len(p[0]) > 2]
            else:
                # The world ends here, which is no cliff.
                a, b = (lo+(i, k))*T
                solid.append((sh.box(a, b, a+T, b+T).buffer(REACH), 1))
    x, z = lo*T
    area = sh.box(x, z, x+size[1]-1, z+size[0]-1)

    def burn(rows):
        rows = [q for q in rows if not q[0].is_empty]
        if not rows:
            return np.zeros(size, 'i4')
        return rasterize(rows, out_shape=tuple(size), transform=Affine.translation(x-.5, z-.5), fill=0, dtype='i4')
    tree, half, road, ids = WAYS
    solid += [(q.buffer(WALL), 1) for q in houses]
    found = np.sort(tree.query(area, predicate='intersects'))
    solid += [(layer.geometries[n], 1) for layer in SOLID for n in layer.query(area, predicate='intersects')]
    solid += [(sh.Point(a, b).buffer(r), 1) for a, b, r in doors if area.contains(sh.Point(a, b))]
    solid += [(sh.box(i*T, k*T, i*T+T, k*T+T).buffer(1), 1) for i, k in keep if area.intersects(sh.box(i*T, k*T, i*T+T, k*T+T))]
    open_ground = (burn(solid) == 0) & (h > .3)
    wall = burn(walls) != 0
    free = open_ground & ~wall
    held = burn([(tree.geometries[n].buffer(half[n], cap_style='flat'), int(n)+1) for n in found if road[n]])
    found = sorted(found, key=lambda n: (not road[n], n))
    rows = [(shapely.affinity.translate(tree.geometries[n], -x, -z), half[n], int(n)+1 if road[n] else 0) for n in found]
    tender = burn([(q.buffer(HOUSE), 1) for q in houses]) > 0
    graded = junctions(h, rows, free & ~tender & ~shifted)
    if restored and np.array_equal(graded, h):
        return {}, []
    fresh, places = ramps(graded, rows, held, free, tender)
    if restored:
        previous, _ = ramps(h, rows, held, free, tender)
        fresh = np.where((np.abs(previous-h) <= .25) & (np.abs(fresh-previous) >= .005), fresh, h)
    fresh = path_mouths(fresh, rows, free & ~tender & ~shifted & (held == 0))
    if places and shifted.any():
        fresh = trim_wall(h, fresh, shifted & open_ground & wall & ~tender & (held == 0))
    out = {}
    for name, (i, k) in zip(names, cells):
        a, b = (i-lo[0])*T, (k-lo[1])*T
        part = np.s_[b:b+T+1, a:a+T+1]
        if (np.abs(fresh[part]-h[part]) < .005).all():
            continue
        tile = read(city/f'tiles/{name}.rc')
        before = unpack_heights(tile['hPlanes'])
        ground = np.where(np.abs(fresh[part]-h[part]) < .005, before, np.rint(fresh[part]*100)).astype('<i2')
        if restored:
            out[name] = ground
            continue
        move(tile, ground)
        out[name] = packed(tile)
    own = set(cells)
    return out, [(round(a+x), round(b+z), round(rise, 1), slope, long, ids[found[n]], bool(road[found[n]]))
                 for a, b, rise, slope, long, n in places if (int((a+x)//T), int((b+z)//T)) in own]


RULES = code(__file__, 'convert')  # Read with the modules, see scripts/remember.py


def refit(city, cells, places, keep, doors, source=GEODATA/'osm/features.jsonl'):
    """Refit only the restored interiors. Read every neighbour before returning any changed tiles."""
    from scripts import retaining_walls as rw
    global WAYS, SOLID
    WAYS, apart = mapped(source)
    paths = read(city/'paths.rc')
    decks = [sh.Polygon(c['outline']).buffer(DECK) for c in paths['crossings'] if len(c.get('outline') or ()) > 2]
    SOLID = sh.STRtree(decks), beds(paths)[0], sh.STRtree(apart)
    stage = rw.Stage(city, keep, doors, rw.Ways.mapped(source))
    changed = {}
    z, x = np.indices((T+1, T+1))
    inner = np.s_[rw.HALO:-rw.HALO, rw.HALO:-rw.HALO]
    for i, k in sorted(cells):
        if (i, k) in keep:
            continue
        name = f'{i}_{k}'
        tile = read(city/f'tiles/{name}.rc')
        before = unpack_heights(tile['hPlanes'])
        h, paint, free = stage.window(i, k)
        h[inner] = before/100
        fresh = stage.ways.stair_edges(i, k, h, free & np.isin(paint, (*rw.WALKED, rw.GRASS)))
        after = np.rint(fresh[inner]*100).astype('<i2')
        # The second ramp pass over restored ground must leave unrelated
        # slopes alone. Keep only the difference due to the junction.
        road = convert((city, [name], keep, doors), restored=True)[0].get(name)
        if road is not None:
            after = np.where(road != before, road, after)
        inside = np.zeros_like(before, bool)
        for a, b, radius in places:
            if i*T-radius <= a <= i*T+T+radius and k*T-radius <= b <= k*T+T+radius:
                inside |= np.hypot(i*T+x-a, k*T+z-b) < radius
        if (inside & (after != before)).any():
            move(tile, np.where(inside, after, before))
            changed[f'tiles/{name}.rc'] = packed(tile)
    return changed


def apply(stage, names, jobs=2, keep=(), doors=(), source=GEODATA/'osm/features.jsonl'):
    """Write the ramps of the named tiles into a stage. Returns the number of tiles and every ramp as
    (x, z, metres moved, slope, length, way, whether it is a street)."""
    global WAYS, SOLID
    stage = Path(stage)
    WAYS, apart = mapped(source)
    paths = read(stage/'city/paths.rc')
    decks = [sh.Polygon(c['outline']).buffer(DECK) for c in paths['crossings'] if len(c.get('outline') or ()) > 2]
    SOLID = sh.STRtree(decks), beds(paths)[0], sh.STRtree(apart)
    groups = {}
    for name in names:
        i, k = map(int, name.split('_'))
        if (i, k) not in keep:
            groups.setdefault((i//SIDE, k//SIDE), []).append(name)
    release = json.loads((stage/'release.json').read_bytes())
    tree, half, road, ids = WAYS
    near = Near([(tree.geometries, list(zip(half.tolist(), road.tolist(), ids))), *((layer.geometries, None) for layer in SOLID),
                 ([sh.Point(x, z).buffer(r) for x, z, r in doors], [tuple(d) for d in doors]),
                 ([sh.box(i*T, k*T, i*T+T, k*T+T) for i, k in sorted(keep)], None)], SIDE)
    blocks = [[(i*SIDE+a, k*SIDE+b) for a in range(SIDE) for b in range(SIDE)] for i, k in groups]
    named = list(groups.values())
    known = keys(stage/'city', blocks, near, RULES, jobs=named)

    def compute(order):
        with ProcessPoolExecutor(jobs, mp_context=get_context('fork')) as pool:
            yield from pool.map(convert, [(str(stage/'city'), named[n], tuple(keep), tuple(doors)) for n in order])
    # Read everything before the first write, since blocks read their neighbours.
    results = reuse(default(), 'Ramps', known, compute)

    def put(name, data):
        write(stage/f'city/tiles/{name}.rc', data)
        release['files'][f'tiles/{name}.rc'] = hashlib.sha256(data).hexdigest()
    changed = {name: data for out, _ in results for name, data in out.items()}
    for name, data in changed.items():
        put(name, data)
    beside = {f'{i+a}_{k+b}' for i, k in (map(int, n.split('_')) for n in changed) for a in (-1, 0, 1) for b in (-1, 0, 1)}
    beside = {n for n in beside if (stage/f'city/tiles/{n}.rc').exists()}
    for name, data in seams(stage/'city', beside, jobs, keep).items():
        put(name, data)
    part = stage/'release.part'
    part.write_bytes(marker(release['files']))
    os.replace(part, stage/'release.json')
    return [place for _, places in results for place in places], len(changed)


def main():
    stage, names = Path(sys.argv[1]), sys.argv[2:]
    if names == ['--all']:
        names = json.loads((stage/'city/city.json').read_bytes())['cells']
    places, count = apply(stage, names, jobs=3)
    print(len(places), 'ramps in', count, 'tiles')


if __name__ == '__main__':
    main()
