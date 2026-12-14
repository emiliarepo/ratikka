"""Stage seven local RC cells and check their four seams against a matching base."""
import argparse
from base64 import b64decode
from pathlib import Path
from unittest.mock import patch

import numpy as np
from shapely import box

from compiler import bake
from compiler.geo import T
from compiler.layout import MATERIALS
from .streetlevels import PAVED, measure, read


CELLS = frozenset({(-1, -25), (0, -27), (-15, -14), (-15, -13),
                   (-20, -17), (-5, -8), (-16, -23)})


def _read(root, key):
    i, k = key
    row = read(root/'tiles'/f'{i}_{k}.rc')
    if (row['i'], row['k'], row['factor']) != (i, k, 3):
        raise ValueError(f'Expected matching near tile {key}')
    h = np.frombuffer(b64decode(row['h']), '<i2').reshape((T+1,)*2)
    ground = np.frombuffer(b64decode(row['ground']), 'u1').reshape((3*T+2,)*2)
    return h, ground, (row['rails'], row['blocked'], row['walls'])


def _hot(h, ground):
    paved = np.array([m in PAVED for m in MATERIALS])[ground[1:-1, 1:-1]]
    mask = (paved.reshape(T, 3, T, 3).sum((1, 3)) >= 7) & paved[1::3, 1::3]
    return measure(h.astype(float)*.01, mask)[1]


def check(base, staged):
    """Read the surrounding cells from base. Check both guard texels per edge."""
    removed = added = 0
    seams = set()
    for key in sorted(CELLS):
        old_h, old_g, keep = _read(base, key)
        h, ground, after = _read(staged, key)
        if keep != after:
            raise ValueError(f'Rail or collision data changed in {key}')
        old, new = _hot(old_h, old_g), _hot(h, ground)
        removed += int((old & ~new).sum())
        added += int((new & ~old).sum())
        i, k = key
        for di, dk in ((1, 0), (0, 1), (-1, 0), (0, -1)):
            other = i+di, k+dk
            if (other, key) in seams:
                continue
            seams.add((key, other))
            nh, ng, _ = _read(staged if other in CELLS else base, other)
            for a, b, n in ((h, nh, 1), (ground, ng, 2)):
                if di:
                    a, b = a.T, b.T
                if di+dk < 0:
                    a, b = b, a
                if not np.array_equal(a[-n:], b[:n]):
                    raise ValueError(f'{"Height" if n == 1 else "Surface"} seam {key} to {other}')
    return dict(seams=len(seams), steepRemoved=removed, steepAdded=added)


def stage(space, blocks, rails, base, output):
    """Use already prepared bake inputs in a separate process and a fresh directory."""
    output.mkdir(parents=True, exist_ok=False)
    crowns = {}
    with patch.object(bake, 'OUT', output):
        for i, k in sorted(CELLS):
            bounds = box(i*T, k*T, (i+1)*T, (k+1)*T)
            bake.tile(space, blocks, rails, i, k, bounds,
                      bounds.distance(space.city.mainline), crowns)
    return check(base, output)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('base', type=Path)
    parser.add_argument('staged', type=Path)
    args = parser.parse_args()
    print(check(args.base, args.staged))
