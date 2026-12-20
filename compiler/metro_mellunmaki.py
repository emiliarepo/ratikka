"""Offline Itäkeskus to Mellunmäki supplement. No city bake or release flags."""
import argparse
import gzip
import hashlib
import json
from pathlib import Path
from zipfile import ZipFile

import numpy as np
import osmium as osm
from pyproj import Transformer
from scipy.interpolate import CubicHermiteSpline
from scipy.ndimage import gaussian_filter1d
from shapely import LineString, Point

from .metro import CACHE, EDGE, TRAIN, compile_patterns, require, run_order, selection

# Island centreline endpoints shared by the two OSM half-platform outlines,
# fitted railhead, and open street nodes with fitted ticket hall levels.
ISLANDS = {
    '1000112': (7223.1063, -6083.9326, 7172.3885, -6206.733, 23.0, 3.3,
                [(418089921, 28.9, 6)]),
    '1000113': (7540.1089, -7310.003, 7663.4048, -7377.9773, 29.6, 3.75,
                [(1989398522, 36.0, 125), (4733703150, 36.0, 125),
                 (1989398521, 36.0, 84), (1989398520, 36.0, 41)]),
    '1000114': (9089.2017, -7685.8005, 9223.6714, -7768.3861, 20.05, 3.7,
                [(3215374582, 15.2, 10), (4660514998, 24.7, 143)]),
}
RELATIONS = (2390349, 2390370)
SEAMS = (37087931, 35473292)


def read_branch(path):
    routes = {}
    for r in osm.FileProcessor(path, osm.osm.RELATION).with_filter(osm.filter.IdFilter(RELATIONS)):
        require(r.tags['ref'] == 'M2' and r.tags['route'] == 'subway', r.id)
        rail = [m.ref for m in r.members if m.type == 'w' and not m.role]
        i = RELATIONS.index(r.id)
        seam = rail.index(SEAMS[i])
        routes[i] = rail[:seam+1] if i else rail[seam:]
    ways = {}
    for w in osm.FileProcessor(path, osm.osm.WAY).with_filter(osm.filter.IdFilter(sum(routes.values(), []))):
        require(w.tags['railway'] == 'subway', w.id)
        kind = 'covered' if w.tags.get('tunnel') == 'yes' else 'bridge' if w.tags.get('bridge') == 'yes' else 'open'
        ways[w.id] = ([n.ref for n in w.nodes], kind)
    doors = {n for *_, entries in ISLANDS.values() for n, _, _ in entries}
    ids = {n for refs, _ in ways.values() for n in refs} | doors
    project = Transformer.from_crs(4326, 3879, always_xy=True)
    nodes = {}
    labels = {}
    for n in osm.FileProcessor(path, osm.osm.NODE).with_filter(osm.filter.IdFilter(ids)):
        x, y = project.transform(n.location.lon, n.location.lat)
        nodes[n.id] = np.array([x-25497000, 6673000-y])
        if n.id in doors:
            require(n.tags['railway'] == 'subway_entrance', n.id)
            labels[n.id] = n.tags['ref']
    return routes, ways, nodes, labels


def service(feed, week, i):
    trips = []
    order = ['1000111', *ISLANDS][::1-2*i]
    for pattern in feed.values():
        if pattern['direction'] != i:
            continue
        calls = pattern['calls']
        part = slice(0, 4) if i else slice(-4, None)
        if [c['station'] for c in calls[part]] != order:
            continue
        stops = calls[part]
        for run in pattern['runs']:
            trips.append(dict(run, arrivals=run['arrivals'][part], departures=run['departures'][part]))
    require(len(trips) == (943, 963)[i], (week, i))
    return stops, sorted(trips, key=run_order)


def island(call, nodes, labels):
    key = call['station']
    x, z, u, v, rail, half, entries = ISLANDS[key]
    start, end = np.array([x, z]), np.array([u, v])
    axis = (end-start)/np.linalg.norm(end-start)
    right = np.array([-axis[1], axis[0]])

    def floor(p):
        return [float(p[0]), rail+TRAIN['floor'], float(p[1])]

    platform = [floor(p+side*half*right) for p, side in [(start, 1), (end, 1), (end, -1), (start, -1)]]
    entrances = []
    for node, y, along in entries:
        x, z = nodes[node]
        entrances.append(dict(id=f'n{node}', label=labels[node], x=x, y=y, z=z, landing=floor(start+along*axis)))
    return dict(id=key, fi=call['fi'], sv=call['sv'], platform=platform, entrances=entrances)


def track(base, stations, route, ways, nodes, calls, trips):
    i = base['id']
    sign = 1-2*i
    refs = []
    boundaries = []
    for wid in route[::sign]:
        ids, kind = ways[wid]
        ids = ids[::sign]
        require(not refs or refs[-1] == ids[0], wid)
        refs.extend(ids[1:] if refs else ids)
        boundaries.append((wid, kind, nodes[ids[-1]]))
    raw = LineString([nodes[n] for n in refs])
    seam, previous = base['points'][::sign][-1:-3:-1]
    origin = np.array(seam[1::2])
    require(raw.distance(Point(origin)) < 1, 'Itäkeskus seam')
    controls = list(map(np.array, raw.coords))
    controls[0] = origin
    centres = []
    for station in stations[1:]:
        a, b, c, d = np.array(station['platform'])[:, ::2]
        start, end = (d, c) if i else (a, b)
        tangent = (end-start)/np.linalg.norm(end-start)
        offset = sign*EDGE*np.array([-tangent[1], tangent[0]])
        centre = (start+end)/2+offset
        centres.append(centre)
        controls = [p for p in controls if np.linalg.norm(p-centre) > 85 or np.array_equal(p, controls[-1])]
        controls.extend([start+offset, centre, end+offset])
        controls.sort(key=lambda p: raw.project(Point(p)))
    xy = np.array(controls)
    distance = np.r_[0, np.cumsum(np.linalg.norm(np.diff(xy, axis=0), axis=1))]
    velocity = np.gradient(xy, distance, axis=0)
    velocity[0] = (origin-previous[1::2])/np.linalg.norm(origin-previous[1::2])
    for centre in centres:
        j = np.argmin(np.linalg.norm(xy-centre, axis=1))
        velocity[j-1:j+2] = velocity[j]
    curve = CubicHermiteSpline(distance, xy, velocity)
    samples = curve(np.linspace(0, distance[-1], int(distance[-1]/2)+2))
    line = LineString(samples)
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(samples, axis=0), axis=1))]
    stops = [line.project(Point(p)) for p in centres]
    # NLS terrain along the open formation. Carry the deck across the valley
    # and keep the three boarding lengths level. Distances run outwards.
    profile = [(0, seam[2]), (25, seam[2]), (465, 3.6), (540, 4.3), (850, 12.2),
               (1100, 11.4), (1250, 11.7), (1500, 17.6), (1650, 21.5),
               (2000, 23.7), (2400, 30), (2800, 29.8), (3550, 30.3),
               (4000, 29.5), (4500, 23), (4700, 20.05), (line.length, 20.05)]
    for pos, spec in zip(stops, ISLANDS.values()):
        profile.extend([(pos-72, spec[4]), (pos+72, spec[4])])
    heights = gaussian_filter1d(np.interp(s, *zip(*sorted(profile))), 4, mode="nearest", truncate=3)
    require(np.max(np.abs(np.diff(heights)/np.diff(s))) <= .0321, 'branch grade')
    old = base['stops'][-1+i]
    common = [p for p in base['points'][::sign] if sign*(p[0]-old['s']) >= -160]
    offset = line.length if i else seam[0]-common[0][0]

    def chain(at):
        return round(float(offset+sign*at), 6)

    points = [[chain(sign*(p[0]-seam[0])), *p[1:]] for p in common]
    points.extend([chain(at), round(x, 6), round(y, 6), round(z, 6)]
                  for at, (x, z), y in zip(s[1:], samples[1:], heights[1:]))
    sections = []
    lo, hi = sorted((common[0][0], seam[0]))
    for section in base['corridorSections'][::sign]:
        a, b = max(lo, section['fromS']), min(hi, section['toS'])
        if a < b:
            sections.append(dict(section, fromS=chain(sign*(a-seam[0])), toS=chain(sign*(b-seam[0]))))
    last = chain(0)
    for wid, kind, end in boundaries:
        to = chain(line.project(Point(end)))
        sections.append(dict(way=wid, kind=kind, fromS=min(last, to), toS=max(last, to)))
        last = to
    sections[-1]['fromS' if i else 'toS'] = points[-1][0]
    rows = [dict(old, s=chain(sign*(old['s']-seam[0])))]
    for call, pos in zip(calls[::sign][1:], stops):
        rows.append(dict(station=call['station'], code=call['code'], stopId=call['stopId'], s=chain(pos), side='left'))
    return dict(id=i, points=points[::sign], limits=[[0, 80]], corridorSections=sections[::sign],
                stops=rows[::sign], trips=trips)


def compile_mellunmaki(sources, trunk):
    spec = selection(False)
    require(trunk['week'] == spec['week'] and trunk['stations'][-1]['id'] == '1000111', 'trunk')
    osm_path, hsl = sources/'osm/Helsinki.osm.pbf', sources/'hsl/hsl.zip'
    for path, key in [(osm_path, 'pbf'), (hsl, 'gtfs')]:
        with path.open('rb') as f:
            require(hashlib.file_digest(f, 'sha256').hexdigest() == spec[key], path)
    routes, ways, nodes, labels = read_branch(osm_path)
    with ZipFile(hsl) as feed:
        patterns = compile_patterns(feed, spec['week'])
    services = [service(patterns, spec['week'], i) for i in range(2)]
    stations = [trunk['stations'][-1], *(island(c, nodes, labels) for c in services[0][0][1:])]
    directions = [track(d, stations, routes[i], ways, nodes, *services[i]) for i, d in enumerate(trunk['directions'])]
    return dict(week=spec['week'], stations=stations, directions=directions)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('trunk', type=Path)
    parser.add_argument('output', type=Path)
    parser.add_argument('--sources', type=Path, default=CACHE)
    parser.add_argument('--surroundings', type=Path, help='separate directory for missing RC cells')
    args = parser.parse_args()
    with gzip.open(args.trunk) as f:
        data = compile_mellunmaki(args.sources, json.load(f))
    args.output.write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':'), allow_nan=False))

    if args.surroundings:
        from .metro_mellunmaki_ground import compile_surroundings
        compile_surroundings(args.sources, args.trunk.parent, data, args.surroundings)
