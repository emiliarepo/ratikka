"""Find steep exterior terrain edges where the two ground surveys disagree.

Run python qa/foundation_grades.py --sources .local/sources --city web/city
for Helsinki Central. Supply --tile and --building for another packed wall.
"""
import argparse
import gzip
import json
from pathlib import Path
import sys

import numpy as np
import rasterio
from rasterio.transform import Affine
from rasterio.warp import reproject, Resampling
import shapely as sh

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from compiler.geo import CACHE, ORIGIN, OUT
from qa.perustus import PackedCity


def survey(paths, x, z):
    """Match terrain.dem's bilinear reprojection on a small vertex window."""
    h = np.full(x.shape, np.nan, dtype='float32')
    transform = Affine.translation(ORIGIN[0]+x.min()-.5, ORIGIN[1]-z.min()+.5) @ Affine.scale(1,-1)
    for path in paths:
        with rasterio.open(path) as src:
            reproject(rasterio.band(src, 1), h, dst_transform=transform, dst_crs=3879,
                      resampling=Resampling.bilinear, init_dest_nodata=False)
    return h


def conflicts(points, packed, municipal, national):
    """One-metre edges, both ends outside. Exclude slopes shared by both surveys."""
    if not all(np.isfinite(a).all() for a in (packed, municipal, national)):
        raise ValueError('Missing terrain or survey coverage along the wall')
    index = {tuple(p): i for i,p in enumerate(points)}
    rows = []
    for i,(x,z) in enumerate(points):
        for end in ((x+1,z), (x,z+1)):
            j = index.get(end)
            if j is None:
                continue
            rises = [float(a[j]-a[i]) for a in (packed, municipal, national)]
            # Screen for a 30 cm step and at least 30 cm of disputed rise.
            if round(abs(rises[0]), 2) >= .30 and abs(rises[1]-rises[2]) >= .30:
                rows.append(dict(start=points[i].tolist(), end=points[j].tolist(),
                                 riseM=dict(zip(('packed','municipal','national'),
                                                (round(r,3) for r in rises)))))
    return sorted(rows, key=lambda row: -abs(row['riseM']['packed']))


def inspect(city, sources, tile, building):
    packed = PackedCity(city)
    if tile not in packed.cells:
        raise ValueError(f'Unknown tile {tile}')
    with gzip.open(city/'tiles'/f'{tile}.rc') as src:
        rings = [r for key,r in json.load(src)['walls'] if key == building]
    if not rings:
        raise ValueError(f'No wall for {building} in {tile}')
    wall = sh.union_all([sh.Polygon(r[0],r[1:]) for r in rings])
    west,north,east,south = wall.bounds
    z,x = np.mgrid[int(np.floor(north))-5:int(np.ceil(south))+6,
                   int(np.floor(west))-5:int(np.ceil(east))+6]
    distance = sh.distance(wall, sh.points(x,z))
    outside = (distance > 0) & (distance <= 5)
    points = np.column_stack((x[outside],z[outside]))
    heights, _ = packed.sample(points)
    municipal = survey([sources/'kaari/helsinki/raw/terrain.tif'], x,z)
    national = survey(sorted((sources/'nls/2m').glob('L4133?.tif')), x,z)
    rows = conflicts(points, heights/100, municipal[outside], national[outside])
    return dict(building=building, vertices=len(points), conflicts=rows)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--city', type=Path, default=OUT)
    parser.add_argument('--sources', type=Path, default=CACHE)
    parser.add_argument('--tile', default='-2_-1')
    parser.add_argument('--building', default='b739621')
    print(json.dumps(inspect(**vars(parser.parse_args())), indent=2))
