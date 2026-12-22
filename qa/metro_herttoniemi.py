"""Measure both approaches to Herttoniemi without choosing a rail height."""
from base64 import b64decode
import gzip
import hashlib
import json

import numpy as np
import osmium as osm
from pyproj import Transformer
import shapely as sh

from compiler.metro import CACHE, ROOT, TRAIN, read_osm, surface
from compiler.metro_survey import terrain

# West to east on both tracks. The first way overlaps the Kulosaari tail.
AXES = (
    [17435146, 17435059, 17435060, 17434669, 17434670, 5231883, 5231885],
    [35707586, 35707585, 35707583, 35707582, 35696443, 35696438, 35696429],
)
DOORS = [(418089230, 35744449), (418089231, 35744449),
         (11665735058, 45968761), (11665735059, 45968761)]
DECKS = [899621511, 1420728415]
CROSSINGS = [30528579, 351524040, 1444113089, 177574949, 630027937, 766698505]
LIFTS = [(3215374585, 315422946), (3215374584, 315422962)]
# Hall to platform, including the short connectors at both ends of the island.
LINKS = [
    [35744449, 315422946, 1254942154],
    [35744449, 1254942155],
    [35744449, 1254942156],
    [35744449, 1254942157, 1254942158],
    [35744449, 1254942157, 1254942159],
    [45968761, 315422962, 315422952],
    [45968761, 1443425612, 1254942152],
    [45968761, 1443425613, 45968759],
]


def sources():
    path = CACHE/'osm/Helsinki.osm.pbf'
    spec = json.loads((ROOT/'compiler/sources/metro/central.json').read_text())
    with path.open('rb') as file:
        if hashlib.file_digest(file, 'sha256').hexdigest() != spec['pbf']:
            raise ValueError('Check Helsinki extract')
    spec['stations'] = [dict(fi='Herttoniemi', sv='Hertonäs', platforms=[35744447, 560115506], access=DOORS+LIFTS)]
    for i, track in enumerate(spec['tracks']):
        track['ways'] = AXES[i][::1-2*i]
        track['surface'] = AXES[i][:5]+AXES[i][6:]
    tags, xy, ways = read_osm(path, spec)
    project = Transformer.from_crs(4326, 3879, always_xy=True)
    ids = set(DECKS+CROSSINGS).union(*LINKS)-ways.keys()
    for way in osm.FileProcessor(path).with_locations().with_filter(
            osm.filter.EntityFilter(osm.osm.WAY)).with_filter(osm.filter.IdFilter(ids)):
        points = [project.transform(n.lon, n.lat) for n in way.nodes]
        ways[way.id] = sh.LineString([(e-25497000, 6673000-n) for e, n in points])
        tags[way.id] = dict(way.tags)
    return tags, xy, ways


def floors():
    for i in range(23, 26):
        for k in range(-16, -13):
            with gzip.open(ROOT/f'web/city/tiles/{i}_{k}.rc') as file:
                tile = json.load(file)
            for building in tile['buildings']:
                dtype = '<i4' if building.get('wide') else '<i2'
                tri = np.frombuffer(b64decode(building['tri']), dtype).reshape(-1, 3, 3)
                base = building['base']
                bottom = tri[np.all(tri[:, :, 1] == round(base*100), axis=1)]
                if len(bottom):
                    plan = bottom[:, :, [0, 2]]*.01+[192*i+96, 192*k+96]
                    yield building['id'], base, sh.union_all(sh.polygons(plan))


def intervals(axis, polygon):
    cut = axis.intersection(polygon)
    return [[round(axis.project(sh.Point(p)), 2) for p in (line.coords[0], line.coords[-1])]
            for line in sh.get_parts(cut) if line.length > 0]


def location(point):
    return [round(point.x, 3), round(point.y, 3), round(terrain(point.x, point.y), 2)]


def survey():
    tags, xy, ways = sources()
    buildings = list(floors())
    report = {}
    for i, ids in enumerate(AXES):
        oriented = [ways[w].reverse() if i else ways[w] for w in ids]
        tunnel = oriented[5]
        bridges = {}
        for j, deck in zip((1, 3), DECKS):
            rail = oriented[j]
            bridges[ids[j]] = dict(length=round(rail.length, 2), deck=intervals(rail, sh.Polygon(ways[deck])),
                                   ends=[location(sh.Point(rail.coords[q])) for q in (0, -1)])
        crossings = {}
        for w in CROSSINGS:
            for j in (3, 5):
                p = oriented[j].intersection(ways[w])
                if not p.is_empty:
                    crossings[w] = dict(rail=ids[j], at=round(oriented[j].project(p), 2), point=location(p))
        conflicts = {}
        for name, base, floor in buildings:
            spans = intervals(tunnel, floor)
            if spans:
                conflicts[name] = dict(spans=spans, base=base, railMax=round(base-TRAIN['height'], 2))
        report['EW'[i]] = dict(bridges=bridges, crossings=crossings, floors=conflicts,
                              tunnelLength=round(tunnel.length, 2),
                              mouths=[location(sh.Point(tunnel.coords[q])) for q in (0, -1)],
                              outside=[location(oriented[4].interpolate(-10)), location(oriented[6].interpolate(10))])
    report['entrances'] = {}
    for node, hall in DOORS:
        point = sh.Point(xy[node])
        if not ways[hall].intersects(point):
            raise ValueError(f'Check hall {hall}')
        entry = surface(node, xy[node], tags[node])
        report['entrances'][node] = dict(label=tags[node]['ref'], point=location(point), clear=entry)
    island = sh.union_all([sh.Polygon(ways[w]) for w in (35744447, 560115506)])
    for node, upper in LIFTS:
        lower = next(path[2] for path in LINKS if path[1] == upper)
        if (tags[node]['highway'] != 'elevator' or tags[node]['level'] != '-1;0'
                or any(xy[node] not in ways[w].coords for w in (upper, lower))):
            raise ValueError(f'Check lift {node}')
    report['links'] = []
    for path in LINKS:
        shared = [set(ways[a].coords) & set(ways[b].coords) for a, b in zip(path, path[1:])]
        last = ways[path[-1]]
        landing, = [p for p in (last.coords[0], last.coords[-1]) if p not in shared[-1]]
        report['links'].append(dict(ways=path, levels=[tags[w]['level'] for w in path],
                                    joined=all(shared), platformGap=round(sh.Point(landing).distance(island), 3)))
    return report


if __name__ == '__main__':
    print(json.dumps(survey(), indent=2))
