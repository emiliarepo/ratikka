"""Measure streets that lie on the roof of a hall, where the national elevation model shows the floor of the hall.

    python compiler/sources/slabs/build.py FOLDER CITY STORE

FOLDER keeps the laser scans of the City of Helsinki, 230 MB. Needs laspy and lazrs. The scan marks the ground and
bridge decks. What stands higher than the ground that the compiler blends from both surveys belongs to the slab.
Writes compiler/overrides/street_slabs.json.
"""
import argparse
import gzip
import hashlib
import json
from pathlib import Path
import sys
import urllib.request

import numpy as np
from affine import Affine
import rasterio
from rasterio.features import shapes
from rasterio.warp import Resampling, reproject
from scipy.ndimage import binary_closing, binary_dilation, binary_opening, label
import shapely as sh

ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(ROOT))

from compiler.geo import CACHE, GEODATA, T, area_only, parts, read  # noqa: E402
from compiler.road_decks import ROADS  # noqa: E402
from compiler.street_slabs import Slab, corners, on_slab  # noqa: E402
from compiler.terrain import survey_weight  # noqa: E402
from scripts.area_store import Store  # noqa: E402
from scripts.compact_tiles import unpack_heights  # noqa: E402
from scripts.stage_region import FROZEN  # noqa: E402

OUT = ROOT/'compiler/overrides/street_slabs.json'
SCAN = 'https://ptp.hel.fi/DataHandlers/Lidar_kaikki/Default.ashx?q={}&y=2021'
SHEETS = {
    '677504a': '1234ccd12e5aeeabb6941f3e6170f9188af631c1546f72336273d5dae14c9708',
    '677504b': 'a52895346f0b2c39a80b6f02d9740101c21037c09f97d0dd5a18af9bcc8d84a6',
}
# A box in local metres and a point on each slab. Mapped bridges go on south of -4367 and north of -4607.
BOX = 7090, -4607, 7510, -4367
PLACES = [('itakeskus', (7177, -4410))]
# The finish of the slab where the city's street register has none: the brick square around the two halls of the station
# and the bus lanes beside it, as in the model of the station.
FINISH = dict(itakeskus=[
    ('SETT', [[7201.1, -4445.2], [7320.9, -4510.3], [7337.9, -4479.0], [7218.1, -4414.0]]),
    ('SETT', [[7338.7, -4523.0], [7407.3, -4560.3], [7424.5, -4528.7], [7355.8, -4491.5]]),
    ('ROAD', [[7218.1, -4414.0], [7337.9, -4479.0], [7341.7, -4472.0], [7221.9, -4406.9]]),
    ('ROAD', [[7194.3, -4457.8], [7314.1, -4522.8], [7320.9, -4510.3], [7201.1, -4445.2]]),
    ('ROAD', [[7314.1, -4522.8], [7333.2, -4533.2], [7360.8, -4482.3], [7341.7, -4472.0]]),
])
SEEN = 2, 17  # Ground and bridge deck
HIGH = 1.5    # Metres above the ground of the model that make a slab
EDGE = .2     # and that its edge still has
NARROW = 4    # Half the width of a footbridge that is no part of it
RIM = 12      # Metres from its main part that the edge can be, and a street that comes down from it
RAMP = 25
STREET = 5    # and half its width
WALL = 3      # A gap to a house is narrower than twice this
HOUSE = 100   # Square metres. A smaller one stands on the slab
NOTCH = 5     # Half of a notch in the edge that a street would fall into
STEP = 6      # Metres between two heights
PIN = 20      # How much more a point at the edge counts than one of the scan


def scan(folder, name, sha):
    path = Path(folder)/f'{name}.laz'
    if not path.exists():
        path.parent.mkdir(parents=True, exist_ok=True)
        urllib.request.urlretrieve(SCAN.format(name), path)
    with path.open('rb') as file:
        if hashlib.file_digest(file, 'sha256').hexdigest() != sha:
            raise ValueError(f'{path} differs from the recorded scan')
    return path


def returns(paths):
    """Points on the ground and on bridges in local coordinates."""
    import laspy
    a, b, c, d = BOX
    out = []
    for path in paths:
        with laspy.open(path) as file:
            for part in file.chunk_iterator(2_000_000):
                x, z = np.asarray(part.x)-25497000, 6673000-np.asarray(part.y)
                on = (x > a) & (x < c) & (z > b) & (z < d) & np.isin(part.classification, SEEN)
                out.append(np.column_stack((x[on], z[on], np.asarray(part.z)[on])))
    return np.concatenate(out)


def ground():
    """The heights that a bake starts from, out of the national model and the city survey."""
    a, b, c, d = BOX
    shape, target = (d-b+1, c-a+1), Affine(1, 0, 25497000+a-.5, 0, -1, 6673000-b+.5)

    def sample(names):
        out = np.full(shape, np.nan, 'f4')
        for name in names:
            with rasterio.open(name) as source:
                reproject(rasterio.band(source, 1), out, dst_transform=target, dst_crs=3879, resampling=Resampling.bilinear,
                          init_dest_nodata=False)
        return out
    national = sample(CACHE/name for name in read(GEODATA/'manifest.json')['dem'])
    city = sample([GEODATA/'helsinki/raw/terrain.tif'])
    return np.where(city > -100, city+(national-city)*survey_weight(np.arange(a, c+1)), national)


def medians(points):
    """The middle height in every square metre."""
    a, b, c, d = BOX
    shape = d-b+1, c-a+1
    i, k = np.rint(points[:, 0]-a).astype(int), np.rint(points[:, 1]-b).astype(int)
    cell = k*shape[1]+i
    order = np.lexsort((points[:, 2], cell))
    found, first, count = np.unique(cell[order], return_index=True, return_counts=True)
    out = np.full(shape, np.nan)
    out.ravel()[found] = points[order, 2][first+count//2]
    return out


def kept(folder, low):
    """The ground with the published heights of the tiles that a Metro station was fitted to. Every bake keeps those,
    and the ground beside them eases into its own."""
    a, b, c, d = BOX
    out = low.copy()
    for i in range(a//T, c//T+1):
        for k in range(b//T, d//T+1):
            tile = json.loads(gzip.decompress((folder/f'tiles/{i}_{k}.rc').read_bytes()))
            h, x, z = unpack_heights(tile['hPlanes'])/100, i*T, k*T
            x0, z0, x1, z1 = max(x, a), max(z, b), min(x+T, c), min(z+T, d)
            at = np.s_[z0-b:z1-b+1, x0-a:x1-a+1]
            held = h[z0-z:z1-z+1, x0-x:x1-x+1]
            out[at] = held if (i, k) in FROZEN else np.minimum(out[at], held)
    return out


def mapped(store):
    """Houses, streets for cars, and all streets and paths on the ground."""
    houses = [g.buffer(0) for _, g, p in store.near('buildings', BOX) if g.area > HOUSE and p.get('building') != 'roof']
    ways = [(g, p) for _, g, p in store.near('ways', BOX) if on_slab(p)]
    return sh.union_all(houses), sh.union_all([g for g, p in ways if p['highway'].removesuffix('_link') in ROADS]), \
        sh.union_all([g for g, _ in ways])


def outline(top, low, seed, houses, streets, ways):
    """The slab around a point, up to the houses beside it and with the halls that stand on it as holes."""
    a, b, _, _ = BOX
    seed = seed[1]-b, seed[0]-a
    above = np.where(np.isfinite(top), top-low, 0)
    wide = binary_opening(binary_closing(above > HIGH, iterations=2), iterations=NARROW)
    names, _ = label(wide)
    core = names == names[seed]
    if not wide[seed]:
        raise ValueError('No slab at the point')
    # Its rim, where the model blurs the edge of the bank. Streets go on until they are level with the ground.
    z, x = np.mgrid[b:b+top.shape[0], a:a+top.shape[1]]
    cells, far = sh.points(x, z), binary_dilation(core, iterations=RAMP)
    grown = core | (above > EDGE) & (binary_dilation(core, iterations=RIM) | far & sh.dwithin(streets, cells, STREET)) | \
        (above > HIGH) & far & sh.dwithin(ways, cells, STREET)
    names, _ = label(binary_closing(binary_opening(grown, iterations=2) | core, iterations=2))
    mask = names == names[seed]
    at = Affine.translation(a-.5, b-.5)
    shape = max((sh.Polygon(g['coordinates'][0], g['coordinates'][1:]) for g, v in shapes(mask.astype('u1'), mask, transform=at) if v),
                key=lambda g: g.area).simplify(1.)
    # The scan has no ground close to a wall.
    shape = area_only(shape.union(houses).buffer(WALL, join_style='mitre').buffer(-WALL, join_style='mitre').difference(houses))
    shape = next(g for g in parts(shape) if g.contains(sh.Point(seed[1]+a, seed[0]+b)))
    shape = area_only(shape.buffer(NOTCH).buffer(-NOTCH).difference(houses).intersection(sh.box(*BOX))).buffer(-1).buffer(1).simplify(.2)
    shape = max(parts(shape), key=lambda g: g.area)
    return sh.Polygon(shape.exterior, [r for r in shape.interiors if sh.Polygon(r).area > HOUSE])


def rim(shape, houses, low, height):
    """Points along the edge that have to lie on the ground, because it is close below."""
    line = shape.boundary
    p = sh.get_coordinates(sh.line_interpolate_point(line, np.arange(0, line.length, .5)))
    p = p[sh.distance(houses, sh.points(p)) > 1]
    k, i = np.clip(np.rint(p[:, 1]-BOX[1]).astype(int), 0, low.shape[0]-1), np.rint(p[:, 0]-BOX[0]).astype(int)
    return np.column_stack((p, low[k, i]))[np.abs(height(p)-low[k, i]) < HIGH]


def level(points, shape, edge=()):
    """Heights on a grid whose triangles follow the scan, and the ground at the given edge."""
    from scipy import sparse
    from scipy.sparse.linalg import spsolve
    x0, z0 = (int(np.floor(v/STEP)*STEP) for v in shape.bounds[:2])
    cols, rows = (int(np.ceil((v-o)/STEP))+1 for v, o in zip(shape.bounds[2:], (x0, z0)))
    inside = points[sh.contains_xy(shape.buffer(-.3), points[:, 0], points[:, 1])]
    # A tenth of the points is still 2 per square metre. Kerbs and planters do not matter.
    inside = inside[::10]
    own = np.ones(len(inside))
    if len(edge):
        inside, own = np.vstack((inside, edge)), np.r_[own, np.full(len(edge), PIN)]
    at, share = corners(inside, dict(x=x0, z=z0, step=STEP))
    n = np.arange(len(inside))
    fit = sparse.csr_matrix((share.ravel(), (np.tile(n, 3), (at[:, 0]*cols+at[:, 1]).ravel())), (len(n), rows*cols))
    bend = []
    for count, step, keep in ((rows*cols, 1, lambda m: m % cols < cols-2), (rows*cols, cols, lambda m: m < cols*(rows-2))):
        m = np.array([q for q in range(count) if keep(q)])
        bend.append(sparse.csr_matrix((np.tile([1, -2, 1], len(m)), (np.repeat(np.arange(len(m)), 3), (m[:, None]+[0, step, 2*step]).ravel())),
                                      (len(m), count)))
    bend = sparse.vstack(bend)*2
    good = own
    for _ in range(6):
        w = sparse.diags(good)
        y = spsolve((fit.T@w@fit+bend.T@bend).tocsc(), fit.T@w@inside[:, 2])
        off = np.abs(fit@y-inside[:, 2])
        good = np.where(own > 1, own, 1/np.maximum(off/.03, 1))
    print(f'{len(n)} points, half within {np.median(off)*100:.1f} cm, 95% within {np.quantile(off, .95)*100:.0f} cm')
    return dict(x=x0, z=z0, step=STEP, rows=(y.reshape(rows, cols)*100).round().astype(int).tolist())


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('folder', type=Path)
    parser.add_argument('city', type=Path, help='a published city')
    parser.add_argument('store', type=Path, help='the map, from scripts/area_store.py')
    args = parser.parse_args()
    paths = [scan(args.folder, *row) for row in SHEETS.items()]
    slabs, points = [], returns(paths)
    top, low = medians(points), kept(args.city, ground())
    maps = mapped(Store(args.store))
    for name, seed in PLACES:
        shape = outline(top, low, seed, *maps)
        print(name, round(shape.area), 'm²', len(shape.interiors), 'halls')
        grid = level(points, shape)
        grid = level(points, shape, rim(shape, maps[0], low, Slab(dict(id=name, rings=[shape.exterior.coords], heights=grid)).height))
        rings = [np.asarray(r.coords)[:-1].round(1).tolist() for r in (shape.exterior, *shape.interiors)]
        slabs.append(dict(id=name, rings=rings, heights=grid, finish=FINISH.get(name, [])))
    OUT.write_text(json.dumps(dict(source=dict(
        name='Laser scan of the City of Helsinki, June 2021, CC BY 4.0', url=SCAN, sheets=SHEETS), slabs=slabs),
        ensure_ascii=False, separators=(',', ':'))+'\n', 'utf-8')


if __name__ == '__main__':
    main()
