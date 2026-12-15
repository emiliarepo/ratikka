"""Compile the optional line 12 water traffic after terrain and piers."""
import argparse
import base64
import gzip
import hashlib
import json
from pathlib import Path

import numpy as np
import shapely as sh
from scipy.interpolate import CubicSpline

from .geo import CACHE, HEL, ORIGIN, OUT, T, osm, pack, xz
from .terrain import completed_water

# Art-directed periodic tracks, local east/south metres. The horizontal
# envelope includes prop wash, current offset and a clearance margin.
FLEET = [
    ('selka', 'ferry', 28, 10, 4.65, [
        (2980,-590),(2860,-845),(3070,-965),(3260,-810),(3230,-390),
        (3230,75),(2870,325),(2460,180),(2490,-125),(2780,-290)]),
    ('salmi', 'launch', 13, 5, 3.2, [
        (1350,-770),(1120,-875),(960,-800),(1060,-735),(1280,-685),
        (1450,-480),(1620,-290),(1680,-470),(1430,-615)]),
    ('silta', 'launch', 13, 5, 2.8, [
        (1800,-824),(1770,-710),(1730,-596),(1780,-587),(1830,-718),(1860,-791)]),
    ('luoto', 'sloop', 17, 14, 2.45, [
        (2680,-565),(2800,-510),(2660,-340),(2480,-290),(2500,-395),(2590,-490)]),
    ('ranta', 'launch', 13, 5, 3.75, [
        (3410,-410),(3520,-690),(3710,-780),(3740,-585),(3550,-390)]),
    ('niemi', 'sloop', 17, 14, 2.8, [
        (1860,-240),(2040,-190),(2030,120),(1950,155),(1870,35),(1800,-105)]),
]


def curve(points):
    """Emit cubic power coefficients so playback uses the checked geometry."""
    n = len(points)
    spline = CubicSpline(np.arange(n+1), [*points, points[0]], bc_type='periodic')
    # A cubic's velocity is inside the convex hull of its three derivative
    # controls. Sample at <= 1 m and reserve an extra metre around the line.
    a,b,c,_ = spline.c
    speed = np.linalg.norm([c,b+c,3*a+2*b+c], axis=2).max()
    samples = spline(np.linspace(0, n, n*int(np.ceil(speed))+1))
    line = sh.LineString(samples)
    if not line.is_ring:
        raise ValueError('Water route must be simple and closed')
    return line, spline.c.transpose(1,0,2).reshape(n,8).tolist()


def clearance(area, height, paths, sea):
    for crossing in paths['crossings']:
        if area.intersects(sh.Polygon(crossing['outline'])):
            raise ValueError(crossing['way'])
    for bridge in paths['bridges']:
        xyz = np.array(bridge['points'])[:,:3]
        axis = sh.LineString(xyz[:,[0,2]])
        width = max(bridge['left'], bridge['right'])+4
        if area.distance(axis) > width:
            continue
        if bridge['kind'] != 'cable':
            raise ValueError(bridge['way'])
        stations = np.linspace(0, bridge['b']-bridge['a'], len(xyz))
        for s in [*bridge['piers'], bridge['pylon']]:
            post = sh.Point(*(np.interp(s, stations, v) for v in xyz.T[[0,2]]))
            if area.distance(post) < (38 if s == bridge['pylon'] else 18):
                raise ValueError(f"{bridge['way']} support {s}")
        for p,q in zip(xyz,xyz[1:]):
            if min(p[1],q[1])-sea < height+3 and area.distance(
                    sh.LineString([p[[0,2]], q[[0,2]]])) <= width:
                raise ValueError(f"{bridge['way']} soffit")


def compile_marks(water, root=CACHE/'hri/maritime'):
    """Convert normalized Väylävirasto maritime marks in local water to compact records."""
    folder = Path(root)
    if not folder.exists():
        return []
    hashes = {}
    manifest_path = folder / 'manifest.json'
    if manifest_path.is_file():
        for entry in json.loads(manifest_path.read_text()).get('files', ()):
            hashes[entry['path']] = entry['sha256']
    marks = []
    seen = set()
    for path in sorted(folder.glob('*.geojson')):
        raw = path.read_bytes()
        if path.name in hashes and hashlib.sha256(raw).hexdigest() != hashes[path.name]:
            raise ValueError(f'Maritime source changed: {path}')
        for feat in json.loads(raw).get('features', ()):
            coords = (feat.get('geometry') or {}).get('coordinates')
            if not coords or len(coords) < 2:
                continue
            pt = xz(coords[:2])
            x, z = round(float(pt[0]), 2), round(float(pt[1]), 2)
            key = (round(x), round(z))
            if key in seen:
                continue
            if not water.contains(sh.Point(x, z)):
                continue
            seen.add(key)
            props = feat.get('properties') or {}
            marks.append(dict(
                x=x, z=z,
                kind=str(props.get('kind') or 'buoy'),
                lit=bool(props.get('lit', False)),
            ))
    return marks


def compile_marine(city=OUT):
    digest = hashlib.sha256()

    def read(name):
        raw = (city/name).read_bytes()
        digest.update(raw)
        return json.loads(gzip.decompress(raw) if name.endswith('.rc') else raw)

    meta, paths, piers = map(read, ['city.json','paths.rc','piers.rc'])
    if (meta['partial'] or meta['origin'] != ORIGIN.tolist() or meta['tileSize'] != T
            or meta['crs'] != 'EPSG:3879' or meta['verticalDatum'] != 'N2000'
            or meta['sea'] != piers['sea']):
        raise ValueError('Expected complete line 12 city and matching piers')
    for source in [HEL/'water.geojson', CACHE/'osm/features.jsonl',
                   Path(__file__).parent/'overrides/shore.json']:
        digest.update(source.read_bytes())
    ways,_ = osm()
    water = sh.union_all([f.g for f in completed_water(ways)[0]])
    obstacles = [sh.Polygon(deck['ring']) for deck in piers['decks']]
    obstacles.extend(f.g for f in ways if f.get('man_made') in ('pier','breakwater','groyne'))
    routes, occupied = [], []
    for key,kind,radius,height,speed,points in FLEET:
        line,segments = curve(points)
        area = line.buffer(radius+1)
        if not water.contains(area):
            raise ValueError(f'{key} shoreline {area.difference(water).bounds}')
        if any(area.intersects(g) for g in obstacles+occupied):
            raise ValueError(f'{key} landing or traffic conflict')
        clearance(area, height, paths, meta['sea'])
        occupied.append(area)
        routes.append(dict(id=key,kind=kind,speed=speed,segments=segments))
    sweep = sh.union_all(occupied)
    padded = sweep.buffer(2)
    sh.prepare(padded)
    sh.prepare(sweep)
    for cell in meta['cells']:
        i,k = map(int, cell.split('_'))
        x,z = i*T,k*T
        if not sweep.intersects(sh.box(x-2,z-2,x+T+2,z+T+2)):
            continue
        tile = read(f'tiles/{cell}.rc')
        h = np.frombuffer(base64.b64decode(tile['h']), '<i2').reshape(T+1,T+1)
        rows,cols = np.where(h > (meta['sea']-1.25)*100)
        if len(rows) and sh.intersects_xy(padded, x+cols, z+rows).any():
            raise ValueError(f'Shallow terrain at {cell}')
    marks = compile_marks(water)
    return dict(version=1, sea=meta['sea'], sha256=digest.hexdigest(), routes=routes, marks=marks)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--city', type=Path, default=OUT)
    args = parser.parse_args()
    pack(args.city/'marine.rc', compile_marine(args.city))
