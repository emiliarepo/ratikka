"""Write native RC tiles only for missing cells along the local M2 branch."""
from base64 import b64decode
from collections import defaultdict
import gzip
import json
from pathlib import Path

import numpy as np
import osmium
from pyproj import Transformer
import rasterio
from rasterio.features import rasterize
from rasterio.transform import Affine
from rasterio.warp import reproject, Resampling
from scipy.spatial import cKDTree
import shapely as sh

from scripts.compact_tiles import planes, unpack_heights
from compiler.sources.metro_ground import HASHES, check
from .objects import OSM_FINISH, building_data, centimetres, encode, prism, rings

T = 192
E, N = 25497000, 6673000


def missing_cells(data, existing):
    line = sh.LineString([(x, z) for _, x, _, z in data['directions'][0]['points']])
    area = line.buffer(155)
    x, z, right, bottom = np.floor(np.array(area.bounds)/T).astype(int).tolist()
    return [(i, k) for i in range(x, right+1) for k in range(z, bottom+1)
            if f'{i}_{k}' not in existing and area.intersects(sh.box(i*T, k*T, (i+1)*T, (k+1)*T))]


def features(path, area):
    project = Transformer.from_crs(4326, 3879, always_xy=True)
    west, south, east, north = Transformer.from_crs(3879, 4326, always_xy=True).transform_bounds(
        E+area.bounds[0], N-area.bounds[3], E+area.bounds[2], N-area.bounds[1])
    ways = osmium.FileProcessor(path).with_locations().with_filter(
        osmium.filter.EntityFilter(osmium.osm.WAY)).with_filter(osmium.filter.KeyFilter('highway', 'building'))
    for way in ways:
        if len(way.nodes) < 2 or not way.nodes[0].location.valid():
            continue
        p = way.nodes[0]
        if not (west < p.lon < east and south < p.lat < north):
            continue
        tags = dict(way.tags)
        if tags.get('tunnel') == 'yes' or tags.get('bridge') == 'yes' or 'indoor' in tags:
            continue
        if not all(n.location.valid() for n in way.nodes):
            continue
        x, y = project.transform([n.lon for n in way.nodes], [n.lat for n in way.nodes])
        coords = np.round(np.column_stack((np.array(x)-E, N-np.array(y))), 2)
        if 'building' in tags:
            if tags['building'] in ('no', 'roof', 'train_station') or not way.is_closed() or len(coords) < 4:
                continue
            poly = sh.Polygon(coords)
            if poly.is_valid and poly.area > 4:
                yield way.id, sh.orient_polygons(poly), tags
        elif tags['highway'] not in ('construction', 'proposed', 'elevator'):
            yield way.id, sh.LineString(coords), tags


def fit_tracks(height, x, z, tree, rail):
    dist, idx = tree.query(np.column_stack((x.ravel(), z.ravel())), distance_upper_bound=8)
    near = dist < 8
    # Keep terrain below the open ballast shoulder. Bridges retain ground below.
    bed = rail[idx[near], 2]-.32
    blend = np.clip((8-dist[near])/4, 0, 1)
    flat = height.ravel()
    flat[near] += (bed-flat[near])*blend
    return ((dist < 2.8) & near).reshape(height.shape)


def compile_surroundings(sources: Path, city: Path, data, out: Path):
    meta = json.loads((city/'city.json').read_text())
    if (meta['tileSize'], meta['origin'], meta['crs'], meta['verticalDatum']) != (T, [E, N], 'EPSG:3879', 'N2000'):
        raise ValueError('incompatible base city')
    existing = set(meta['cells'])
    cells = missing_cells(data, existing)
    if (out/'city.json').exists() or (out/'tiles').is_symlink():
        raise ValueError('use a separate supplement directory')
    tiles = out/'tiles'
    tiles.mkdir(parents=True, exist_ok=True)
    manifest = dict(version=1, cells=[f'{i}_{k}' for i, k in cells])
    if cells:
        write_tiles(sources, city, data, tiles, cells, existing, meta['materials'])
    manifest['bounds'] = extend_horizon(city, out, meta['bounds'], cells)
    (out/'surroundings.json').write_text(json.dumps(manifest))
    return manifest


def write_tiles(sources, city, data, tiles, cells, existing, materials):
    area = sh.union_all([sh.box(i*T, k*T, (i+1)*T, (k+1)*T) for i, k in cells])
    left, top, right, bottom = map(int, area.bounds)
    shape = (bottom-top+1, right-left+1)
    grid = np.full(shape, np.nan, dtype='f4')
    for key in ('nls/2m/L4133F.tif', 'extent/raw/L4134E.tif'):
        with rasterio.open(check(sources/key, HASHES[key])) as dem:
            reproject(rasterio.band(dem, 1), grid, dst_crs=3879,
                      dst_transform=Affine.translation(E+left-.5, N-top+.5) @ Affine.scale(1, -1),
                      resampling=Resampling.bilinear, init_dest_nodata=False)
    rail = []
    for direction in data['directions']:
        points = np.array(direction['points'])
        for section in direction['corridorSections']:
            if section['kind'] == 'open':
                mask = (section['fromS'] <= points[:, 0]) & (points[:, 0] <= section['toS'])
                rail.extend(points[mask][:, [1, 3, 2]])
    rail = np.array(rail)
    tree = cKDTree(rail[:, :2])
    roads, walls, built = defaultdict(list), defaultdict(list), defaultdict(list)
    for way, geom, tags in features(sources/'osm/Helsinki.osm.pbf', area.envelope.buffer(400)):
        if not geom.intersects(area):
            continue
        if geom.geom_type == 'LineString':
            road = tags['highway']
            foot = road in ('footway', 'steps', 'pedestrian', 'path', 'cycleway', 'bridleway')
            material = 'cycle' if road == 'cycleway' else 'pavement' if foot else 'asphalt'
            width = 1.4 if foot else 2 if road == 'service' else 3.5
            patch = geom.buffer(width)
            for cell in touching(patch):
                roads[cell].append((patch, materials.index(material)))
            continue
        if tree.query(geom.centroid.coords[0])[0] < 9 or any(
                geom.distance(sh.Point(d['x'], d['z'])) < 4 for st in data['stations'][1:] for d in st['entrances']):
            continue
        i, k = (int(v//T) for v in geom.centroid.coords[0])
        if (i, k) not in cells:
            continue
        boundary = [ring.tolist() for ring in rings(geom)]
        identity = f'bw{way}'
        for cell in touching(geom):
            walls[cell].append((identity, boundary))
        x, z = np.rint(np.array(geom.exterior.coords)).astype(int).T
        ground = grid[np.clip(z-top, 0, bottom-top), np.clip(x-left, 0, right-left)]
        base = round(float(ground.min())-.35, 2)
        levels = tags.get('building:levels', '')
        floors = int(levels) if levels.isdigit() and 0 < int(levels) < 50 else None
        high = round(float(ground.max())+3.2*(floors or (3 if geom.area > 400 else 1)), 2)
        built[i, k].append(dict(id=identity, base=base, top=high, floors=floors,
            kind=OSM_FINISH.get(tags['building'], 'apartment'), seed=way % 2147483647, rings=[boundary],
            **building_data(prism(geom, base, high), [(i+.5)*T, 0, (k+.5)*T])))
    # Pin all shared vertices, including diagonal contacts, to the existing RC city.
    edges = {}
    for i, k in cells:
        for a in range(i-1, i+2):
            for b in range(k-1, k+2):
                key = f'{a}_{b}'
                if key not in existing or (a, b) in edges:
                    continue
                with gzip.open(city/'tiles'/f'{key}.rc') as f:
                    edges[a, b] = unpack_heights(json.load(f)['hPlanes'])
    for i, k in cells:
        x, z = i*T, k*T
        h = grid[z-top:z-top+193, x-left:x-left+193].copy()
        zz, xx = np.mgrid[z:z+193, x:x+193]
        blocked = fit_tracks(h, xx, zz, tree, rail)
        for (a, b), source in edges.items():
            if abs(a-i) > 1 or abs(b-k) > 1:
                continue
            mask = (xx >= a*T) & (xx <= (a+1)*T) & (zz >= b*T) & (zz <= (b+1)*T)
            h[mask] = source[zz[mask]-b*T, xx[mask]-a*T]*.01
        surface = np.zeros((194, 194), dtype='u1')
        if roads[i, k]:
            rasterize(roads[i, k], out=surface, transform=Affine.translation(x-1, z-1))
        surface[1:, 1:][blocked] = materials.index('ballast')
        if walls[i, k]:
            blocked |= rasterize([(sh.Polygon(r[0]), 1) for _, r in walls[i, k]],
                out_shape=h.shape, transform=Affine.translation(x-.5, z-.5), dtype='u1').astype(bool)
        tile = dict(version=1, i=i, k=k, factor=1, hPlanes=planes(centimetres(h)), ground=encode(surface),
                    blocked=encode(np.packbits(blocked, bitorder='little')), buildings=built[i, k],
                    walls=walls[i, k], props=[], plants=[], roads=[], paths=[], rails=[])
        raw = json.dumps(tile, separators=(',', ':'), allow_nan=False).encode()
        (tiles/f'{i}_{k}.rc').write_bytes(gzip.compress(raw, mtime=0))


def touching(geom):
    a, b, c, d = np.floor((np.array(geom.bounds)+[-1, -1, 1, 1])/T).astype(int)
    return ((i, k) for i in range(a, c+1) for k in range(b, d+1))


def extend_horizon(city, out, bounds, cells):
    with gzip.open(city/'horizon.rc') as f:
        horizon = json.load(f)
    step = horizon['step']
    if step != 8:
        raise ValueError('expected an 8 m horizon')
    x, z, end_x, end_z = bounds
    left, top, right, bottom = bounds
    for i, k in cells:
        left, top = min(left, i*T), min(top, k*T)
        right, bottom = max(right, (i+1)*T), max(bottom, (k+1)*T)
    shape = ((bottom-top)//step+1, (right-left)//step+1)
    heights = np.zeros(shape, dtype='<i2')
    ground = np.full(shape, 255, dtype='u1')
    for i, k in cells:
        with gzip.open(out/'tiles'/f'{i}_{k}.rc') as f:
            tile = json.load(f)
        row, col = (k*T-top)//step, (i*T-left)//step
        region = np.s_[row:row+T//step+1, col:col+T//step+1]
        heights[region] = unpack_heights(tile['hPlanes'])[::step, ::step]
        ground[region] = np.frombuffer(b64decode(tile['ground']), 'u1').reshape(194, 194)[1::step, 1::step]
    # Preserve the city's packed horizon at the shared boundary.
    region = np.s_[(z-top)//step:(end_z-top)//step+1, (x-left)//step:(end_x-left)//step+1]
    for key, grid in [('h', heights), ('ground', ground)]:
        grid[region] = np.frombuffer(b64decode(horizon[key]), grid.dtype).reshape(grid[region].shape)
        horizon[key] = encode(grid)
    raw = json.dumps(horizon, separators=(',', ':')).encode()
    (out/'horizon.rc').write_bytes(gzip.compress(raw, compresslevel=5, mtime=0))
    return [left, top, right, bottom]
