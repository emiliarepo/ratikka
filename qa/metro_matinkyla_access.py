"""Extract Matinkylä access paths in plan view. See docs/metro-matinkyla-access.md."""
import argparse
import json
from pathlib import Path

import osmium
from pyproj import Transformer
from shapely.geometry import Point, Polygon

from compiler.geo import xz

# Ordered ways from the platform crosswalk to each hall. Levels are OSM strings.
EAST = (
    (490072427, 490072434),
    (490072429, 490072436),
    (490072425, 490072443, 490072445, 490072448, 1011337719),
)
WEST = (
    (852643932, 846354145, 846354148, 846354149),
    (852643932, 852643933, 846354148, 846354149),
    (846354141, 846354142, 846354146, 846354147, 846354149),
)
STREET = ((846354144, 846354152), (846354144, 846354143, 846354153), (846354150, 846354151))
MALL = ((995305243, 541345817), (995305244, 490072475))
DOORS = {
    'A': (4104714521, 410205609),
    'B': (4104714522, 410205540),
    'C': (4104715568, 410205831),
    'D': (7896284964, 846354155),
    'E': (7883434396, 846354154),
}
# Lower level, upper level and bottom node, independent of way direction.
FLIGHTS = {
    490072443: ('-4', '-2', 4822605927),
    490072448: ('-2', '0', 4822605930),
    490072475: ('0', '0.5', 4822605948),
    846354142: ('-4', '-2', 7896284930),
    846354147: ('-2', '-1', 7896284950),
    846354150: ('-1', '0', 7896284955),
}
LIFTS = {
    4822605922: ('-4', '0'), 4822605923: ('-4', '0'), 4822605944: ('0', '0.5'),
    7896284940: ('-4', '-1'), 7896284943: ('-4', '-1'),
    7896284958: ('-1', '0'), 7896284960: ('-1', '0'),
}


def itineraries():
    for ascent, mall in zip(EAST, (MALL[0], MALL[0], MALL[1])):
        base = (1085761907, *ascent, 1011337720, 490072453)
        yield 5396172664, 'A', base
        yield 5396172664, 'C', (*base, 490072455, 995212972)
        yield 5396172664, 'B', (*base, *mall, 490072467, 995305242)
    for ascent, options in zip(WEST, (STREET[:2], STREET[:2], STREET[2:])):
        for street in options:
            for ref in 'DE':
                yield 5396172665, ref, (1085761906, *ascent, *street, 846354156)


def trace(start, door, chain, ways, tags, level='-4'):
    node = start
    segments = []
    for i, way in enumerate(chain):
        ids, attrs = ways[way]
        if attrs.get('access') in ('private', 'no') or attrs.get('foot') == 'no':
            raise ValueError(f'no public access on {way}')
        end = door
        if i + 1 < len(chain):
            shared = set(ids).intersection(ways[chain[i + 1]][0])
            if len(shared) != 1:
                raise ValueError(f'ambiguous or missing junction after {way}')
            end, = shared
        a, b = ids.index(node), ids.index(end)
        path = ids[min(a, b):max(a, b)+1]
        if a > b:
            path = path[::-1]
        floor = attrs.get('level')
        if way in FLIGHTS:
            low, high, bottom = FLIGHTS[way]
            if (level != low or node != bottom or end == node or attrs.get('highway') != 'steps'
                    or attrs.get('conveying') != 'yes' or set(floor.split(';') if floor else ()) != {low, high}):
                raise ValueError(f'invalid escalator {way}')
            segments.append(dict(mode='escalator', way=way, nodes=path, levels=[low, high]))
            level = high
        else:
            if attrs.get('highway') not in ('footway', 'corridor'):
                raise ValueError(f'invalid walkway {way}')
            if floor != level:
                stops = tags[node].get('level')
                if (LIFTS.get(node) != (level, floor) or tags[node].get('highway') != 'elevator'
                        or (stops and not {level, floor}.issubset(stops.split(';')))):
                    raise ValueError(f'unverified transfer at {node}')
                segments.append(dict(mode='lift', nodes=[node], levels=[level, floor]))
                level = floor
            if a != b:
                segments.append(dict(mode='walk', way=way, nodes=path, levels=[level]))
        node = end
    return segments


def layout(pbf, supplement):
    routes = list(itineraries())
    wanted = {w for _, _, chain in routes for w in chain} | {w for _, w in DOORS.values()}
    wanted.update((846354139, 846354140))
    ways = {w.id: ([n.ref for n in w.nodes], dict(w.tags))
            for w in osmium.FileProcessor(str(pbf), osmium.osm.WAY).with_filter(osmium.filter.IdFilter(wanted))}
    ids = {n for nodes, _ in ways.values() for n in nodes}
    project = Transformer.from_crs(4326, 3879, always_xy=True)
    coords, tags = {}, {}
    for n in osmium.FileProcessor(str(pbf), osmium.osm.NODE).with_filter(osmium.filter.IdFilter(ids)):
        coords[n.id] = xz(project.transform(n.location.lon, n.location.lat)).round(3).tolist()
        tags[n.id] = dict(n.tags)
    station = next(s for s in supplement['stations'] if s['id'] == '2000106')
    platform = Polygon([(x, z) for x, _, z in station['platform']])
    paths, outside = [], {}
    for start, ref, chain in routes:
        if not platform.contains(Point(coords[start])):
            raise ValueError(f'{start} outside fitted platform')
        door, _ = DOORS[ref]
        segments = trace(start, door, chain, ways, tags)
        paths.append(dict(exit=ref, segments=segments))
    for ref, (door, way) in DOORS.items():
        nodes, attrs = ways[way]
        if tags[door].get('ref') != ref or tags[door].get('railway') != 'subway_entrance':
            raise ValueError(f'wrong door {ref}')
        if nodes[-1] == door:
            nodes = nodes[::-1]
        if (nodes[0] != door or attrs.get('indoor') == 'yes' or attrs.get('access') in ('private', 'no')
                or attrs.get('foot') == 'no' or not (attrs.get('highway') == 'footway' or attrs.get('foot') == 'designated')):
            raise ValueError(f'invalid outdoor approach {way}')
        outside[ref] = dict(way=way, nodes=nodes)
    spurs = []
    for way, lift in ((846354139, 7896284943), (846354140, 7896284940)):
        junction, = set(ways[way][0]).intersection(ways[846354146][0])
        spurs.extend(trace(junction, lift, (way,), ways, tags, level='-2'))
    used = {n for p in paths for s in p['segments'] for n in s['nodes']}
    used.update(n for spur in spurs for n in spur['nodes'])
    used.update(n for approach in outside.values() for n in approach['nodes'])
    return dict(station=station['id'], xz={n: coords[n] for n in sorted(used)},
                paths=paths, outside=outside, westLandingSpurs=spurs)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('extent', type=Path)
    parser.add_argument('supplement', type=Path)
    args = parser.parse_args()
    print(json.dumps(layout(args.extent/'osm/Helsinki.osm.pbf', json.loads(args.supplement.read_text())), indent=2))
