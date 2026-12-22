"""Offline Kaitaa access inventory. See docs/metro-stations-west.md."""
import argparse
import json
from pathlib import Path

import osmium
from pyproj import Transformer
from shapely.geometry import LineString, Point, Polygon

from compiler.geo import xz

BUILDING = 989146920
DOOR = 10130123192
LIFTS = (10130123188, 10130123191)
PLATFORMS = {'2441603': 1107073735, '2441604': 1107073734}
CROSSWALK = 1107073736
LOWER = range(CROSSWALK, 1107073741)
BANK = (1107073741, 1107073742)
UPPER = range(1107073743, 1107073747)


def extract(pbf):
    ids = {BUILDING, *PLATFORMS.values(), *LOWER, *BANK, *UPPER}
    ways = {w.id: ([n.ref for n in w.nodes], dict(w.tags))
            for w in osmium.FileProcessor(pbf, osmium.osm.WAY).with_filter(osmium.filter.IdFilter(list(ids)))}
    if ids != ways.keys():
        raise ValueError(f'Missing Kaitaa ways {ids - ways.keys()}')
    refs = {ref for path, _ in ways.values() for ref in path}
    project = Transformer.from_crs(4326, 3879, always_xy=True)
    nodes = {n.id: (xz(project.transform(n.lon, n.lat)).round(4).tolist(), dict(n.tags))
             for n in osmium.FileProcessor(pbf, osmium.osm.NODE).with_filter(osmium.filter.IdFilter(list(refs)))}
    if refs != nodes.keys():
        raise ValueError(f'Missing Kaitaa nodes {refs - nodes.keys()}')
    return ways, nodes


def connection(way, path, tags):
    # The extract lacks level tags. Keep HSL floors distinct at shared lift nodes.
    if way in BANK:
        if tags.get('highway') != 'steps' or tags.get('conveying') != 'yes':
            raise ValueError(f'Changed Kaitaa escalator {way}')
        mode, floors = 'escalator', ['1', 'M']
    else:
        if tags.get('highway') != 'footway' or way not in (*LOWER, *UPPER):
            raise ValueError(f'Changed Kaitaa walk {way}')
        mode, floors = 'walk', ['M' if way in LOWER else '1'] * len(path)
    return dict(way=way, mode=mode, stops=list(zip(path, floors, strict=True)),
                oneWay=tags.get('oneway') == 'yes')


def inventory(pbf, supplement):
    ways, nodes = extract(pbf)
    tags = nodes[DOOR][1]
    if (DOOR not in ways[BUILDING][0] or tags.get('ref') != 'A'
            or tags.get('railway') != 'subway_entrance'):
        raise ValueError('Changed Kaitaa entrance A')
    links = [connection(w, *ways[w]) for w in (*LOWER, *BANK, *UPPER)]
    walks = {stop for link in links if link['mode'] == 'walk' for stop in link['stops']}
    for ref in LIFTS:
        if nodes[ref][1].get('highway') != 'elevator':
            raise ValueError(f'Changed Kaitaa lift {ref}')
        links.append(dict(node=ref, mode='lift', stops=[(ref, '1'), (ref, 'M')], oneWay=False))
    if (DOOR, '1') not in walks or any(stop not in walks for link in links for stop in link['stops']):
        raise ValueError('Disconnected Kaitaa landing')

    station, = [s for s in supplement['stations'] if s['id'] == '2000108']
    island = Polygon([(x, z) for x, _, z in station['platform']])
    east = LineString(list(island.exterior.coords)[1:3]).centroid
    cross = ways[CROSSWALK][0]
    if not all(island.covers(Point(nodes[n][0])) and nodes[n][0][0] > island.centroid.x for n in cross):
        raise ValueError('Crosswalk outside eastern half of compiled Kaitaa island')
    if not all(set(cross).intersection(ways[w][0]) for w in PLATFORMS.values()):
        raise ValueError('Disconnected Kaitaa platform')
    return dict(station=station['id'], doors={'A': dict(stop=(DOOR, '1'), building=BUILDING,
                                                      xz=nodes[DOOR][0])},
                footprints={BUILDING: ways[BUILDING][0]}, mappedXZ={n: p for n, (p, _) in nodes.items()},
                connections=links, eastVestibule=dict(crosswalk=CROSSWALK, platforms=PLATFORMS,
                                                      inferredIslandEntryXZ=list(east.coords[0])),
                surveyed={}, unavailable=['N2000 landings', 'shaft dimensions', 'partition openings'])


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('pbf', type=Path)
    parser.add_argument('supplement', type=Path)
    args = parser.parse_args()
    print(json.dumps(inventory(args.pbf, json.loads(args.supplement.read_text())), indent=2))
