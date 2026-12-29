"""Reuse whole fitted HSY patches. A cell groups entries on disk, never clips a shape."""
from array import array
from collections import defaultdict
from hashlib import sha256
import math
import os
from pathlib import Path
import platform
import struct
import sys
import tempfile
import time

import numpy as np
import scipy
import shapely as sh

from . import geo, robust, terrain
from .geo import Feature, T, compact
from .layout import PAVE


def version():
    key = sha256(compact([sys.version, platform.machine(), np.__version__, scipy.__version__,
                          sh.__version__, sh.geos_version, geo.LINES, geo.ORIGIN.tolist(), T]))
    for name in ('hsy_cache', 'landcover', 'geo', 'layout', 'building_heights', 'robust', 'terrain'):
        key.update(sha256(Path(__file__).with_name(name+'.py').read_bytes()).digest())
    return key


def groups(features):
    cells = defaultdict(lambda: array('I'))
    for start in range(0, len(features), 4096):
        rows = features[start:start+4096]
        bounds = sh.bounds([f.g for f in rows])
        for n, (x, z, u, v) in enumerate(bounds, start):
            # A road network can span kilometres. Give it its own key.
            if max(u-x, v-z) > 2*T:
                name = sha256(features[n].id.encode()).hexdigest()
            else:
                name = f'{int((x+u)//(2*T))}_{int((z+v)//(2*T))}'
            cells[name].append(n)
    return cells


def indexed(layers):
    """Hash each neighbour once, even when a coastline spans thousands of cells."""
    result = []
    for layer, margin in layers:
        shapes = layer.index.geometries
        hashes = np.empty(len(shapes), dtype='V32')
        for start in range(0, len(shapes), 4096):
            wkb = sh.to_wkb(shapes[start:start+4096])
            hashes[start:start+len(wkb)] = [sha256(g).digest() for g in wkb]
        result.append((layer.index, margin, hashes))
    return result


def elevation(key, land, x, z, u, v):
    # Land.height interpolates at one metre and clamps to the nearest edge.
    # The slope test also samples two metres east and south of the patch.
    h = land.h
    a, b = terrain.X0, terrain.Z0
    left = min(h.shape[1]-1, max(0, math.floor(x-a)))
    top = min(h.shape[0]-1, max(0, math.floor(z-b)))
    right = min(h.shape[1], max(1, math.ceil(u+2-a)+1))
    bottom = min(h.shape[0], max(1, math.ceil(v+2-b)+1))
    key.update(compact([a, b, h.dtype.str, h.shape, left, top, right, bottom]))
    key.update(h[top:bottom, left:right].tobytes())


def fingerprint(base, rows, land, cutters, paving):
    from .landcover import WALL

    key = base.copy()
    shapes = [f.g for f in rows]
    key.update(compact([(f.id, f.p) for f in rows]))
    for data in sh.to_wkb(shapes):
        key.update(data)
    x, z, u, v = sh.total_bounds(shapes)
    if any(f.get('material') == PAVE for f in rows):
        # _to_walls can move the edge before any of the other queries.
        cutters = cutters + paving
        x, z, u, v = x-WALL, z-WALL, u+WALL, v+WALL
        elevation(key, land, x, z, u, v)
    for index, d, hashes in cutters:
        # Keep the query order of Layer.near, including neighbours whose centre lies outside.
        idx = np.sort(index.query(sh.box(x-d, z-d, u+d, v+d)))
        key.update(compact([d, len(idx)]))
        key.update(hashes[idx])
    return key.digest()


def encode(key, results):
    # The fit can drop a patch or change its shape and material. All other fields come from the source.
    data = bytearray()
    for f in results:
        shape = f.g.wkb if f is not None else b''
        data.extend(struct.pack('<BI', f.get('material') if f is not None else 0, len(shape)))
        data.extend(shape)
    return sha256(key+data).digest()+data


def decode(key, data, rows):
    payload = data[32:]
    if data[:32] != sha256(key+payload).digest():
        raise ValueError('Different HSY inputs or damaged result')
    result, offset = [], 0
    for f in rows:
        material, size = struct.unpack_from('<BI', payload, offset)
        offset += 5
        if size:
            shape = sh.from_wkb(payload[offset:offset+size])
            result.append(Feature(f.id, shape, {**f.p, 'material': material}))
        else:
            result.append(None)
        offset += size
    if offset != len(payload):
        raise ValueError('Wrong HSY result length')
    return result


def save(path, key, results):
    tmp = tempfile.NamedTemporaryFile(dir=path.parent, delete=False)
    try:
        with tmp:
            tmp.write(encode(key, results))
        os.replace(tmp.name, path)
    except OSError:
        Path(tmp.name).unlink(missing_ok=True)
        raise


class FitCache:
    def __init__(self, folder, refresh=False):
        self.folder, self.refresh = Path(folder), refresh

    def fit(self, features, land, layers, surveyed, walls, run):
        """Read and publish only in the parent. Fit misses in the original global order."""
        if type(land) is not terrain.Land:
            print('HSY cache requires the terrain height grid. Fitting every patch.', flush=True)
            yield from run(features)
            return
        start = time.monotonic()
        try:
            self.folder.mkdir(parents=True, exist_ok=True)
            base = version()
        except OSError as error:
            print('HSY cache unavailable', error, flush=True)
            yield from run(features)
            return

        cutters = indexed((*layers, (land.sea, 0), (surveyed, 0)))
        _, soft, paving_layers = walls
        paving = indexed([(soft, 0), *(pair for pair in paving_layers if pair not in layers)])
        out = [None]*len(features)
        missing = np.zeros(len(features), bool)
        pending = []
        changed = 0
        for name, indices in groups(features).items():
            path = self.folder/(name+'.fit')
            rows = [features[n] for n in indices]
            key = fingerprint(base, rows, land, cutters, paving)
            if not self.refresh:
                try:
                    found = decode(key, path.read_bytes(), rows)
                except FileNotFoundError:
                    pass
                except (OSError, ValueError, struct.error, sh.errors.GEOSException):
                    changed += 1
                else:
                    for n, f in zip(indices, found, strict=True):
                        out[n] = f
                    continue
            missing[indices] = True
            pending.append((path, key, indices))

        del cutters, paving
        todo = np.flatnonzero(missing)
        print('HSY patches', len(features)-len(todo), 'reused,', len(todo), 'to fit,',
              changed, 'changed or unreadable groups in', round(time.monotonic()-start, 1), 's', flush=True)
        if not pending:
            yield from out
            return

        seen = len(robust.faults)
        faults = set()
        for n, f in zip(todo, run(features[n] for n in todo), strict=True):
            out[n] = f
            if len(robust.faults) != seen:
                faults.add(n)
                seen = len(robust.faults)
        start = time.monotonic()
        saved = 0
        writable = True
        for path, key, indices in pending:
            try:
                if not faults.isdisjoint(indices):
                    # A forced refit can discover a fault in an earlier hit.
                    path.unlink(missing_ok=True)
                elif writable:
                    save(path, key, (out[n] for n in indices))
                    saved += 1
            except OSError as error:
                print('HSY cache write failed', error, flush=True)
                writable = False
        print('HSY cache wrote', saved, 'of', len(pending), 'groups in',
              round(time.monotonic()-start, 1), 's', flush=True)
        yield from out
