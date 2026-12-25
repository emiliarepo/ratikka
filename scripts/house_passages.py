"""Open the mapped passages through the houses of a finished stage. See compiler/house_passages.py.

A short path that the map calls a tunnel opens them too, where compiler/house_tunnels.py finds it at street level.

It runs on the ground that every other pass has left behind, before the houses get their feet. A passage that is
open already stays as it is.

    python scripts/house_passages.py STAGE TILE...      # or --all
"""
from base64 import b64decode, b64encode
from collections import defaultdict
from functools import lru_cache
import gzip
import hashlib
import json
import os
from pathlib import Path
import sys

import numpy as np
import shapely as sh
import shapely.affinity

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
os.environ.setdefault('RATIKKA_LINES', '12,13,11,2,3,5,7,9,1,1T,5T,4,10,6,8,15')

from compiler import far_view  # noqa: E402
from compiler.crossings import grade  # noqa: E402
from compiler.facades import RENDER_EXCLUDED, redivide  # noqa: E402
from compiler.geo import GEODATA  # noqa: E402
from compiler.house_passages import PARTY, POST, SHORT, cut  # noqa: E402
from compiler.house_tunnels import joined, level, within  # noqa: E402
from compiler.layout import PATH_WIDTH, ROAD_WIDTH, width  # noqa: E402
from compiler.perustus import FITTED, SPECIAL  # noqa: E402
from compiler.walls import outlines  # noqa: E402
from scripts.city_release_v3 import marker  # noqa: E402
from scripts.compact_tiles import unpack_heights  # noqa: E402
from scripts.house_feet import named, read  # noqa: E402

T = 192
DRAWN = {'b741746'}  # Houses with a whole front of the game's own: Elanto, src/town/landmarks/hameentie
RINGS = 4  # Houses in a row that can share one wall
STOREY = 2.  # A bridge this far above the ground leads into a floor above
FAR = 200.  # A house belongs to the tile of its middle, which can lie this far from the passage


def passages(source):
    """Mapped passages through buildings at street level, as (line, half width, whether cars use it)."""
    out = []
    with Path(source).open() as rows:
        for row in rows:
            if row[2] != 'w' or '"building_passage"' not in row and '"covered"' not in row:
                continue
            _, tags, points = json.loads(row)
            kind = tags.get('highway', '').removesuffix('_link')
            if (len(points) < 2 or kind not in PATH_WIDTH and kind not in ROAD_WIDTH or tags.get('area') == 'yes' or
                    tags.get('tunnel') != 'building_passage' and tags.get('covered', 'no') == 'no' or
                    tags.get('tunnel', 'no') not in ('no', 'building_passage') or tags.get('bridge', 'no') != 'no' or
                    tags.get('layer', '0') != '0' or tags.get('level', '0') != '0' or tags.get('indoor', 'no') != 'no'):
                continue
            line = sh.LineString((np.asarray(points)-(25497000, 6673000))*(1, -1))
            out.append((line, width(tags, kind)/2, kind in ROAD_WIDTH))
    return out


def tunnels(source):
    """Short path tunnels that go on in the open at both ends, in the form of `passages`."""
    ways = []
    with Path(source).open() as rows:
        for row in rows:
            if row[2] == 'w' and '"highway"' in row:
                _, tags, points = json.loads(row)
                if len(points) > 1 and 'highway' in tags:
                    ways.append((tags, sh.LineString((np.asarray(points)-(25497000, 6673000))*(1, -1))))
    return [(line, width(tags, tags['highway'])/2, False) for tags, line in joined(ways)]


def ends_of_bridges(source):
    """The places where a mapped bridge for people or cars ends."""
    out = set()
    with Path(source).open() as rows:
        for row in rows:
            if row[2] == 'w' and '"bridge"' in row and '"highway"' in row:
                _, tags, points = json.loads(row)
                if tags.get('bridge', 'no') != 'no' and 'highway' in tags:
                    out |= {(round(x-25497000, 2), round(6673000-y, 2)) for x, y in (points[0], points[-1])}
    return out


def aloft(line, ends, decks, ground):
    """Whether a passage goes on from a bridge that ends high above the ground. It is a floor inside the house.

    `decks` are rows of (outline, axis)."""
    return any((round(x, 2), round(z, 2)) in ends and outline.dwithin(sh.Point(x, z), 1.) and
               grade(axis, np.array([[x, z]]))[0]-ground([[x, z]])[0]/100 > STOREY
               for x, z in (line.coords[0], line.coords[-1]) for outline, axis in decks)


def open_houses(tile, i, k, ways, tree, ground):
    """Cut the houses of one tile. Returns what is open now, as {house: areas}."""
    solid, out = defaultdict(list), {}
    for name, rings in tile.get('walls', ()):
        solid[name].append(sh.make_valid(sh.Polygon(rings[0], rings[1:])))
    middle = np.array([i*T+T/2, k*T+T/2])
    names, shapes = list(solid), [sh.union_all(q) for q in solid.values()]
    around, fixed = sh.STRtree(shapes), SPECIAL | RENDER_EXCLUDED | DRAWN | named()
    for house in tile['buildings']:
        if (house['id'] not in solid or house['id'] in fixed or house.get('ratu') in FITTED or house.get('landmark')):
            continue
        plan = sh.union_all(solid[house['id']])
        found = [ways[n] for n in tree.query(plan, predicate='intersects')]
        if not any(line.intersection(plan).length > SHORT for line, *_ in found):
            continue
        beside = sh.union_all([shapes[n] for n in around.query(plan, predicate='dwithin', distance=PARTY)
                               if names[n] != house['id']])
        near = [(sh.affinity.translate(line, *-middle), half, car) for line, half, car in found]
        kind = '<i4' if house.get('wide') else '<i2'
        done = cut(np.frombuffer(b64decode(house['tri']), kind).reshape(-1, 3, 3), sh.affinity.translate(plan, *-middle),
                   near, lambda p: ground(p+middle), sh.affinity.translate(beside, *-middle))
        if done is None:
            continue
        house['tri'] = b64encode(done[0].astype(kind).tobytes()).decode()
        out[house['id']] = [sh.affinity.translate(area, *middle) for area in done[1]]
    return out


def extent(house, i, k):
    """The rectangle around a house in plan."""
    p = np.frombuffer(b64decode(house['tri']), '<i4' if house.get('wide') else '<i2').reshape(-1, 3)[:, [0, 2]]/100
    return sh.box(*(p.min(0)+(i*T+T/2, k*T+T/2)), *(p.max(0)+(i*T+T/2, k*T+T/2)))


def divide(tiles, before, skyline):
    """Rows of `cuts` name triangles by their number, and a wall may leave its plane by the rounding.
    So the opened houses and the houses around them divide their shared walls again. Returns the changed ones."""
    if not before:
        return set()
    houses = [(at, b) for at, tile in tiles.items() for b in tile['buildings']]
    shapes = [extent(b, *at) for at, b in houses]
    around, near = sh.STRtree(shapes), {n for n, (_, b) in enumerate(houses) if b['id'] in before}
    for _ in range(RINGS):
        near |= {int(n) for n in around.query([shapes[n] for n in near], predicate='dwithin', distance=1.)[1]}
    some = defaultdict(list)
    for n in sorted(near):
        some[houses[n][0]].append(houses[n][1])
    refined = {b['id'] for _, b in houses if b.get('refined')}
    raw = {r[4] for rows in skyline.values() for r in rows if r[8] and not (len(r) == 11 and r[4] in refined)}
    return {b['id'] for b in redivide(some, before, raw)}


def standing(shape):
    """Outlines of what is left of a house. The general rule drops small shapes, but posts have to stop people."""
    small = [p for p in sh.get_parts(shape) if p.geom_type == 'Polygon' and p.area <= .1 and not p.buffer(-.4*POST).is_empty]
    return outlines(shape)+[[np.round(r.coords[:-1], 2).tolist() for r in (p.exterior, *p.interiors)] for p in small]


def outline(tile, opened):
    """Take the open areas out of the outlines that stop people. Returns whether anything changed."""
    walls, changed = [], False
    for row in tile.get('walls', ()):
        if row[0] in opened:
            shape = sh.make_valid(sh.Polygon(row[1][0], row[1][1:]))
            areas = [a for a in opened[row[0]] if a.intersects(shape)]
            if areas:
                walls += [[row[0], rings, *row[2:]] for rings in standing(shape.difference(sh.union_all(areas)))]
                changed = True
                continue
        walls.append(row)
    if changed:
        tile['walls'] = walls
    return changed


def mirror(skyline, houses):
    """Give the far copies of opened houses the same shape. Returns their number."""
    rows, count = {row[4]: row for cell in skyline.values() for row in cell if row[8]}, 0
    for house in houses:
        row = rows.get(house['id'])
        # A house from the finest model has a simple shape of its own on the skyline.
        if row is None or house.get('refined') and len(row) == 11:
            continue
        row[8], count = house['tri'], count+1
        if len(row) > 11 or house.get('cuts'):
            row += [None, False][len(row)-9:]
            row[11:12] = [house['cuts']] if house.get('cuts') else [None]*(len(row) > 12)
    return count


def apply(stage, names, keep=(), source=GEODATA/'osm/features.jsonl'):
    """Open the passages of the named tiles in a stage. Returns the number of houses and of tiles changed."""
    stage = Path(stage)
    ways, changed = passages(source), {}

    def path(i, k):
        return stage/f'city/tiles/{i}_{k}.rc'

    @lru_cache(maxsize=60)
    def grid(i, k):
        return unpack_heights(read(path(i, k))['hPlanes']) if path(i, k).exists() else None

    def ground(points):
        out = np.full(len(points), np.nan)
        for n, (x, z) in enumerate(points):
            i, k = int(x//T), int(z//T)
            if (h := grid(i, k)) is not None:
                out[n] = h[round(z-k*T), round(x-i*T)]
        return out
    paths = stage/'city/paths.rc'
    decks = [(sh.Polygon(d['outline']), np.asarray(d['axis'], float)) for d in (read(paths)['crossings'] if paths.exists() else ())
             if len(d.get('outline') or ()) > 2 and d.get('axis')]
    def houses(line):
        """The outlines in the tiles of a path."""
        x0, z0, x1, z1 = line.bounds
        for i in range(int(x0//T), int(x1//T)+1):
            for k in range(int(z0//T), int(z1//T)+1):
                if path(i, k).exists():
                    yield from (sh.make_valid(sh.Polygon(rings[0], rings[1:])) for _, rings, *_ in read(path(i, k)).get('walls', ()))
    allowed = {tuple(map(int, n.split('_'))) for n in names}-set(keep)
    ways += [way for way in tunnels(source) if tuple(int(v//T) for v in way[0].coords[0]) in allowed and
             level(way[0], lambda p: ground(p)/100) and within(way[0], list(houses(way[0])))]
    ends = ends_of_bridges(source)
    ways = [way for way in ways if not aloft(way[0], ends, decks, ground)]
    tree = sh.STRtree([line for line, *_ in ways])
    opened, before = {}, {}
    for i, k in sorted(allowed):
        if not len(tree.query(sh.box(i*T, k*T, i*T+T, k*T+T), predicate='dwithin', distance=FAR)) or not path(i, k).exists():
            continue
        tile = read(path(i, k))
        old = {b['id']: b['tri'] for b in tile['buildings']}
        if found := open_houses(tile, i, k, ways, tree, ground):
            opened.update(found)
            before.update((name, old[name]) for name in found)
            changed[i, k] = tile
    data = far_view.whole(stage/'city') if (stage/'city/horizon.rc').exists() else {'skyline': {}}
    around = dict(changed)
    for i, k in sorted({(i+a, k+b) for i, k in changed for a in (-1, 0, 1) for b in (-1, 0, 1)}-set(changed)):
        if path(i, k).exists():
            around[i, k] = read(path(i, k))
    other = divide(around, before, data['skyline'])
    for at, tile in around.items():
        if at not in changed and any(b['id'] in other for b in tile['buildings']):
            if at not in allowed:
                raise ValueError(f'An opened house shares a wall with a house in {at}, which has to stay')
            changed[at] = tile
    # Every tile near a house repeats its outline.
    beside = set()
    for area in (a for areas in opened.values() for a in areas):
        x0, z0, x1, z1 = area.buffer(1).bounds
        beside |= {(i, k) for i in range(int(x0//T), int(x1//T)+1) for k in range(int(z0//T), int(z1//T)+1)}
    for i, k in sorted((beside | set(changed)) & (allowed | set(changed))):
        tile = changed.get((i, k)) or (read(path(i, k)) if path(i, k).exists() else None)
        if tile and outline(tile, opened):
            changed[i, k] = tile
    files = {f'tiles/{i}_{k}.rc': tile for (i, k), tile in changed.items()}
    release = json.loads((stage/'release.json').read_bytes())
    if mirror(data['skyline'], (b for tile in changed.values() for b in tile['buildings'] if b['id'] in other or b['id'] in opened)):
        far_view.save(stage/'city', data, release['files'])
    for name, content in files.items():
        data = gzip.compress(json.dumps(content, ensure_ascii=False, separators=(',', ':'), allow_nan=False).encode(),
                             compresslevel=7, mtime=0)
        # A trial shares its files with the stage, so never write into one.
        part = (stage/'city'/name).with_suffix('.part')
        part.write_bytes(data)
        os.replace(part, stage/'city'/name)
        release['files'][name] = hashlib.sha256(data).hexdigest()
    part = stage/'release.part'
    part.write_bytes(marker(release['files']))
    os.replace(part, stage/'release.json')
    return len(opened), len(changed)


def main():
    stage, names = Path(sys.argv[1]), sys.argv[2:]
    if names == ['--all']:
        names = json.loads((stage/'city/city.json').read_bytes())['cells']
    print('{} houses opened in {} tiles'.format(*apply(stage, names)))


if __name__ == '__main__':
    main()
