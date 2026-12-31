"""List every house of a finished city in one small file for the view from above.

    python -m compiler.far_houses CITY [--out FOLDER]

Writes houses.rc from the skyline squares and lists it in CITY/city.json, and in the
release.json beside a stage. scripts/build.py and scripts/stage_region.py do this for every city, and
qa/far_houses.py checks it. The squares themselves are fifty
times as large, because they hold every roof and wall. From a kilometre up an outline and a height are enough.

A church would be a box as high as its spire. A house whose roof lies far below its top becomes up to four steps instead,
each a house of its own that stands on the one below.

The file is gzip. It starts with RCH1 and the length of a head in JSON, padded to four bytes: `square` in metres, `step` in
metres, `kinds`, and for each square [i, k, houses, corners]. Columns for all houses follow, square by square:
base and height in steps (int16), then corners, kind, seed, and the wall and roof colour as an index into `inks`
(uint8 each, 0 for none), and at last the corners as x and z in steps (int16). The first corner of a house counts
from the north-west corner of its square, and each other one from the corner before.
"""
import argparse
import base64
from collections import defaultdict
from concurrent.futures import ProcessPoolExecutor
import gzip
import hashlib
import json
from pathlib import Path
import re
import struct

import numpy as np
import shapely as sh

from .far_view import FILE, SQUARE, read_skyline
from .geo import T, compact, write
from .own_city import own_city

NAME = 'houses.rc'
STEP = .25
# Corners that a wall would miss by less than so many metres go.
TOLERANCE = .9
# Sheds smaller than this many square metres are no houses from the air.
SMALLEST = 24
# The number of corners is one byte.
MOST = 250
# A house is cut when its roof lies so many metres below its top in the middle, and by such a share of its height.
SLACK, SHARE = 5, .22
STEPS = 4
# The smallest step that is seen, in square metres. Windows end where a spire begins.
TIP = 5
SPIRES = {'civic', 'jugend', 'classic'}


def rgb(value):
    """A colour as three numbers of 0 to 15, or none. `value` is #rrggbb or a number."""
    if value is None:
        return None
    n = int(re.sub('^#', '', value), 16) if isinstance(value, str) else int(value)
    return tuple(min(15, round((n >> s & 255)/17)) for s in (16, 8, 0))


def mesh(text, wide, key):
    """The triangles of a house in metres on the map: n x 3 x (x, height, z)."""
    i, k = map(int, key.split('_'))
    tri = np.frombuffer(base64.b64decode(text), '<i4' if wide else '<i2').reshape(-1, 3, 3)*.01
    return tri+((i+.5)*T, 0, (k+.5)*T)


def above(tri, level):
    """What of the triangles lies higher than a level, seen from above."""
    out = []
    for t in tri[tri[:, :, 1].max(1) > level]:
        ring = []
        for a, b in zip(t, np.roll(t, -1, axis=0)):
            if a[1] >= level:
                ring.append(a[[0, 2]])
            if (a[1] < level) != (b[1] < level):
                ring.append((a+(b-a)*(level-a[1])/(b[1]-a[1]))[[0, 2]])
        if len(ring) > 2:
            out.append(sh.Polygon(ring))
    return sh.union_all([p for p in out if p.is_valid and p.area > .01], grid_size=.05) if out else sh.Polygon()


def stacked(tri, base, top):
    """A tapering house as steps: [foot, head, outline], the lowest without an outline, or nothing if one box will do."""
    a, b, c = tri[:, 0], tri[:, 1], tri[:, 2]
    flat = np.abs((b-a)[:, 0]*(c-a)[:, 2]-(b-a)[:, 2]*(c-a)[:, 0])/2
    if flat.sum() < 1:
        return []
    # A mesh has its floor too, if at all, at the foot. It does not count as a roof.
    roof = tri[:, :, 1].mean(1) > base+1.5
    if not (flat*roof).sum() > 1:
        return []
    slack = top-np.average(tri[:, :, 1].mean(1), weights=flat*roof)
    if slack < SLACK or slack < SHARE*(top-base):
        return []
    tri, flat = tri[roof], flat[roof]
    levels = np.linspace(base+2, top, 26)[:-1]
    areas = shares(np.sort(tri[:, :, 1], axis=1), levels) @ flat

    def air(cuts):
        ends = [*sorted(cuts), len(levels)]
        return sum((areas[i:j].max()-areas[i:j]).sum() for i, j in zip(ends, ends[1:]))
    # Cut where the boxes then hold the least air, as long as that saves something.
    cuts, held = [0], air([0])
    while len(cuts) < STEPS:
        best = min((at for at in range(1, len(levels)) if all(abs(at-c) > 1 for c in cuts)), key=lambda at: air([*cuts, at]), default=None)
        if best is None or held-air([*cuts, best]) < .06*areas.sum():
            break
        cuts.append(best)
        held = air(cuts)
    cuts.sort()
    if len(cuts) < 2:
        return []
    ends = [*cuts[1:], len(levels)]
    # The outline at a third of the step, so that a slope is as often outside the box as inside.
    return [(levels[i] if i else base, levels[j] if j < len(levels) else top, above(tri, levels[i+(j-i)//3]) if i else None) for i, j in zip(cuts, ends)]


def shares(heights, levels):
    """The share of each triangle above each level. `heights` has the three of a triangle in order."""
    low, middle, high = (heights[None, :, n] for n in range(3))
    level = levels[:, None]
    wide = np.maximum(high-low, 1e-9)
    upper = np.clip(high-level, 0, None)**2/(wide*np.maximum(high-middle, 1e-9))
    lower = 1-np.clip(level-low, 0, None)**2/(wide*np.maximum(middle-low, 1e-9))
    return np.where(level >= high, 0, np.where(level <= low, 1, np.where(level >= middle, upper, lower)))


def houses(path):
    """The houses of one square, the largest first: [base, height, kind, seed, wall, roof, corners]."""
    _, i, k = FILE.fullmatch(path.name).groups()
    left, top = int(i)*SQUARE, int(k)*SQUARE
    found = [(key, row) for key, tile in read_skyline(gzip.decompress(path.read_bytes()))[0].items() for row in tile]
    rows = [row for _, row in found]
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

    def keep(base, height, kind, rest, outline, area):
        points = np.round((sh.get_coordinates(outline)[:-1]-(left, top))/STEP).astype(int)
        points = points[np.any(points != np.roll(points, 1, axis=0), axis=1)]
        if len(points) < 3 or len(points) > MOST:
            return
        colour = rest[4] if len(rest) > 4 else None
        out.append((round(base/STEP), round((height-base)/STEP), kind, ((rest[0] if rest else 0) or 0) % 251,
                    rgb(colour[0]) if colour else None, rgb(colour[2]) if colour else None, points, max(height-base, area**.5)))

    for (key, _), (base, height, kind, _, _, *rest), outline, area in zip(found, rows, outlines, areas):
        if not area >= SMALLEST or height-base < 2:
            continue
        steps = stacked(mesh(rest[3], len(rest) > 5 and rest[5], key), base, height) if len(rest) > 3 and rest[3] and height-base > 9 else []
        if not steps:
            keep(base, height, kind, rest, outline, area)
        for foot, head, shape in steps:
            for part in [outline] if shape is None else getattr(shape, 'geoms', [shape]):
                if part.geom_type == 'Polygon' and part.area >= TIP:
                    simple = outline if shape is None else sh.orient_polygons(sh.simplify(sh.Polygon(part.exterior), TOLERANCE/2))
                    keep(foot, head, 'works' if shape is not None and kind in SPIRES else kind, rest, simple, part.area)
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


def save(city, files=None, out=None):
    """Write the list of a finished city, and note it in its manifest and in the `files` of a release. With `out` only the list goes there."""
    data, count, corners = gather(city)
    packed = gzip.compress(data, compresslevel=9, mtime=0)
    # A stage shares its files with others. `write` replaces a file and never changes one.
    write((out or city)/NAME, packed)
    if not out:
        meta = json.loads((city/'city.json').read_bytes())
        meta['extras'] = [*(e for e in meta.get('extras', []) if e != NAME), NAME]
        write(city/'city.json', compact(meta))
        if files is not None:
            files.update({name: hashlib.sha256((city/name).read_bytes()).hexdigest() for name in (NAME, 'city.json')})
    return f'{count} houses, {corners} corners, {len(packed)/1e6:.2f} MB, {len(data)/1e6:.1f} MB unpacked'


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('city', type=own_city, help='A folder of its own, not a link')
    parser.add_argument('--out', type=Path, help='Write only the list, and to this folder')
    args = parser.parse_args()
    release = args.city.parent/'release.json'
    if args.out or not release.exists():
        print(save(args.city, out=args.out))
        return
    from scripts.city_release_v3 import marker
    files = json.loads(release.read_bytes())['files']
    print(save(args.city, files))
    write(release, marker(files))


if __name__ == '__main__':
    main()
