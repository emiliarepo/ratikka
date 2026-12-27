"""Add 32 m relief to the horizon index of a finished city.

    python -m compiler.region_relief CITY [--out FOLDER]

Read each packed square once. With --out only FOLDER/horizon.rc is written.
"""
import argparse
import base64
import gzip
import hashlib
import json
from pathlib import Path

import numpy as np

from compiler.far_view import FILE, SQUARE, TILE, read_skyline, squares, unfold, unpack
from compiler.geo import pack, write

STEP = 32


def relief(city, bounds):
    x, z, east, south = map(int, bounds)
    rows, cols = (south-z)//STEP+1, (east-x)//STEP+1
    image = np.zeros((rows, cols, 2), 'uint8')
    height, cover = image[:, :, 0], image[:, :, 1]
    wood = np.zeros_like(height)
    filled = 0
    for name in squares(city):
        kind, i, k = FILE.fullmatch(name).groups()
        if kind == 'land':
            data = unpack(city/name)
            h = unfold(base64.b64decode(data['planes']), data['side'])
            land = np.frombuffer(base64.b64decode(data['ground']), 'uint8').reshape(h.shape)[::4, ::4]
            h = h[::4, ::4].astype('int32')*data['unit']
            r, c = max(0, (int(k)*SQUARE-z)//STEP), max(0, (int(i)*SQUARE-x)//STEP)
            part = np.s_[r:r+len(h), c:c+h.shape[1]]
            height[part] = np.where((land == 255) | (h <= 0), 0, np.clip(16+(h+25)//50, 17, 255))
            wood[part] = np.where(land == 2, 10, np.where(land == 3, 4, 0))
            filled += h.size
            continue
        sky, trees = read_skyline(gzip.decompress((city/name).read_bytes()))
        for key, raw in trees.items():
            a, b = map(int, key.split('_'))
            tx, _, tz, tall, _ = np.frombuffer(base64.b64decode(raw), '<i2').reshape(-1, 5).astype('int32').T
            u = (tx+100*(a*TILE-x+STEP//2))//(100*STEP)
            v = (tz+100*(b*TILE-z+STEP//2))//(100*STEP)
            inside = (u >= 0) & (v >= 0) & (u < cols) & (v < rows)
            np.maximum.at(wood, (v[inside], u[inside]), (tall[inside]//100).clip(0, 63).astype('uint8'))
        for buildings in sky.values():
            for base, top, _, ring, *_ in buildings:
                if not ring or top-base < 6:
                    continue
                u = round((sum(ring[::2])*2/len(ring)-x)/STEP)
                v = round((sum(ring[1::2])*2/len(ring)-z)/STEP)
                if 0 <= u < cols and 0 <= v < rows:
                    cover[v, u] = max(int(cover[v, u]), 128+min(127, round(top-base-1.8)))
    if filled != height.size:
        raise ValueError('Missing land squares')
    np.maximum(cover, wood, out=cover)
    cover[height == 0] = 0
    return base64.b64encode(image.tobytes()).decode()


def add(city, out=None):
    index = unpack(city/'horizon.rc')
    if index['version'] != 2 or index['step'] != 8:
        raise ValueError('Expected finished 8 m land squares')
    index['relief'] = relief(city, json.loads((city/'city.json').read_bytes())['bounds'])
    path = (out or city)/'horizon.rc'
    pack(path, index)
    release = city.parent/'release.json'
    if out is None and release.exists():
        from scripts.city_release_v3 import marker
        files = json.loads(release.read_bytes())['files']
        files[path.name] = hashlib.sha256(path.read_bytes()).hexdigest()
        write(release, marker(files))
    return path


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('city', type=Path)
    parser.add_argument('--out', type=Path)
    args = parser.parse_args()
    path = add(args.city, args.out)
    print(path, path.stat().st_size)
