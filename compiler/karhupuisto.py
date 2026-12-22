"""Karhupuisto park fittings on the existing line 3 survey and RC ground.

The city bake and the four-cell patch use the same local geometry. Coordinates
are x east, z south in metres. The client samples the packed N2000 triangles
at these points, including each end of the stone courses on the slope.
"""
import argparse
import gzip
import json
import math
import mmap
from pathlib import Path
from types import SimpleNamespace

import numpy as np
import shapely as sh
from shapely import LineString, Point, Polygon, box

from .geo import GEODATA, T, Feature, Layer, digest, pack, parts, xz

CELLS = ((1, -9), (2, -9), (1, -8), (2, -8))
PREFIX = 'karhupuisto/'
BENCHES = (445368129, 445368137, 445368139, 9024438455, 9024438456)
POSTS = range(9024438473, 9024438482)
FENCES = (37933108, 37933111, 975184684, 975184685, 975184686)
LAWNS = range(349806, 349813)
SLATE = (349839, 349841, 349848, 350334)
# Estimates on the open gravel area, aligned with the two edges of s162372.
# Leave both crossing footways and the platform clear. See docs/landmark-evidence.md.
PLAZA = (
    ('seatbox', 367.0, -1545.0, .66),
    ('seatbox', 373.0, -1540.0, .66),
    ('seatbox', 378.8, -1535.0, .66),
    ('seatbox', 385.3, -1555.0, 1.51),
    ('table', 382.2, -1549.0, .66),
)


def _axis(x, z, angle, length):
    dx, dz = math.cos(angle)*length/2, math.sin(angle)*length/2
    return LineString([(x-dx, z-dz), (x+dx, z+dz)])


def _plants(area, key, pitch, inset):
    """Jitter in metres inside each surveyed outline, independent of tile order."""
    a, b, c, d = area.bounds
    grid = np.mgrid[a:c:pitch, b:d:pitch].reshape(2, -1).T
    grid += np.random.default_rng(digest(key)).uniform(-.32, .32, grid.shape)*pitch
    return grid[sh.contains_xy(area.buffer(-inset), *grid.T)]


def _survey(city):
    def get(layer, key, prop, value):
        f = layer.by_id.get(key)
        if not f or f.get(prop) != value or not box(324, -1592, 392, -1524).covers(f.g):
            raise ValueError(f'Recheck Karhupuisto {key} ({value})')
        return f.g

    def street(key, tag, prop='alatyyppi'):
        return get(city.streets, 's'+str(key), prop, tag)

    bed = street(129872, 'Kesäkukkaryhmät')
    base = street(546482, 'Patsaan jalusta', 'materiaali')
    wall = street(162372, 'Tukimuuri')
    plaza = street(349817, 'Aukiot')
    lawns = {i: street(i, 'Nurmikko') for i in LAWNS}
    flags = sh.union_all([street(i, 'Liuskekivi', 'materiaali') for i in SLATE])
    if (len(wall.exterior.coords) != 16 or len(base.exterior.coords) != 5 or
            not 310 < bed.area < 316 or not 20 < wall.area < 23 or
            not base.centroid.within(Polygon(lawns[349807].exterior))):
        raise ValueError('Recheck Karhupuisto survey geometry')

    # Each record carries a source ID, a visible span or cluster and an
    # optional footprint. Keep full outlines in the 1 m walking halo.
    yield 'bear', 's546482', base.exterior, base
    yield 'bloom', 's129872', _plants(bed, 's129872', .63, .28), None
    yield 'edge', 's129872/rim', bed.exterior, None
    for i, lawn in lawns.items():
        key = 's'+str(i)
        # Trim the inner lawn borders only where they meet flagstone.
        border = lawn.exterior.intersection(flags.buffer(.03))
        for j, part in enumerate(parts(border)):
            if part.length > .3:
                yield 'edge', f'{key}/rim/{j}', part, None
        # The linden rows and the tree at the southern tip are already in
        # plants. Keep those IDs, species, crowns and wind animation intact.
        inset = .72 if i == 349808 else .52
        areas = lawn.difference(base.buffer(.4))
        yield 'shrub' if i == 349808 else 'grass', key, _plants(areas, key, 1.14, inset), None

    # Follow the midpoints of the paired YLRE faces. The first short bevel
    # on the north return and its neighbour form one end of the open wall.
    q = np.asarray(wall.exterior.coords)
    mid = (q[[2, 3, 4, 5, 6, 7, 8]] + q[[0, 14, 13, 12, 11, 10, 9]])/2
    line = LineString(mid)
    if line.distance(Point(361.18, -1545.10)) > .1 or line.hausdorff_distance(wall) > .4:
        raise ValueError('Recheck Karhupuisto wall pairing')
    yield 'wall', 's162372', line, wall

    for ref in FENCES:
        key = 'w'+str(ref)
        g = get(city.ways, key, 'barrier', 'fence')
        yield 'fence', key, g, g.buffer(.052, cap_style='square', join_style='mitre')
    for ref in POSTS:
        key = 'n'+str(ref)
        p = get(city.nodes, key, 'barrier', 'bollard')
        yield 'post', key, p, p.buffer(.17, quad_segs=2)
    for ref in BENCHES:
        key = 'n'+str(ref)
        p = get(city.nodes, key, 'amenity', 'bench')
        g = _axis(p.x, p.y, -.056, 1.94)
        yield 'bench', key, g, g.buffer(.27, cap_style='flat')
    for j, (kind, x, z, angle) in enumerate(PLAZA):
        g = _axis(x, z, angle, 2.74 if kind == 'table' else 2.9)
        body = g.buffer(.763 if kind == 'table' else .695, cap_style='flat')
        if not plaza.contains(body):
            raise ValueError('Recheck Karhupuisto summer furniture on s349817')
        yield kind, f's349817/{kind}/{j}', g, body


def _coords(g):
    return sh.get_coordinates(g).round(3).tolist()


def attach(raw, city):
    """Attach once to each near RC cell. Safe to reapply to patched cells."""
    i, k = raw['i'], raw['k']
    if (i, k) not in CELLS or not {'3-0', '3-1'} <= {r.key for r in city.routes}:
        return
    bounds = box(i*T, k*T, (i+1)*T, (k+1)*T)
    halo = bounds.buffer(1)
    walls = [row for row in raw['walls'] if not row[0].startswith(PREFIX)]
    rows = []
    for kind, key, shape, solid in _survey(city):
        if solid is not None and halo.intersects(solid):
            walls.append([PREFIX+key, [_coords(solid.exterior)[:-1]]])
        if isinstance(shape, np.ndarray):
            points = shape[sh.contains_xy(bounds, *shape.T)]
            if len(points):
                rows.append([kind, key, points.round(3).tolist()])
        elif kind in ('fence', 'edge', 'wall'):
            # No course crosses a cell seam. Both samples at the join are
            # read from the same centimetre height on the two RC boundaries.
            step = 1.8 if kind == 'fence' else 1.12
            for j, line in enumerate(parts(shape.intersection(bounds))):
                if line.length > .02:
                    rows.append([kind, f'{key}/{j}', _coords(line.segmentize(step))])
        elif bounds.covers(shape.centroid):
            rows.append([kind, key, _coords(shape)])
    raw['walls'] = walls
    raw['karhupuisto'] = rows


def _inputs(sources, routes):
    """Load only the park's normalized features for a patch without a city build."""
    streets = []
    path = sources/'helsinki/normalized/streets.geojson'
    # The normalized cache has compact feature records. Do not retain all
    # 87,858 municipal polygons in memory to extract this small group.
    with path.open('rb') as file, mmap.mmap(file.fileno(), 0, access=mmap.ACCESS_READ) as data:
        start = 0
        marker = b'{"type":"Feature",'
        while (at := data.find(b'"alueen_nimi":"KARHUPUISTO"', start)) >= 0:
            begin = data.rfind(marker, start, at)
            end = data.find(marker, at)
            if begin < 0:
                raise ValueError('Recheck normalized Helsinki feature format')
            f, _ = json.JSONDecoder().raw_decode(data[begin:end].decode())
            start = at+1
            p = f['properties']
            g = sh.transform(sh.from_geojson(json.dumps(f['geometry'])), xz)
            streets.append(Feature('s'+str(p['source_id']), g, p))
    refs = {'w'+str(i) for i in FENCES} | {'n'+str(i) for i in (*BENCHES, *POSTS)}
    nodes, ways = [], []
    with (sources/'osm/features.jsonl').open() as file:
        for line in file:
            key, tags, coords = json.loads(line)
            if key in refs:
                if key.startswith('n'):
                    nodes.append(Feature(key, Point(xz(coords)), tags))
                else:
                    ways.append(Feature(key, LineString(xz(coords)), tags))
    return SimpleNamespace(streets=Layer(streets), nodes=Layer(nodes), ways=Layer(ways),
                           routes=[SimpleNamespace(key=r) for r in routes])


def patch(city, sources, out):
    paths = json.loads(gzip.decompress((city/'paths.rc').read_bytes()))
    if not {'3-0', '3-1'} <= paths['routes'].keys():
        raise ValueError('Karhupuisto needs both directions of line 3')
    site = _inputs(sources, paths['routes'])
    for i, k in CELLS:
        name = f'{i}_{k}.rc'
        raw = json.loads(gzip.decompress((city/'tiles'/name).read_bytes()))
        if (raw['i'], raw['k'], raw['factor']) != (i, k, 3):
            raise ValueError('Unexpected Karhupuisto cell '+name)
        attach(raw, site)
        pack(out/'tiles'/name, raw)
        print(name, len(raw['karhupuisto']), 'Karhupuisto records')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--city', type=Path, required=True, help='existing RC city')
    parser.add_argument('--sources', type=Path, default=GEODATA, help='normalized etela cache')
    parser.add_argument('--out', type=Path, required=True, help='directory for the four updated cells')
    patch(**vars(parser.parse_args()))
