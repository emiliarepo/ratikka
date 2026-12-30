"""Offline Espoonlahti access inventory. See docs/metro-stations-west.md."""
import argparse
import json
from pathlib import Path

import osmium
from pyproj import Transformer
from shapely.geometry import LineString, Point, Polygon

from compiler.geo import xz

BUILDING = 972283013
DOORS = {'A': (9620280842, '2'), 'B': (9610710878, '1'),
         'C': (9620280839, '2'), 'D': (9610710880, '1'), 'E': (10595932733, '1')}
PLATFORMS = {'2411601': 1112007778, '2411602': 1112007779}
CROSSINGS = {'west': 1113045333, 'east': 1112007777}
LIFTS = {'west': (10183460317, 10183460322), 'east': (10173426027, 10173426038),
         'C': (10183443696,)}
PATHS = (1046553717, 1046553718, 1136665208, 1052020192, 1052020193, 1052020194,
         *range(1112007763, 1112007778), *range(1113045311, 1113045334))
FLOORS = {'-1': 'M', '0': '1', '1': '2'}


def connection(way, path, tags):
    levels = tags['level'].split(';')
    if tags['highway'] == 'steps' and tags.get('conveying') == 'yes':
        mode = 'escalator'
        floors = [FLOORS[level] for level in levels]
        if len(path) != 2 or len(floors) != 2 or floors[0] == floors[1]:
            raise ValueError(f'Invalid escalator landings on {way}')
    elif tags['highway'] in ('footway', 'corridor') and len(levels) == 1:
        mode = 'walk'
        floors = [FLOORS[levels[0]]] * len(path)
    else:
        raise ValueError(f'Unexpected Espoonlahti path {way}')
    return dict(way=way, mode=mode, stops=list(zip(path, floors, strict=True)),
                oneWay=tags.get('oneway') == 'yes')


def inventory(pbf, supplement):
    # HSL names the terminal door. OSM identifies it by the paved street approach
    # and the return to the mall, with a second, interior door along the way.
    street = 1136665207
    ids = {BUILDING, street, *PLATFORMS.values(), *PATHS}
    ways = {w.id: ([n.ref for n in w.nodes], dict(w.tags))
            for w in osmium.FileProcessor(pbf, osmium.osm.WAY).with_filter(osmium.filter.IdFilter(list(ids)))}
    if ids != ways.keys():
        raise ValueError(f'Missing Espoonlahti ways {ids - ways.keys()}')
    refs = {n for path, _ in ways.values() for n in path}
    project = Transformer.from_crs(4326, 3879, always_xy=True)
    nodes = {n.id: (xz(project.transform(n.lon, n.lat)).round(4).tolist(), dict(n.tags))
             for n in osmium.FileProcessor(pbf, osmium.osm.NODE).with_filter(osmium.filter.IdFilter(list(refs)))}
    if refs != nodes.keys():
        raise ValueError(f'Missing Espoonlahti nodes {refs - nodes.keys()}')

    links = [connection(w, *ways[w]) for w in PATHS]
    walks = {stop for link in links if link['mode'] == 'walk' for stop in link['stops']}
    doors = {}
    for letter, (ref, floor) in DOORS.items():
        pos, tags = nodes[ref]
        if letter == 'E':
            path = ways[1136665208][0]
            identified = (tags.get('entrance') == 'yes' and tags.get('ref', 'E') == 'E'
                          and ref in ways[street][0] and ways[street][1].get('highway') == 'footway'
                          and ref in path and 10595932734 in path
                          and set(path).intersection(ways[1046553717][0]))
        else:
            identified = tags.get('ref') == letter and tags.get('railway') == 'subway_entrance'
        if (ref not in ways[BUILDING][0] or not identified or (ref, floor) not in walks
                or 'level' in tags and FLOORS[tags['level']] != floor):
            raise ValueError(f'Changed Espoonlahti door {letter}')
        doors[letter] = dict(stop=(ref, floor), xz=pos, building=BUILDING)
    for bank, lifts in LIFTS.items():
        for ref in lifts:
            if nodes[ref][1].get('highway') != 'elevator':
                raise ValueError(f'Changed Espoonlahti lift {ref}')
            floors = ('2', '1') if bank == 'C' else ('1', 'M')
            links.append(dict(node=ref, mode='lift', stops=[(ref, f) for f in floors], oneWay=False))
    if any(stop not in walks for link in links for stop in link['stops']):
        raise ValueError('Disconnected Espoonlahti landing')

    station, = [s for s in supplement['stations'] if s['id'] == '2000110']
    island = Polygon([(x, z) for x, _, z in station['platform']])
    ends = {}
    for end, way in CROSSINGS.items():
        cross = ways[way][0]
        if not all(set(cross).intersection(ways[w][0]) for w in PLATFORMS.values()):
            raise ValueError(f'Disconnected {end} platform')
        for ref in cross:
            point = Point(nodes[ref][0])
            if not island.covers(point) or (point.x < island.centroid.x) != (end == 'west'):
                raise ValueError(f'Crosswalk outside {end} half of compiled Espoonlahti island')
        start = 3 if end == 'west' else 1
        edge = LineString(list(island.exterior.coords)[start:start + 2])
        ends[end] = dict(crosswalk=way, lifts=LIFTS[end], inferredIslandEntryXZ=list(edge.centroid.coords[0]))
    return dict(station=station['id'], doors=doors, platforms=PLATFORMS, vestibules=ends,
                footprints={BUILDING: ways[BUILDING][0]}, mappedXZ={n: p for n, (p, _) in nodes.items()},
                connections=links, surveyed={}, unavailable=['F threshold', 'A local lift',
                                                             'N2000 landings', 'shaft dimensions'])


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('pbf', type=Path)
    parser.add_argument('supplement', type=Path)
    args = parser.parse_args()
    print(json.dumps(inventory(args.pbf, json.loads(args.supplement.read_text())), indent=2))
