"""Opt-in line 15 horizontal profiles. Heights and speed limits belong to the city."""
from dataclasses import dataclass
import hashlib

import numpy as np
from shapely import LineString, Point, Polygon
from shapely.ops import substring

from compiler.sources.jokeri.platforms import boundaries
from .geo import CACHE, T, along, points_at, read, xz
from .rail import Alignment


def crossing_heights(xy, stations, tracks):
    """Follow both running surfaces through a switch, including vertical curves."""
    heights = []
    for route in tracks:
        line = LineString(route.xy)
        distance = np.r_[0., np.linalg.norm(np.diff(route.xy, axis=0), axis=1).cumsum()]
        chain = [line.project(Point(p)) for p in xy]
        heights.append(np.interp(chain, distance, route.h))
    weight = stations / stations[-1]
    return heights[0] + (heights[1] - heights[0])*weight

OSM = '46686832838e0abf876d372330a4d1f7749d6ccb5930363a22b33e2009f67b09'
HSL = 'e725e9436bfc63df5a8569547e3b11f1f9e74d56e30d052440d10a847cf14ac7'
# Track before the first call, after the last call, and facing crossover.
WAYS = {'15-1': (1040008077, 1044495837, 1139600001),
        '15-0': (1044495838, 1040008078, 1229132160)}


@dataclass
class Profile:
    routes: dict[str, Alignment]
    schedule: dict[str, list]
    week: str
    platforms: dict[str, dict]
    issues: dict[str, dict]
    crossovers: dict[str, LineString]

    @property
    def bounds(self):
        bounds = np.array([r.line.bounds for r in self.routes.values()])
        return (*bounds[:, :2].min(axis=0), *bounds[:, 2:].max(axis=0))

    def turns(self):
        """Call after fitting N2000 heights to both routes."""
        result = {}
        for key, link in self.crossovers.items():
            dest = '15-0' if key == '15-1' else '15-1'
            a, b = self.routes[key], self.routes[dest]
            stations = np.linspace(0, link.length, int(np.ceil(link.length * 2)) + 1)
            xy = points_at(link, stations)
            for route, index in ((a, 0), (b, -1)):
                path = LineString(route.xy)
                p = Point(xy[index])
                if path.distance(p) > .15:
                    raise ValueError(f'Detached crossover at {route.key}')
                s = path.project(p)
                xy[index] = path.interpolate(s).coords[0]
            y = crossing_heights(xy, stations, (a, b))
            result[key] = dict(to=dest, reverse=True, way=f'w{WAYS[key][2]}',
                               via=np.column_stack((xy[:, 0], y, xy[:, 1])).tolist())
        return result


def _route(key, source, ways):
    first, last, _ = WAYS[key]
    points = xz(source['points'])
    start, end = ways[first], ways[last]
    lead = substring(start, 0, start.project(Point(points[0])))
    tail = substring(end, end.project(Point(points[-1])), end.length)
    coords = list(lead.coords)[:-1] + points.tolist() + list(tail.coords)[1:]
    return Alignment(key, source, coords, lead.length)


def _edge(route, stop, boundary):
    ident, coords = boundary
    xy = xz(coords)
    s = stop['s']
    start, end = np.searchsorted(route.station, [s-100, s+100])
    lo = route.station[start]
    line = LineString(route.xy[start:end])
    station = along(line, xy)
    delta = xy - points_at(line, station)
    tangent = points_at(line, station + .5) - points_at(line, station - .5)
    tangent /= np.linalg.norm(tangent, axis=1)[:, None]
    lateral = tangent[:, 0]*delta[:, 1] - tangent[:, 1]*delta[:, 0]
    stop['side'] = 1 if np.median(lateral) > 0 else -1
    if not np.array_equal(xy[0], xy[-1]):
        return None, 'open platform way'
    distance = np.abs(lateral)
    station += np.sum(delta*tangent, axis=1)
    # Keep only edges parallel to the running rail on the boarding face.
    segment = np.linalg.norm(np.diff(xy, axis=0), axis=1)
    gap = (distance[1:] + distance[:-1])/2
    parallel = np.abs(np.diff(station)) > .95*segment
    face = parallel & (gap < gap[parallel].min(initial=4.) + 1.2)
    if not face.any():
        return None, 'no parallel face'
    vertices = np.unique(np.flatnonzero(face)[:, None] + [0, 1])
    begin, end = lo + station[vertices].min(), lo + station[vertices].max()
    length = end - begin
    mid = (begin + end)/2
    width = Polygon(xy).area/length
    issue = None
    if length < 35:
        issue = 'short face'
    elif distance[vertices].min() < 1.1 or distance[vertices].max() > 2.1:
        issue = 'inspect lateral clearance'
    # Leave room for the 34 m car behind the first and beyond the last call.
    stop['s'] = round(float(np.clip(mid, 20, route.line.length-18)), 3)
    if stop['code'] == 'H0711':
        issue = 'buffer limits departure berth'
    return dict(way=[f'w{ident}'], length=round(float(length), 3),
                width=round(float(width), 3),
                midOffset=round(float(mid-stop['s']), 3),
                gap=round(float(np.median(distance[vertices])), 3)), issue


def load(cache=CACHE):
    """Read the pinned week and both matched full-length passenger patterns."""
    pbf = cache/'osm/Helsinki.osm.pbf'
    with pbf.open('rb') as stream:
        if hashlib.file_digest(stream, 'sha256').hexdigest() != OSM:
            raise ValueError('Unreviewed line 15 OSM source')
    network = read(cache/'rails/network.json')
    rails = read(cache/'rails/routes.json')
    gtfs = read(cache/'hsl/schedule.json')
    if (network['sha256'] != OSM or rails['sha256'] != HSL or gtfs['sha256'] != HSL
            or rails['week'] != gtfs['week'] or gtfs['week'] != '2026-12-14'):
        raise ValueError('Unreviewed line 15 service or rail source')
    ids = {i for group in WAYS.values() for i in group}
    ways = {w['id']: LineString(xz(w['xy'])) for w in network['ways'] if w['id'] in ids}
    routes, schedule = {}, {}
    for key in WAYS:
        source = rails['routes'][key]
        direction = int(key[-1])
        numbers = range(776, 709, -2) if direction else range(711, 778, 2)
        codes = [f'{"E" if i >= 754 else "H"}{i:04}' for i in numbers]
        if (source['fallback'] or source['route_id'] != '2015' or source['direction'] != direction
                or [p['code'] for p in source['stops']] != codes):
            raise ValueError(f'Unexpected passenger path {key}')
        routes[key] = _route(key, source, ways)
        schedule[key] = gtfs['routes'][key]
        if not schedule[key] or any(len(row[field]) != len(codes) for row in schedule[key]
                                    for field in ('arrivals', 'departures')):
            raise ValueError(f'Incomplete timetable {key}')
    polygons = boundaries(pbf, {s['code'] for r in routes.values() for s in r.stops})
    platforms, issues = {}, {}
    for route in routes.values():
        for stop in route.stops:
            code = stop['code']
            edge, issue = (_edge(route, stop, polygons[code]) if code in polygons
                           else (None, 'missing platform'))
            if edge:
                platforms[code] = edge
            if issue:
                issues[code] = dict(reason=issue, tile=[int(stop[k]//T) for k in ('x', 'z')],
                                    way=f'w{polygons[code][0]}' if code in polygons else None)
    links = {key: ways[ids[2]] for key, ids in WAYS.items()}
    links['15-0'] = links['15-0'].reverse()
    return Profile(routes, schedule, gtfs['week'], platforms, issues, links)
