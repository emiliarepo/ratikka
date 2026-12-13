"""Offline audit of RC ground against individual OSM transport ways."""
import argparse
import base64
from collections import Counter, defaultdict
from dataclasses import dataclass
import gzip
import hashlib
import json
import math
from pathlib import Path

import numpy as np
import osmium
from pyproj import Transformer
import shapely as sh
from scipy.ndimage import label

ROADS = set('motorway trunk primary secondary tertiary unclassified residential living_street busway service'.split())
ROAD = {'asphalt', 'roadsetts', 'concrete roadway', 'crossing', 'gravel', 'setts', 'concrete', 'granite'}
PATH = ROAD | {'cycle', 'asphalt cycleway', 'asphalt pavement', 'pavement', 'decking', 'quay'}
BARE = {'ground', 'meadow', 'trees', 'shrub', 'rock', 'garden', 'soil', 'ballast'}


@dataclass
class Way:
    id: int
    tags: dict
    nodes: list
    xy: np.ndarray

    @property
    def path(self):
        return self.tags['highway'].removesuffix('_link') not in ROADS


def eligible(t):
    kind = t.get('highway', '')
    shared = kind in ('path', 'footway') and t.get('bicycle') in ('yes', 'designated', 'permissive')
    return (kind.removesuffix('_link') in ROADS or kind == 'cycleway' or shared) and not (
        any(t.get(k, 'no') != 'no' for k in ('bridge', 'tunnel', 'indoor', 'area', 'covered'))
        or any(t.get(k, '0') != '0' for k in ('layer', 'level'))
        or t.get('location') == 'underground' or 'construction' in t)


def source(pbf, meta):
    east, north = meta['origin']
    a, b, c, d = meta['bounds']
    to_grid = Transformer.from_crs(4326, 3879, always_xy=True)
    stream = osmium.FileProcessor(pbf).with_locations().with_filter(osmium.filter.KeyFilter('highway'))
    for obj in stream:
        if not obj.is_way() or not eligible(obj.tags) or len(obj.nodes) < 2:
            continue
        if not all(n.location.valid() for n in obj.nodes):
            continue
        xy = np.array([to_grid.transform(n.lon, n.lat) for n in obj.nodes])
        xy = (xy - [east, north]) * [1, -1]
        if sh.intersects(sh.LineString(xy), sh.box(a, b, c, d)):
            yield Way(obj.id, dict(obj.tags), [n.ref for n in obj.nodes], xy)


def sample(tile, size, x, z):
    h, g, factor, names = tile
    i, k = int(x), int(z)
    u, v = x-i, z-k
    p = k*(size+1)+i
    a, b, c, d = h[p], h[p+1], h[p+size+1], h[p+size+2]
    y = a+(b-a)*u+(c-a)*v if u+v <= 1 else d+(c-d)*(1-u)+(b-d)*(1-v)
    m = g[(int(z*factor)+1)*(size*factor+2)+int(x*factor)+1]
    return names[m], y*.01


class City:
    def __init__(self, path):
        digest = hashlib.sha256()

        def read(name):
            raw = (path/name).read_bytes()
            digest.update(raw)
            return json.loads(gzip.decompress(raw) if name.endswith('.rc') else raw)

        meta = self.meta = read('city.json')
        paths = read('paths.rc')
        self.size = meta['tileSize']
        self.tiles = {}
        for key in meta['cells']:
            row = read(f'tiles/{key}.rc')
            h = np.frombuffer(base64.b64decode(row['h']), '<i2').astype('=i2', copy=False)
            self.tiles[row['i'], row['k']] = (memoryview(h), base64.b64decode(row['ground']),
                                             row['factor'], meta['materials'])
        self.hash = digest.hexdigest()
        masks = [sh.Polygon(r['outline']).buffer(2) for r in paths['crossings']]
        for r in paths['bridges'] + paths['platforms']:
            radius = r['width']+3 if 'width' in r else max(r['left'], r['right'])+3
            masks.append(sh.LineString(np.array(r['points'])[:, [0, 2]]).buffer(radius))
        self.mask = sh.union_all(masks)
        sh.prepare(self.mask)
        self.route = sh.union_all([sh.LineString(np.array(paths['routes'][k]['points'])[:, [0, 2]])
                                   for k in ('12-0', '12-1')])

    def at(self, x, z):
        i, k = math.floor(x/self.size), math.floor(z/self.size)
        tile = self.tiles.get((i, k))
        return sample(tile, self.size, x-i*self.size, z-k*self.size) if tile else None


def runs(mask):
    edges = np.flatnonzero(np.diff(np.r_[False, mask, False]))
    return zip(edges[::2], edges[1::2])


def topology(ways):
    arms = defaultdict(list)
    for way in ways:
        for a, b in zip(way.nodes, way.nodes[1:]):
            if a != b:
                arms[a].append(way.id)
                arms[b].append(way.id)
    return {n: ids for n, ids in arms.items() if len(ids) >= 3}


def inspect(way, city, junctions, counts):
    line = sh.LineString(way.xy)
    if line.length < 1:
        return []
    # Include endpoints. Adjacent samples are at most a metre apart.
    s = np.linspace(0, line.length, math.ceil(line.length)+1)
    step = s[1]
    def points(t):
        return sh.get_coordinates(sh.line_interpolate_point(line, np.clip(t, 0, line.length)))
    xy = points(s)
    tangent = points(s+1)-points(s-1)
    length = np.linalg.norm(tangent, axis=1)
    kind = way.tags['highway']
    radius = .6 if way.path else 1.0 if kind == 'service' else 1.4
    normal = tangent[:, ::-1]*[-1, 1]*radius/np.maximum(length[:, None], .01)
    allowed = PATH if way.path else ROAD
    mats = np.full((len(s), 3), '', dtype=object)
    heights = np.full(mats.shape, np.nan)
    for j, pts in enumerate((xy-normal, xy, xy+normal)):
        masked = sh.contains_xy(city.mask, *pts.T)
        for i, (x, z) in enumerate(pts.tolist()):
            if not masked[i] and (hit := city.at(x, z)):
                mats[i, j], heights[i, j] = hit
    valid = np.isfinite(heights).all(axis=1) & (length > .8)
    counts['sections'] += len(s)
    counts['usable'] += int(valid.sum())
    good = np.isin(mats, list(allowed))
    bare = np.isin(mats, list(BARE))
    y = heights[:, 1]
    cross = abs(heights[:, 0]-heights[:, 2])/(2*radius)
    grade = np.r_[abs(np.diff(y))/step, 0]
    stations = np.r_[0, np.cumsum(np.linalg.norm(np.diff(way.xy, axis=0), axis=1))]
    nodes = [(t, n) for t, n in zip(stations, way.nodes) if n in junctions]
    results = []

    def emit(reason, a, b, i, strong=False):
        near = [(abs(t-s[i]), n) for t, n in nodes if s[a]-7 <= t <= s[b-1]+7]
        node = min(near)[1] if near else None
        x, z = xy[i]
        row = dict(issue=reason, way=way.id, name=way.tags.get('name', ''), highway=kind,
                   xz=np.round(xy[i], 3).tolist(), station=round(float(s[i]), 2),
                   interval=[round(float(s[j]), 2) for j in (a, b-1)],
                   materials=mats[i].tolist(), heights=np.round(heights[i], 3).tolist(),
                   radius=radius, line12=round(city.route.distance(sh.Point(x, z)), 1),
                   confidence='strong' if strong else 'review')
        if node:
            row.update(node=node, arms=junctions[node])
        if reason == 'drop':
            row.update(nextHeight=round(float(y[i+1]), 3), nextXZ=np.round(xy[i+1], 3).tolist(),
                       gradePct=round(float(100*grade[i]), 1))
        if reason == 'crossfall':
            row['crossPct'] = round(float(100*cross[i]), 1)
        results.append(row)

    public = (not way.path and kind != 'service' and way.tags.get('access') not in ('private', 'no')
              and way.tags.get('surface', '') not in ('dirt', 'ground', 'grass', 'unpaved', 'earth'))
    paved = valid & good[:, 1] & (y > city.meta['sea']+.05)
    for a, b in runs(paved & np.r_[paved[1:], False] & (grade > .22)):
        i = a+grade[a:b].argmax()
        emit('drop', a, b+1, i, public and grade[i] > .4 and good[i:i+2].all())
    for a, b in runs(paved & good.all(axis=1) & (cross > .15)):
        if b-a >= 3:
            i = a+cross[a:b].argmax()
            emit('crossfall', a, b, i, public and cross[i] > .25 and b-a >= 4)
    for a, b in runs(valid & ~good.any(axis=1)):
        if (b-a)*step < 3:
            continue
        i = (a+b-1)//2
        junction = any(s[a]-7 <= t <= s[b-1]+7 for t, _ in nodes)
        reason = 'junction-gap' if junction else 'path-gap' if way.path else 'road-gap'
        emit(reason, a, b, i)
    if not way.path:
        for side in (0, 2):
            for a, b in runs(valid & bare[:, side] & good[:, 2-side]):
                if (b-a)*step >= 6:
                    emit('half-road', a, b, (a+b-1)//2)
    return results


def road_arms(ways):
    arms = defaultdict(list)
    for way in ways:
        if way.path:
            continue
        for i, n in enumerate(way.nodes):
            for direction in (-1, 1):
                if 0 <= i+direction < len(way.nodes):
                    arms[n].append((way, i, direction))
    return {n: a for n, a in arms.items() if len(a) >= 3}


def check_join(node, arms, city, pitch=.5):
    """Compare local eight-neighbour pavement components at road arm anchors."""
    way, i, _ = arms[0]
    x, z = way.xy[i]
    offset = np.arange(-14, 14.1, pitch)
    xx, zz = np.meshgrid(x+offset, z+offset)
    if sh.intersects_xy(city.mask, xx, zz).any():
        return None
    samples = [city.at(a, b) for a, b in zip(xx.ravel().tolist(), zz.ravel().tolist())]
    if None in samples:
        return None
    road = np.array([m in ROAD for m, _ in samples]).reshape(xx.shape)
    # A cycle strip, rail groove or paved apron can carry a crossing.
    traversable = PATH | {'tracks', 'curb'}
    corridor = np.array([m in traversable for m, _ in samples]).reshape(xx.shape)
    labels, _ = label(corridor, structure=np.ones((3, 3)))
    anchors = []
    for way, i, direction in arms:
        line = sh.LineString(way.xy[i::direction])
        if line.length < 4:
            continue
        p = line.interpolate(min(10, line.length))
        nearby = ((xx-p.x)**2+(zz-p.y)**2 <= 4) & road
        anchors.append(dict(way=way.id, name=way.tags.get('name', ''), direction=direction,
                            highway=way.tags['highway'],
                            xz=[round(p.x, 3), round(p.y, 3)],
                            components=np.unique(labels[nearby]).tolist()))
    if len(anchors) < 3:
        return None
    linked = [set(a['components']) for a in anchors if a['components']]
    split = len(linked) >= 2 and not set.intersection(*linked)
    if not split and len(linked) == len(anchors):
        return None
    if split and pitch > .2:
        return check_join(node, arms, city, .2)
    for arm in anchors:
        arm['profile'] = [hit[0] if (hit := city.at(*p)) else None
                          for p in np.linspace([x, z], arm['xz'], 11)]
    return dict(node=node, pitch=pitch, xz=[round(float(x), 3), round(float(z), 3)],
                line12=round(city.route.distance(sh.Point(x, z)), 1),
                issue='local-split' if split else 'missing-anchor', arms=anchors)


def shortlist(rows):
    selected = []
    for r in rows:
        if r['confidence'] == 'strong' and all(
                math.dist(r['xz'], other['xz']) > 50 for other in selected):
            selected.append(r)
        if len(selected) == 6:
            break
    return selected


def traffic_index(data):
    ways = defaultdict(set)
    turns = defaultdict(set)
    for mode, edges in data['modes'].items():
        for edge in edges:
            ways[edge['w']].add(mode)
            for dst, _ in edge['next']:
                other = edges[dst]
                if edge['b'] == other['a']:
                    turns[edge['b']].add((mode, edge['w'], other['w']))
    return ways, turns


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('city', type=Path)
    parser.add_argument('--pbf', type=Path, default=Path('.local/sources/osm/Helsinki.osm.pbf'))
    parser.add_argument('--traffic', type=Path)
    parser.add_argument('--out', type=Path, default=Path('.local/junctions'))
    args = parser.parse_args()
    city = City(args.city)
    osm = hashlib.sha256(args.pbf.read_bytes()).hexdigest()
    ways = list(source(args.pbf, city.meta))
    nodes = topology(ways)
    counts = Counter(ways=len(ways), junctions=len(nodes))
    rows = [r for way in ways for r in inspect(way, city, nodes, counts)]
    roads = road_arms(ways)
    counts['roadJunctions'] = len(roads)
    joins = [j for n, arms in roads.items() if (j := check_join(n, arms, city))]
    joins.sort(key=lambda j: (j['issue'] != 'local-split', j['line12']))
    report = dict(city=city.hash, osm=osm, counts=counts, issues=Counter(r['issue'] for r in rows))
    if args.traffic:
        data = json.loads(gzip.decompress(args.traffic.read_bytes()))
        report['traffic'] = dict(city=data['city'], osm=data['osm'])
        if data['city'] == city.hash and data['osm'] == osm:
            modes, turns = traffic_index(data)
            counts['junctionsWithTurns'] = len(nodes.keys() & turns.keys())
            for r in rows:
                r['modes'] = sorted(modes[r['way']])
                r['turns'] = sorted(t for t in turns.get(r.get('node'), ()) if r['way'] in t[1:])
        else:
            report['traffic']['warning'] = 'Digest mismatch, connectivity overlay skipped'
    rows.sort(key=lambda r: (r['confidence'] != 'strong', r['line12'] > 110, r['line12'], r['way']))
    for j in joins:
        if args.traffic and 'warning' not in report['traffic']:
            j['turns'] = sorted(turns.get(j['node'], ()))
    report['joins'] = Counter(j['issue'] for j in joins)
    print(json.dumps(report))
    args.out.mkdir(parents=True, exist_ok=True)
    splits = [j for j in joins if j['issue'] == 'local-split'
              and all(a['highway'] != 'service' and a['components'] for a in j['arms'])]
    report.update(findings=rows, junctions=joins, shortlist=shortlist(rows), reviewSplits=splits[:4])
    (args.out/'audit.json').write_text(json.dumps(report, ensure_ascii=False, allow_nan=False, indent=2))
    for j in report['reviewSplits']:
        print('review split', j['node'], j['xz'], [a['name'] for a in j['arms']])
    for r in shortlist(rows):
        print(r['issue'], r['way'], r['name'], r['xz'], r['materials'], r['heights'])


if __name__ == '__main__':
    main()
