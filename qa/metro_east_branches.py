"""Inventory directed OSM platform-centre tracks against the pinned city manifest.

Run python qa/metro_east_branches.py .local/sources .local/geometry20
Distances are horizontal metres. Structure lengths use OSM way tags.
"""
from argparse import ArgumentParser
from bisect import bisect_left
import gzip
from hashlib import file_digest
from itertools import pairwise
import json
from math import floor
from pathlib import Path
import sys
from zipfile import ZipFile

import osmium as osm
from pyproj import Transformer
from shapely import LineString, Point, box
from shapely.ops import substring

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from compiler.metro import require, rows

CITY = '8e65766c25c7d3fd07bb1ece2af05d1f5ee5e4807c45da8d596291ed87e8ff9f'
METRO = 'abf4c2ba56e5ff651af7ebf65b68fa2bc95e5d7afa034bb98fe7b467d196fafa'
BRANCHES = (
    ('Itäkeskus', 'Puotila', 'Rastila', 'Vuosaari'),
    ('Itäkeskus', 'Myllypuro', 'Kontula', 'Mellunmäki'),
)


def read_tracks(pbf, relations):
    routes = {}
    ids = set()
    for r in osm.FileProcessor(pbf, osm.osm.RELATION).with_filter(osm.filter.IdFilter(relations)):
        require(r.tags['route'] == 'subway', r.id)
        rail = [m.ref for m in r.members if m.type == 'w' and not m.role]
        stops = [m.ref for m in r.members if m.type == 'n' and m.role == 'stop']
        platforms = [m.ref for m in r.members if m.type == 'w' and m.role == 'platform']
        routes[r.id] = rail, list(zip(stops, platforms, strict=True))
        ids.update(rail + platforms)
    require(set(routes) == relations, 'missing eastern relation')
    ways, tags, nodes = {}, {}, set()
    for w in osm.FileProcessor(pbf, osm.osm.WAY).with_filter(osm.filter.IdFilter(ids)):
        tags[w.id] = dict(w.tags)
        ways[w.id] = [n.ref for n in w.nodes]
        nodes.update(ways[w.id])
    xy, refs = {}, {}
    project = Transformer.from_crs(4326, 3879, always_xy=True)
    for n in osm.FileProcessor(pbf, osm.osm.NODE).with_filter(osm.filter.IdFilter(nodes)):
        e, north = project.transform(n.location.lon, n.location.lat)
        xy[n.id] = e - 25497000, 6673000 - north
        refs[n.id] = n.tags.get('ref')
    return routes, ways, tags, xy, refs


def coverage(line, size, cells):
    x0, z0, x1, z1 = (floor(v / size) for v in line.bounds)
    keys = set()
    for x in range(x0, x1 + 1):
        for z in range(z0, z1 + 1):
            tile = box(x * size, z * size, (x + 1) * size, (z + 1) * size)
            if line.intersection(tile).length > 0:
                keys.add(f'{x}_{z}')
    return dict(tiles=sorted(keys), missing=sorted(keys - cells))


def check_leadout(direction, call, line):
    east = direction['id'] == 0
    stop = direction['stops'][-1 if east else 0]
    require(all(stop[k] == call[k] for k in ('station', 'code', 'stopId')), 'Itäkeskus platform')
    samples = direction['points']
    index = bisect_left(samples, stop['s'], key=lambda p: p[0])
    points = [Point(x, z) for _, x, _, z in (samples[index:] if east else samples[:index])]
    if samples[index][0] == stop['s']:
        if not east:
            points.append(Point(samples[index][1], samples[index][3]))
    else:
        a, b = samples[index - 1][0], samples[index][0]
        segment = LineString([(x, z) for _, x, _, z in samples[index - 1:index + 1]])
        points.insert(0 if east else len(points), segment.interpolate((stop['s'] - a) / (b - a), normalized=True))
    lead = LineString(points)
    offsets = [line.project(p) for p in points]
    error = max(line.distance(p) for p in points)
    gap = offsets[0] if east else line.length - offsets[-1]
    require(lead.length > 100 and gap < 3 and error < 3 and all(a < b for a, b in pairwise(offsets)),
            f'Itäkeskus leadout {lead.length:.2f} m, platform gap {gap:.2f} m, max offset {error:.2f} m')
    return dict(platformGap=round(gap, 2), metres=round(lead.length, 2), maxOffset=round(error, 2))


def branch(route, ways, tags, xy, refs, stops, names, direction, size, cells):
    rail, pairs = route
    east = direction['id'] == 0
    calls = []
    for node, platform in (pairs[-len(names):] if east else pairs[:len(names)]):
        code = tags[platform]['ref']
        row = stops[code]
        require(refs[node] == code and row['stop_name'] == tags[platform]['name'], platform)
        calls.append(dict(name=row['stop_name'], station=row['parent_station'], code=code,
                          stopId=row['stop_id'], node=node, platform=platform))
    require(tuple(c['name'] for c in calls) == (names if east else names[::-1]), names)
    nodes, spans = [], []
    distance = 0.
    for w in rail:
        path = ways[w]
        require(tags[w]['railway'] == 'subway' and (not nodes or nodes[-1] == path[0]), w)
        nodes.extend(path[1:] if nodes else path)
        end = distance + LineString([xy[n] for n in path]).length
        spans.append((w, distance, end))
        distance = end
    track = LineString([xy[n] for n in nodes])
    positions = [nodes.index(c['node']) for c in calls]
    require(all(a < b for a, b in pairwise(positions)), 'stop order')
    centres = []
    for call in calls:
        centre = LineString([xy[n] for n in ways[call['platform']]]).centroid
        require(track.distance(centre) < 12, call['code'])
        centres.append(track.project(centre))
    legs = []
    for i, (start, end) in enumerate(pairwise(centres)):
        require(start < end, 'platform order')
        line = substring(track, start, end)
        lengths = dict(bridge=0., tunnel=0.)
        members = []
        for w, a, b in spans:
            overlap = min(end, b) - max(start, a)
            if overlap > 0:
                members.append(w)
                for kind in lengths:
                    if tags[w].get(kind, 'no') != 'no':
                        lengths[kind] += overlap
        legs.append(dict(origin=calls[i], destination=calls[i + 1], metres=round(line.length, 2),
                         ways=members, **{k: round(v, 2) for k, v in lengths.items()},
                         **coverage(line, size, cells)))
        if i == (0 if east else len(centres) - 2):
            leadout = check_leadout(direction, calls[0 if east else -1], line)
    return dict(terminal=names[-1], direction=direction['id'], leadout=leadout, legs=legs,
                metres=round(centres[-1] - centres[0], 2))


def inventory(sources, city):
    spec = json.loads((ROOT / 'compiler/sources/metro/central.json').read_text())
    pbf, feed = sources / 'osm/Helsinki.osm.pbf', sources / 'hsl/hsl.zip'
    manifest, metro = city / 'city.json', city / 'metro.rc'
    pins = {pbf: spec['pbf'], feed: spec['gtfs'], manifest: CITY, metro: METRO}
    for path, digest in pins.items():
        with path.open('rb') as f:
            require(file_digest(f, 'sha256').hexdigest() == digest, path.name)
    with ZipFile(feed) as f:
        stops = {r['stop_code']: r for r in rows(f, 'stops') if r['vehicle_type'] == '1'}
    data = json.loads(manifest.read_text())
    with gzip.open(metro) as f:
        directions = json.load(f)['directions']
    routes, *geometry = read_tracks(pbf, {r for t in spec['tracks'] for r in t['relations']})
    cells = set(data['cells'])
    branches = []
    for track, direction in zip(spec['tracks'], directions, strict=True):
        for rid, names in zip(track['relations'], BRANCHES, strict=True):
            result = branch(routes[rid], *geometry, stops, names, direction,
                            data['tileSize'], cells)
            branches.append(dict(relation=rid, **result))
    return dict(sha256={p.name: h for p, h in pins.items()}, branches=branches)


if __name__ == '__main__':
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('sources', type=Path)
    parser.add_argument('city', type=Path)
    args = parser.parse_args()
    print(json.dumps(inventory(args.sources, args.city), indent=2, ensure_ascii=False))
