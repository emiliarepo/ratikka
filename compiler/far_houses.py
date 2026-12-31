"""List every house of a finished city in one small file for the view from above.

    python -m compiler.far_houses CITY [--out FOLDER]

Writes houses.rc from the skyline squares and lists it in CITY/city.json. The squares themselves are fifty
times as large, because they hold every roof and wall. From a kilometre up an outline and a height are enough.

The file is gzip. It starts with RCH1 and the length of a head in JSON, padded to four bytes: `square` in metres, `step` in
metres, `kinds`, and for each square [i, k, houses, corners]. Columns for all houses follow, square by square:
base and height in steps (int16), then corners, kind, seed, and the wall and roof colour as an index into `inks`
(uint8 each, 0 for none), and at last the corners as x and z in steps (int16). The first corner of a house counts
from the north-west corner of its square, and each other one from the corner before.
"""
import argparse
from collections import defaultdict
from concurrent.futures import ProcessPoolExecutor
import gzip
import json
from pathlib import Path
import re
import struct

import numpy as np
import shapely as sh

from .far_view import FILE, SQUARE, read_skyline
from .geo import compact, write

NAME = 'houses.rc'
STEP = .25
# Corners that a wall would miss by less than so many metres go.
TOLERANCE = .9
# Sheds smaller than this many square metres are no houses from the air.
SMALLEST = 24
# The number of corners is one byte.
MOST = 250


def rgb(value):
    """A colour as three numbers of 0 to 15, or none. `value` is #rrggbb or a number."""
    if value is None:
        return None
    n = int(re.sub('^#', '', value), 16) if isinstance(value, str) else int(value)
    return tuple(min(15, round((n >> s & 255)/17)) for s in (16, 8, 0))


def houses(path):
    """The houses of one square, the largest first: [base, height, kind, seed, wall, roof, corners]."""
    _, i, k = FILE.fullmatch(path.name).groups()
    left, top = int(i)*SQUARE, int(k)*SQUARE
    rows = [row for tile in read_skyline(gzip.decompress(path.read_bytes()))[0].values() for row in tile]
    if not rows:
        return int(i), int(k), []
    corners = [np.reshape(row[3], (-1, 2)) for row in rows]
    # One call for all houses. A ring needs its first corner again at the end.
    closed = [np.vstack((ring, ring[:1])) for ring in corners]
    shapes = sh.polygons(sh.linearrings(np.concatenate(closed), indices=np.repeat(np.arange(len(rows)), [len(r) for r in closed])))
    for n in np.flatnonzero(~sh.is_valid(shapes)):
        mended = shapes[n].buffer(0)
        shapes[n] = max(getattr(mended, 'geoms', [mended]), key=lambda p: p.area)
    areas = sh.area(shapes)
    outlines = sh.orient_polygons(sh.polygons(sh.get_exterior_ring(sh.simplify(shapes, TOLERANCE))))
    out = []
    for (base, height, kind, _, _, *rest), outline, area in zip(rows, outlines, areas):
        if not area >= SMALLEST or height-base < 2:
            continue
        points = np.round((sh.get_coordinates(outline)[:-1]-(left, top))/STEP).astype(int)
        points = points[np.any(points != np.roll(points, 1, axis=0), axis=1)]
        if len(points) < 3 or len(points) > MOST:
            continue
        colour = rest[4] if len(rest) > 4 else None
        out.append((round(base/STEP), round((height-base)/STEP), kind, ((rest[0] if rest else 0) or 0) % 251,
                    rgb(colour[0]) if colour else None, rgb(colour[2]) if colour else None, points, area))
    return int(i), int(k), sorted(out, key=lambda h: -h[7])


def gather(city):
    kinds, inks, squares = {}, {}, []
    columns = defaultdict(list)
    paths = sorted(p for p in city.iterdir() if p.name.startswith('skyline-'))
    with ProcessPoolExecutor(3) as pool:
        for i, k, rows in pool.map(houses, paths, chunksize=6):
            if not rows:
                continue
            squares.append([i, k, len(rows), sum(len(r[6]) for r in rows)])
            for base, height, kind, seed, wall, roof, points, _ in rows:
                columns['base'].append(base)
                columns['height'].append(height)
                columns['count'].append(len(points))
                columns['kind'].append(kinds.setdefault(kind, len(kinds)))
                columns['seed'].append(seed)
                for name, ink in (('wall', wall), ('roof', roof)):
                    columns[name].append(0 if ink is None else inks.setdefault(ink, len(inks)+1))
                steps = np.vstack((points[:1], np.diff(points, axis=0)))
                columns['x'].append(steps[:, 0])
                columns['z'].append(steps[:, 1])
    if len(inks) > 255:
        raise ValueError(f'{len(inks)} colours do not fit in a byte')
    head = compact(dict(version=1, square=SQUARE, step=STEP, kinds=[*kinds], inks=[*inks], squares=squares))
    head += b' '*(-len(head) % 4)
    wide = b''.join(np.asarray(columns[n], '<i2').tobytes() for n in ('base', 'height'))
    thin = b''.join(np.asarray(columns[n], 'u1').tobytes() for n in ('count', 'kind', 'seed', 'wall', 'roof'))
    corners = b''.join(np.concatenate(columns[n]).astype('<i2').tobytes() for n in ('x', 'z'))
    thin += b'\0'*(len(thin) % 2)
    return b'RCH1'+struct.pack('<I', len(head))+head+wide+thin+corners, len(columns['base']), sum(s[3] for s in squares)


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('city', type=Path)
    parser.add_argument('--out', type=Path, help='Write only the list, and to this folder')
    args = parser.parse_args()
    data, count, corners = gather(args.city)
    packed = gzip.compress(data, compresslevel=9, mtime=0)
    # A stage shares its files with others. `write` replaces a file and never changes one.
    write((args.out or args.city)/NAME, packed)
    if not args.out:
        meta = json.loads((args.city/'city.json').read_bytes())
        meta['extras'] = [*(e for e in meta.get('extras', []) if e != NAME), NAME]
        write(args.city/'city.json', compact(meta))
    print(f'{count} houses, {corners} corners, {len(packed)/1e6:.2f} MB, {len(data)/1e6:.1f} MB unpacked')


if __name__ == '__main__':
    main()
