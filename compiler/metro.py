"""Compile the central Helsinki metro independently of the surface bake."""
import argparse
from base64 import b64decode
from collections import defaultdict
import csv
from datetime import date, timedelta
import gzip
import hashlib
from io import TextIOWrapper
import json
from pathlib import Path
from zipfile import ZipFile

import numpy as np
import osmium as osm
from pyproj import Transformer
from scipy import sparse
from scipy.sparse.linalg import spsolve
from shapely import LineString, Point, Polygon

ROOT = Path(__file__).resolve().parents[1]
CACHE = ROOT / '.local/sources'
OUTPUT = ROOT / '.local/metro/metro.rc'
EXTENDED_OUTPUT = ROOT / '.local/metro-five/metro.rc'
DAYLIGHT_OUTPUT = ROOT / '.local/metro-daylight/metro.rc'
KULOSAARI_OUTPUT = ROOT / '.local/metro-kulosaari/metro.rc'
EAST_OUTPUT = ROOT / '.local/metro-east/metro.rc'
M300_DOORS = [-39.31, -32.31, -25.31, -18.055, -11.055, -4.055,
              4.055, 11.055, 18.055, 25.31, 32.31, 39.31]
TRAIN = dict(type='M300', length=88.22, width=3.2, height=3.7, floor=1.1,
             doors=M300_DOORS, doorWidth=1.3)
EDGE = TRAIN['width']/2 + .08
TAIL = 350
WEST = ('lauttasaari', 'koivusaari', 'keilaniemi', 'aalto')
# Generalised from Helsinki geotechnical publication 94, figure 2.4.
# Fraction along the west-to-east leg, approximate railhead (m, not survey).
WEST_SAGS = {
    ('2000102', '2000101'): (.43, -25),
    ('2000101', '1000119'): (.45, -39),
}
LEG_SECONDS = {
    ('2222603', '2222601'): (120,),
    ('2222602', '2222604'): (60, 120),
    ('2222601', '1310603'): (120, 180),
    ('1310604', '2222602'): (120, 180),
    ('1310603', '1310601'): (120,),
    ('1310602', '1310604'): (120,),
    ('1310601', '1201601'): (120, 180),
    ('1201602', '1310602'): (120, 180),
    ('1100601', '1420601'): (120,),
    ('1420602', '1100602'): (120, 180),
}


def require(condition, context):
    if not condition:
        raise ValueError(f'Check metro {context}')


def running_ways(track, direction):
    """Include the physical continuation beyond the last passenger stop."""
    ways = list(track['ways'])
    if 'terminal_way' in track:
        ways.insert(len(ways) if direction else 0, track['terminal_way'])
    return ways


def read_osm(path, spec):
    tracks = spec['tracks']
    stations = spec['stations']
    ids = {w for i, track in enumerate(tracks) for w in running_ways(track, i)}
    ids.update(w for station in stations for w in station['platforms'])
    access = [pair for station in stations for pair in station.get('access', [])]
    ids.update(w for _, w in access)
    relations = {r for track in tracks for r in track['relations']}
    members = {}
    refs = {}
    tags = {}
    for item in osm.FileProcessor(path, osm.osm.WAY | osm.osm.RELATION).with_filter(
            osm.filter.IdFilter(ids | relations)):
        if isinstance(item, osm.osm.Relation):
            members[item.id] = [(m.type, m.ref, m.role) for m in item.members]
        else:
            refs[item.id] = [n.ref for n in item.nodes]
        tags[item.id] = dict(item.tags)

    nodes = {n for way in refs.values() for n in way} | {n for n, _ in access}
    project = Transformer.from_crs(4326, 3879, always_xy=True)
    xy = {}
    for node in osm.FileProcessor(path, osm.osm.NODE).with_filter(osm.filter.IdFilter(nodes)):
        e, n = project.transform(node.location.lon, node.location.lat)
        xy[node.id] = (e-25497000, 6673000-n)
        tags[node.id] = dict(node.tags)
    ways = {w: LineString([xy[n] for n in ids]) for w, ids in refs.items()}
    for direction, track in enumerate(tracks):
        ordered = stations[::-1] if direction else stations
        for line, rid in enumerate(track['relations'], 1):
            require(tags[rid]['ref'] == f'M{line}' and tags[rid]['route'] == 'subway', rid)
            route = [w for kind, w, role in members[rid] if kind == 'w' and not role]
            start = route.index(track['ways'][0])
            require(route[start:start+len(track['ways'])] == track['ways'], rid)
            platforms = [w for kind, w, role in members[rid] if role == 'platform']
            expected = [s['platforms'][direction] for s in ordered]
            start = platforms.index(expected[0])
            require(platforms[start:start+len(expected)] == expected, rid)
        rail = []
        for w in running_ways(track, direction):
            tunnel = w not in track.get('surface', [])
            require(tags[w]['railway'] == 'subway' and (tags[w].get('tunnel') == 'yes') == tunnel, w)
            require(not rail or rail[-1] == refs[w][0], w)
            rail.extend(refs[w][1:] if rail else refs[w])
        for station in ordered:
            w = station['platforms'][direction]
            require(tags[w]['name'] == station['fi'] and tags[w]['name:sv'] == station['sv'], w)
            stops = [n for n in rail if tags[n].get('ref') == tags[w]['ref']]
            require(len(stops) == 1 and all(('n', stops[0], 'stop') in members[r]
                                          for r in track['relations']), w)
    return tags, xy, ways


def rows(feed, table):
    with feed.open(table+'.txt') as file:
        yield from csv.DictReader(TextIOWrapper(file, encoding='utf-8-sig'))


def seconds(time):
    h, m, s = map(int, time.split(':'))
    return 3600*h + 60*m + s


def active_week(feed, week):
    monday = date.fromisoformat(week)
    days = [(monday+timedelta(days=i)).isoformat() for i in range(7)]
    weekdays = ('monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday')
    require(monday.weekday() == 0, 'start of week')
    service = defaultdict(set)
    for row in rows(feed, 'calendar'):
        for weekday, day in zip(weekdays, days):
            key = day.replace('-', '')
            if row['start_date'] <= key <= row['end_date'] and row[weekday] == '1':
                service[row['service_id']].add(day)
    for row in rows(feed, 'calendar_dates'):
        day = date.fromisoformat(row['date']).isoformat()
        if day in days:
            dates = service[row['service_id']]
            (dates.add if row['exception_type'] == '1' else dates.discard)(day)
    return service


def translations(feed):
    return {(r['field_name'], r['field_value']): r['translation'] for r in rows(feed, 'translations')
            if r['language'] == 'sv' and r['field_name'] in ('stop_name', 'trip_headsign')}


def metro_runs(feed, week, sv):
    service = active_week(feed, week)
    lines = {r['route_id']: r['route_short_name'] for r in rows(feed, 'routes')
             if r['route_id'] in ('31M1', '31M2') and r['route_type'] == '1'}
    trips = {r['trip_id']: r for r in rows(feed, 'trips')
             if r['route_id'] in lines and service[r['service_id']]}
    # The pinned feed has unquoted IDs, including spaces. Avoid decoding every bus row.
    selected = {tid.encode(): tid for tid in trips}
    times = defaultdict(list)
    with feed.open('stop_times.txt') as file:
        header = next(file).decode('utf-8-sig').split(',')
        require(header[:5] == ['trip_id', 'arrival_time', 'departure_time', 'stop_id', 'stop_sequence'],
                'stop_times columns')
        require(header[6:8] == ['pickup_type', 'drop_off_type'], 'stop_times access')
        for line in file:
            tid = selected.get(line.partition(b',')[0])
            if tid is not None:
                times[tid].append(next(csv.reader([line.decode()])))
    for tid, trip in trips.items():
        direction = int(trip['direction_id'])
        route = sorted(times[tid], key=lambda row: int(row[4]))
        require(route, tid)
        fi = trip['trip_headsign']
        arrivals = [seconds(r[1]) for r in route]
        departures = [seconds(r[2]) for r in route]
        for day in sorted(service[trip['service_id']]):
            yield direction, route, dict(date=day, id=tid, line=lines[trip['route_id']], fi=fi,
                                         sv=sv['trip_headsign', fi], arrivals=arrivals.copy(),
                                         departures=departures.copy())


def compile_patterns(feed, week):
    """Group dated Metro runs by the full sequence of GTFS platforms."""
    sv = translations(feed)
    stops = {r['stop_id']: r for r in rows(feed, 'stops') if r['vehicle_type'] == '1'}
    patterns = {}
    for direction, route, run in metro_runs(feed, week, sv):
        ids = tuple(r[3] for r in route)
        if ids not in patterns:
            calls = []
            for stop_id in ids:
                stop = stops[stop_id]
                fi = stop['stop_name']
                calls.append(dict(station=stop['parent_station'], stopId=stop_id, code=stop['stop_code'],
                                  fi=fi, sv=sv['stop_name', fi]))
            patterns[ids] = dict(direction=direction, calls=calls, runs=[])
        pattern = patterns[ids]
        require(pattern['direction'] == direction, run['id'])
        pattern['runs'].append(run)
    for pattern in patterns.values():
        pattern['runs'].sort(key=run_order)
    return patterns


def run_order(run):
    return run['date'], run['departures'][0], run['id']


def timetable(feed, spec, tags, section):
    sv = translations(feed)
    stops = {r['stop_code']: r for r in rows(feed, 'stops') if r['vehicle_type'] == '1'}
    calls = [[], []]
    for station in spec['stations']:
        for direction, w in enumerate(station['platforms']):
            code = tags[w]['ref']
            row = stops[code]
            require(row['parent_station'] == station['id'] and row['stop_name'] == station['fi']
                    and sv['stop_name', station['fi']] == station.get('feedSv', station['sv']), code)
            calls[direction].append(dict(station=station['id'], stopId=row['stop_id'], code=code, side='left'))
    calls[1].reverse()
    runs = [[], []]
    for direction, route, run in metro_runs(feed, spec['week'], sv):
        tid = run['id']
        ids = [row[3] for row in route]
        expected = [c['stopId'] for c in calls[direction]]
        require(expected[0] in ids, tid)
        start = ids.index(expected[0])
        require(ids[start:start+len(expected)] == expected, tid)
        controls = route[start:start+len(expected)]
        require(start > 0 and start+len(expected) < len(route)
                and all(r[6:8] == ['0', '0'] for r in controls), f'non-through trip {tid}')
        arrivals = run['arrivals'][start:start+len(expected)]
        departures = run['departures'][start:start+len(expected)]
        require(all(arrivals[i+1]-departures[i] in LEG_SECONDS.get(pair, (60, 120))
                    for i, pair in enumerate(zip(expected, expected[1:]))), tid)
        run.update(arrivals=arrivals[section], departures=departures[section])
        runs[direction].append(run)
    for run in runs:
        run.sort(key=run_order)
    return calls, runs


def direction_path(index, spec, ways, tags, calls, trips, section):
    source = spec['tracks'][index]
    track = [w for w in source['ways'] if w not in source.get('surface', [])]
    coordinates = [ways[track[0]].coords[0]]
    limits = []
    for w in track:
        limits.append((Point(ways[w].coords[0]), int(tags[w]['maxspeed'])))
        coordinates.extend(list(ways[w].coords)[1:])
    raw = LineString(coordinates)
    ordered = spec['stations'][::-1] if index else spec['stations']
    centres = [ways[s['platforms'][index]].centroid for s in ordered]
    distances = [raw.project(p) for p in centres]
    western = [st['id'] for st in spec['stations']].index('1000101')
    legs = np.diff(distances)[::1-2*index]
    require(all(430 < d < 1200 for d in legs[western:]), 'adjacent stations')
    require(all(raw.distance(p) < 12 for p in centres), 'platform alignment')

    # Round sparse OSM bends, keeping a straight berth across each island.
    stations = ordered[section]
    first, last = distances[section][0], distances[section][-1]
    # Keep the original two-metre sampling phase across the central corridor.
    anchor = distances[1 if index else 1+western]
    start, end = anchor-TAIL-100, last+TAIL+101
    if first < anchor:
        start -= 2*np.ceil((anchor-first+2)/2)
        # Allow for rounding down to an even sample and shortening on curves.
        end += 3
    require(0 <= start < end <= raw.length, 'tunnel coverage')
    sample = np.arange(start, end)
    line = np.array([raw.interpolate(d).coords[0] for d in sample])
    weights = np.ones(len(line))
    # Follow the tighter mapped bend between Hakaniemi and Sörnäinen.
    if spec['stations'][-1]['id'] == '1000106':
        weights[abs(sample-distances[0 if index else -1]) < 700] = 2
    for d, station in zip(distances[section], stations):
        delta = sample-d
        mask = abs(delta) < 48
        fit = np.polyfit(delta[mask], line[mask], 1)
        berth = abs(delta) < station['length']/2+3
        line[berth] = fit[0]*delta[berth, None]+fit[1]
        weights[berth] = 1e9
    n = len(line)
    bends = sparse.diags([1, -2, 1], [0, 1, 2], shape=(n-2, n), dtype=float)
    path = spsolve((sparse.diags(weights) + 35**4 * (bends.T @ bends)).tocsc(), weights[:, None]*line)
    rail = LineString(path[100:-100:2])
    require(max(raw.distance(Point(p)) for p in rail.coords) < 3, 'track displacement')
    speeds = {round(rail.project(p), 3): speed for p, speed in limits}
    limits = sorted((at, speed) for at, speed in speeds.items() if at < rail.length-.001)
    stops = [dict(call, s=round(rail.project(p), 3))
             for call, p in zip(calls[section], centres[section])]
    xz = np.asarray(rail.coords)
    s = np.r_[0., np.linalg.norm(np.diff(xz, axis=0), axis=1).cumsum()]
    height = np.full(len(s), float(stations[0]['level']))
    edges = {}
    for i, (stop, station) in enumerate(zip(stops, stations)):
        half = station['length']/2
        a, b = [np.array(rail.interpolate(stop['s']+offset).coords[0]) for offset in (-half, half)]
        left = np.array([b[1]-a[1], a[0]-b[0]]) / np.linalg.norm(b-a)
        edges[station['id']] = np.array([a, b])+left*EDGE
        mapped = ways[station['platforms'][index]]
        tolerance = station.get('edgeTolerance', 3.5)
        require(all(mapped.distance(Point(p)) < tolerance for p in edges[station['id']]), station['fi'])
        if i:
            start = stops[i-1]['s']+stations[i-1]['length']/2
            t = np.clip((s-start)/(stop['s']-half-start), 0, 1)
            previous = stations[i-1]
            if {previous['id'], station['id']} == {'1000118', '1000101'}:
                # Estimated low point under Lauttasaarensalmi, level at both berths.
                low = -40 + TRAIN['floor']
                u = np.minimum(2*t, 1)
                height += (low-previous['level'])*u*u*(3-2*u)
                t = np.maximum(2*t-1, 0)
                height += (station['level']-low)*t*t*(3-2*t)
            else:
                pair = (previous['id'], station['id'])
                sag = WEST_SAGS.get(pair[::-1] if index else pair)
                if sag:
                    at, low = sag
                    at = 1-at if index else at
                    low += TRAIN['floor']
                    u = np.minimum(t/at, 1)
                    height += (low-previous['level'])*u*u*(3-2*u)
                    t = np.maximum((t-at)/(1-at), 0)
                    height += (station['level']-low)*t*t*(3-2*t)
                else:
                    height += (station['level']-previous['level'])*t*t*(3-2*t)
    points = np.column_stack((s, xz[:, 0], height-TRAIN['floor'], xz[:, 1]))
    return dict(id=index, points=points.round(5).tolist(), stops=stops, limits=limits, trips=trips), edges


def surface(node, point, tags):
    x, z = point
    i, k = int(x//192), int(z//192)
    with gzip.open(ROOT/f'web/city/tiles/{i}_{k}.rc') as file:
        tile = json.load(file)
    require((tile['i'], tile['k']) == (i, k) and tags['railway'] == 'subway_entrance', node)
    h = np.frombuffer(b64decode(tile['h']), dtype='<i2').reshape(193, 193)
    blocked = np.unpackbits(np.frombuffer(b64decode(tile['blocked']), dtype='u1'), bitorder='little')
    open_space = ~blocked[:193**2].reshape(193, 193).astype(bool)
    clear = open_space.copy()
    for axis in (0, 1):
        for offset in (-1, 1):
            clear &= np.roll(open_space, offset, axis)
    b, a = np.where(clear)
    distance = np.hypot(a+192*i-x, b+192*k-z)
    j = distance.argmin()
    require(distance[j] < 3, node)
    return dict(id=f'n{node}', label=tags['ref'], x=int(a[j]+192*i), z=int(b[j]+192*k),
                y=int(h[b[j], a[j]])/100)


def islands(stations, edges, tags, xy, ways):
    result = []
    for station in stations:
        sid = station['id']
        y = station['level']
        corners = np.vstack([edge[sid] for edge in edges])
        polygon = Polygon(corners)
        interior = polygon.buffer(-4)
        entrances = []
        for node, flight in station['access']:
            entry = surface(node, xy[node], tags[node])
            require(tags[flight].get('conveying'), flight)
            foot = min(map(Point, ways[flight].coords), key=polygon.centroid.distance)
            if not interior.contains(foot):
                foot = interior.exterior.interpolate(interior.exterior.project(foot))
            entry['landing'] = [round(foot.x, 3), y, round(foot.y, 3)]
            entrances.append(entry)
        result.append(dict(id=sid, fi=station['fi'], sv=station['sv'], entrances=entrances,
                           platform=[[round(x, 4), y, round(z, 4)] for x, z in corners]))
    return result


def validate(data):
    require(data['version'] == 1 and data['train'] == TRAIN, 'format')
    stations = {st['id']: st for st in data['stations']}
    require(len(stations) == len(data['stations']) in (3, 5, 6, 7, 8, 9, 10, 11, 12)
            and [d['id'] for d in data['directions']] == [0, 1], 'coverage')
    daylight = len(stations) >= 7
    kulosaari = len(stations) >= 8
    extended = len(stations) >= 5
    western = max(0, len(stations)-8)
    rails = []
    for direction in data['directions']:
        index = direction['id']
        points = np.asarray(direction['points'])
        require(np.isfinite(points).all(), 'non-finite sample')
        s, _, y, _ = points.T
        rail = LineString(points[:, [1, 3]])
        rails.append(rail)
        ds = np.diff(s)
        delta = np.diff(points[:, [1, 3]], axis=0)
        require(rail.is_simple and s[0] == 0 and np.all((ds > 1.8) & (ds < 2.2))
                and np.allclose(ds, np.linalg.norm(delta, axis=1), atol=.0001), 'distance')
        curvature = np.linalg.norm(np.diff(delta/ds[:, None], axis=0), axis=1)/ds[1:]
        grade = abs(np.diff(y)/ds)
        if daylight:
            mouth = direction['bore'][1-index]
            sections = [[0., mouth], [mouth, s[-1]]]
            if kulosaari:
                from .metro_kulosaari import check_sections
                check_sections(direction, s)
                sections[1-index][1-index] = direction['underpass'][index]
            boundary = (mouth, 70 if index else 80)
            require(direction['bore'] == sections[index] and direction['surface'] == sections[1-index]
                    and mouth in s and boundary in map(tuple, direction['limits'])
                    and (kulosaari or 960 < np.ptp(direction['surface']) < 975),
                    'daylight boundary')
            # Only the existing north cut, w18380572, exceeds 3.2%.
            if index:
                cut = (s[1:] <= mouth) & (s[:-1] >= mouth-196.14)
                require(grade[cut].max() < .0382, 'north cut')
                grade = grade[~cut]
        require(curvature.max() < 1/190 and grade.max() < .032, 'curve or grade')
        limits = direction['limits']
        allowed = (60, 70, 80) if extended else (60, 70)
        require(limits[0][0] == 0 and all(0 <= a < s[-1] and b in allowed for a, b in limits)
                and all(np.diff([a for a, _ in limits]) > 0), 'limits')
        stops = direction['stops']
        offsets = [stop['s'] for stop in stops]
        order = list(reversed(stations)) if index else list(stations)
        central = [c['s'] for c in stops if c['station'] in ('1000102', '1000103', '1000104')]
        legs = np.diff(offsets)[::1-2*index]
        require([c['station'] for c in stops] == order
                and all(450 <= distance <= 630 for distance in np.diff(central))
                and all(450 <= distance <= 1200 for distance in legs[western:western+6])
                and (western < 1 or 2150 < legs[western-1] < 2200)
                and (western < 2 or 1500 < legs[western-2] < 1550)
                and (western < 3 or 2260 < legs[western-3] < 2310)
                and (western < 4 or 1310 < legs[western-4] < 1390)
                and (not kulosaari or 1790 < legs[-1] < 1820)
                and min(offsets[0], s[-1]-offsets[-1]) >= (TAIL if extended else TAIL-1), 'continuation')
        for stop in stops:
            station = stations[stop['station']]
            right = daylight and station['id'] == '1000107'
            deck = np.array(station['platforms'][index] if right else station['platform'])
            island = Polygon(deck[:, [0, 2]])
            # Hakaniemi's two mapped platform lines are only about 10 m apart.
            minimum_width = 9.5 if station['id'] == '1000105' else 10
            if kulosaari and station['id'] == '1000108':
                minimum_width = 6.6
            if right:
                minimum_width = 4.8
                require(station['platform'] == station['platforms'][0] and len(station['platforms']) == 2,
                        'side platforms')
            require(island.is_valid and island.minimum_clearance > minimum_width
                    and stop['side'] == ('right' if right else 'left')
                    and island.distance(rail) > 1.66 and np.ptp(deck[:, 1]) == 0, station['fi'])
            require(len(station['entrances']) >= 1, station['fi'])
            for entry in station['entrances']:
                if right:
                    require(len(entry['landings']) == 2 and entry['landing'] == entry['landings'][0],
                            'side transfers')
                a, h, b = entry['landings'][index] if right else entry['landing']
                require(h == deck[0, 1] and island.buffer(-2 if right else -3).contains(Point(a, b))
                        and 0 < entry['y'] < 25, entry['id'])
            half_width = TRAIN['doorWidth']/2
            for offset in M300_DOORS:
                at = stop['s']+offset
                for jamb in (at-half_width, at+half_width):
                    before, after = [np.array(rail.interpolate(jamb+k).coords[0]) for k in (-1, 1)]
                    dx, dz = (after-before)/2
                    toward = np.array([dz, -dx])*(-1 if right else 1)
                    centre = (before+after)/2
                    require(abs(np.interp(jamb, s, y)+TRAIN['floor']-deck[0, 1]) < .001
                            and .07 < island.distance(Point(centre+toward*TRAIN['width']/2)) < .09
                            and island.contains(Point(centre+toward*4)), stop['code'])
        days = {date.fromisoformat(data['week'])+timedelta(days=i) for i in range(7)}
        trips = direction['trips']
        require({(date.fromisoformat(t['date']), t['line']) for t in trips}
                == {(day, line) for day in days for line in ('M1', 'M2')}, 'service week')
        require(len(trips) == len({(t['date'], t['id']) for t in trips}), 'duplicate trip')
        previous = None
        intervals = [LEG_SECONDS.get((a['stopId'], b['stopId']), (60, 120))
                     for a, b in zip(stops, stops[1:])]
        for trip in trips:
            times = trip['departures']
            require(len(times) == len(stops) and times == trip['arrivals'] and times[0] > 0
                    and all(b-a in allowed for a, b, allowed in zip(times, times[1:], intervals)), trip['id'])
            midnight = date.fromisoformat(trip['date']).toordinal()*86400
            absolute = [midnight+t for t in times]
            if previous:
                require(all(b-a >= 120 for a, b in zip(previous, absolute)), trip['id'])
            previous = absolute
    if daylight:
        from shapely.ops import substring
        bores = [substring(rail, *d['bore']) for rail, d in zip(rails, data['directions'])]
        require(bores[0].distance(bores[1]) > 10, 'opposing bores')
        for i, deck in enumerate(stations['1000107']['platforms']):
            require(Polygon(np.array(deck)[:, [0, 2]]).distance(rails[1-i]) > 5, 'opposite deck')
    require(rails[0].distance(rails[1]) > (3.45 if daylight else 10), 'opposing trains')


def selection(extended):
    spec = json.loads((ROOT/'compiler/sources/metro/central.json').read_text())
    if extended:
        spec['tracks'][0]['ways'].insert(0, 384381070)
        spec['tracks'][1]['ways'].append(373890219)
        # Ruoholahti has closed platform outlines inset from the mapped tracks.
        spec['stations'][0].update(level=-22, length=124, edgeTolerance=5.5,
                                   access=[(2399857026, 35744435), (4734044267, 35744435)])
        spec['stations'][-1].update(level=-21, length=135,
                                    access=[(189412266, 18377770), (189415882, 18377407)])
    return spec


def compile_metro(*, extended=False, east=False, daylight=False, kulosaari=False, west=None):
    kulosaari = kulosaari or west is not None
    daylight = daylight or kulosaari
    east = east or daylight
    extended = extended or east
    spec = selection(extended)
    if west is not None:
        count = WEST.index(west)+1
        spec['stations'][:0] = json.loads((ROOT/'compiler/sources/metro/west.json').read_text())[-count:]
        if count >= 3:
            spec['tracks'][0]['ways'][:0] = [207528203, 207528202, 207528204]
            spec['tracks'][1]['ways'] += [390049723, 390056616, 390056617]
        if count >= 4:
            spec['tracks'][0]['ways'].insert(0, 207518504)
            spec['tracks'][1]['ways'].append(390061009)
    if east:
        spec['stations'].append(json.loads((ROOT/'compiler/sources/metro/east.json').read_text()))
    if daylight:
        from . import metro_daylight
        extra = json.loads((ROOT/'compiler/sources/metro/daylight.json').read_text())
        spec['stations'].append(extra['station'])
        for i, track in enumerate(spec['tracks']):
            outside = track['surface'] = extra['ways'][i]
            track['ways'] = outside+track['ways'] if i else track['ways']+outside
    if kulosaari:
        from . import metro_kulosaari
        island = json.loads((ROOT/'compiler/sources/metro/kulosaari.json').read_text())
        spec['stations'].append(island['station'])
        for i, track in enumerate(spec['tracks']):
            added = island['ways'][i]
            track['ways'] = added+track['ways'] if i else track['ways']+added
            tunnel = added[-2 if i else 1]
            track['surface'] = track['surface']+[w for w in added if w != tunnel]
    section = slice(None) if extended else slice(1, -1)
    pbf = CACHE/'osm/Helsinki.osm.pbf'
    gtfs = CACHE/'hsl/hsl.zip'
    for path, key in ((pbf, 'pbf'), (gtfs, 'gtfs')):
        with path.open('rb') as file:
            require(hashlib.file_digest(file, 'sha256').hexdigest() == spec[key], path)
    tags, xy, ways = read_osm(pbf, spec)
    with ZipFile(gtfs) as feed:
        calls, trips = timetable(feed, spec, tags, section)
    if kulosaari:
        spec['stations'].pop()
        island_calls = [calls[0].pop(), calls[1].pop(0)]
        for i, track in enumerate(spec['tracks']):
            added = island['ways'][i]
            bridge = added[1 if i else -2]
            require(all(tags[w]['maxspeed'] == '80' for w in added)
                    and tags[bridge]['bridge'] == 'yes', 'Kulosaari track')
            track['ways'] = [w for w in track['ways'] if w not in added]
            track['surface'] = extra['ways'][i]
    if daylight:
        terminal = spec['stations'].pop()
        outer_calls = [calls[0].pop(), calls[1].pop(0)]
        require(all(tags[w]['maxspeed'] == '80' for t in spec['tracks'] for w in t['surface']),
                'daylight speed')
    directions, edges = zip(*(direction_path(i, spec, ways, tags, calls[i], trips[i], section) for i in range(2)))
    stations = islands(spec['stations'][section], edges, tags, xy, ways)
    if daylight:
        for i, direction in enumerate(directions):
            metro_daylight.connect(direction, spec['tracks'][i], ways, outer_calls[i], ROOT/'web/city/paths.rc')
        stations.append(metro_daylight.station(terminal, tags, xy, ways, surface, EDGE, round(12.2+TRAIN['floor'], 2)))
    if kulosaari:
        for i, direction in enumerate(directions):
            metro_kulosaari.connect(direction, island, ways, island_calls[i], ROOT/'web/city/paths.rc', TRAIN['floor'])
        stations.append(metro_kulosaari.island(island['station'], ways, tags, xy, surface, EDGE))
    data = dict(version=1, week=spec['week'], train=TRAIN, stations=stations, directions=directions)
    validate(data)
    return gzip.compress(json.dumps(data, ensure_ascii=False, separators=(',', ':'), allow_nan=False).encode(),
                         compresslevel=9, mtime=0)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--extended', action='store_true', help='include Ruoholahti and Hakaniemi')
    parser.add_argument('--east', action='store_true', help='include Ruoholahti through Sörnäinen')
    parser.add_argument('--daylight', action='store_true', help='include Ruoholahti through Kalasatama')
    parser.add_argument('--kulosaari', action='store_true', help='include Ruoholahti through Kulosaari')
    parser.add_argument('--west', choices=WEST, help='western starting station through Kulosaari')
    args = parser.parse_args()
    output = (ROOT/f'.local/metro-{args.west}/metro.rc' if args.west else
              KULOSAARI_OUTPUT if args.kulosaari else DAYLIGHT_OUTPUT if args.daylight else EAST_OUTPUT if args.east
              else EXTENDED_OUTPUT if args.extended else OUTPUT)
    payload = compile_metro(extended=args.extended, east=args.east, daylight=args.daylight, kulosaari=args.kulosaari,
                            west=args.west)
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_bytes(payload)
    print(output, len(payload), hashlib.sha256(payload).hexdigest())
