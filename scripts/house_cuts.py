"""Refuse a city where a house would lose or double a wall.

Where houses touch, only one of them draws the shared wall. The other names each triangle by its number in `cuts`,
with the pieces to draw instead. A step that changes the triangles and forgets those numbers takes whole walls away.

    python scripts/house_cuts.py CITY            # the folder with city.json
    python scripts/house_cuts.py --mend STAGE    # the folder above it

A wall that touches no other one any more, because the house beside it changed, has to be whole again. `--mend` takes
out its rows. This looks at the walls of the whole city and takes about two minutes.
"""
from base64 import b64decode
from concurrent.futures import ProcessPoolExecutor
import gzip
import hashlib
import json
from multiprocessing import get_context
import os
from pathlib import Path
import sys

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from compiler import far_view  # noqa: E402
from compiler.facades import RENDER_EXCLUDED, conflicts, outside, shells  # noqa: E402
from qa.metro_hertsi_portals import SHELL as HERTTONIEMI  # noqa: E402
from scripts.city_release_v3 import marker  # noqa: E402
from scripts.house_passages import mirror  # noqa: E402
from scripts.retaining_walls import packed, read  # noqa: E402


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


def loose(tiles):
    """Rows of `cuts` for triangles that share no plane with another one, as {house: numbers}. `tiles` has the houses by tile."""
    houses, _, arrays = shells(tiles, RENDER_EXCLUDED)
    if not arrays:
        return {}
    shared = {int(n) for _, _, ids, _, _ in conflicts(np.concatenate(arrays)) for n in ids}
    out, start = {}, 0
    for house, tri in zip(houses, arrays):
        # The doors of Herttoniemi are cut into a wall of their own.
        if house['id'] != HERTTONIEMI and (alone := {row[0] for row in house.get('cuts') or () if start+row[0] not in shared}):
            out[house['id']] = alone
        start += len(tri)
    return out


def mend(stage):
    """Make the walls of a stage whole that touch no other one. Returns the number of rows by house."""
    stage = Path(stage)
    release = json.loads((stage/'release.json').read_bytes())
    names = json.loads((stage/'city/city.json').read_bytes())['cells']
    tiles = {tuple(map(int, name.split('_'))): read(stage/f'city/tiles/{name}.rc')['buildings'] for name in names}
    found, changed = loose(tiles), []

    def put(name, data):
        part = (stage/'city'/name).with_suffix('.part')
        part.write_bytes(packed(data))
        release['files'][name] = hashlib.sha256(part.read_bytes()).hexdigest()
        os.replace(part, stage/'city'/name)
    for (i, k), houses in tiles.items():
        if not any(house['id'] in found for house in houses):
            continue
        tile = read(stage/f'city/tiles/{i}_{k}.rc')
        for house in tile['buildings']:
            if house['id'] in found:
                house['cuts'] = [row for row in house['cuts'] if row[0] not in found[house['id']]]
                if not house['cuts']:
                    del house['cuts']
                changed.append(house)
        put(f'tiles/{i}_{k}.rc', tile)
    if changed:
        horizon = far_view.whole(stage/'city')
        mirror(horizon['skyline'], changed)
        far_view.save(stage/'city', horizon, release['files'])
        part = stage/'release.part'
        part.write_bytes(marker(release['files']))
        os.replace(part, stage/'release.json')
    return {name: len(rows) for name, rows in found.items()}


def main():
    if sys.argv[1] == '--mend':
        print(mend(sys.argv[2]))
        return False
    count, wrong = check(sys.argv[1])
    for name, house, address, bad, of in wrong[:40]:
        print(f'{name} {house} {address}: {bad} of {of} rows name a wrong triangle')
    print(f'{count} rows, {sum(w[3] for w in wrong)} name a wrong triangle in {len(wrong)} houses')
    return bool(wrong)


if __name__ == '__main__':
    sys.exit(main())
