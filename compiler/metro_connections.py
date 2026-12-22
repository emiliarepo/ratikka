"""Trace pinned metro access ways from street nodes to platform banks."""
import argparse
import gzip
import hashlib
import json
from pathlib import Path

import numpy as np
import osmium as osm
from pyproj import Transformer
from scipy.optimize import brentq
from shapely import LineString, Point, Polygon

from .metro import CACHE, ROOT

SOURCES = ROOT/'compiler/sources/metro'
PBF = CACHE/'osm/Helsinki.osm.pbf'
TAGS = ('highway', 'construction', 'level', 'layer', 'incline', 'conveying',
        'step_count', 'indoor', 'covered', 'tunnel', 'area', 'access', 'foot')


def read_ways():
    routes = json.loads((SOURCES/'connections.json').read_text())
    ids = {w for station in routes.values() for route in station.values() for w, _ in route}
    expected = json.loads((SOURCES/'central.json').read_text())['pbf']
    with PBF.open('rb') as f:
        if hashlib.file_digest(f, 'sha256').hexdigest() != expected:
            raise ValueError('Unexpected metro OSM extract')
    ways = {}
    for way in osm.FileProcessor(PBF, osm.osm.WAY).with_filter(osm.filter.IdFilter(ids)):
        ways[way.id] = ([n.ref for n in way.nodes], {k: way.tags[k] for k in TAGS if k in way.tags})
    nodes = {n for refs, _ in ways.values() for n in refs}
    project = Transformer.from_crs(4326, 3879, always_xy=True)
    xy, node_tags = {}, {}
    for node in osm.FileProcessor(PBF, osm.osm.NODE).with_filter(osm.filter.IdFilter(nodes)):
        x, y = project.transform(node.location.lon, node.location.lat)
        xy[node.id] = [round(x-25497000, 3), round(6673000-y, 3)]
        node_tags[node.id] = {k: node.tags[k] for k in ('level', 'highway', 'railway') if k in node.tags}
    return routes, ways, xy, node_tags


def trace(start, route, ways, xy, node_tags):
    for way, end in route:
        refs, tags = ways[way]
        a, b = refs.index(start), refs.index(end)
        if tags.get('area') == 'yes':
            hall = Polygon([xy[n] for n in refs])
            chord = LineString([xy[start], xy[end]])
            bend = LineString([chord.centroid, hall.centroid]).interpolate(3)
            points = [xy[start], [round(bend.x, 3), round(bend.y, 3)], xy[end]]
            if not hall.covers(LineString(points)):
                raise ValueError(f'Path outside hall {way}')
        else:
            step = 1 if b > a else -1
            points = [xy[refs[j]] for j in range(a, b+step, step)]
        yield dict(way=way, tags=tags, reversed=b < a, points=points,
                   endNode=end, endTags=node_tags[end])
        start = end


def local(deck, point):
    """Invert stationFrame.world, extending the tapered deck past its ends."""
    a, b, c, d = deck
    length = np.linalg.norm((b+c-a-d)/2)

    def across(t):
        u, v = d+t*(c-d), a+t*(b-a)
        return (u+v)/2, (v-u)/np.linalg.norm(v-u)

    def offset(t):
        centre, normal = across(t)
        x, z = point-centre
        return x*normal[1]-z*normal[0]

    t = brentq(offset, -1, 2)
    centre, normal = across(t)
    return [round(float(t*length), 3), round(float((point-centre) @ normal), 3)]


def connections(stations, inventory):
    routes, ways, xy, node_tags = inventory
    for station in stations:
        sid = station['id']
        for entry in station['entrances']:
            eid = entry['id']
            for i, platform in enumerate(station.get('platforms', [station['platform']])):
                route = routes[sid][f'{eid}:{i}']
                start = int(eid[1:])
                segments = list(trace(start, route, ways, xy, node_tags))
                flight = next(s for s in reversed(segments)
                              if 'steps' in (s['tags']['highway'], s['tags'].get('construction')))
                deck = np.array(platform)[:, [0, 2]]
                landing = entry.get('landings', [entry['landing']])[i]
                foot = Point(landing[::2])
                outline = Polygon(deck)
                if not outline.contains(foot) or landing[1] != platform[0][1]:
                    raise ValueError(f'Landing outside deck {sid} {eid} {i}')
                yield dict(stationId=sid, entranceId=eid, deck=i,
                           street=[entry[k] for k in 'xyz'], entranceTags=node_tags[start], landing=landing,
                           localLanding=local(deck, landing[::2]),
                           edgeDistance=round(foot.distance(outline.boundary), 3),
                           axis=[local(deck, p) for p in reversed(flight['points'])],
                           segments=segments)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('pack', type=Path)
    with gzip.open(parser.parse_args().pack) as stream:
        stations = json.load(stream)['stations']
    print(json.dumps(list(connections(stations, read_ways())), separators=(',', ':')))
