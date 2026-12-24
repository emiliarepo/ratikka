"""Put the ground of an older city back on small places of a stage, where a new rule made it worse.

    python scripts/restore_ground.py STAGE CITY --at x,z,metres [--at ...] [--drop DECK ...]

Heights, paint, blocked ground, plants and props inside each circle come from CITY. Heights ease
over EASE metres at its edge. Walls come later, from the ground. `--drop` takes decks away. It fails when
the edge of a circle is steeper than both cities, so move or resize that circle.
"""
import argparse
from base64 import b64decode
import hashlib
import json
import os
from pathlib import Path
import sys

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from compiler.edges import _runs, _unpack  # noqa: E402
from compiler.objects import encode  # noqa: E402
from compiler.regional_ground import reseat  # noqa: E402
from scripts.city_release_v3 import marker  # noqa: E402
from scripts.compact_tiles import fold, unpack_heights  # noqa: E402
from scripts.retaining_walls import packed, read  # noqa: E402

T = 192
EASE = 4.
ROUGH = 30  # The edge of a circle can be this many centimetres a metre steeper than both cities


def within(places, x, z):
    """How far points lie inside the nearest circle, in metres. Negative outside."""
    return np.max([r-np.hypot(x-a, z-b) for a, b, r in places], axis=0)


def repainted(tile, old, places):
    """`ground`, `edges` and `blocked` of a tile with those of the older one inside the circles."""
    f, x, z = tile['factor'], tile['i']*T, tile['k']*T
    n = f*T+2
    at = (np.arange(n)-.5)/f
    mask = within(places, *np.meshgrid(x+at, z+at)) > 0
    grounds = [np.frombuffer(b64decode(t['ground']), 'u1').reshape(n, n) for t in (tile, old)]
    out = np.where(mask, grounds[1], grounds[0])
    edges = [_unpack(g, np.frombuffer(b64decode(t['edges']), 'u1')) for g, t in zip(grounds, (tile, old))]
    h, v, ao, bevel = (np.where(mask, b, a) for a, b in zip(*edges))
    grid = np.arange(T+1)
    solid = within(places, *np.meshgrid(x+grid, z+grid)) > 0
    bits = [np.unpackbits(np.frombuffer(b64decode(t['blocked']), 'u1'), bitorder='little') for t in (tile, old)]
    blocked = bits[0].copy()
    blocked[:solid.size] = np.where(solid.ravel(), bits[1][:solid.size], bits[0][:solid.size])
    return dict(ground=encode(out), blocked=encode(np.packbits(blocked, bitorder='little')),
                edges=encode(np.concatenate([h[:, :-1][out[:, :-1] != out[:, 1:]], v[:-1][out[:-1] != out[1:]],
                                             _runs(ao), _runs(bevel)])))


def restored(tile, old, places):
    """Change a tile in place. Returns how many lattice points moved."""
    i, k = tile['i'], tile['k']
    grid = np.arange(T+1)
    share = np.clip(within(places, *np.meshgrid(i*T+grid, k*T+grid))/EASE, 0, 1)
    before, past = (unpack_heights(t['hPlanes']).astype(float) for t in (tile, old))
    after = np.rint(before+(past-before)*share).astype('<i2')
    reseat(i, k, before/100, after/100, tile['plants'], tile['props'])
    tile['hPlanes'] = fold(after)
    for field, x, z in (('plants', 0, 2), ('props', 1, 3)):
        inside = [[within(places, p[x], p[z]) > 0 for p in t[field]] for t in (tile, old)]
        tile[field] = [p for p, on in zip(tile[field], inside[0]) if not on]+[p for p, on in zip(old[field], inside[1]) if on]
    if tile['factor'] == old['factor']:
        tile.update(repainted(tile, old, places))
    return int((after != before).sum())


def steps(h):
    """The largest step from a lattice point to the next ones, by point."""
    out = np.zeros(h.shape)
    for a, b in ((np.s_[:, 1:], np.s_[:, :-1]), (np.s_[1:], np.s_[:-1])):
        d = np.abs(h[a]-h[b])
        out[a], out[b] = np.maximum(out[a], d), np.maximum(out[b], d)
    return out


def rough(i, k, new, old, after, places):
    """Places where the edge of a circle is steeper than both cities, as (centimetres, x, z)."""
    x, z = np.meshgrid(i*T+np.arange(T+1), k*T+np.arange(T+1))
    deep = within(places, x, z)
    more = (steps(after)-np.maximum(steps(new), steps(old)))*((deep > -2) & (deep < EASE+1))
    return [(round(float(more[at])), int(x[at]), int(z[at])) for at in [np.unravel_index(more.argmax(), more.shape)] if more[at] > ROUGH]


def apply(stage, city, places, drop=(), found=None):
    """Change a stage. Returns the moved lattice points by tile, and adds rough edges to `found`."""
    stage, city, moved = Path(stage), Path(city), {}
    release = json.loads((stage/'release.json').read_bytes())

    def put(name, data):
        path = stage/'city'/name
        part = path.with_suffix('.part')
        part.write_bytes(packed(data))
        release['files'][name] = hashlib.sha256(part.read_bytes()).hexdigest()
        os.replace(part, path)
    cells = {(i, k) for x, z, r in places for i in range(int((x-r)//T), int((x+r)//T)+1)
             for k in range(int((z-r)//T), int((z+r)//T)+1)}
    for i, k in sorted(cells):
        name = f'tiles/{i}_{k}.rc'
        tile = read(stage/'city'/name)
        old = read(city/name)
        heights = [unpack_heights(t['hPlanes']).astype(float) for t in (tile, old)]
        moved[name] = restored(tile, old, places)
        if found is not None:
            found += rough(i, k, *heights, unpack_heights(tile['hPlanes']).astype(float), places)
        put(name, tile)
    if drop:
        paths = read(stage/'city/paths.rc')
        standing = [c['way'] for c in paths['crossings']]
        if missing := set(drop)-set(standing):
            raise SystemExit(f'No such deck: {sorted(missing)}')
        paths['crossings'] = [c for c in paths['crossings'] if c['way'] not in drop]
        put('paths.rc', paths)
    part = stage/'release.part'
    part.write_bytes(marker(release['files']))
    os.replace(part, stage/'release.json')
    return moved


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('stage', type=Path)
    parser.add_argument('city', type=Path)
    parser.add_argument('--at', action='append', required=True, metavar='X,Z,METRES')
    parser.add_argument('--drop', action='append', default=[], metavar='DECK')
    args = parser.parse_args()
    edges = []
    for name, points in apply(args.stage, args.city, [tuple(map(float, a.split(','))) for a in args.at], args.drop, edges).items():
        print(name, points)
    for step, x, z in edges:
        print(f'the edge at ({x}, {z}) is {step} cm a metre steeper than both cities')
    sys.exit(int(bool(edges)))
