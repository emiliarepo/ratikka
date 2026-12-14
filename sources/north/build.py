"""Extend the pinned line 12 source cache without replacing any of it."""
import argparse
import importlib.util
import json
import struct
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
import rasterio
from pyproj import Transformer
from shapely import box

SOURCES = Path(__file__).resolve().parents[1]
CACHE = Path('.local/sources')
ROOT = CACHE / 'north'
HEL = ROOT / 'helsinki'
RAW = HEL / 'raw'
OUT = HEL / 'normalized'
OLD = CACHE / 'helsinki'
CITY = (25495000, 6672000, 25504200, 6677200)
OSM = (25494800, 6671800, 25504400, 6677400)
STRIPS = {'north': (25495000,6675800,25504200,6677200),
          'west': (25495000,6672000,25495900,6675800)}
EXTRA = {'footway', 'cycleway', 'access', 'indoor'}
sys.path[:0] = [str(SOURCES/'helsinki'), str(OLD/'draco')]
import fetch
import normalize
import tiles


def module(path):
    spec = importlib.util.spec_from_file_location(path.stem, path)
    result = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(result)
    return result


def strip(name):
    client = module(SOURCES/'helsinki/fetch.py')
    client.BBOX = STRIPS[name]
    client.RAW = RAW/name
    for key in client.LAYERS:
        client.wfs(key)
    client.dem()


def tile_file(name, url, magic):
    path = OLD/'raw'/name
    if path.exists():
        record = json.loads((path.parent/(name+'.json')).read_bytes())
        if record['url'] != url or record['sha256'] != fetch.sha(path):
            raise ValueError(path)
        return path
    return new.acquire(name, url, magic)


new = module(SOURCES/'helsinki/fetch.py')
new.RAW = RAW
tiles.acquire = tile_file
tiles.bounds = np.radians(Transformer.from_crs(3879,4326,always_xy=True).transform_bounds(*CITY))


def download():
    with ThreadPoolExecutor(max_workers=3) as pool:
        strips = [pool.submit(strip, name) for name in STRIPS]
        print(len(list(tiles.walk(tiles.TILES+'tileset.json'))), 'tiles')
        for job in strips:
            job.result()


def osm():
    import shutil
    client = module(SOURCES/'osm/extract.py')
    client.ROOT = ROOT/'osm'
    client.ROOT.mkdir(parents=True, exist_ok=True)
    client.BBOX = OSM
    client.WEST, client.SOUTH, client.EAST, client.NORTH = Transformer.from_crs(
        3879,4326,always_xy=True).transform_bounds(*OSM)
    client.KEEP.update(EXTRA)
    name = 'osm/Helsinki.osm.pbf'
    meta = json.loads((CACHE/'ground.json').read_bytes())[name]
    if fetch.sha(CACHE/name) != meta['sha256']:
        raise ValueError(name)
    shutil.copyfile(CACHE/name, ROOT/name)
    client.extract()
    (ROOT/'osm/manifest.json').write_text(json.dumps(dict(
        bbox=OSM, extra=sorted(EXTRA), source=meta,
        sha256=fetch.sha(client.ROOT/'features.jsonl')), indent=2))


def merged(key):
    # WFS returns complete geometries, including cross-border polygons.
    rows = {}
    field = {'streets':'osan_id', 'water':'tietopalvelu_id'}.get(key, 'id')
    for folder in [OLD/'raw', *(RAW/name for name in STRIPS)]:
        data = json.loads((folder/f'{key}.geojson').read_bytes())
        if len(data['features']) != data['numberMatched']:
            raise ValueError(f'Truncated {key} in {folder}')
        for f in data['features']:
            uid = f['properties'][field]
            previous = rows.setdefault(uid, f)
            if previous['geometry'] != f['geometry'] or previous['properties'] != f['properties']:
                raise ValueError(f'Conflicting {key} {uid} in {folder}')
    path = RAW/f'{key}.geojson'
    with path.open('w') as stream:
        json.dump(dict(type='FeatureCollection', numberMatched=len(rows),
                       features=list(rows.values())), stream, separators=(',',':'), ensure_ascii=False)
    return path


def terrain():
    path = RAW/'terrain.part.tif'
    with rasterio.open(path, 'w', driver='GTiff', width=CITY[2]-CITY[0], height=CITY[3]-CITY[1],
                       count=1, crs='EPSG:3879', dtype='float32', nodata=-32767,
                       transform=rasterio.transform.from_origin(CITY[0], CITY[3], 1, 1)) as dest:
        for folder, bounds in [(OLD/'raw',fetch.BBOX), *((RAW/k,v) for k,v in STRIPS.items())]:
            with rasterio.open(folder/'terrain.tif') as src:
                assert src.crs == dest.crs and tuple(src.bounds) == bounds
                assert src.res == (1,1) and src.nodata == dest.nodata and src.dtypes == dest.dtypes
                for row in range(0,src.height,256):
                    data = src.read(1,window=((row,row+256),(0,src.width)))
                    assert np.isfinite(data).all() and not np.any(data == src.nodata)
                    dest.write(data,1,window=rasterio.windows.Window(
                        bounds[0]-CITY[0], CITY[3]-bounds[3]+row, src.width, len(data)))
    path.replace(RAW/'terrain.tif')


def populated(url):
    for path, matrix in tiles.walk(url):
        with path.open('rb') as stream:
            header = stream.read(20)
            doc = json.loads(stream.read(struct.unpack_from('<I',header,12)[0]))
        if not doc.get('meshes') and not doc.get('nodes') and doc.get('scenes') == [{}]:
            print('Empty scene',path.name)
            continue
        tables = doc['extensions']['EXT_structural_metadata']['propertyTables']
        if all('RATU' not in t['properties'] for t in tables):
            print('No registry key',path.name,sum(t['count'] for t in tables))
            continue
        yield path, matrix


def municipal():
    baseline = json.loads((OLD/'manifest.json').read_bytes())
    assert tuple(baseline['bbox']) == fetch.BBOX
    for name, record in baseline['inputs'].items():
        if fetch.sha(OLD/'raw'/name) != record['sha256']:
            raise ValueError(name)
    download()
    terrain()
    normalize.EXTENT = box(*CITY)
    normalize.OUT = OUT
    normalize.wfs = merged
    OUT.mkdir(exist_ok=True)
    normalize.walk = populated
    index = normalize.model_index()
    meshes = dict(parts=[],count=0)
    for key in fetch.LAYERS:
        normalize.normalize(key,index,meshes)
    origin = np.array([25500000,6674000,0], dtype='float64')
    triangles = (np.concatenate(meshes['parts'])-origin).astype('float32')
    np.savez_compressed(OUT/'buildings_lod2.npz', origin=origin, triangles=triangles)
    inputs = {str(p.relative_to(RAW))[:-5]: json.loads(p.read_bytes())
              for p in sorted(RAW.rglob('*.json')) if p.name.endswith(
                  ('.json.json','.glb.json','.geojson.json','.tif.json'))}
    outputs = {str(p.relative_to(HEL)):fetch.sha(p) for p in [RAW/'terrain.tif',*sorted(OUT.iterdir())]}
    (HEL/'manifest.json').write_text(json.dumps(dict(bbox=CITY, strips=STRIPS,
        baseline=fetch.sha(OLD/'manifest.json'), inputs=inputs, outputs=outputs), indent=2))


def audit():
    import shapely as sh
    report = {}
    for key in fetch.LAYERS:
        file = key+'.geojson'
        old = json.loads((OLD/'normalized'/file).read_bytes())['features']
        current = json.loads((OUT/file).read_bytes())['features']
        by_id = {f['id']:f for f in current}
        assert len(by_id) == len(current)
        changes = sum(by_id[f['id']] != f for f in old)
        report[key] = dict(total=len(current), prior=len(old), changed=changes)
        if key != 'water':
            # Some old WFS hits were previously outside the clipping box.
            # Compare serialized records independently of their sequence.
            def records(folder):
                data = (folder/file).read_bytes().split(b'"features":[',1)[1].rsplit(b'],"crs":',1)[0]
                return set(data.removeprefix(b'{"type":"Feature","id":')[:-1].split(
                    b'},{"type":"Feature","id":'))
            assert records(OLD/'normalized') <= records(OUT)
        else:
            for f in old:
                g = sh.geometry.shape(by_id[f['id']]['geometry'])
                delta = g.intersection(box(*fetch.BBOX)).symmetric_difference(sh.geometry.shape(f['geometry']))
                assert delta.area < 1e-4
        if key == 'streets':
            ground = sh.STRtree([sh.geometry.shape(f['geometry']) for f in current])
        if key == 'buildings':
            report['meshes'] = sum(bool(f['properties']['mesh_count']) for f in current)
        del old, current, by_id
    name = 'buildings_lod2.npz'
    with np.load(OLD/'normalized'/name) as old, np.load(OUT/name) as current:
        assert np.array_equal(old['origin'],current['origin'])
        report['triangles'] = len(current['triangles'])
        report['old_mesh_prefix'] = np.array_equal(old['triangles'],current['triangles'][:len(old['triangles'])])
    assert report['old_mesh_prefix']
    prior = {uid:(attrs,points) for uid,attrs,points in
             map(json.loads,(CACHE/'osm/features.jsonl').read_text().splitlines())}
    report['osm_prior'] = len(prior)
    tram = []
    tags = dict.fromkeys(sorted(EXTRA),0)
    with (ROOT/'osm/features.jsonl').open() as stream:
        for line in stream:
            uid, attrs, points = json.loads(line)
            if uid in prior:
                previous, coords = prior.pop(uid)
                assert previous.items() <= attrs.items() and coords == points
            for tag in tags:
                tags[tag] += tag in attrs
            railway = attrs.get('railway')
            if railway == 'construction':
                railway = attrs.get('construction')
            if uid.startswith('w') and railway in ('tram','light_rail'):
                tram.append(sh.LineString(points))
    assert not prior
    report['tags'] = tags
    rails = sh.STRtree(tram)
    route_file = CACHE/'rails/routes.json'
    routes = json.loads(route_file.read_bytes())['routes']
    report['route_sha256'] = fetch.sha(route_file)
    with rasterio.open(RAW/'terrain.tif') as src, rasterio.open(OLD/'raw/terrain.tif') as old:
        assert tuple(src.bounds) == CITY
        assert np.array_equal(src.read(1,window=src.window(*old.bounds)),old.read(1))
        for route in ['11-0','11-1','13-0','13-1']:
            xy = np.array(routes[route]['points'])
            assert box(25495080,6672040,25504104,6677032).covers(sh.LineString(xy))
            rows, cols = rasterio.transform.rowcol(src.transform,*xy.T)
            elevations = src.read(1,window=((min(rows),max(rows)+1),(min(cols),max(cols)+1)))
            samples = elevations[rows-min(rows),cols-min(cols)]
            assert np.all(np.isfinite(samples) & (samples != src.nodata))
            points = sh.points(xy)
            def distances(index):
                return sh.distance(points,index.geometries[index.nearest(points)])
            streets = distances(ground)
            report[route] = dict(points=len(xy),min_m=float(samples.min()),max_m=float(samples.max()),
                tram_max_m=round(float(distances(rails).max()),2),
                street_farthest_en=xy[streets.argmax()].tolist(),
                street_max_m=round(float(streets.max()),2),street_within_5m=int((streets<=5).sum()))
    print(json.dumps(report,indent=2))
    (ROOT/'audit.json').write_text(json.dumps(report,indent=2))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('stage', choices=['municipal','osm','audit','all'], default='all', nargs='?')
    stage = parser.parse_args().stage
    for func in [municipal,osm,audit]:
        if stage in ('all',func.__name__):
            func()
