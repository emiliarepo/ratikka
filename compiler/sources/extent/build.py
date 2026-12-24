"""Assemble a tile-aligned city source cache from Kaari, MML, HSY and OSM."""
import argparse
from contextlib import ExitStack
import hashlib
import json
from pathlib import Path
import shutil
import sys
import urllib.request

import numpy as np
import osmium
import rasterio
from rasterio.warp import reproject, Resampling, transform_bounds
import shapely as sh
from shapely.geometry import shape, mapping

ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(ROOT))
from compiler.sources.osm import extract
from compiler.sources.acquire import LAND

CACHE = ROOT/'.local/sources'
BASE = CACHE/'kaari'
OUT = CACHE/'extent'
HEL = OUT/'helsinki'
NORMAL = HEL/'normalized'
T = 192
E, N = 25497000, 6673000
BASE_HASHES = Path(__file__).with_name('base.sha256')
PINS = {name:sha for sha,name in (r.split() for r in BASE_HASHES.read_text().splitlines())}
KAARI_BOUNDS = (25492200,6670400,25504200,6678800)
MML = 'https://www.nic.funet.fi/index/geodata/mml/dem2m/2008_latest/L4/L41/'


def bounds(tiles):
    x, z, right, bottom = tiles
    if x >= right or z >= bottom:
        raise ValueError('Empty tile extent')
    return E+x*T, N-bottom*T, E+right*T, N-z*T


def digest(path):
    with path.open('rb') as stream:
        return hashlib.file_digest(stream, 'sha256').hexdigest()


def check(path, expected):
    if digest(path) != expected:
        raise ValueError(f'Unexpected SHA-256 for {path}')
    return path


def verify_base(root, pins):
    for name,sha in pins.items():
        check(root/name,sha)


def write(path, data):
    tmp = path.with_suffix('.tmp')
    tmp.write_text(json.dumps(data, ensure_ascii=False, allow_nan=False, separators=(',', ':')))
    tmp.replace(path)


WEST_SHEET = 'metro/L4131E.tif'
WEST_HASH = '4082e4803efcaa200a1ef31e754d3727c930ad4311de21c2ee9e2bd519c8fab9'


REGIONAL_TILES = (-111, -102, 66, 25)
# Players stay in here. Three rows and columns more, because a train is drawn up to 520 m away.
REGIONAL_INNER = (-108, -99, 66, 25)
# The tiles past the edge that the open tracks cross, with 12 m on both sides.
REGIONAL_STRIP = ((-109, -9), (-110, -9), (-110, -8), (-111, -8), (-111, -7),
                  (36, -100), (36, -101), (37, -101), (36, -102), (37, -102))
REGIONAL_SHEETS = {
    'nls/L4141.tif': '58f2b6432c7d24320c1b03ae56d6ee56d01f1ddd806707787fb1544589cbd9a7',
    'nls/L4143.tif': 'dbeea6ce4ca9bc08dfe58ff13399f99970fb1999dca3f0bb259977152f4596ec',
    'extent/raw/L4131D.tif': 'b24fe31eeb761f50fcd7a595f478965c4ccbd021d6bf5711343d5d1e5523c34a',
    'extent/raw/L4131F.tif': '0820e0fd17eecda16239f395e01a9edd5132bcdcd5592e6620ee34a41b3aa808',
    'extent/raw/L4134B.tif': '1b1d9c84240daf7c9909f3257d1b06fa1977bc525afcec292862be4889e842f0',
    'extent/raw/L4134D.tif': '3deb1161bedba1bf61e4cc376e15c80fb4c53c639a89a34d3a58dbd88b82ecde',
    'extent/raw/L4134F.tif': '0ed2529f290dcb87122bae3f7690ad9af3a70221af3ae8eea26fe6dc5fac2bef',
}

# The pinned extract ends at x -20047. This strip of the same day covers the rest.
STRIP = 'coast/osm/west-strip.osm'
STRIP_HASH = 'ccc0c2d1637db0f13f7ca2b91a64e81bc582a864d8d407dc4b4ea2b16f03da2a'


def sheets(area, offline, *, cache=CACHE, kivenlahti=False, regional=False):
    records = {name:dict(url=LAND[name],sha256=sha)
               for name,sha in PINS.items() if name.startswith('nls/')}
    for line in Path(__file__).with_name('sheets.sha256').read_text().splitlines():
        sha, filename = line.split()
        records['extent/raw/'+filename] = dict(url=MML+filename, sha256=sha)
    if regional:
        for name, sha in REGIONAL_SHEETS.items():
            base = MML.replace('dem2m/2008_latest', 'dem10m/2019') if name.startswith('nls/') else MML
            records[name] = dict(url=base+Path(name).name, sha256=sha)
    if kivenlahti or regional:
        records[WEST_SHEET] = dict(url=MML+Path(WEST_SHEET).name, sha256=WEST_HASH)
    selected = {}
    # Later surveys overwrite earlier ones. Only nls/*.tif is coarse.
    for name in sorted(records, key=lambda k: (Path(k).parent != Path('nls'), k)):
        meta = records[name]
        path = cache/name
        if name == WEST_SHEET:
            check(path, WEST_HASH)
        download = name.startswith('extent/') or name in REGIONAL_SHEETS
        if not path.exists() and download and not offline:
            path.parent.mkdir(exist_ok=True)
            tmp = path.with_suffix('.part')
            with urllib.request.urlopen(meta['url'], timeout=90) as response:
                data = response.read(40_000_001)
            if len(data) > 40_000_000:
                raise ValueError(name)
            tmp.write_bytes(data)
            check(tmp, meta['sha256']).replace(path)
        if download:
            check(path, meta['sha256'])
        with rasterio.open(path) as src:
            if area.intersects(sh.box(*transform_bounds(src.crs, 3879, *src.bounds))):
                selected[name] = meta
    return selected


def terrain(area, dem, city, folder):
    west, south, east, north = map(int, area.bounds)
    width, height = east-west, north-south
    profile = dict(driver='GTiff', width=width, height=height, count=1, crs=3879,
                   transform=rasterio.transform.from_origin(west, north, 1, 1),
                   tiled=True, compress='deflate')
    folder.mkdir(exist_ok=True, parents=True)
    with ExitStack() as stack:
        inputs = [stack.enter_context(rasterio.open(path)) for path in [*dem, city]]
        dst = stack.enter_context(rasterio.open(folder/'terrain.tif','w',dtype='float32',**profile))
        mask = stack.enter_context(rasterio.open(folder/'coverage.tif','w',dtype='uint8',**profile))
        counts = np.zeros(11, dtype=np.int64)
        for row in range(0, height, 768):
            window = rasterio.windows.Window(0, row, width, min(768, height-row))
            values = np.full((window.height,width), np.nan, dtype='float32')
            source = np.zeros(values.shape, dtype='uint8')
            for src in inputs:
                pixels = np.empty_like(values)
                reproject(rasterio.band(src,1), pixels, dst_transform=dst.window_transform(window),
                          dst_crs=3879, dst_nodata=np.nan, resampling=Resampling.bilinear)
                valid = np.isfinite(pixels)
                values[valid] = pixels[valid]
                source[valid] = round(src.res[0])
            if not source.all():
                y,x = np.argwhere(source == 0)[0]
                raise ValueError(f'Missing elevation at {west+x}, {north-row-y}')
            counts += np.bincount(source.ravel(), minlength=11)
            dst.write(values,1,window=window)
            mask.write(source,1,window=window)
    return {str(i):int(counts[i]) for i in (1,2,10)}


def project(points):
    return np.round(np.column_stack(extract.TO_GK.transform(*points.T)),3)


LINE_FEATURES = {'place','covered','segregated','building','sidewalk:left','sidewalk:right',
                 'sidewalk:both','cycleway:left','cycleway:right','cycleway:both'}


def osm_properties(tags):
    floors = tags.get('building:levels','')
    material = tags.get('building:material', '').strip().lower()
    props = {}
    if material in ('wood','brick','glass','concrete','stone','plaster','metal'):
        props['facade'] = 'sheet metal' if material == 'metal' else material
    colour = tags.get('building:colour','').strip()
    if len(colour)==7 and colour[0]=='#' and all(c in '0123456789abcdefABCDEF' for c in colour[1:]):
        props['wall_rgb'] = int(colour[1:],16)
    return dict(**props, building=tags['building'], floors=int(floors) if floors.isdecimal() else None,
                **{k:tags[k] for k in ('amenity','historic','heritage','start_date','layer','location','parking',
                                          'min_height','building:min_level',
                                          'building:part','bridge','tunnel') if k in tags})


def below_street(props):
    if props.get('location') in ('surface','overground') or (props.get('floors') or 0)>0:
        return False
    layer = str(props.get('layer',''))
    below = layer.startswith('-') and layer[1:].isdecimal() and int(layer)<0
    return props.get('location')=='underground' or (props.get('parking')=='underground' and below)


def merge(target, *sources):
    """Join extracts of the same day. A way cut at the edge of one is whole in another."""
    reader = osmium.MergeInputReader()
    for source in sources:
        reader.add_file(str(source))
    target.unlink(missing_ok=True)
    with osmium.SimpleWriter(str(target)) as writer:
        reader.apply(writer)


def osm(area, extra=None):
    folder = OUT/'osm'
    folder.mkdir(exist_ok=True)
    source = 'osm/Helsinki.osm.pbf'
    pbf = folder/'Helsinki.osm.pbf'
    if extra:
        merge(pbf,CACHE/source,extra)
    else:
        shutil.copyfile(CACHE/source,pbf)
    rows = BASE/'osm/features.jsonl'
    seen = set()
    footprints, coasts, lakes = [], [], []
    factory = osmium.geom.WKBFactory()
    stream = osmium.FileProcessor(pbf).with_areas().with_filter(
        osmium.filter.KeyFilter(*extract.KEYS,'building'))
    west,south,east,north = transform_bounds(3879,4326,*area.bounds)
    with (folder/'features.jsonl').open('wb') as output:
        with rows.open('rb') as old:
            for line in old:
                seen.add(json.loads(line)[0])
                output.write(line)
        for obj in stream:
            if obj.is_area():
                building = obj.tags.get('building')
                if not building and obj.tags.get('natural') != 'water':
                    continue
                g = sh.from_wkb(factory.create_multipolygon(obj))
                a,b,c,d = g.bounds
                if c < west or a > east or d < south or b > north:
                    continue
                g = sh.transform(g,project)
                if not g.is_valid:
                    g = sh.buffer(g,0)
                if g.is_empty or not g.intersects(area):
                    continue
                if building and building != 'no':
                    uid = ('w' if obj.from_way() else 'r')+str(obj.orig_id())
                    footprints.append((uid,g,osm_properties(obj.tags)))
                elif obj.tags.get('natural') == 'water':
                    lakes.append(g)
                continue
            if obj.is_node():
                uid = 'n'+str(obj.id)
                loc = obj.location
                if uid in seen or not (west <= loc.lon <= east and south <= loc.lat <= north):
                    continue
                if not any(obj.tags.get(k) in valid for k,valid in extract.NODE.items()):
                    continue
                points = [round(v,3) for v in extract.TO_GK.transform(loc.lon,loc.lat)]
            elif obj.is_way() and len(obj.nodes)>1:
                uid = 'w'+str(obj.id)
                coast = obj.tags.get('natural') == 'coastline'
                if (uid in seen and not coast) or not any(k in obj.tags for k in extract.KEYS):
                    continue
                coords = [(p.lon,p.lat) for p in obj.nodes if p.location.valid()]
                if len(coords) != len(obj.nodes):
                    continue
                points = project(np.asarray(coords))
                line = sh.LineString(points)
                if not area.intersects(line):
                    continue
                if coast:
                    coasts.append(line)
                if uid in seen:
                    continue
                points = points.tolist()
            else:
                continue
            tags = {k:v for k,v in obj.tags if k in extract.KEEP or k in LINE_FEATURES}
            output.write((json.dumps([uid,tags,points],ensure_ascii=False,separators=(',',':'))+'\n').encode())
    write(folder/'manifest.json',dict(bbox=area.bounds, source=dict(url=LAND[source],sha256=digest(pbf)),
                                     strip=STRIP_HASH if extra else None,
                                     sha256=digest(folder/'features.jsonl')))
    return footprints,coasts,lakes


def sea(area, coast):
    # OSM coastlines run with water on the right. Sample each noded piece
    # inside the frame so islands remain holes even across tile boundaries.
    pieces = sh.get_parts(sh.intersection(coast, area))
    probes = []
    for line in pieces:
        if line.length < .01:
            continue
        coords = sh.get_coordinates(line)
        vectors = np.diff(coords,axis=0)
        i = np.argmax(np.linalg.norm(vectors,axis=1))
        dx,dy = vectors[i]
        probes.append((coords[i]+coords[i+1])/2 + np.array([dy,-dx])*.001/np.hypot(dx,dy))
    if not probes:
        return sh.Polygon()
    faces = sh.get_parts(sh.polygonize(sh.get_parts(sh.union_all([area.boundary,*pieces]))))
    indices = sh.STRtree(faces).query(sh.points(probes),predicate='within')[1]
    return sh.union_all(faces[np.unique(indices)])


def water(area, city, coast, lakes, collection):
    old = [shape(f['geometry']) for f in collection['features']]
    extension = sh.union_all([sea(area,coast),*lakes]).intersection(area).difference(city)
    extension = extension.difference(sh.union_all(old))
    if extension.area:
        collection['features'].append(dict(type='Feature',id='osm.water',
            properties=dict(source_id='osm',tyyppi='OSM water'),geometry=mapping(extension)))
    return collection


def regional():
    rows = {}
    for name in PINS:
        if not name.endswith('_pks_rakennukset_paivittyva.geojson'):
            continue
        path = CACHE/name
        for feature in json.loads(path.read_bytes())['features']:
            p = feature['properties']
            uid = 'hsy'+p['source_id']
            rows[uid] = (uid,shape(feature['geometry']),dict(vtj_prt=p['vtj_prt'],
                floors=p['kerrosten_lkm'],year=p['kavu'],tyyppi=p['kayttarks']))
    return list(rows.values())


def buildings(collection, city, groups):
    features = collection['features']
    existing = [shape(f['geometry']) for f in features]
    for group in groups:
        index = sh.STRtree(existing)
        for uid,g,props in group:
            if city.covers(g) or not g.area or below_street(props):
                continue
            hits = index.geometries[index.query(g)]
            if len(hits) and np.any(sh.area(sh.intersection(hits,g)) > .1*np.minimum(sh.area(hits),g.area)):
                continue
            features.append(dict(type='Feature',id=uid,geometry=mapping(g),
                properties=dict(source_id=uid,mesh_count=0,**props)))
            existing.append(g)
    return collection


def coverage(tiles, city, layers):
    left,top,right,bottom = tiles
    cells = [(x,z) for z in range(top,bottom) for x in range(left,right)]
    boxes = sh.box(*zip(*(bounds((x,z,x+1,z+1)) for x,z in cells)))
    rows = [dict(x=x,z=z,municipal_m2=round(g.area)) for (x,z),g in
            zip(cells,sh.intersection(boxes,city))]
    for key,geometries in layers.items():
        matches = sh.STRtree(geometries).query(boxes,predicate='intersects')[0]
        for row,count in zip(rows,np.bincount(matches,minlength=len(rows))):
            row[key] = int(count)
    return rows


def vectors(area, city, tiles, strip=None):
    NORMAL.mkdir(parents=True,exist_ok=True)
    old = BASE/'helsinki/normalized'
    for name in ('streets.geojson','trees.geojson','buildings_lod2.npz'):
        shutil.copyfile(old/name,NORMAL/name)
    footprints,coast,lakes = osm(area,strip)
    data = buildings(json.loads((old/'buildings.geojson').read_bytes()),city,
                     [regional(),footprints])
    write(NORMAL/'buildings.geojson',data)
    layers = dict(buildings=[shape(f['geometry']) for f in data['features']])
    del data
    data = water(area,city,coast,lakes,json.loads((old/'water.geojson').read_bytes()))
    write(NORMAL/'water.geojson',data)
    layers['water'] = [shape(f['geometry']) for f in data['features']]
    layers['streets'] = [shape(f['geometry']) for f in
        json.loads((NORMAL/'streets.geojson').read_bytes())['features']
        if f['properties']['paatyyppi']=='Ajorata']
    layers['roads'] = []
    with (OUT/'osm/features.jsonl').open('rb') as stream:
        for line in stream:
            uid,tags,points = json.loads(line)
            if uid.startswith('w') and tags.get('highway','').removesuffix('_link') in (
                'motorway','primary','secondary','tertiary','residential','service','trunk',
                'unclassified','living_street','busway'):
                layers['roads'].append(sh.LineString(points))
    write(OUT/'coverage.json',coverage(tiles,city,layers))


def build(tiles, offline, *, kivenlahti=False, regional=False):
    area = sh.box(*bounds(tiles)).buffer(T,join_style='mitre')
    city = sh.box(*KAARI_BOUNDS)
    if not area.covers(city):
        raise ValueError('Expansion must include the Kaari source extent')
    verify_base(CACHE,PINS)
    strip = check(CACHE/STRIP,STRIP_HASH) if regional else None
    OUT.mkdir(exist_ok=True)
    dem = sheets(area,offline,kivenlahti=kivenlahti,regional=regional)
    (OUT/'manifest.json').unlink(missing_ok=True)
    counts = terrain(area,[CACHE/k for k in dem],BASE/'helsinki/raw/terrain.tif',HEL/'raw')
    print('Terrain pixels by source resolution',counts,flush=True)
    vectors(area,city,tiles,strip)
    outputs = {str(path.relative_to(OUT)):digest(path) for path in [
        *sorted(NORMAL.iterdir()),HEL/'raw/terrain.tif',HEL/'raw/coverage.tif',
        OUT/'osm/manifest.json',OUT/'osm/features.jsonl',OUT/'coverage.json']}
    write(HEL/'manifest.json',dict(bbox=area.bounds,baseline=digest(BASE_HASHES),
        outputs={k.removeprefix('helsinki/'):v for k,v in outputs.items() if k.startswith('helsinki/')}))
    outputs['helsinki/manifest.json'] = digest(HEL/'manifest.json')
    write(OUT/'manifest.json',dict(tiles=tiles,**(dict(inner=REGIONAL_INNER,strip=REGIONAL_STRIP) if regional else {}),compile_en=bounds(tiles),bbox=area.bounds,
          municipal=city.bounds,inputs=PINS | ({STRIP:STRIP_HASH} if strip else {}),
          dem=list(dem),sources=dem,pixels=counts,outputs=outputs))
    print(OUT/'manifest.json')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    extent = parser.add_mutually_exclusive_group()
    extent.add_argument('--tiles',nargs=4,type=int,default=(-42,-39,39,13))
    extent.add_argument('--regional',action='store_true',help='cover both Metro branches and the complete Ring Rail loop')
    parser.add_argument('--offline',action='store_true')
    parser.add_argument('--kivenlahti',action='store_true',
                        help='include the pre-acquired 2 m sheet from sources.metro_ground')
    args = parser.parse_args()
    build(REGIONAL_TILES if args.regional else args.tiles, args.offline,
          kivenlahti=args.kivenlahti, regional=args.regional)
