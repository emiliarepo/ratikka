"""Ilmala workshops and yard access on the regional city's N2000 grid."""
import base64
import gzip
import json
from functools import lru_cache
from math import floor
from pathlib import Path

import numpy as np
import osmium
import shapely as sh

from scripts.compact_tiles import unpack_heights
from compiler.sources.hsl.convert import PROJECT
from .geo import xz

# Helsinki building IDs. Talli includes a separate low west wing.
HALLS = {'b793903': 'Talli', 'b877296': 'Talli', 'b739607': 'Vaunuhalli',
         'b739615': 'Pendohalli', 'b745931': 'Pesuhalli 4', 'b751275': 'Pesuhalli 2'}
YARD = 25542109


def access(pbf):
    ways = {}

    class Access(osmium.SimpleHandler):
        def way(self, way):
            fence = way.tags.get('barrier') == 'fence'
            if way.id != YARD and not fence and way.tags.get('highway') != 'service':
                return
            node = way.nodes[0]
            if 60.19 < node.lat < 60.24 and 24.88 < node.lon < 24.97:
                ways[way.id] = (fence, sh.LineString(xz([PROJECT.transform(n.lon, n.lat) for n in way.nodes])))

    Access().apply_file(pbf, locations=True)
    boundary = sh.Polygon(ways.pop(YARD)[1])
    return boundary, [(ref, fence, line) for ref, (fence, line) in ways.items()
                      if line.intersects(boundary)]


def ground(grid, x, z):
    u, v = x % 1, z % 1
    i, j = floor(x) % 192, floor(z) % 192
    (a, b), (c, d) = grid[j:j+2, i:i+2].astype(float)
    return (a+(b-a)*u+(c-a)*v if u+v <= 1 else d+(c-d)*(1-u)+(b-d)*(1-v))*.01


def vents(shape):
    # Approximate roof plant along the long axis, inset from stepped edges.
    box = np.array(shape.minimum_rotated_rectangle.exterior.coords[:4])
    axis = max(np.diff(box, axis=0), key=np.linalg.norm)
    length = np.linalg.norm(axis)
    axis /= length
    inset = shape.buffer(-4)
    for u in np.arange(10, length, 28):
        center = box.mean(axis=0) + (u-length/2)*axis
        if inset.contains(sh.Point(center)):
            yield np.round([*center, *axis], 4).tolist()


def edges(shape, tracks):
    crossings = shape.boundary.intersection(tracks)
    clearance = crossings.buffer(2.45)
    for ring in [shape.exterior, *shape.interiors]:
        for a, b in zip(ring.coords, list(ring.coords)[1:]):
            edge = sh.LineString([a, b])
            for opening, pieces in [(False, edge.difference(clearance)), (True, edge.intersection(clearance))]:
                for part in sh.get_parts(pieces):
                    if part.length > .05:
                        rail = 0
                        if opening:
                            rail = max(sh.get_coordinates(crossings.intersection(part.buffer(.01)), include_z=True)[:, 2],
                                       default=0)
                            if not rail:
                                # The corner of a bay may reach around an adjoining edge.
                                rail = max(sh.get_coordinates(crossings, include_z=True)[:, 2])
                        yield [*np.round(part.coords[0], 3).tolist(), *np.round(part.coords[-1], 3).tolist(),
                               round(float(rail), 3)]


def build_depot(pbf: Path, city: Path, lines: list):
    yard, ways = access(pbf)
    buildings = {}

    @lru_cache(None)
    def grid(i, k):
        raw = (city / f'tiles/{i}_{k}.rc').read_bytes()
        tile = json.loads(gzip.decompress(raw) if raw.startswith(b'\x1f\x8b') else raw)
        for b in tile['buildings']:
            if b['id'] in HALLS:
                buildings[b['id']] = b
        if 'hPlanes' in tile:
            return unpack_heights(tile['hPlanes'])
        return np.frombuffer(base64.b64decode(tile['h']), '<i2').reshape(193, 193)

    def point(x, z):
        return [round(x, 3), round(ground(grid(floor(x/192), floor(z/192)), x, z), 3), round(z, 3)]

    west, north, east, south = [floor(v/192) for v in yard.bounds]
    for i in range(west, east+1):
        for k in range(north, south+1):
            grid(i, k)
    if HALLS.keys() - buildings.keys():
        raise ValueError(f'Missing Ilmala halls {HALLS.keys() - buildings.keys()}')

    tracks = [sh.LineString([(x, z, y) for x, y, z in line['points']]) for line in lines]
    nearby = sh.intersection(sh.get_parts(sh.MultiLineString(tracks)), yard.envelope)
    clearance = sh.union_all(sh.buffer(nearby, 2.45))
    tracks = sh.union_all(nearby)
    halls = []
    for ref, name in HALLS.items():
        b = buildings[ref]
        for outer, *holes in b['rings']:
            shape = sh.Polygon(outer, holes)
            roof = [np.round(t.exterior.coords[:3], 3).flatten().tolist()
                    for t in sh.constrained_delaunay_triangles(shape).geoms]
            halls.append(dict(id=ref, name=name, base=b['base'], top=b['top'],
                              walls=list(edges(shape, tracks)), roof=roof, vents=list(vents(shape))))

    roads = sh.union_all([line for _, fence, line in ways if not fence])
    gates = clearance.union(roads.buffer(2.5))
    paths = []
    for ref, fence, line in ways:
        clipped = line.intersection(yard.buffer(2 if fence else 0))
        for part in sh.get_parts(clipped.difference(gates if fence else clearance)):
            if part.length > 1:
                paths.append(dict(id=f'w{ref}', fence=fence,
                                  points=[point(*p) for p in part.segmentize(3 if fence else 1.5).coords]))
    return dict(halls=halls, paths=paths)
