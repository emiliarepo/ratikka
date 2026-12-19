"""Screen packed road and walking lines against the visible ground and occupancy."""
import argparse
from base64 import b64decode
from collections import Counter
from functools import lru_cache
import gzip
import hashlib
import json
import math
from pathlib import Path
import struct

STEP = 0.5
MIN_RUN = 1.5
LEVEL_TOLERANCE = 0.6
ROAD = frozenset(('asphalt', 'roadsetts', 'concrete roadway', 'crossing',
                  'setts', 'concrete', 'gravel', 'granite', 'tracks'))
WALK = ROAD | {'asphalt pavement', 'pavement', 'decking', 'quay', 'platform',
               'curb', 'cycle', 'asphalt cycleway'}


def tile_key(x, z, size):
    return f'{math.floor(x / size)}_{math.floor(z / size)}'


def height_bytes(tile):
    """Signed little-endian centimetres from compiler or web tiles."""
    if 'hPlanes' in tile:
        from scripts.compact_tiles import unpack_heights
        if 'h' in tile:
            raise ValueError('Ambiguous tile height grids')
        return unpack_heights(tile['hPlanes']).tobytes()
    return b64decode(tile['h'], validate=True)


def decode_tile(raw, size):
    f = raw['factor']
    heights = struct.unpack(f'<{(size + 1)**2}h', height_bytes(raw))
    ground, blocked = b64decode(raw['ground']), b64decode(raw['blocked'])
    if f not in (1, 3) or len(ground) != (size*f+2)**2 or len(blocked) != math.ceil((size+1)**2 / 8):
        raise ValueError(f"Invalid ground or occupancy grid in tile {raw['i']}_{raw['k']}")
    return heights, ground, blocked, f


class City:
    def __init__(self, read):
        self.read = read
        manifest = read('city.json')
        self.meta = json.loads(manifest)
        self.manifest_hash = hashlib.sha256(manifest).hexdigest()
        self.size = self.meta['tileSize']
        self.keys = frozenset(self.meta['cells'])
        self.names = self.meta['materials']
        self.load = lru_cache(maxsize=32)(self._load)

    def _load(self, key):
        raw = json.loads(gzip.decompress(self.read(f'tiles/{key}.rc')))
        if f"{raw['i']}_{raw['k']}" != key:
            raise ValueError(f'Tile identity does not match manifest: {key}')
        return raw, decode_tile(raw, self.size)

    def at(self, x, z):
        key = tile_key(x, z, self.size)
        if key not in self.keys:
            return None
        raw, (h, g, blocked, f) = self.load(key)
        x, z = x - raw['i'] * self.size, z - raw['k'] * self.size
        ix, iz = math.floor(x), math.floor(z)
        u, v = x - ix, z - iz
        p = iz * (self.size + 1) + ix
        a, b, c, d = h[p], h[p + 1], h[p + self.size + 1], h[p + self.size + 2]
        y = a + (b-a)*u + (c-a)*v if u+v <= 1 else d + (c-d)*(1-u) + (b-d)*(1-v)
        m = g[(int(z*f)+1) * (self.size*f+2) + int(x*f)+1]
        # Runtime localSurface selects the nearest vertex, not the material texel.
        q = math.floor(z + .5) * (self.size + 1) + math.floor(x + .5)
        return self.names[m], y * .01, bool(blocked[q >> 3] & (1 << (q & 7)))


def stations(points):
    """Sample horizontal arc length, including endpoints, without inflating at vertices."""
    if len(points) < 2:
        return
    yield 0., tuple(points[0])
    start = 0.
    next_s = STEP
    for a, b in zip(points, points[1:]):
        length = math.hypot(b[0]-a[0], b[2]-a[2])
        if length == 0:
            continue
        end = start + length
        while next_s <= end:
            t = (next_s-start) / length
            yield next_s, tuple(p + t*(q-p) for p, q in zip(a, b))
            next_s += STEP
        start = end
    if next_s - STEP < start - 1e-8:
        yield start, tuple(points[-1])


def classify(city, point, allowed):
    x, expected_y, z = point
    hit = city.at(x, z)
    if hit is None:
        return 'outside-coverage'
    mat, ground_y, blocked = hit
    # The lane can be on a ramp/deck or below the ground. Do not silently
    # substitute another level's materials or collision.
    if abs(expected_y - ground_y) > LEVEL_TOLERANCE:
        return 'other-level'
    if blocked:
        return 'occupancy'
    return 'matched' if mat in allowed else 'surface'


def scan_lane(city, owner, mode, lane, points, counts):
    allowed = WALK if mode == 'walk' else ROAD
    samples = [(s, point, classify(city, point, allowed)) for s, point in stations(points)]
    counts.update(state for _, _, state in samples)
    i = 0
    while i < len(samples):
        state = samples[i][2]
        j = i + 1
        while j < len(samples) and samples[j][2] == state:
            j += 1
        # A continuous rendered surface on both sides is evidence for an
        # interruption; an endpoint or natural trail is not. Unknowns break
        # a run even when the cells on the other side happen to be present.
        if (state in ('surface', 'occupancy') and i > 0 and j < len(samples)
                and samples[i-1][2] == samples[j][2] == 'matched'):
            start, end = samples[i][0], samples[j-1][0]
            if j - i >= math.ceil(MIN_RUN / STEP):
                p = samples[(i+j-1)//2][1]
                endpoints = (samples[i-1][1], samples[j][1])
                keys = [tile_key(q[0], q[2], city.size)
                        for _, q, _ in samples[i-1:j+1]]
                yield dict(id=f'{mode}:{owner}:{lane}:{state}:{start:.1f}',
                           mode=mode, ownerTile=owner, lane=lane, kind=state,
                           lengthM=round(end - start + STEP, 2), xyz=list(p),
                           tiles=list(dict.fromkeys(keys)),
                           approachXYZ=[list(q) for q in endpoints])
        i = j


def audit(city, owners=None):
    if owners is not None and (missing := set(owners) - city.keys):
        raise ValueError(f'Owner tile(s) not present in the manifest: {", ".join(sorted(missing))}')
    tiles = sorted(set(owners) if owners is not None else city.keys)
    report = dict(manifestSHA256=city.manifest_hash, partial=city.meta.get('partial', False),
                  manifestCells=len(city.keys), ownerTiles=len(tiles), coverage={}, findings=[])
    total = {'walk': Counter(), 'road': Counter()}
    for key in tiles:
        raw, _ = city.load(key)
        for field, mode in (('paths', 'walk'), ('roads', 'road')):
            for lane, points in raw.get(field, []):
                total[mode]['lanes'] += 1
                report['findings'].extend(scan_lane(city, key, mode, lane, points, total[mode]))
    report['coverage'] = {mode: dict(counts) for mode, counts in total.items()}
    report['findings'].sort(key=lambda row: (-len(row['tiles']), -row['lengthM'], row['id']))
    return report


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('city', type=Path)
    parser.add_argument('--tile', action='append', metavar='I_K',
                        help='Check lanes owned by this tile; may repeat. Samples can cross tile boundaries.')
    args = parser.parse_args()
    report = audit(City(lambda name: (args.city / name).read_bytes()), args.tile)
    print(json.dumps(report, indent=2, allow_nan=False))


if __name__ == '__main__':
    main()
