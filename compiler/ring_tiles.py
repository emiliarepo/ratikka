"""Small offline terrain strips beyond the public street survey."""
import base64
from contextlib import ExitStack
import gzip
import json

import numpy as np
import rasterio
from rasterio.warp import reproject, Resampling, transform_bounds
import shapely as sh

from compiler.sources.ring_ground import BASE, NORTH, HASHES, acquire
from .geo import T, ORIGIN, pack, write, compact
from .objects import centimetres, encode


def sample(sheets, i, k):
    x, y = ORIGIN[0]+i*T, ORIGIN[1]-k*T
    transform = rasterio.Affine(1, 0, x-.5, 0, -1, y+.5)
    heights = np.full((T+1, T+1), np.nan, np.float32)
    for bounds, sheet in sheets:
        if not bounds.intersects(sh.box(x, y-T, x+T, y)):
            continue
        reproject(rasterio.band(sheet, 1), heights, dst_transform=transform,
                  dst_crs=3879, init_dest_nodata=False, resampling=Resampling.bilinear)
    if not np.isfinite(heights).all():
        raise ValueError(f'No Ring Rail ground for tile {i}_{k}')
    return heights


def strip(output, base, extra, branches):
    meta = json.loads((output/'city.json').read_text())
    existing = set(meta['cells'])
    cells = set()
    for points in branches:
        for x, z in points[::8, ::2]:
            if z > meta['bounds'][1]+T:
                continue
            cells.update((int(x//T)+a, int(z//T)+b) for a in range(-1, 2) for b in range(-1, 2))
    files = [acquire(base/name, HASHES[name], True) for name in BASE]
    files.extend(acquire(extra/name, sha, True) for name, sha in NORTH.items())
    # No street survey here. Only authored platform decks admit pedestrians.
    empty = encode(np.zeros((T+2, T+2), 'u1'))
    blocked = encode(np.packbits(np.ones((T+1, T+1), 'u1'), bitorder='little'))
    with ExitStack() as stack:
        sheets = []
        for path in files:
            src = stack.enter_context(rasterio.open(path))
            sheets.append((sh.box(*transform_bounds(src.crs, 3879, *src.bounds)), src))
        # Reprojection rounds individual tiles independently. Reuse shared
        # edges after centimetre quantisation, including the corner sample.
        east_edges, south_edges = {}, {}
        for i, k in sorted(cells):
            key = f'{i}_{k}'
            if key in existing:
                continue
            h = sample(sheets, i, k)
            if f'{i}_{k+1}' in existing:
                with gzip.open(output/'tiles'/f'{i}_{k+1}.rc') as stream:
                    row = np.frombuffer(base64.b64decode(json.load(stream)['h']), '<i2')[:T+1]
                h[-1] = row/100
            if (i-1, k) in east_edges:
                h[:, 0] = east_edges[i-1, k]
            if (i, k-1) in south_edges:
                h[0] = south_edges[i, k-1]
            heights = centimetres(h)
            packed = np.frombuffer(base64.b64decode(heights), '<i2').reshape(T+1, T+1)
            east_edges[i, k] = packed[:, -1]/100
            south_edges[i, k] = packed[-1]/100
            pack(output/'tiles'/f'{key}.rc', dict(version=1, i=i, k=k, factor=1, h=heights,
                 ground=empty, blocked=blocked, walls=[], buildings=[], plants=[], props=[], paths=[], roads=[], rails=[]))
            meta['cells'].append(key)
            meta['bounds'][1] = min(meta['bounds'][1], k*T)
    meta['partial'] = True
    write(output/'city.json', compact(meta))


def extend_horizon(output, old_north):
    """Align the 8 m fallback grid with the expanded local cell index."""
    meta = json.loads((output/'city.json').read_text())
    west, north, east, south = meta['bounds']
    with gzip.open(output/'horizon.rc') as stream:
        horizon = json.load(stream)
    step = horizon['step']
    cols = (east-west)//step+1
    old_rows = (south-old_north)//step+1
    rows = (south-north)//step+1
    h = np.full((rows, cols), -200, '<i2')
    material = np.full((rows, cols), 255, 'u1')
    for grid, field in [(h, 'h'), (material, 'ground')]:
        grid[-old_rows:] = np.frombuffer(base64.b64decode(horizon[field]), grid.dtype).reshape(old_rows, cols)
    for key in meta['cells']:
        i, k = map(int, key.split('_'))
        if k*T >= old_north:
            continue
        with gzip.open(output/'tiles'/f'{key}.rc') as stream:
            tile = json.load(stream)
        x, z = (i*T-west)//step, (k*T-north)//step
        patch = np.frombuffer(base64.b64decode(tile['h']), '<i2').reshape(T+1, T+1)[::step, ::step]
        idx = np.s_[z:z+len(patch), x:x+len(patch)]
        h[idx] = patch
        material[idx] = 0
    horizon.update(h=encode(h), ground=encode(material))
    pack(output/'horizon.rc', horizon)
