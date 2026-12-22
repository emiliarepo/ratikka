"""Hopealaakso advisory heads and direction-specific detector limits. Run after the city bake."""
import base64
import gzip
import hashlib
import json
import math
from pathlib import Path
import struct

from shapely import LineString, Point

from scripts.compact_tiles import unpack_heights

ROOT = Path(__file__).resolve().parents[1]
# Reviewed upstream FI:8 nodes only. The opposite-end node may be a repeater.
APPROACHES = {'12-0': 14070155412, '12-1': 14070155416}


def foot(tile, x, z, materials):
    x -= tile['i'] * 192
    z -= tile['k'] * 192
    if not (4 < x < 188 and 4 < z < 188):
        raise ValueError('Review neighbouring tiles for clearance')
    f = tile['factor']
    index = (1 + int(z*f)) * (192*f+2) + 1 + int(x*f)
    material = materials[base64.b64decode(tile['ground'])[index]]
    if material not in ('pavement', 'setts'):
        raise ValueError(f'Review mast surface {material}')
    # A packed regional city keeps its heights as byte planes.
    h = unpack_heights(tile['hPlanes']).tobytes() if 'hPlanes' in tile else base64.b64decode(tile['h'])
    i = int(z)*193 + int(x)
    a, b, c, d = (struct.unpack_from('<h', h, 2*(i+j))[0] for j in (0, 1, 193, 194))
    u, v = x % 1, z % 1
    return (a+(b-a)*u+(c-a)*v if u+v <= 1 else d+(c-d)*(1-u)+(b-d)*(1-v))*.01


def post(tile, x, z):
    near = [(math.dist((p[1], p[3]), (x, z)), p[1], p[3]) for p in tile['props'] if p[0] == 'light']
    return min(near)[1:] if near and min(near)[0] < 1 else (x, z)


def line(points):
    return LineString([(x, z) for x, _, z, *_ in points])


def compile_signals(root=ROOT, city=None):
    cache, city = root/'.local/sources', city or root/'web/city'
    hashes = {}

    def read(path):
        raw = path.read_bytes()
        name = Path('web/city')/path.relative_to(city) if path.is_relative_to(city) else path.relative_to(root)
        hashes[str(name)] = hashlib.sha256(raw).hexdigest()
        if path.suffix == '.jsonl':
            return (json.loads(row) for row in raw.splitlines() if b'FI:8' in row)
        return json.loads(gzip.decompress(raw) if path.suffix == '.rc' else raw)

    meta = read(city/'city.json')
    paths = read(city/'paths.rc')
    walks = read(cache/'rails/walks.json')
    register = read(cache/'signals/lights.json')
    if not register['crs']['properties']['name'].endswith(':3879') or meta['crs'] != 'EPSG:3879':
        raise ValueError('Expected EPSG:3879')
    junction, = (f for f in register['features'] if f['properties']['numero'] == 655)
    centre = junction['geometry']['coordinates']
    geo = cache/'north' if '13-0' in paths['routes'] else cache
    nodes = {key: xy for key, tags, xy in read(geo/'osm/features.jsonl')
             if tags.get('highway') == 'traffic_signals' and tags.get('traffic_signals') == 'FI:8'}
    tracks = {k: line(r['points']) for k, r in paths['routes'].items()}
    e, n = meta['origin']
    mid = Point(centre[0]-e, n-centre[1])

    def detector(key, node, upstream):
        fid = f'n{node}'
        xy = nodes[fid]
        if not any(n == node for n, *_ in walks[key]) or math.dist(centre, xy) > 30:
            raise ValueError(f'Review junction membership {fid}')
        point = Point(xy[0]-e, n-xy[1])
        track = tracks[key]
        s = track.project(point)
        if track.distance(point) > .25 or (track.project(mid) > s) != upstream:
            raise ValueError(f'Review approach {fid}')
        return s

    heads = []
    movements = []
    # The southern arm has no reviewed entrance head. Detect occupancy at
    # the edge of the crossing and release only after the rear clears it.
    def movement(key, entry, exit, head, node):
        track = tracks[key]
        if not 20 < exit-entry < 55:
            raise ValueError(f'Review detector limits {key}')
        route = paths['routes'][key]
        # Match Route.nearest: sample indices, not cumulative chord distance.
        def station(d):
            p = track.interpolate(d)
            pts = route['points']
            i = min(range(len(pts)), key=lambda j: math.hypot(pts[j][0]-p.x, pts[j][2]-p.y))
            a, b = max(0, i-1), min(len(pts)-1, i+1)
            local = line(pts[a:b+1])
            return round((a + local.project(p)/local.length*(b-a))*route['length']/(len(pts)-1), 3)
        samples = math.ceil(exit-entry)
        axis = [[round(p.x, 3), round(p.y, 3)] for p in
                (track.interpolate(entry+(exit-entry)*i/samples) for i in range(samples+1))]
        movements.append(dict(key=key, head=head, node=f'n{node}', entry=station(entry),
                              exit=station(exit), axis=axis))

    for key, node in APPROACHES.items():
        fid = f'n{node}'
        track = tracks[key]
        s = detector(key, node, True)
        a, b = track.interpolate(s-1), track.interpolate(s+1)
        tx, tz = (b.x-a.x)/a.distance(b), (b.y-a.y)/a.distance(b)
        anchor = track.interpolate(s)
        x, z = round(anchor.x-3*tz, 4), round(anchor.y+3*tx, 4)
        tile = read(city/f'tiles/{math.floor(x/192)}_{math.floor(z/192)}.rc')
        # A lamp post this close carries the signal too.
        x, z = post(tile, x, z)
        y = foot(tile, x, z, meta['materials'])
        pole = Point(x, z)
        axes = [*tracks.values(), *(line(pts) for _, pts, *_ in tile['rails'] if len(pts) > 1)]
        clearance = min(axis.distance(pole) for axis in axes)
        obstacles = [(p[1], p[3]) for p in tile['props'] if p[0] != 'light' or (p[1], p[3]) != (x, z)]
        obstacles.extend((px, pz) for site in paths['contact'] for px, _, pz in site['bases'])
        if clearance < 2.45 or any(pole.distance(Point(p)) < 1 for p in obstacles):
            raise ValueError(f'Review clearance {fid}')
        exit = detector(key, 14070155410, False) if key == '12-1' else track.project(
            tracks['12-1'].interpolate(detector('12-1', 14070155416, True)))
        movement(key, s, exit, fid, node)
        heads.append(dict(id=fid, x=x, y=round(y, 4), z=z,
                          yaw=round(math.atan2(-tx, -tz), 7), axisDistance=round(clearance, 3)))
    if '11-0' in tracks:
        south = Point(4183, 153)
        west = detector('11-1', 12117422864, True)
        if tracks['11-1'].interpolate(west).distance(tracks['12-0'].interpolate(
                detector('12-0', 14070155412, True))) > .7:
            raise ValueError('Review shared west head')
        movement('11-1', west, tracks['11-1'].project(south), f"n{APPROACHES['12-0']}", 12117422864)
        movement('11-0', tracks['11-0'].project(south), detector('11-0', 14070155411, False),
                 None, 14070155411)
    return dict(version=2, movements=movements, junction=junction['id'], status=junction['properties']['tyyppi'],
                sources=hashes, heads=heads)


if __name__ == '__main__':
    from .geo import pack

    data = compile_signals()
    pack(ROOT/'web/city/signals.rc', data)
    print(data['status'], data['heads'])
