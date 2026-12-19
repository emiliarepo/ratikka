"""Audit western Metro access evidence without creating any entrance geometry."""
import argparse
from collections import defaultdict, deque
import json
from pathlib import Path
from statistics import mean

import osmium
from pyproj import Transformer

from compiler.geo import xz

# HSL diagram labels are independent of OSM level tags. Each bank lists its
# lower and upper incident OSM footway levels and the individual lift nodes.
BANKS = {
    'MAK east': ('-4', '0', (4822605922, 4822605923)),
    'MAK mall': ('0', '0.5', (4822605944,)),
    'MAK west': ('-4', '-1', (7896284940, 7896284943)),
    'MAK street': ('-1', '0', (7896284958, 7896284960)),
    'NIK northeast': ('-3', '-1', (4818325869, 4818325875)),
    'NIK street': ('-1', '0', (4818325879, 4818325881)),
    'URH west': ('-4', '0', (4818232013, 4818232015)),
    'URH east': ('-4', '-0.5', (5396172662, 13882641605)),
    'URH C': ('-0.5', '0', (13882641604,)),
}
# Station, diagram exit(s), platform end, HSL levels, OSM lift sequence.
ROUTES = [
    ('2000106', 'AC', 'east', ['-2', '-1', '0'], ['MAK east']),
    ('2000106', 'B', 'east', ['-2', '-1', '0', '1'], ['MAK east', 'MAK mall']),
    ('2000106', 'DE', 'west', ['-2', '-1', '0'], ['MAK west', 'MAK street']),
    ('2000105', 'AC', 'east', ['-3', '-1', '1'], ['NIK northeast', 'NIK street']),
    ('2000105', 'B', 'east', ['-3', '-1'], ['NIK northeast']),
    ('2000104', 'AB', 'west', ['M', '1'], ['URH west']),
    ('2000104', 'C', 'east', ['M', '1'], ['URH east', 'URH C']),
]


# Separate schematic walking alternatives. These have no fitted OSM geometry.
ALTERNATIVES = {
    '2000106': [('west', 'DE', 'escalators', ['-2', '-1', '0']),
                ('east', 'AC', 'escalators', ['-2', '-1', '0']),
                ('east', 'B', 'escalators', ['-2', '-1', '0', '1'])],
    '2000105': [('west', 'B', 'escalators', ['-3', '-2', '-1']),
                ('west', 'AC', 'escalators', ['-3', '-2', '-1', '1'])],
    '2000104': [('west', 'AB', 'escalators', ['M', '1']),
                ('east', 'C', 'stairs', ['M', '1'])],
}


def endpoints(platform):
    west0, east0, east1, west1 = platform
    return {end: [round(mean(axis), 4) for axis in zip(a, b)]
            for end, a, b in [('west', west0, west1), ('east', east0, east1)]}


def read_access(pbf, stations):
    project = Transformer.from_crs(4326, 3879, always_xy=True)
    nodes, doors = {}, {}
    lifts = {node for _, _, bank in BANKS.values() for node in bank}
    tags = osmium.filter.TagFilter(('railway', 'subway_entrance'), ('highway', 'elevator'))
    for n in osmium.FileProcessor(str(pbf), osmium.osm.NODE).with_filter(tags):
        if n.id not in lifts:
            name = n.tags.get('name', '').removeprefix('Metro ')
            if n.tags.get('railway') != 'subway_entrance' or name not in stations:
                continue
            key = stations[name], n.tags.get('ref')
            if key in doors:
                raise ValueError(f'ambiguous entrance {key}')
            doors[key] = n.id
        elif n.tags.get('highway') != 'elevator':
            raise ValueError(f'expected lift {n.id}')
        en = project.transform(n.location.lon, n.location.lat)
        nodes[n.id] = dict(xz=xz(en).round(3).tolist(), tags=dict(n.tags), ways={})
    if lifts - nodes.keys():
        raise ValueError(f'missing lifts {sorted(lifts - nodes.keys())}')

    graph = defaultdict(list)
    for way in osmium.FileProcessor(str(pbf), osmium.osm.WAY).with_filter(osmium.filter.KeyFilter('indoor')):
        level = way.tags.get('level')
        if (way.tags.get('indoor') != 'yes' or way.tags.get('highway') not in ('footway', 'corridor')
                or not level or way.tags.get('access') in ('no', 'private')):
            continue
        ids = [n.ref for n in way.nodes]
        for node in ids:
            if node in nodes:
                nodes[node]['ways'][way.id] = level
        for a, b in zip(ids, ids[1:]):
            graph[a, level].append((b, way.id))
            graph[b, level].append((a, way.id))
    return nodes, doors, graph


def trace(graph, start, banks, door):
    """Undirected connectivity only. Never change floor at a shared node implicitly."""
    queue = deque([(start, 0, [])])
    seen = set()
    while queue:
        node, index, path = queue.popleft()
        if (node, index) in seen:
            continue
        seen.add((node, index))
        if index == len(banks) and node == door:
            return path
        level = BANKS[banks[index - 1]][1] if index else BANKS[banks[0]][0]
        if index < len(banks):
            lower, upper, lifts = BANKS[banks[index]]
            if node in lifts and level == lower and graph.get((node, lower)) and graph.get((node, upper)):
                queue.append((node, index + 1, path + [f'n{node}']))
        for neighbour, way in sorted(graph.get((node, level), ())):
            edge = f'w{way}'
            queue.append((neighbour, index, path if path[-1:] == [edge] else path + [edge]))
    return None


def inventory(pbf, supplement):
    stations = {s['id']: s for s in supplement['stations']}
    nodes, doors, graph = read_access(pbf, {s['fi']: s['id'] for s in stations.values()})
    routes = []
    for station, refs, end, levels, banks in ROUTES:
        for ref in refs:
            door = doors[station, ref]
            paths = {start: trace(graph, start, banks, door) for start in BANKS[banks[0]][2]}
            routes.append(dict(station=station, exit=ref, door=door, end=end,
                               hslLevels=levels, banks=banks, indoorPaths=paths))
    alternatives = [dict(station=station, end=end, exits=refs, mode=mode, hslLevels=levels)
                    for station, choices in ALTERNATIVES.items()
                    for end, refs, mode, levels in choices]
    return dict(alternatives=alternatives, endpoints={key: endpoints(s['platform']) for key, s in stations.items()},
                nodes=nodes, routes=routes)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('extent', type=Path)
    parser.add_argument('supplement', type=Path)
    args = parser.parse_args()
    print(json.dumps(inventory(args.extent / 'osm/Helsinki.osm.pbf',
                               json.loads(args.supplement.read_text())), indent=2, sort_keys=True))
