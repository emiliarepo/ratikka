"""Sample the MML 2 m surface along both HSL Ring Rail track walks."""
import argparse
from contextlib import ExitStack
import csv
import json
from pathlib import Path

import numpy as np
from pyproj import Transformer
import rasterio
import shapely as sh

from compiler.sources.metro_ground import HASHES, acquire

NORTH = {
    'L4134B.tif': '1b1d9c84240daf7c9909f3257d1b06fa1977bc525afcec292862be4889e842f0',
    'L4134D.tif': '3deb1161bedba1bf61e4cc376e15c80fb4c53c639a89a34d3a58dbd88b82ecde',
    'L4134F.tif': '0ed2529f290dcb87122bae3f7690ad9af3a70221af3ae8eea26fe6dc5fac2bef',
}
BASE = ['nls/2m/L4133B.tif', 'nls/2m/L4133D.tif', 'extent/raw/L4134A.tif', 'extent/raw/L4134C.tif']
PROJECT = Transformer.from_crs(3879, 3067, always_xy=True)


def surface(sheets, xz):
    x, y = PROJECT.transform(25497000+xz[:, 0], 6673000-xz[:, 1])
    heights = np.full(len(x), np.nan)
    names = np.full(len(x), '', dtype='U7')
    for sheet in sheets:
        left, bottom, right, top = sheet.bounds
        mask = (x >= left) & (x < right) & (y > bottom) & (y <= top)
        if not mask.any():
            continue
        row, col = rasterio.transform.rowcol(sheet.transform, x[mask], y[mask])
        heights[mask] = sheet.read(1, masked=True)[row, col].filled(np.nan)
        names[mask] = Path(sheet.name).stem
    if not np.isfinite(heights).all():
        missing = xz[~np.isfinite(heights)]
        raise ValueError(f'{len(missing)} missing MML samples starting at {missing[0]}')
    return heights, names


def survey(track, sheets):
    axis = sh.LineString(track['points'])
    nodes = np.r_[0, np.cumsum(np.linalg.norm(np.diff(track['points'], axis=0), axis=1))]
    segments = track['segments']
    breaks = nodes[[seg['start'] for seg in segments]]
    stops = {stop['s']: stop['name'] for stop in track['stops']}
    # Always include exact station and portal chainages between regular probes.
    s = np.unique(np.r_[np.arange(0, axis.length, 10), axis.length, breaks, list(stops)])
    indices = np.searchsorted(breaks, s, side='right')-1
    xz = sh.get_coordinates(sh.line_interpolate_point(axis, s))
    h, names = surface(sheets, xz)
    for at, (x, z), ground, sheet, i in zip(s, xz, h, names, indices):
        seg = segments[i]
        yield (round(at, 3), round(x, 3), round(z, 3), round(ground, 3), sheet,
               seg['way'], seg['tunnel'] or '', stops.get(at, ''))


def build(base, cache, ring, offline):
    paths = [acquire(base/name, HASHES[name], True) for name in BASE]
    paths.extend(acquire(cache/name, sha, offline) for name, sha in NORTH.items())
    with ExitStack() as stack:
        sheets = [stack.enter_context(rasterio.open(path)) for path in paths]
        for line, track in json.loads(ring.read_text())['routes'].items():
            rows = list(survey(track, sheets))
            with (cache/f'{line}.csv').open('w', newline='') as stream:
                writer = csv.writer(stream)
                writer.writerow(['s', 'x', 'z', 'ground_N2000', 'sheet', 'way', 'tunnel', 'stop'])
                writer.writerows(rows)
            print(line, len(rows), 'samples,', sum(bool(r[-1]) for r in rows), 'calls')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('base', type=Path)
    parser.add_argument('cache', type=Path)
    parser.add_argument('ring', type=Path)
    parser.add_argument('--offline', action='store_true')
    args = parser.parse_args()
    build(args.base, args.cache, args.ring, args.offline)
