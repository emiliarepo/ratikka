"""Find retaining walls that stand across a mapped street, path or stair.

    python qa/wall_openings.py web/city

Reads the walls of every tile. People can't walk through one, so a way that goes
through a wall needs an opening, which scripts/retaining_walls.py leaves.
"""
from concurrent.futures import ProcessPoolExecutor
import json
from multiprocessing import get_context
import os
from pathlib import Path
import sys

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
os.environ.setdefault('RATIKKA_LINES', '12,13,11,2,3,5,7,9,1,1T,5T,4,10,6,8,15')

from compiler.geo import GEODATA  # noqa: E402
from scripts.retaining_walls import Ways, read  # noqa: E402

WAYS = None


def blocked(job):
    """Middle of every opening that is missing, with its tile."""
    city, names = job
    out = []
    for name in names:
        for row in read(city/f'tiles/{name}.rc').get('retaining') or ():
            for gap in WAYS.through(np.reshape(row[1], (-1, 4))):
                x, z = gap.centroid.coords[0]
                out.append((name, round(x, 1), round(z, 1)))
    return out


def main():
    global WAYS
    city = Path(sys.argv[1])
    WAYS = Ways.mapped(GEODATA/'osm/features.jsonl')
    names = json.loads((city/'city.json').read_bytes())['cells']
    with ProcessPoolExecutor(4, mp_context=get_context('fork')) as pool:
        found = [row for out in pool.map(blocked, [(city, names[n:n+200]) for n in range(0, len(names), 200)]) for row in out]
    for name, x, z in found:
        print(f'{name}: a wall stands across the way at ({x}, {z})')
    print(len(names), 'tiles,', len(found), 'ways blocked by a wall')
    return int(bool(found))


if __name__ == '__main__':
    sys.exit(main())
