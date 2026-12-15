"""Replay planting and RC packing on bounded fixtures from a prepared city."""
from base64 import b64decode
from collections import defaultdict
import gzip
import hashlib
import json
from pathlib import Path
from tempfile import TemporaryDirectory
from time import perf_counter
from types import SimpleNamespace

import numpy as np
from shapely import LineString, box

from compiler.geo import Feature, GEODATA, GRID, Layer, OUT, T, X0, Z0, pack, xz
from compiler.space import Space
from compiler.terrain import Land, completed_water


def coastline():
    with (GEODATA/'osm/features.jsonl').open() as source:
        for record in source:
            if 'coastline' in record:
                key, tags, coords = json.loads(record)
                if key.startswith('w') and tags.get('natural') == 'coastline':
                    yield Feature(key, LineString(xz(coords)), tags)


def fixture():
    land = Land.__new__(Land)
    land.sea, _, _ = completed_water(Layer(coastline()))
    # Touch only the sampled windows of the city grids.
    land.h = np.zeros(GRID, dtype='float32')
    space = Space.__new__(Space)
    space.city = SimpleNamespace(land=land, tracks=Layer([]), platforms=Layer([]), buildings=Layer([]))
    space.greens = Layer([])
    space.plants = defaultdict(list)
    space.ground = np.zeros(GRID, dtype='uint8')
    space.forbid = np.zeros(GRID, dtype=bool)
    return space


def replay(space, key, output):
    with gzip.open(OUT/'tiles'/f'{key}.rc') as source:
        raw = json.load(source)
    i, k, factor = raw['i'], raw['k'], raw['factor']
    x, z = i*T, k*T
    area = np.s_[z-Z0:z-Z0+T+1, x-X0:x-X0+T+1]
    shape = (T+1, T+1)
    space.city.land.h[area] = np.frombuffer(b64decode(raw['h']), '<i2').reshape(shape)/100
    blocked = np.frombuffer(b64decode(raw['blocked']), 'uint8')
    space.forbid[area] = np.unpackbits(blocked, bitorder='little', count=(T+1)**2).reshape(shape)
    ground = np.frombuffer(b64decode(raw['ground']), 'uint8').reshape((T*factor+2,)*2)
    space.ground[area] = ground[1::factor, 1::factor]
    bounds = box(x, z, x+T, z+T)
    start = perf_counter()
    raw['plants'] = space.understory(i, k, bounds, 0 if factor == 3 else 500)
    planted = perf_counter()
    pack(output, raw)
    end = perf_counter()
    data = output.read_bytes()
    if not raw['plants'] or json.loads(gzip.decompress(data)) != raw:
        raise ValueError(f'Empty or corrupt replay of {key}')
    print(key, len(raw['plants']), len(data), hashlib.sha256(data).hexdigest(),
          f'plant={planted-start:.6f} total={end-start:.6f}')


if __name__ == '__main__':
    space = fixture()
    with TemporaryDirectory() as directory:
        for key in ('-8_-6', '-20_-22', '4_-15', '8_1', '13_-4', '-4_-8'):
            replay(space, key, Path(directory)/f'{key}.rc')
