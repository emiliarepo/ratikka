"""Cut a finished `kartta.rc` into squares that the client loads one at a time.

    python -m compiler.map_squares CITY

Writes CITY/map-index.rc and a file for each square, and lists them in CITY/city.json.
The index has the place names, the sea, the platforms and the relief. A square has every
shape that touches it, in whole metres as in `kartta.rc`, and the names of its streets.
As in `minimap.rc` every point after the first of a shape is a step from the one before.
"""
import argparse
import base64
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
import gzip
import io
import json
import math
from pathlib import Path
import re

import numpy as np
from PIL import Image
import shapely as sh

from .geo import OUT, compact, pack
from .minimap import points, polygons, steps

INDEX = 'map-index.rc'
FILE = re.compile(r'map--?\d+--?\d+\.rc')
SQUARE = 1024
# Squares that only touch would show a hairline between them.
OVERLAP = 8
LINES = ('main', 'street', 'lane', 'bridge', 'rail')
AREAS = ('green', 'water')
NAMED = ('main', 'street')
# Metres. A name needs a straight stretch this long, as in the client's full map.
STRAIGHT = 38


def name(key):
    return f'map-{key[0]}-{key[1]}.rc'


def box(key):
    i, k = key
    return sh.box(i*SQUARE, k*SQUARE, (i+1)*SQUARE, (k+1)*SQUARE).buffer(OVERLAP, join_style='mitre')


def label(way):
    """The name of a street on its longest straight stretch: name, middle, angle and length."""
    path = way[1]
    a, b = max(zip(path, path[1:]), key=lambda s: math.dist(*s))
    if not way[2] or (length := math.dist(a, b)) <= STRAIGHT:
        return None
    dx, dz = b[0]-a[0], b[1]-a[1]
    return [way[2], (a[0]+b[0])/2, (a[1]+b[1])/2, round(math.atan(dz/dx) if dx else math.pi/2, 4), round(length, 1)]


def runs(shape):
    """The lines that a cut leaves."""
    return [p for part in sh.get_parts(shape) if part.geom_type in ('LineString', 'LinearRing')
            and len(p := points(part.coords)) > 1]


def rings(shape):
    return [p for part in sh.get_parts(shape) if part.geom_type == 'Polygon'
            for r in (part.exterior, *part.interiors) if len(p := points(r.coords)) > 3]


def cut(atlas):
    """The layers of every square with something in it, and its street names."""
    layers, squares = atlas['layers'], defaultdict(lambda: dict(layers=defaultdict(list), names=[]))
    west, north, east, south = (int(v//SQUARE) for v in atlas['bounds'])
    keys = [(i, k) for i in range(west, east+1) for k in range(north, south+1)]
    boxes = {key: box(key) for key in keys}
    for kind in LINES:
        shapes = np.array([sh.LineString(way[1]) for way in layers[kind]], dtype=object)
        tree = sh.STRtree(shapes)
        for key in keys:
            found = np.sort(tree.query(boxes[key], predicate='intersects'))
            whole = sh.covered_by(shapes[found], boxes[key])
            for n, shape in zip(found, np.where(whole, None, sh.intersection(shapes[found], boxes[key]))):
                if lines := [layers[kind][n][1]] if shape is None else runs(shape):
                    squares[key]['layers'][kind] += lines
    for kind in NAMED:
        for way in layers[kind]:
            if found := label(way):
                squares[int(found[1]//SQUARE), int(found[2]//SQUARE)]['names'].append(found)
    # A house stands whole in one square: its shadow would be darker where two of them meet.
    for way in layers['buildings']:
        x, z = way[1][0]
        squares[x//SQUARE, z//SQUARE]['layers']['buildings'].append(way[1])
    for kind in AREAS:
        shapes = polygons([way for way in layers[kind] if len(way[1]) > 3], 0)
        tree = sh.STRtree(shapes)

        def areas(key):
            found = np.sort(tree.query(boxes[key], predicate='intersects'))
            if not len(found):
                return []
            whole = sh.union_all(sh.intersection(shapes[found], boxes[key]), grid_size=1)
            return rings(whole.simplify(.75))
        with ThreadPoolExecutor(4) as pool:
            for key, found in zip(keys, pool.map(areas, keys)):
                if found:
                    squares[key]['layers'][kind] += found
    return squares


def relief(source):
    """Half as fine, which the soft hills do not show, and a quarter of the memory."""
    image = Image.open(io.BytesIO(base64.b64decode(source['png'])))
    small, out = image.convert('RGBA').resize((image.width//2, image.height//2), Image.Resampling.BOX), io.BytesIO()
    small.save(out, 'WEBP', quality=60, alpha_quality=60, method=6)
    return dict(bounds=source['bounds'], webp=base64.b64encode(out.getvalue()).decode())


def write(city):
    atlas = json.loads(gzip.decompress((city/'kartta.rc').read_bytes()))
    squares = cut(atlas)
    for old in city.glob('map-*.rc'):
        if FILE.fullmatch(old.name):
            old.unlink()
    for key, square in squares.items():
        pack(city/name(key), dict(version=1, names=square['names'],
                                  layers={kind: [steps(p) for p in paths] for kind, paths in square['layers'].items()}))
    pack(city/INDEX, dict(version=1, square=SQUARE, bounds=atlas['bounds'], names=atlas['names'], platforms=atlas['platforms'],
                          sea=[steps(points(r)) for r in atlas['sea']], relief=relief(atlas['relief'])))
    manifest = city/'city.json'
    meta = json.loads(manifest.read_bytes())
    kept = [e for e in meta.get('extras', []) if e != INDEX and not FILE.fullmatch(e)]
    meta['extras'] = [*kept, INDEX, *(name(key) for key in sorted(squares))]
    manifest.write_bytes(compact(meta))
    sizes = sorted((city/name(key)).stat().st_size for key in squares)
    print(len(sizes), 'squares,', round(sum(sizes)/1e6, 1), 'MB, the largest', round(sizes[-1]/1e6, 2),
          'MB, the index', round((city/INDEX).stat().st_size/1e6, 2), 'MB')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('city', type=Path, nargs='?', default=OUT)
    write(parser.parse_args().city)
