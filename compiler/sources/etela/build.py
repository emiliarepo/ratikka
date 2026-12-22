"""Append southern Helsinki to the pinned north snapshot. Run from repository root."""
import argparse
import fcntl
import json
import sys
from pathlib import Path

import numpy as np
import rasterio
import shapely as sh
from pyproj import Transformer

SOURCES = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(SOURCES/'north'))
import build as north
from build import fetch, normalize, tiles, CACHE

BASE = CACHE/'north'
OLD = BASE/'helsinki'
ROOT = CACHE/'etela'
HEL = ROOT/'helsinki'
RAW = HEL/'raw'
OUT = HEL/'normalized'
CITY = (25494000, 6670400, 25504200, 6677200)
COMPILE = (25494120, 6670504, 25504104, 6677032)
OSM = (25493800, 6670200, 25504400, 6677400)
STRIPS = dict(south=(25494000,6670400,25504200,6672000),
              west=(25494000,6672000,25495000,6677200))
NORTH_SHA = '9a4dac919441fe304260f893527c43b466eb47c5d90a6b1b83d4ceb9b019cea5'
OSM_SHA = '19968f2b016ab4f184e0494e7e4a2a08d189d75d4023e5da72ae962daca597fc'

# Reuse the north strip downloader and LoD2 traversal in this standalone process.
north.RAW = north.new.RAW = RAW
north.STRIPS = STRIPS
north.ROOT = ROOT
north.OSM = OSM
tiles.bounds = np.radians(Transformer.from_crs(3879,4326,always_xy=True).transform_bounds(*CITY))


def check(path, digest):
    if fetch.sha(path) != digest:
        raise ValueError(f'Unexpected SHA-256 for {path}')


def tile_file(name, url, magic):
    path = OLD/'raw'/name
    if path.exists():
        record = baseline['inputs'][name]
        if record['url'] != url:
            raise ValueError(url)
        check(path, record['sha256'])
        return path
    return north.tile_file(name, url, magic)


check(OLD/'manifest.json', NORTH_SHA)
baseline = json.loads((OLD/'manifest.json').read_bytes())
tiles.acquire = tile_file


def lod2():
    print(len(list(tiles.walk(tiles.TILES+'tileset.json'))), 'tile references')


def verify_base():
    check(north.OLD/'manifest.json', baseline['baseline'])
    for name, digest in baseline['outputs'].items():
        check(OLD/name, digest)


def merged(key):
    # Reconstruct north from pinned strips. Its intermediate merged WFS isn't hashed.
    filename = key+'.geojson'
    original = json.loads((north.OLD/'manifest.json').read_bytes())
    folders = [(north.OLD/'raw', original['inputs'][filename])]
    folders.extend((OLD/'raw'/s, baseline['inputs'][s+'/'+filename]) for s in baseline['strips'])
    folders.extend((RAW/s, json.loads((RAW/s/(filename+'.json')).read_bytes())) for s in STRIPS)
    field = {'streets':'osan_id', 'water':'tietopalvelu_id'}.get(key, 'id')
    rows = {}
    for folder, record in folders:
        path = folder/filename
        check(path, record['sha256'])
        data = json.loads(path.read_bytes())
        if len(data['features']) != data['numberMatched']:
            raise ValueError(f'Truncated {path}')
        for f in data['features']:
            uid = f['properties'][field]
            prior = rows.setdefault(uid, f)
            if any(prior[k] != f[k] for k in ('geometry','properties')):
                raise ValueError(f'Conflict in {path} for {uid}')
    if key != 'water':
        for f in json.loads((OLD/'normalized'/filename).read_bytes())['features']:
            del rows[f['properties']['source_id']]
    path = RAW/('delta_'+filename)
    with path.open('w') as stream:
        json.dump(dict(type='FeatureCollection', numberMatched=len(rows),
                       features=list(rows.values())), stream, separators=(',',':'), ensure_ascii=False)
    return path


def municipal():
    verify_base()
    north.download()
    # North's compositor takes the prior raster and two non-overlapping strips.
    original = north.OLD, north.CITY, fetch.BBOX
    north.OLD, north.CITY, fetch.BBOX = OLD, CITY, tuple(baseline['bbox'])
    try:
        north.terrain()
    finally:
        north.OLD, north.CITY, fetch.BBOX = original
    normalize.EXTENT = sh.box(*CITY)
    normalize.OUT = OUT
    normalize.wfs = merged
    OUT.mkdir(exist_ok=True)
    normalize.walk = north.populated
    index = normalize.model_index()
    with np.load(OLD/'normalized/buildings_lod2.npz') as data:
        origin, old = data['origin'], data['triangles']
    meshes = dict(parts=[],count=len(old))
    for key in fetch.LAYERS:
        normalize.normalize(key,index,meshes)
        if key == 'water':
            continue
        path = OUT/(key+'.geojson')
        previous = json.loads((OLD/'normalized'/path.name).read_bytes())
        previous['features'].extend(json.loads(path.read_bytes())['features'])
        with path.open('w') as stream:
            json.dump(previous, stream, ensure_ascii=False, allow_nan=False, separators=(',',':'))
    added = (np.concatenate(meshes['parts'])-origin).astype('float32')
    np.savez_compressed(OUT/'buildings_lod2.npz', origin=origin, triangles=np.concatenate([old, added]))
    inputs = {str(p.relative_to(RAW))[:-5]: json.loads(p.read_bytes())
              for p in sorted(RAW.rglob('*.json')) if p.name.endswith(
                  ('.json.json','.glb.json','.geojson.json','.tif.json'))}
    outputs = {str(p.relative_to(HEL)):fetch.sha(p) for p in [RAW/'terrain.tif',*sorted(OUT.iterdir())]}
    (HEL/'manifest.json').write_text(json.dumps(dict(bbox=CITY, strips=STRIPS,
        baseline=NORTH_SHA, inputs=inputs, outputs=outputs), indent=2))


def osm():
    check(BASE/'osm/manifest.json', OSM_SHA)
    prior = json.loads((BASE/'osm/manifest.json').read_bytes())
    check(BASE/'osm/features.jsonl', prior['sha256'])
    check(CACHE/'osm/Helsinki.osm.pbf', prior['source']['sha256'])
    north.osm()


def audit():
    verify_base()
    check(BASE/'osm/manifest.json', OSM_SHA)
    prior_osm = json.loads((BASE/'osm/manifest.json').read_bytes())
    check(BASE/'osm/features.jsonl', prior_osm['sha256'])
    municipal_meta = json.loads((HEL/'manifest.json').read_bytes())
    assert municipal_meta['baseline'] == NORTH_SHA and tuple(municipal_meta['bbox']) == CITY
    for name, digest in municipal_meta['outputs'].items():
        check(HEL/name, digest)
    for name, record in municipal_meta['inputs'].items():
        check(RAW/name, record['sha256'])
    osm_meta = json.loads((ROOT/'osm/manifest.json').read_bytes())
    assert osm_meta['source'] == prior_osm['source'] and tuple(osm_meta['bbox']) == OSM
    check(ROOT/'osm/features.jsonl', osm_meta['sha256'])
    check(ROOT/'osm/Helsinki.osm.pbf', osm_meta['source']['sha256'])
    report = dict(compile_en=COMPILE, helsinki=fetch.sha(HEL/'manifest.json'),
                  osm=fetch.sha(ROOT/'osm/manifest.json'))
    for key in fetch.LAYERS:
        file = key+'.geojson'
        old = json.loads((OLD/'normalized'/file).read_bytes())['features']
        current = json.loads((OUT/file).read_bytes())['features']
        by_id = {f['id']:f for f in current}
        assert len(by_id) == len(current)
        changes = sum(by_id[f['id']] != f for f in old)
        report[key] = dict(total=len(current), prior=len(old), changed=changes)
        if key != 'water':
            prefix = (OLD/'normalized'/file).read_bytes().rsplit(b'],"crs":',1)[0]
            with (OUT/file).open('rb') as stream:
                assert stream.read(len(prefix)) == prefix
            del prefix
        else:
            for f in old:
                g = sh.geometry.shape(by_id[f['id']]['geometry'])
                delta = g.intersection(sh.box(*baseline["bbox"])).symmetric_difference(sh.geometry.shape(f['geometry']))
                assert delta.area < 1e-4
        if key == 'streets':
            ground = sh.STRtree([sh.geometry.shape(f['geometry']) for f in current])
        if key == 'buildings':
            count = 0
            report['meshes'] = 0
            for f in current:
                p = f['properties']
                if p['mesh_count']:
                    assert p['mesh_start'] == count
                    report['meshes'] += 1
                    count += p['mesh_count']
        del old, current, by_id
    name = 'buildings_lod2.npz'
    with np.load(OLD/'normalized'/name) as old, np.load(OUT/name) as current:
        assert np.array_equal(old['origin'],current['origin'])
        triangles = current['triangles']
        assert np.isfinite(triangles).all() and len(triangles) == count
        report['triangles'] = count
        assert np.array_equal(old['triangles'],triangles[:len(old['triangles'])])
    with (BASE/'osm/features.jsonl').open('rb') as stream:
        prior = {json.loads(line)[0]:line for line in stream}
    report['osm_prior'] = len(prior)
    tram = []
    seen = set()
    with (ROOT/'osm/features.jsonl').open('rb') as stream:
        for line in stream:
            uid, attrs, points = json.loads(line)
            assert uid not in seen
            seen.add(uid)
            if uid in prior:
                assert prior.pop(uid) == line
            railway = attrs.get('railway')
            if railway == 'construction':
                railway = attrs.get('construction')
            if uid.startswith('w') and railway in ('tram','light_rail'):
                tram.append(sh.LineString(points))
    assert not prior
    report['osm_total'] = len(seen)
    rails = sh.STRtree(tram)
    route_file = CACHE/'rails/routes.json'
    pub_file = CACHE/'pubirata/routes.json'
    routes = json.loads(route_file.read_bytes())['routes']
    routes['PUB-0'] = json.loads(pub_file.read_bytes())['routes']['PUB-0']
    report['route_sha256'] = fetch.sha(route_file)
    report['pub_sha256'] = fetch.sha(pub_file)
    with rasterio.open(RAW/'terrain.tif') as src, rasterio.open(OLD/'raw/terrain.tif') as old:
        assert tuple(src.bounds) == CITY
        assert np.array_equal(src.read(1,window=src.window(*old.bounds)),old.read(1))
        for _, window in src.block_windows():
            pixels = src.read(1,window=window)
            assert np.isfinite(pixels).all() and not np.any(pixels == src.nodata)
        full = ['PUB-0','2-0','2-1','3-0','3-1','7-0','7-1','11-0','11-1','13-0','13-1']
        south = ['1-0','1-1','4-0','4-1','6-0','6-1','9-0','9-1']
        for route in full + south:
            xy = np.array(routes[route]['points'])
            if route in south:
                xy = xy[xy[:,1] < 6673000]
                route += '-south'
            assert sh.box(*COMPILE).covers(sh.LineString(xy)), route
            rows, cols = rasterio.transform.rowcol(src.transform,*xy.T)
            elevations = src.read(1,window=((min(rows),max(rows)+1),(min(cols),max(cols)+1)))
            samples = elevations[rows-min(rows),cols-min(cols)]
            assert np.all(np.isfinite(samples) & (samples != src.nodata))
            points = sh.points(xy)
            def distances(index):
                return sh.distance(points,index.geometries[index.nearest(points)])
            streets = distances(ground)
            report[route] = dict(points=len(xy),bounds=list(sh.LineString(xy).bounds),
                min_m=float(samples.min()),max_m=float(samples.max()),
                tram_max_m=round(float(distances(rails).max()),2),
                street_farthest_en=xy[streets.argmax()].tolist(),
                street_max_m=round(float(streets.max()),2),street_within_5m=int((streets<=5).sum()))
    print(json.dumps(report,indent=2))
    (ROOT/'audit.json').write_text(json.dumps(report,indent=2))


if __name__ == '__main__':
    if not __debug__:
        raise RuntimeError('Assertions required')
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('stage', choices=[*STRIPS,'lod2','municipal','osm','audit','all'],
                        default='all', nargs='?')
    stage = parser.parse_args().stage
    ROOT.mkdir(exist_ok=True)
    # Both municipal and the individual stages can address the same .part file.
    with (ROOT/'build.lock').open('a') as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        if stage in STRIPS:
            north.strip(stage)
        elif stage == 'lod2':
            lod2()
        else:
            for func in [municipal,osm,audit]:
                if stage in ('all',func.__name__):
                    func()
