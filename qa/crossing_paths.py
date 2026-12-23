"""Follow OSM crossing ends into each connected arm on the packed ground."""
import argparse
from collections import Counter, defaultdict
from dataclasses import dataclass
import gzip
import hashlib
import json
from math import floor, hypot
from pathlib import Path

import osmium
from pyproj import Transformer
import shapely as sh

from qa.packed_lanes import City, WALK, tile_key

STEP = .25
PAVED = {'asphalt', 'concrete', 'concrete:plates', 'paving_stones', 'sett', 'paved', 'cobblestone'}


@dataclass
class Way:
    key: str
    tags: dict
    nodes: list
    xy: list

    @property
    def crossing(self):
        return any(self.tags.get(k) == 'crossing' for k in ('footway', 'cycleway'))


def source(pbf, meta, counts):
    east, north = meta['origin']
    bounds = sh.box(*meta['bounds'])
    transform = Transformer.from_crs(4326, 3879, always_xy=True).transform
    stream = osmium.FileProcessor(pbf).with_locations().with_filter(osmium.filter.KeyFilter('highway'))
    for obj in stream:
        if not obj.is_way() or obj.tags['highway'] not in ('path', 'footway', 'pedestrian', 'cycleway'):
            continue
        if len(obj.nodes) < 2 or not all(n.location.valid() for n in obj.nodes):
            counts['invalidSourceWays'] += 1
            continue
        xy = [(x-east, north-y) for x, y in (transform(n.lon, n.lat) for n in obj.nodes)]
        if bounds.intersects(sh.LineString(xy)):
            yield Way(f'w{obj.id}', dict(obj.tags), [n.ref for n in obj.nodes], xy)


def arms(ways, counts):
    """Keep both directions of a through path. A nearby vertex is insufficient."""
    ends = defaultdict(list)
    for way in ways:
        if way.crossing:
            for side in (0, -1):
                ends[way.nodes[side]].append((way, side))
    seen = set()
    for path in ways:
        if path.crossing:
            continue
        for i, node in enumerate(path.nodes):
            for zebra, side in ends.get(node, ()):
                seen.add((zebra.key, side))
                for direction in (-1, 1):
                    if 0 <= i+direction < len(path.nodes):
                        yield zebra, side, path, i, direction
    counts['ends'] = sum(map(len, ends.values()))
    counts['noConnectingPath'] = counts['ends']-len(seen)


def stations(points, limit):
    """Quarter-metre stations with local normal, preserving bends."""
    start = 0.
    index = 0
    for (x, z), (u, v) in zip(points, points[1:]):
        length = hypot(u-x, v-z)
        if not length:
            continue
        dx, dz = (u-x)/length, (v-z)/length
        while index*STEP <= min(start+length, limit):
            s = index*STEP-start
            yield x+s*dx, z+s*dz, -dz, dx
            index += 1
        start += length
        if start >= limit:
            break


def exclusion(tags):
    if (any(tags.get(k, 'no') != 'no' for k in ('bridge', 'tunnel', 'indoor', 'covered'))
            or any(tags.get(k, '0') != '0' for k in ('level', 'layer'))
            or tags.get('location') == 'underground'):
        return 'unknown-level'
    if (tags.get('area') == 'yes' or 'construction' in tags
            or any(tags.get(k) in ('no', 'private', 'customers') for k in ('access', 'foot'))
            or (tags['highway'] == 'cycleway' and tags.get('foot') not in ('yes', 'designated', 'permissive'))):
        return 'excluded'


def inspect(city, arm, structures):
    zebra, side, path, i, direction = arm
    node = path.nodes[i]
    x, z = path.xy[i]
    row = dict(id=f'{zebra.key}:{side}:n{node}:{path.key}:n{path.nodes[i+direction]}',
               crossing=zebra.key, node=node, path=path.key, tile=tile_key(x, z, city.size),
               x=round(x, 3), z=round(z, 3), kind=path.tags['highway'], surface=path.tags.get('surface'))
    reason = exclusion(zebra.tags) or exclusion(path.tags)
    if reason:
        return dict(row, status=reason)
    inward = zebra.xy if side == 0 else zebra.xy[::-1]
    # Stop at the crossing midpoint or four metres, whichever comes first.
    inner = list(stations(inward, min(4, sh.LineString(inward).length/2)))
    outer = list(stations(path.xy[i::direction], 8))
    if len(inner) < 2 or len(outer) < 2:
        return dict(row, status='short')
    points = inner[:0:-1] + outer
    line = sh.LineString([(x, z) for x, z, _, _ in points])
    if len(structures.query(line, predicate='dwithin', distance=.5)):
        return dict(row, status='unknown-level')
    hits = [city.at(x, z) for x, z, _, _ in points]
    if None in hits:
        return dict(row, status='outside')
    row['y'] = round(hits[len(inner)-1][1], 3)
    row['sampledM'] = (len(points)-1)*STEP
    row['tiles'] = sorted({tile_key(x, z, city.size) for x, z, _, _ in points})
    rise = max(abs(a[1]-b[1]) for a, b in zip(hits, hits[1:]))
    row['maxStepM'] = round(rise, 3)
    if rise > .18:
        return dict(row, status='unknown-grade')
    row['blocked'] = any(b for _, _, b in hits)
    gaps = []
    start = 0
    for end in range(len(hits)+1):
        if end < len(hits) and hits[end][0] not in WALK:
            continue
        if end-start >= 4:
            mid = (start+end-1)//2
            x, z, _, _ = points[mid]
            edges = [city.at(a+s*dx, b+s*dz) for a, b, dx, dz in points[start:end] for s in (-.5, .5)]
            gaps.append(dict(xyz=[x, round(hits[mid][1], 3), z],
                             offsetM=(start-len(inner)+1)*STEP, lengthM=(end-start)*STEP,
                             materials=sorted({m for m, _, _ in hits[start:end]}),
                             bracketed=start > 0 and end < len(hits),
                             bareAcross1m=None if None in edges else all(e[0] not in WALK for e in edges)))
        start = end+1
    if row['blocked']:
        status = 'blocked'
    elif path.tags.get('surface') not in PAVED:
        status = 'unconfirmed-finish'
    elif gaps:
        status = 'surface'
    else:
        status = 'clear'
    return dict(row, status=status, gaps=gaps)


def mask(paths):
    shapes = [sh.Polygon(r['outline']) for r in paths['crossings']]
    for r in paths['bridges'] + paths['platforms']:
        width = max(r.get('width', 0), r.get('left', 0), r.get('right', 0))
        shapes.append(sh.LineString([(x, z) for x, _, z, *_ in r['points']]).buffer(width+2))
    return sh.STRtree(shapes)


def inventory(city, rows):
    """Check municipal ownership where the rasterizer sampled the gap."""
    from compiler.geo import HEL, ORIGIN, registry
    from compiler.layout import MATERIALS, municipal

    if list(ORIGIN) != city.meta['origin']:
        raise ValueError('Inventory origin differs from packed city')
    streets = registry('streets')
    for row in rows:
        for gap in row.get('gaps', []):
            x, _, z = gap['xyz']
            _, (_, _, _, factor) = city.load(tile_key(x, z, city.size))
            centre = sh.Point((floor(x*factor)+.5)/factor, (floor(z*factor)+.5)/factor)
            gap['inventory'] = sorted(
                [f.id, f.get('alatyyppi'), MATERIALS[m] if (m := municipal(f)) is not None else None]
                for f in streets.near(centre))
    with (HEL/'streets.geojson').open('rb') as f:
        return hashlib.file_digest(f, 'sha256').hexdigest()


def audit(path, pbf, streets=False):
    digest = hashlib.sha256()
    def read(name):
        data = (path/name).read_bytes()
        if name != 'city.json':
            digest.update(data)
        return data

    city = City(read)
    counts = Counter()
    ways = list(source(pbf, city.meta, counts))
    if not any(w.crossing for w in ways):
        raise ValueError('No crossing ways in source bounds')
    payload = city.read('paths.rc')
    paths = json.loads(gzip.decompress(payload))
    structures = mask(paths)
    routes = {key: sh.LineString([(x, z) for x, _, z, *_ in r['points']])
              for key, r in paths['routes'].items() if 'of' not in r}
    tracks = sh.STRtree(list(routes.values()))
    marked = defaultdict(set)
    lanes = []
    ids = []
    route_keys = list(routes)
    for key in sorted(city.keys):
        raw, _ = city.load(key)
        for ident, (way, *_) in raw.get('crosswalks', {}).items():
            if way:
                marked[way].add(ident)
        for lane, points in raw.get('paths', []):
            lanes.append(sh.LineString([(x, z) for x, _, z in points]))
            ids.append([key, lane])
    packed_hash = digest.hexdigest()
    walks = sh.STRtree(lanes)
    rows = []
    for arm in sorted(arms(ways, counts), key=lambda a: tile_key(*a[0].xy[a[1]], city.size)):
        row = inspect(city, arm, structures)
        row['zebrasOnWay'] = sorted(marked[row['crossing']])
        node = sh.Point(row['x'], row['z'])
        row['routes100m'] = sorted(route_keys[i] for i in tracks.query(node, predicate='dwithin', distance=100))
        for gap in row.get('gaps', []):
            x, _, z = gap['xyz']
            gap['nearbyPaths'] = sorted(ids[i] for i in walks.query(sh.Point(x, z), predicate='dwithin', distance=.4))
        rows.append(row)
    street_hash = inventory(city, rows) if streets else None
    with pbf.open('rb') as f:
        source_hash = hashlib.file_digest(f, 'sha256').hexdigest()
    return dict(manifestSHA256=city.manifest_hash, pathsAndTilesSHA256=packed_hash,
                sourceSHA256=source_hash, streetsSHA256=street_hash, partial=city.meta.get('partial', False), cells=len(city.keys),
                counts=counts, states=Counter(r['status'] for r in rows), rows=rows)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('city', type=Path)
    parser.add_argument('--pbf', type=Path, default=Path('.local/sources/extent/osm/Helsinki.osm.pbf'))
    parser.add_argument('--streets', action='store_true', help='Compare gap texels to the active YLRE inventory')
    args = parser.parse_args()
    print(json.dumps(audit(args.city, args.pbf, args.streets)))
