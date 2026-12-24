"""Put the ground of an older city back on small places of a stage, where a new rule made it worse.

    python scripts/restore_ground.py STAGE CITY --at x,z,metres [--at ...] [--drop DECK ...]
        [--deck DECK ...] [--level WAY,FIRST,LAST ...] [--walls]

Heights, paint, blocked ground, plants and props inside each circle come from CITY. Heights ease
over EASE metres at its edge. Walls come later, from the ground. After the last step that makes walls, run it again
with `--walls`, which also puts the walls of CITY back inside the circles. `--drop` takes decks away and `--deck` takes
them from CITY. `--level` lays all slabs of a bridge on one line between two heights, for a bridge that dips below the
ones beside it. It fails when the edge of a circle is steeper than both cities, so move or resize that circle.
"""
import argparse
from base64 import b64decode
import hashlib
import json
import os
from pathlib import Path
import sys

import numpy as np
import shapely as sh

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from compiler.edges import _runs, _unpack  # noqa: E402
from compiler.objects import encode  # noqa: E402
from compiler.over_tracks import base, raise_to  # noqa: E402
from compiler.regional_ground import reseat  # noqa: E402
from scripts.city_release_v3 import marker  # noqa: E402
from scripts.compact_tiles import fold, unpack_heights  # noqa: E402
from scripts.retaining_walls import encode as encode_shift, layers, packed, read  # noqa: E402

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


def parted(row, area, inside):
    """The pieces of a wall inside or outside an area, as rows of their own."""
    kind, flat, *fence = row
    p = np.reshape(flat, (-1, 4))
    line = sh.LineString(p[:, :2])
    s = np.r_[0, np.cumsum(np.hypot(*np.diff(p[:, :2], axis=0).T))]
    out = []
    for piece in sh.get_parts(line.intersection(area) if inside else line.difference(area)):
        if piece.geom_type != 'LineString' or piece.length < .3:
            continue
        a, b = sorted(line.project(sh.Point(q)) for q in (piece.coords[0], piece.coords[-1]))
        at = np.r_[a, s[(s > a) & (s < b)], b]
        out.append([kind, np.column_stack([np.interp(at, s, c) for c in p.T]).round(2).ravel().tolist(), *fence])
    return out


def walled(tile, old, places):
    """Give a tile the walls of the older one inside the circles, and the ground that was moved to their faces."""
    i, k = tile['i'], tile['k']
    grid = np.arange(T+1)
    inside = within(places, *np.meshgrid(i*T+grid, k*T+grid)) > 0
    moves = np.where(inside[..., None], layers(old)[..., 1:], layers(tile)[..., 1:])
    area = sh.union_all([sh.Point(x, z).buffer(r, 32) for x, z, r in places])
    both = (tile, False), (old, True)
    rows = [part for t, on in both for row in t.get('retaining') or () for part in parted(row, area, on)]
    bodies = [part for t, on in both for ident, rings in t.get('walls') or () if ident.startswith('rw')
              for ring in [sh.make_valid(sh.Polygon(rings[0]))]
              for part in sh.get_parts(ring.intersection(area) if on else ring.difference(area)) if part.geom_type == 'Polygon' and part.area > .02]
    for key, value in (('shift', encode_shift(moves[..., 0]/100, moves[..., 1]/100)), ('retaining', rows)):
        tile.pop(key, None)
        if value:
            tile[key] = value
    tile['walls'] = [w for w in tile.get('walls') or () if not w[0].startswith('rw')] + \
        [[f'rw{i}_{k}_{n}', [np.round(part.exterior.coords[:-1], 2).tolist()]] for n, part in enumerate(bodies)]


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


def levelled(decks, first, last):
    """Lay the slabs of one bridge, in their order along it, on a line between two heights."""
    decks = sorted(decks, key=lambda d: int(d['way'].rpartition('/')[2]) if '/' in d['way'] else 0)
    at = np.r_[0, np.cumsum([d['axis'][4] for d in decks])]
    y = np.interp(at, at[[0, -1]], (first, last))
    for deck, ends in zip(decks, zip(y, y[1:])):
        raise_to(deck, ends)


def apply(stage, city, places, drop=(), found=None, decks=(), levels=(), walls=False):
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
        if walls:
            walled(tile, old, places)
        if found is not None:
            found += rough(i, k, *heights, unpack_heights(tile['hPlanes']).astype(float), places)
        put(name, tile)
    if drop or decks or levels:
        paths = read(stage/'city/paths.rc')
        old = {c['way']: c for c in read(city/'paths.rc')['crossings']} if decks else {}
        standing = {c['way'] for c in paths['crossings']}
        ways = {base(c) for c in paths['crossings']}
        if missing := {*drop, *decks}-standing | set(decks)-set(old) | {way for way, *_ in levels}-ways:
            raise SystemExit(f'No such deck: {sorted(missing)}')
        paths['crossings'] = [old[c['way']] if c['way'] in decks else c for c in paths['crossings'] if c['way'] not in drop]
        for way, first, last in levels:
            levelled([c for c in paths['crossings'] if base(c) == way], first, last)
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
    parser.add_argument('--deck', action='append', default=[], metavar='DECK')
    parser.add_argument('--level', action='append', default=[], metavar='WAY,FIRST,LAST')
    parser.add_argument('--walls', action='store_true')
    args = parser.parse_args()
    edges = []
    circles = [tuple(map(float, a.split(','))) for a in args.at]
    levels = [(way, float(first), float(last)) for way, first, last in (a.split(',') for a in args.level)]
    for name, points in apply(args.stage, args.city, circles, args.drop, edges, args.deck, levels, args.walls).items():
        print(name, points)
    for step, x, z in edges:
        print(f'the edge at ({x}, {z}) is {step} cm a metre steeper than both cities')
    sys.exit(int(bool(edges)))
