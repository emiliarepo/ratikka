"""Lay the ground between houses as planes: paving without waves, no heaps of old building sites, no buried walls.

    python scripts/ground_planes.py STAGE TILE... | --all

The survey has whole centimetres every metre, which swell like cloth under a low sun. compiler/planes.mts solves each
tile together with the edges of its neighbours, so a slab lies on across an edge. Roads, tracks, decks, stairs, doors and
the tiles in `keep` stay. Ramps, retaining walls and house feet are fitted to this ground, so they come after it.
"""
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
import gzip
import hashlib
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from compiler.geo import compact  # noqa: E402
from compiler.regional_ground import move  # noqa: E402
from scripts.city_release_v3 import marker  # noqa: E402
from scripts.compact_tiles import SIDE, heights  # noqa: E402

# Rows of tiles that one process takes. A window writes into the next row, so the last rows of each band wait
# until the bands beside it are done. The result is the same for any number of jobs.
BAND, FIRST = 8, 6


def bands(cells):
    """Two rounds of bands. No two bands of a round touch the same tile."""
    rounds = defaultdict(list), defaultdict(list)
    for i, k in cells:
        rounds[k % BAND >= FIRST][k//BAND].append((i, k))
    return [list(r.values()) for r in rounds]


def lay(city, out, cells, jobs, keep, doors):
    """Write the new heights of the tiles that change to out."""
    def solve(band):
        job = dict(city=str(city), out=str(out), cells=band, frozen=sorted(keep), doors=[list(map(float, d)) for d in doors])
        subprocess.run(['node', str(ROOT/'compiler/lay-planes.mjs')], input=json.dumps(job), text=True, check=True,
                       stdout=subprocess.DEVNULL)
    with ThreadPoolExecutor(jobs) as pool:
        for part in bands(cells):
            list(pool.map(solve, part))


def apply(stage, names, jobs=2, keep=(), doors=()):
    """Change the ground of the named tiles and the edge of their neighbours. Returns the tiles and points that moved."""
    stage, moved = Path(stage), 0
    release = json.loads((stage/'release.json').read_bytes())
    with tempfile.TemporaryDirectory(dir=stage) as folder:
        out = Path(folder)
        lay(stage/'city', out, [tuple(map(int, n.split('_'))) for n in names], jobs, keep, doors)
        changed = sorted(out.glob('*.i2'))
        for file in changed:
            path = stage/f'city/tiles/{file.stem}.rc'
            tile = json.loads(gzip.decompress(path.read_bytes()))
            after = np.fromfile(file, '<i2').reshape(SIDE, SIDE)
            moved += int((heights(tile) != after).sum())
            move(tile, after)
            data = gzip.compress(compact(tile), compresslevel=7, mtime=0)
            # A trial shares its files with the stage, so never write into one.
            part = path.with_suffix('.part')
            part.write_bytes(data)
            os.replace(part, path)
            release['files'][f'tiles/{file.stem}.rc'] = hashlib.sha256(data).hexdigest()
    part = stage/'release.part'
    part.write_bytes(marker(release['files']))
    os.replace(part, stage/'release.json')
    return len(changed), moved


def main():
    stage, names = Path(sys.argv[1]), sys.argv[2:]
    if names == ['--all']:
        names = json.loads((stage/'city/city.json').read_bytes())['cells']
    print('{} tiles, {} points moved'.format(*apply(stage, names)))


if __name__ == '__main__':
    main()
