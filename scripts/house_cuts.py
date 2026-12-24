"""Refuse a city where a house would lose or double a wall.

Where houses touch, only one of them draws the shared wall. The other names each triangle by its number in `cuts`,
with the pieces to draw instead. A step that changes the triangles and forgets those numbers takes whole walls away.

    python scripts/house_cuts.py CITY      # the folder with city.json
"""
from base64 import b64decode
from concurrent.futures import ProcessPoolExecutor
import gzip
import json
from multiprocessing import get_context
from pathlib import Path
import sys

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from compiler.facades import outside  # noqa: E402


def tile(path):
    """Number of rows in one tile, and its houses with a row outside the triangle that it replaces."""
    count, wrong = 0, []
    for house in json.loads(gzip.decompress(path.read_bytes()))['buildings']:
        if cuts := house.get('cuts'):
            tri = np.frombuffer(b64decode(house['tri']), '<i4' if house.get('wide') else '<i2').reshape(-1, 3, 3)
            count += len(cuts)
            if bad := outside(tri, cuts):
                wrong.append((path.stem, house['id'], house.get('address') or '', len(bad), len(cuts)))
    return count, wrong


def check(city, jobs=3):
    """Number of rows in a city, and the houses where one of them names a wrong triangle."""
    names = sorted((Path(city)/'tiles').glob('*.rc'))
    with ProcessPoolExecutor(jobs, mp_context=get_context('fork')) as pool:
        rows = list(pool.map(tile, names, chunksize=64))
    return sum(count for count, _ in rows), [house for _, wrong in rows for house in wrong]


def main():
    count, wrong = check(sys.argv[1])
    for name, house, address, bad, of in wrong[:40]:
        print(f'{name} {house} {address}: {bad} of {of} rows name a wrong triangle')
    print(f'{count} rows, {sum(w[3] for w in wrong)} name a wrong triangle in {len(wrong)} houses')
    return bool(wrong)


if __name__ == '__main__':
    sys.exit(main())
