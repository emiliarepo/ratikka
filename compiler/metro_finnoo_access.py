"""Offline plan inventory only. See docs/metro-finnoo-access.md for dated photo evidence.

    python -m compiler.metro_finnoo_access .local/sources/extent/osm/Helsinki.osm.pbf /tmp/kivenlahti21.json

HSL 1 Oct 2026 establishes connectivity. OSM levels distinguish stops at the
same xz, including the two street floors HSL groups under 1. They are not y.
"""
import argparse
import json
from pathlib import Path

import osmium
from pyproj import Transformer
from shapely.geometry import LineString, Point, Polygon

from compiler.geo import xz

# Threshold, building outline, OSM floor.
DOORS = {'A': (14231558796, 737312588, '1'),
         'B': (10110998633, 737312588, '0'),
         'C': (10110998628, 988405304, '0')}
PLATFORMS = {'2441601': 1107365177, '2441602': 1107365178}
# OSM has two traces for the short bank and one point for the common
# lifts. Photos 52516054571 and 52516533925 show three lanes and two doors.
ESCALATORS = {1563523062: '0;1', 1563523063: '0;1',
              1107365163: '0;-1', 1107365164: '0;-1',
              1107365171: '-1;-2', 1107365172: '-1;-2'}
LONG_LIFT = 1107365165
# Local lift nodes have no level tag. Both stops are evidenced by adjoining
# ways and the lower hall photo 55377050911, not a verified stop list.
LIFTS = {14231558758: '1;0', 14231558759: '1;0',
         **dict.fromkeys(range(10132487407, 10132487411), '0;-1'),
         10132491430: '-1;-2'}
INDOOR = {*range(1107365154, 1107365177), *range(1119206637, 1119206651),
          *range(1563523054, 1563523064)}
WEST_CROSSWALK = 1107365176


def extract(pbf):
    """Filter IDs before Python iteration. No regional node location index."""
    ids = INDOOR | set(PLATFORMS.values()) | {building for _, building, _ in DOORS.values()}
    ways = {w.id: ([n.ref for n in w.nodes], dict(w.tags))
            for w in osmium.FileProcessor(pbf, osmium.osm.WAY).with_filter(osmium.filter.IdFilter(list(ids)))}
    if ids != ways.keys():
        raise ValueError(f'Missing Finnoo ways {ids - ways.keys()}')
    refs = {ref for path, _ in ways.values() for ref in path}
    project = Transformer.from_crs(4326, 3879, always_xy=True)
    nodes = {n.id: (xz(project.transform(n.lon, n.lat)).round(4).tolist(), dict(n.tags))
             for n in osmium.FileProcessor(pbf, osmium.osm.NODE).with_filter(osmium.filter.IdFilter(list(refs)))}
    if refs != nodes.keys():
        raise ValueError(f'Missing Finnoo nodes {refs - nodes.keys()}')
    return ways, nodes


def connection(way, path, tags):
    levels = tags['level'].split(';')
    if way in ESCALATORS:
        mode = 'escalator'
        if (tags.get('highway') != 'steps' or tags.get('conveying') != 'yes'
                or tags['level'] != ESCALATORS[way]):
            raise ValueError(f'Changed escalator {way}')
    elif way == LONG_LIFT:
        mode = 'lift'
        if tags.get('highway') != 'elevator' or levels != ['0', '-1']:
            raise ValueError('Changed long lift')
    else:
        mode = 'walk'
        if tags.get('highway') != 'footway' or len(levels) != 1:
            raise ValueError(f'Changed walk {way}')
        levels *= len(path)
    return dict(way=way, mode=mode, oneWay=tags.get('oneway') == 'yes',
                stops=list(zip(path, levels, strict=True)))


def inventory(pbf, supplement):
    ways, nodes = extract(pbf)
    links = [connection(w, *ways[w]) for w in sorted(INDOOR)]
    doors = {}
    for letter, (ref, building, floor) in DOORS.items():
        tags = nodes[ref][1]
        if (ref not in ways[building][0] or tags.get('ref') != letter
                or tags.get('railway') != 'subway_entrance'):
            raise ValueError(f'Changed threshold {letter}')
        doors[letter] = dict(stop=(ref, floor), building=building, xz=nodes[ref][0])
    for ref, floors in LIFTS.items():
        tags = nodes[ref][1]
        stops = [(ref, floor) for floor in floors.split(';')]
        if (tags.get('highway') != 'elevator' or tags.get('level', floors) != floors
                or not all(any(s in link['stops'] for link in links) for s in stops)):
            raise ValueError(f'Changed lift {ref}')
        links.append(dict(node=ref, mode='lift', oneWay=False, stops=stops,
                          floorsFrom='level' if 'level' in tags else 'adjoining walks'))

    landings = dict(lowerMeritie=(10132487413, '0'), longBankFoot=(10132491420, '-1'),
                    longLiftFoot=(10132491422, '-1'), cLiftLobby=(10132491423, '-1'),
                    junctionV=(10132491429, '-1'), commonLiftV=(10132491430, '-1'),
                    commonLiftM=(10132491430, '-2'))
    walks = {stop for link in links if link['mode'] == 'walk' for stop in link['stops']}
    if not walks.issuperset(landings.values()) or any(d['stop'] not in walks for d in doors.values()):
        raise ValueError('Missing Finnoo landing or threshold walk')

    station, = [s for s in supplement['stations'] if s['id'] == '2000107']
    south_w, south_e, north_e, north_w = [(x, z) for x, _, z in station['platform']]
    island = Polygon([south_w, south_e, north_e, north_w])
    west = LineString([south_w, north_w]).centroid
    crosswalk = ways[WEST_CROSSWALK][0]
    for way in PLATFORMS.values():
        if not set(crosswalk).intersection(ways[way][0]):
            raise ValueError(f'Disconnected platform {way}')
    if not all(island.covers(Point(nodes[n][0])) and nodes[n][0][0] < island.centroid.x
               for n in crosswalk):
        raise ValueError('Crosswalk outside western half of compiled island')
    return dict(station=station['id'], doors=doors, connections=links,
                mappedXZ={n: p for n, (p, _) in nodes.items()},
                landings=landings,
                footprints={w: ways[w][0] for _, w, _ in DOORS.values()},
                westVestibule=dict(crosswalk=WEST_CROSSWALK, platforms=PLATFORMS,
                                   inferredIslandEntryXZ=list(west.coords[0])),
                inferred=dict(changeLiftAtB=True, throughServiceAtB=None),
                surveyed={}, unavailable=['N2000 thresholds and landings', 'shaft centres',
                                          'west partition doors', 'as-built platform height'])


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('pbf', type=Path)
    parser.add_argument('supplement', type=Path)
    args = parser.parse_args()
    print(json.dumps(inventory(args.pbf, json.loads(args.supplement.read_text())), indent=2))
