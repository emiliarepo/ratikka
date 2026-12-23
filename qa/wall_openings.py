"""Find retaining walls that stand across a mapped street, path or stair, or between a platform and its track.

    python qa/wall_openings.py web/city

Reads the walls of every tile. People can't walk through one, so a way that goes
through a wall needs an opening, which scripts/retaining_walls.py leaves. A platform
draws its own face, so a wall there is a railing between the people and the train.
"""
from concurrent.futures import ProcessPoolExecutor
import json
from multiprocessing import get_context
import os
from pathlib import Path
import sys

import numpy as np
import shapely as sh

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
os.environ.setdefault('RATIKKA_LINES', '12,13,11,2,3,5,7,9,1,1T,5T,4,10,6,8,15')

from compiler.geo import GEODATA  # noqa: E402
from compiler.platform_sides import mapped, zones  # noqa: E402
from scripts.retaining_walls import SURE, Ways, read  # noqa: E402

WAYS = SIDES = None
TOUCH = .4  # A wall may stand this close to the edge of such an area


def beside(shape):
    """Where a wall lies between a platform and its track."""
    hits = [part for n in SIDES.query(shape, predicate='intersects') for part in [SIDES.geometries[n].intersection(shape)] if part.length > .5]
    return [max(hits, key=lambda part: part.length)] if hits else []


def blocked(job):
    """Middle of every place where a wall may not stand, with its tile and what it blocks."""
    city, names = job
    out = []
    for name in names:
        tile = read(city/f'tiles/{name}.rc')
        walls = [np.reshape(row[1], (-1, 4)) for row in tile.get('retaining') or ()]
        found = [('across the way', gap) for wall in walls for gap in WAYS.through(wall, SURE)]
        bodies = [sh.Polygon(rings[0]) for ident, rings in tile.get('walls') or () if ident.startswith('rw')]
        for shape in (*(sh.LineString(wall[:, :2]) for wall in walls), *bodies):
            found += [('between a platform and its track', part) for part in beside(shape)]
        out += [(name, what, *(round(v, 1) for v in part.centroid.coords[0])) for what, part in found]
    return out


def main():
    global WAYS, SIDES
    city = Path(sys.argv[1])
    source = GEODATA/'osm/features.jsonl'
    WAYS = Ways.mapped(source)
    SIDES = sh.STRtree([q.buffer(-TOUCH) for q in zones(read(city/'paths.rc'), *mapped(source))])
    names = json.loads((city/'city.json').read_bytes())['cells']
    with ProcessPoolExecutor(4, mp_context=get_context('fork')) as pool:
        found = [row for out in pool.map(blocked, [(city, names[n:n+200]) for n in range(0, len(names), 200)]) for row in out]
    for name, what, x, z in found:
        print(f'{name}: a wall stands {what} at ({x}, {z})')
    print(len(names), 'tiles,', len(found), 'walls in the way')
    return int(bool(found))


if __name__ == '__main__':
    sys.exit(main())
