"""Tiles whose ground differs from the next tile along their shared edge.

    python qa/tile_edges.py CITY [--most 0] [--jobs 4]

CITY is a folder with tiles/. Prints every pair with a point that differs by more than `--most` centimetres and
fails when there is one. A fresh compile can differ by 2 cm until the walls step closes its edges.
"""
import argparse
from concurrent.futures import ProcessPoolExecutor
import gzip
import json
from pathlib import Path
import sys

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from scripts.compact_tiles import unpack_heights  # noqa: E402

T = 192


def rims(paths):
    """The north, west, south and east edge of tiles in centimetres."""
    out = {}
    for path in paths:
        h = unpack_heights(json.loads(gzip.decompress(path.read_bytes()))['hPlanes']).astype(int)
        out[path.stem] = h[0], h[:, 0], h[-1], h[:, -1]
    return out


def seams(edges, most=0):
    """Pairs of tiles that differ, as (centimetres, points, tile, next tile, x, z of the largest step)."""
    out = []
    for name, (_, _, south, east) in edges.items():
        i, k = map(int, name.split('_'))
        for a, b, edge, side in ((0, 1, south, 0), (1, 0, east, 1)):
            other = edges.get(f'{i+a}_{k+b}')
            if other is None:
                continue
            d = np.abs(edge-other[side])
            if d.max() > most:
                n = int(d.argmax())
                out.append((int(d.max()), int((d > most).sum()), name, f'{i+a}_{k+b}', (i+a)*T+b*n, (k+b)*T+a*n))
    return sorted(out, reverse=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('city', type=Path)
    parser.add_argument('--most', type=int, default=0, help='centimetres that may differ')
    parser.add_argument('--jobs', type=int, default=4)
    args = parser.parse_args()
    paths = sorted((args.city/'tiles').glob('*.rc'))
    edges = {}
    with ProcessPoolExecutor(args.jobs) as pool:
        for part in pool.map(rims, [paths[n:n+200] for n in range(0, len(paths), 200)]):
            edges.update(part)
    rows = seams(edges, args.most)
    for cm, points, name, other, x, z in rows:
        print(f'{name} and {other}: {points} points differ, by up to {cm} cm at ({x}, {z})')
    print(f'{len(edges)} tiles, {len(rows)} edges differ')
    return int(bool(rows) or not edges)


if __name__ == '__main__':
    sys.exit(main())
