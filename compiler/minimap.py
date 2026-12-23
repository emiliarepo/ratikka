"""Derive the small map file of the minimap from a finished `kartta.rc`.

    python -m compiler.minimap CITY

Writes CITY/minimap.rc and lists it in CITY/city.json. The layout is that of
`kartta.rc` with two differences. `steps` says that every point after the first
of a shape is a step from the one before. Parks and buildings are merged, thinned
and cut into the squares of 512 m that the client fills one at a time.
"""
import argparse
from concurrent.futures import ThreadPoolExecutor
import gzip
import json
from pathlib import Path

import numpy as np
import shapely as sh

from .geo import OUT, compact, pack

NAME = 'minimap.rc'
SQUARE = 512
# Squares that only touch would show a hairline between them.
OVERLAP = 8
LINES = ('main', 'street', 'bridge', 'rail')
# One pixel is 2.4 m at the closest zoom. Gaps narrower than twice `close` metres
# disappear, corners may move by `move` metres and parts below `least` square metres go.
AREAS = {'buildings': dict(close=4, move=6, least=300), 'green': dict(close=5, move=10, least=3000)}


def points(coords):
    """Whole metres, without points that fall on the one before."""
    out = []
    for x, z in coords:
        p = [round(x), round(z)]
        if not out or p != out[-1]:
            out.append(p)
    return out


def steps(path):
    return [path[0], *([b[0]-a[0], b[1]-a[1]] for a, b in zip(path, path[1:]))]


def ring(coords, i, k):
    """A closed ring that starts inside its square: the client files a shape under its first point."""
    path = points(coords)
    if len(path) < 4:
        return None
    inside = next((n for n, (x, z) in enumerate(path) if x//SQUARE == i and z//SQUARE == k), 0)
    return [*path[inside:-1], *path[:inside+1]]


def line(path, move):
    return points(sh.LineString(path).simplify(move).coords)


def polygons(ways, move=2):
    shapes = np.array([sh.Polygon(way[1]) for way in ways if len(way[1]) > 3])
    if move:
        shapes = sh.simplify(shapes, move)
    bad = ~sh.is_valid(shapes)
    shapes[bad] = sh.buffer(shapes[bad], 0)
    return shapes[~sh.is_empty(shapes)]


def merged(ways, frame, close, move, least):
    """Rings of the merged areas, square by square. Holes follow the ring around them."""
    if not (shapes := [way for way in ways if len(way[1]) > 3]):
        return []
    shapes = polygons(shapes)
    tree = sh.STRtree(shapes)

    def square(key):
        i, k = key
        box = sh.box(i*SQUARE, k*SQUARE, (i+1)*SQUARE, (k+1)*SQUARE).buffer(OVERLAP, join_style='mitre')
        found = np.sort(tree.query(box, predicate='intersects'))
        if not len(found):
            return []
        whole = sh.union_all(sh.intersection(shapes[found], box), grid_size=1)
        # Closing the gaps may not reach further into the next square.
        whole = whole.buffer(close, quad_segs=1).buffer(-close, quad_segs=1)
        whole = sh.intersection(whole.buffer(0), box, grid_size=1)
        out = []
        for part in sh.get_parts(whole.simplify(move)):
            if part.geom_type != 'Polygon' or part.area < least:
                continue
            holes = [r.coords for r in part.interiors if sh.Polygon(r).area >= least]
            out += [r for c in (part.exterior.coords, *holes) if (r := ring(c, i, k))]
        return out

    west, north, east, south = (int(v//SQUARE) for v in frame)
    keys = [(i, k) for i in range(west, east+1) for k in range(north, south+1)]
    with ThreadPoolExecutor(4) as pool:
        return [r for rings in pool.map(square, keys) for r in rings]


def small(atlas):
    layers = atlas['layers']
    out = {kind: [line(way[1], 3) for way in layers[kind]] for kind in LINES}
    out['water'] = [line(way[1], 4) for way in layers['water']]
    for kind, limits in AREAS.items():
        out[kind] = merged(layers[kind], atlas['bounds'], **limits)
    return dict(version=1, steps=1, bounds=atlas['bounds'], sea=[steps(line(r, 4)) for r in atlas['sea']],
                layers={kind: [[0, steps(path), None] for path in paths if len(path) > 1]
                        for kind, paths in out.items()})


def write(city):
    result = small(json.loads(gzip.decompress((city/'kartta.rc').read_bytes())))
    pack(city/NAME, result)
    manifest = city/'city.json'
    meta = json.loads(manifest.read_bytes())
    if NAME not in (extras := meta.setdefault('extras', [])):
        extras.append(NAME)
        manifest.write_bytes(compact(meta))
    print({k: len(v) for k, v in result['layers'].items()}, round((city/NAME).stat().st_size/1e6, 2), 'MB')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('city', type=Path, nargs='?', default=OUT)
    write(parser.parse_args().city)
