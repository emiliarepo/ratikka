"""Cut a finished `horizon.rc` into squares that the client loads one at a time.

    python -m compiler.far_view CITY [--out FOLDER]

Replaces CITY/horizon.rc by a short index, writes `land-I-K.rc` and `skyline-I-K.rc` for each square,
and lists them in CITY/city.json, and in the release.json beside a stage. With --out the new files go to
FOLDER and CITY stays as it is. Every height, ground, house and tree keeps its value.

Read the far view of any city with `whole`, which puts the squares together again, and write a changed one
with `save`. Steps of a bake may work on the one file, and this runs last.

A land square has its own samples of the 8 m ground as bit planes. A skyline square starts with the
bytes RCS1 and the length of a list in JSON: the key of each tile, the bytes of its houses and the
numbers of its trees. The trees of all tiles follow, then the houses, so that the numbers stay aligned.
"""
import argparse
import base64
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
import gzip
import hashlib
import json
from pathlib import Path
import re
import struct

import numpy as np

from .geo import compact, pack, write
from .own_city import own_city

FILE = re.compile(r'(land|skyline)-(-?\d+)-(-?\d+)\.rc')
TILE = 192
# Metres along a square. Eight tiles, or 192 samples of the ground.
SQUARE = 8*TILE
MAGIC = b'RCS1'
# A track this far from the ground has a street of its own below it. Traffic asks at every fourth point.
RAISED, EACH = 3.5, 4


def fold(grid):
    """The bit planes that `readPlanes` in src/town/ground/elevations.ts undoes."""
    delta = grid.astype('<i2')
    delta[:, 1:] -= delta[:, :-1].copy()
    delta[1:] -= delta[:-1].copy()
    folded = ((delta << 1) ^ (delta >> 15)).astype('uint16').ravel()
    return b''.join(np.packbits(folded >> bit & 1, bitorder='little').tobytes() for bit in range(16))


def unfold(data, side):
    bits = np.frombuffer(data, 'uint8').reshape(16, -1)
    count = bits.shape[1]*8//side*side
    columns = np.unpackbits(bits, axis=1, count=count, bitorder='little').astype('uint16')
    values = (columns << np.arange(16, dtype='uint16')[:, None]).sum(axis=0, dtype='uint16')
    signed = ((values >> 1) ^ -(values & 1)).view('int16').reshape(-1, side)
    return signed.cumsum(axis=0, dtype='int16').cumsum(axis=1, dtype='int16')


def grids(horizon, bounds):
    """Heights in units, centimetres in a unit, and the ground, all by row and column."""
    side = round((bounds[2]-bounds[0])/horizon['step'])+1
    ground = np.frombuffer(base64.b64decode(horizon['ground']), 'uint8').reshape(-1, side)
    if 'planes' in horizon:
        if horizon['side'] != side:
            raise ValueError('The far ground does not fit the city')
        heights, unit = unfold(base64.b64decode(horizon['planes']), side), horizon['unit']
    else:
        heights = np.frombuffer(base64.b64decode(horizon['h']), '<i2').reshape(-1, side)
        unit = int(np.gcd.reduce(heights, axis=None)) or 1
        heights = heights//unit
    if heights.shape != ground.shape or len(ground) != round((bounds[3]-bounds[1])/horizon['step'])+1:
        raise ValueError('The far ground does not fit the city')
    return heights, unit, ground


def spans(first, count, size):
    """Squares along one side: number, and first and last sample of the grid."""
    for n in range(first//size, (first+count-1)//size+1):
        yield n, max(0, n*size-first), min(count, (n+1)*size-first)


def lands(heights, unit, ground, bounds, step):
    size = SQUARE//step
    rows, columns = heights.shape
    for k, top, bottom in spans(round(bounds[1]/step), rows, size):
        for i, left, right in spans(round(bounds[0]/step), columns, size):
            part = np.s_[top:bottom, left:right]
            yield i, k, dict(version=1, side=right-left, unit=unit,
                             planes=base64.b64encode(fold(heights[part])).decode(),
                             ground=base64.b64encode(ground[part].tobytes()).decode())


def raised(routes, heights, unit, bounds, step):
    """The points of each tram route that are far above or below the ground, as [first, end] pairs."""
    h, found = heights.astype('int64')*unit, {}
    rows, columns = h.shape
    for key, route in routes.items():
        if not key[0].isdigit():
            continue
        x, y, z = np.array(route['points'][::EACH], dtype='float64').T
        u, v = (x-bounds[0])/step, (z-bounds[1])/step
        i, j = np.floor(u).astype(int), np.floor(v).astype(int)
        inside = (i >= 0) & (j >= 0) & (i < columns-1) & (j < rows-1)
        a, b = np.where(inside, i, 0), np.where(inside, j, 0)
        s, t = u-i, v-j
        low = ((h[b, a]*(1-s)+h[b, a+1]*s)*(1-t)+(h[b+1, a]*(1-s)+h[b+1, a+1]*s)*t)*.01
        high = inside & ~(np.abs(y-low) < RAISED)
        edges = np.flatnonzero(np.diff(np.concatenate(([0], high.astype(int), [0]))))
        if len(edges):
            found[key] = edges.reshape(-1, 2).tolist()
    return found


def skylines(horizon):
    squares = defaultdict(list)
    for key in sorted({*horizon['skyline'], *horizon.get('crowns', {})}):
        i, k = map(int, key.split('_'))
        squares[i//8, k//8].append(key)
    for (i, k), keys in sorted(squares.items()):
        trees = [base64.b64decode(horizon.get('crowns', {}).get(key, '')) for key in keys]
        # An empty list of houses is not the same as none.
        houses = [compact(horizon['skyline'][key]) if key in horizon['skyline'] else b'' for key in keys]
        head = compact([[key, len(sky), len(crown)//2] for key, sky, crown in zip(keys, houses, trees)])
        head += b' '*(len(head) % 2)
        yield i, k, MAGIC+struct.pack('<I', len(head))+head+b''.join(trees)+b''.join(houses)


def read_skyline(data):
    if data[:4] != MAGIC:
        raise ValueError('Not a skyline square')
    at = 8+struct.unpack('<I', data[4:8])[0]
    entries, skyline, crowns = json.loads(data[8:at]), {}, {}
    for key, _, count in entries:
        if count:
            crowns[key] = base64.b64encode(data[at:at+2*count]).decode()
        at += 2*count
    for key, size, _ in entries:
        if size:
            skyline[key] = json.loads(data[at:at+size])
        at += size
    return skyline, crowns


def unpack(path):
    return json.loads(gzip.decompress(path.read_bytes()))


def cut(city, out=None):
    """Write the squares of a city, also of one that has them already. Returns their names."""
    out = out or city
    horizon, meta = whole(city), json.loads((city/'city.json').read_text())
    bounds, step = meta['bounds'], horizon['step']
    heights, unit, ground = grids(horizon, bounds)
    index = dict(version=2, step=step, square=SQUARE,
                 raised=raised(unpack(city/'paths.rc')['routes'], heights, unit, bounds, step))
    out.mkdir(parents=True, exist_ok=True)
    for old in out.iterdir():
        if FILE.fullmatch(old.name):
            old.unlink()

    def land(job):
        i, k, square = job
        pack(out/f'land-{i}-{k}.rc', square)
        return f'land-{i}-{k}.rc'

    def skyline(job):
        i, k, square = job
        write(out/f'skyline-{i}-{k}.rc', gzip.compress(square, compresslevel=9, mtime=0))
        return f'skyline-{i}-{k}.rc'

    with ThreadPoolExecutor(2) as pool:
        names = [*pool.map(land, lands(heights, unit, ground, bounds, step)), *pool.map(skyline, skylines(horizon))]
    pack(out/'horizon.rc', index)
    meta['extras'] = [name for name in meta['extras'] if not FILE.fullmatch(name)]+names
    write(out/'city.json', compact(meta))
    return names


def squares(city):
    """The files of the far view beside its index."""
    return sorted(path.name for path in city.iterdir() if FILE.fullmatch(path.name))


def whole(city, houses=True):
    """The far view of a city as one dictionary with plain heights in centimetres, however it is stored. Without `houses` it has the ground alone and takes seconds."""
    horizon, meta = unpack(city/'horizon.rc'), json.loads((city/'city.json').read_text())
    if horizon.get('version', 1) == 1:
        if 'planes' in horizon:
            heights, unit, _ = grids(horizon, meta['bounds'])
            horizon = {'version': 1, 'step': horizon['step'], 'h': base64.b64encode((heights*unit).astype('<i2').tobytes()).decode(),
                       **{name: value for name, value in horizon.items() if name not in ('version', 'step', 'side', 'unit', 'planes')}}
        return horizon
    step = horizon['step']
    x, z, x1, z1 = meta['bounds']
    shape, size = (round((z1-z)/step)+1, round((x1-x)/step)+1), horizon['square']//step
    heights, ground, filled = np.zeros(shape, '<i2'), np.zeros(shape, 'uint8'), 0
    skyline, crowns = {}, {}
    for name in squares(city) if houses else [name for name in squares(city) if name.startswith('land')]:
        kind, i, k = FILE.fullmatch(name).groups()
        if kind == 'skyline':
            sky, trees = read_skyline(gzip.decompress((city/name).read_bytes()))
            skyline.update(sky)
            crowns.update(trees)
            continue
        square = unpack(city/name)
        h = unfold(base64.b64decode(square['planes']), square['side'])
        top, left = max(0, int(k)*size-round(z/step)), max(0, int(i)*size-round(x/step))
        part = np.s_[top:top+len(h), left:left+square['side']]
        heights[part] = h*square['unit']
        ground[part] = np.frombuffer(base64.b64decode(square['ground']), 'uint8').reshape(h.shape)
        filled += h.size
    if filled != heights.size:
        raise ValueError(f'{city} lacks squares of its far ground')
    return dict(version=1, step=step, h=base64.b64encode(heights.tobytes()).decode(),
                ground=base64.b64encode(ground.tobytes()).decode(), skyline=skyline, crowns=crowns)


def record(city, files):
    """Note the digests of the far view in the `files` of a release."""
    names = squares(city) if unpack(city/'horizon.rc').get('version', 1) != 1 else []
    for name in [name for name in files if FILE.fullmatch(name)]:
        del files[name]
    for name in ('city.json', 'horizon.rc', *names):
        files[name] = hashlib.sha256((city/name).read_bytes()).hexdigest()


def save(city, horizon, files):
    """Write a changed far view in the form that the city has."""
    split = unpack(city/'horizon.rc').get('version', 1) != 1
    pack(city/'horizon.rc', horizon)
    if split:
        cut(city)
    record(city, files)
    # The list of all houses is made from the squares, so it follows them.
    if (city/'houses.rc').exists():
        from . import far_houses
        far_houses.save(city, files)


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('city', type=own_city, help='A folder of its own, not a link')
    parser.add_argument('--out', type=Path)
    args = parser.parse_args()
    names, out, release = cut(args.city, args.out), args.out or args.city, args.city.parent/'release.json'
    if not args.out and release.exists():
        from scripts.city_release_v3 import marker
        files = json.loads(release.read_bytes())['files']
        record(args.city, files)
        write(release, marker(files))
    size = lambda kind: sum((out/name).stat().st_size for name in names if name.startswith(kind))/1e6
    print(f"{len(names)} squares: land {size('land'):.1f} MB, skyline {size('skyline'):.1f} MB")


if __name__ == '__main__':
    main()
