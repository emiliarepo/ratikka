"""Offline local M1 supplement for the geometry20 Itäkeskus trunk."""
from argparse import ArgumentParser
import gzip
from hashlib import file_digest
from itertools import pairwise
import json
from pathlib import Path
from zipfile import ZipFile

import numpy as np
import osmium as osm
from pyproj import Transformer
from scipy.interpolate import PchipInterpolator
from scipy.ndimage import gaussian_filter1d
from shapely import LineString, Point, get_coordinates, line_interpolate_point

from compiler import metro_fork
from compiler.metro import EDGE, ROOT, TRAIN, compile_patterns, require, run_order
from qa.metro_east_branches import read_tracks

# Local eastings and provisional N2000 rail levels. Flat berths, including
# the staggered Vuosaari platforms. See docs/metro-stations-east.md for sources.
PROFILE = PchipInterpolator(
    [7400, 7430, 8050, 8280, 8876, 9030, 9372, 9620, 9830, 10200, 10470, 10790, 11080],
    [5.205, 5.205, -2, -2, 2.2, 6, 6, 7, 7, 8.6, 6.7, 8.8, 8.8])
BERTH = {'Puotila': 146, 'Rastila': 136, 'Vuosaari': 130}
FORK = (37087914, 183802460)


def alignment(direction, route, ways, tags, xy, refs, calls):
    i = direction['id']
    rail, pairs = route
    pairs = pairs[:4] if i else pairs[-4:]
    fork = rail.index(FORK[i])
    members = rail[:fork+1] if i else rail[fork:]
    coordinates, sections = [], []
    for way in members:
        path = [xy[n] for n in ways[way]]
        require(not coordinates or coordinates[-1] == path[0], way)
        coordinates.extend(path[1:] if coordinates else path)
        tag = tags[way]
        require(tag['railway'] == 'subway' and tag['maxspeed'] == '80', way)
        kind = 'bridge' if tag.get('bridge') == 'yes' else 'covered' if tag.get('tunnel') == 'yes' else 'open'
        sections.append(dict(way=way, kind=kind))
    raw = LineString(coordinates)
    trunk = np.array(direction['points'])
    call = direction['stops'][0 if i else -1]
    lead = trunk[trunk[:, 0] <= call['s']+160] if i else trunk[trunk[:, 0] >= call['s']-160]
    joint = lead[0 if i else -1, [1, 3]]
    require(np.linalg.norm(joint-raw.coords[-1 if i else 0]) < 1, 'Itäkeskus fork')
    distance = np.linspace(0, raw.length, int(np.ceil(raw.length/2))+1)
    mapped = get_coordinates(line_interpolate_point(raw, distance))
    padded = np.vstack((2*mapped[0]-mapped[80:0:-1], mapped, 2*mapped[-1]-mapped[-2:-82:-1]))
    path = gaussian_filter1d(padded, 9, axis=0)[80:-80]
    tangent = np.diff(lead[:2, [1, 3]] if i else lead[-2:, [1, 3]], axis=0)[0]
    tangent /= np.linalg.norm(tangent)
    delta = distance-raw.length if i else distance
    weight = np.exp(-(delta/24)**2)[:, None]
    path += weight*(joint+delta[:, None]*tangent-path)
    stops, edges = [], {}
    for (node, platform), info in zip(pairs, calls, strict=True):
        require(tags[platform]['ref'] == info['code'] == refs[node], platform)
        if info['fi'] == 'Itäkeskus':
            require(call['stopId'] == info['stopId'], 'trunk stop')
            stops.append(call.copy())
            continue
        centre = LineString([xy[n] for n in ways[platform]]).centroid
        offset = distance-raw.project(centre)
        mask = abs(offset) < 50
        fit = np.polyfit(offset[mask], mapped[mask], 1)
        berth = BERTH[info['fi']]/2
        start = -berth
        if info['fi'] == 'Vuosaari':
            start -= 46
        outside = np.maximum(start-offset, offset-berth)
        blend = np.clip(1-outside/45, 0, 1)[:, None]
        path += blend**2*(3-2*blend)*(fit[0]*offset[:, None]+fit[1]-path)
        left = np.array([fit[0, 1], -fit[0, 0]])
        edge = fit[1]+np.array([[start], [berth]])*fit[0]+EDGE*left
        edges[info['station']] = [[x, PROFILE(x).item()+TRAIN['floor'], z] for x, z in edge]
        stops.append(dict(station=info['station'], stopId=info['stopId'], code=info['code'], side='left',
                          s=LineString(path).project(centre)))
    require(np.max(np.linalg.norm(mapped-path, axis=1)) < 3, 'OSM displacement')
    lengths = np.r_[0., np.linalg.norm(np.diff(path, axis=0), axis=1).cumsum()]
    extension = np.c_[lengths, path[:, 0], PROFILE(path[:, 0]), path[:, 1]]
    if i:
        lead[:, 0] += lengths[-1]
        stops[-1]['s'] += lengths[-1]
        points = np.vstack((extension[:-1], lead))
    else:
        lead[:, 0] -= lead[0, 0]
        stops[0]['s'] = call['s']-direction['points'][-1][0]+lead[-1, 0]
        extension[:, 0] += lead[-1, 0]
        for stop in stops[1:]:
            stop['s'] += lead[-1, 0]
        points = np.vstack((lead, extension[1:]))
    line = LineString(path)
    cuts = [0., *[extension[0, 0]+line.project(Point(xy[ways[w][0]])) for w in members[1:]], points[-1, 0]]
    for section, (start, end) in zip(sections, pairwise(cuts), strict=True):
        section.update(fromS=start, toS=end)
    packed = points.round(6).tolist()
    metro_fork.fit(packed, direction['points'][0 if i else -1], i)
    return dict(id=i, points=packed, stops=stops, corridorSections=sections,
                limits=[[0, 80]]), edges


# OSM door, HSL letter, upper deck and end of island.
DOORS = {
    'Puotila': [(559697857, 'A', 7.0, True), (418035072, 'B', 7.8, False)],
    'Rastila': [(4733502539, 'A', 14.2, False), (1074855849, 'B', 14.2, False),
                (1074854670, 'C', 14.6, True)],
    'Vuosaari': [(583918312, 'A', 16.4, True), (583964157, 'B', 8.1, True),
                 (1102720649, 'C', 16.1, False)],
}


def entrances(pbf, stations):
    ids = {n for rows in DOORS.values() for n, *_ in rows}
    project = Transformer.from_crs(4326, 3879, always_xy=True)
    doors = {}
    for node in osm.FileProcessor(pbf, osm.osm.NODE).with_filter(osm.filter.IdFilter(ids)):
        require(node.tags['railway'] == 'subway_entrance', node.id)
        e, north = project.transform(node.location.lon, node.location.lat)
        doors[node.id] = node.tags['ref'], e-25497000, 6673000-north
    for station in stations:
        a, b, c, d = np.array(station['platform'])
        west, east = (a+d)/2, (b+c)/2
        for node, letter, y, at_east in DOORS[station['fi']]:
            label, x, z = doors[node]
            require(letter == label, node)
            # Clear of end circulation and in the central boarding area.
            t = .65 if at_east else .35
            landing = west+t*(east-west)+1.85*(a-d)/np.linalg.norm(a-d)
            station['entrances'].append(dict(id=f'n{node}', label=label, x=x, y=y, z=z,
                                             landing=landing.tolist()))


def compile_vuosaari(sources, trunk):
    spec = json.loads((ROOT/'compiler/sources/metro/central.json').read_text())
    require(trunk['week'] == spec['week'] and trunk['stations'][-1]['fi'] == 'Itäkeskus', 'trunk')
    pbf, feed = sources/'osm/Helsinki.osm.pbf', sources/'hsl/hsl.zip'
    for path, key in [(pbf, 'pbf'), (feed, 'gtfs')]:
        with path.open('rb') as f:
            require(file_digest(f, 'sha256').hexdigest() == spec[key], key)
    ids = [t['relations'][0] for t in spec['tracks']]
    routes, *geometry = read_tracks(pbf, set(ids))
    with ZipFile(feed) as f:
        patterns = compile_patterns(f, spec['week'])
    directions, edges = [], []
    stations = [trunk['stations'][-1]]
    names = ['Itäkeskus', *BERTH]
    for i, rid in enumerate(ids):
        span = slice(0, 4) if i else slice(-4, None)
        matching = [p for p in patterns.values() if p['direction'] == i and
                    [c['fi'] for c in p['calls'][span]] == (names[::-1] if i else names)]
        require(matching, 'Vuosaari service')
        calls = matching[0]['calls'][span]
        direction, edge = alignment(trunk['directions'][i], routes[rid], *geometry, calls)
        trips = []
        for pattern in matching:
            require(pattern['calls'][span] == calls, 'platform variation')
            for run in pattern['runs']:
                trips.append(dict(run, arrivals=run['arrivals'][span], departures=run['departures'][span]))
        direction['trips'] = sorted(trips, key=run_order)
        directions.append(direction)
        edges.append(edge)
        if not i:
            stations.extend(dict(id=c['station'], fi=c['fi'], sv=c['sv'], entrances=[]) for c in calls[1:])
    for station in stations[1:]:
        station['platform'] = [p for edge in edges for p in edge[station['id']]]
    entrances(pbf, stations[1:])
    return dict(week=spec['week'], stations=stations, directions=directions)


if __name__ == '__main__':
    from compiler.metro_vuosaari_ground import neighbourhood

    parser = ArgumentParser(description=__doc__)
    parser.add_argument('sources', type=Path)
    parser.add_argument('trunk', type=Path)
    parser.add_argument('output', type=Path)
    args = parser.parse_args()
    with gzip.open(args.trunk) as f:
        data = compile_vuosaari(args.sources, json.load(f))
    data['surroundings'] = neighbourhood(args.sources, data)
    args.output.write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':'), allow_nan=False))
