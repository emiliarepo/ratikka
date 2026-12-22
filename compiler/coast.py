"""Add the trains of the coast line, and those north of Tikkurila, to a city that has the railway.

    python -m compiler.coast CITY OUTPUT HSL_ZIP PBF [--long-distance TRAINS]

OUTPUT gets new paths, network, timetable and service files. The bake does not
run this yet: the trains need a place among the I and P trains first.
"""
import argparse
from datetime import date
import gzip
import json
from pathlib import Path
from zipfile import ZipFile

import numpy as np
from scipy.spatial import cKDTree
import shapely as sh

from compiler.sources.hsl.convert import rows
from . import long_distance, rata, rail_berths, ring_rail
from .geo import pack
from .sharing import compile_spans

RELATIONS = {357190: 'A-0', 7440363: 'A-1', 357220: 'E-0', 7442188: 'E-1'}
# These go on past the map. Players see them but can't board.
PASSING = {358138: 'K-0', 7435652: 'K-1', 358111: 'R-0', 7439054: 'R-1', 358115: 'Z-0', 7435585: 'Z-1',
           358140: 'T-0', 7439174: 'T-1', 358112: 'D-0', 7433392: 'D-1'}
# Players can ride these as far as the last station on the map. There the train goes on as one of its own.
# H-0 is a tram to the depot, so the H train is h.
ONWARD = {357221: 'U-0', 7442495: 'U-1', 358114: 'L-0', 7442588: 'L-1',
          357219: 'Y-0', 7442715: 'Y-1', 17394212: 'h-0', 17395418: 'h-1'}
# The relations stop at the first metres of the Leppävaara platform.
PLATFORM = 512385249
REPAIRS = {'A-0': lambda ids: ids if PLATFORM in ids else [*ids, PLATFORM],
           'A-1': lambda ids: ids if PLATFORM in ids else [PLATFORM, *ids]}
ROUTES = {'3002A': 'A', '3002E': 'E', '3002U': 'U', '3002L': 'L', '3002Y': 'Y', '3001H': 'h', '3001K': 'K', '3001R': 'R', '3001Z': 'Z', '3001T': 'T', '3001D': 'D'}
# Helsinki to Pasila lies east of this. The coast line comes back south beyond Espoo.
WEST = -2000
# Room behind the last stop for the rest of the train.
TAIL = 42
HALF = 38
# From the buffers to the middle of the train, and half a train. R, Z and D get the longer Sm7.
MARKS = dict.fromkeys('RZD', 58)
HALVES = dict.fromkeys('RZD', 54)
LONG_MARK = 58
# An Sm5 goes no faster, also where the track allows more.
FASTEST = 160
# Trimmed branches stop this close to the line they join.
REACH = 1.3


def heights(points, lines):
    """Rail heights along a walk, from the tracks it runs on. NaN past the end of the last track."""
    x, z = points.T
    y = rata.height(x, z)
    # The station hall and the Pasila deck have no lines of their own.
    beyond = (z < rata.LIMIT) | (x < WEST)
    rails = []
    walk = sh.LineString(points)
    for line in lines:
        p = np.asarray(line['points'], float)
        if sh.LineString(p[:, ::2]).distance(walk) > REACH:
            continue
        for a, b in zip(p, p[1:]):
            n = max(1, int(np.ceil(np.hypot(*(b-a)[::2])/.05)))
            rails.append(a+(b-a)*np.arange(n+1)[:, None]/n)
    rails = np.vstack(rails)
    distance, index = cKDTree(rails[:, ::2]).query(points, k=64)
    y[beyond & (distance[:, 0] >= REACH)] = np.nan
    known = np.flatnonzero(np.isfinite(y))
    if not len(known) or np.isnan(y[known[0]:known[-1]]).any():
        raise ValueError(f'No track under the walk at {points[np.isnan(y)][0]}')
    # Another railway can cross above or below. Stay near the level of the last step.
    level = rails[index[known[0]][0], 1] if beyond[known[0]] else y[known[0]]
    for i in known:
        if beyond[i]:
            choice = rails[index[i][distance[i] < REACH], 1]
            choice = choice[abs(choice-level) < 1]
            if not len(choice):
                raise ValueError(f'No track under the walk at {points[i]}')
            y[i] = choice[0]
        level = y[i]
    return y


def route(key, track, paths, swedish, far=False):
    """Lay a line on its track. far is for long-distance trains."""
    axis = sh.LineString(track['points'])
    inbound = key.endswith('-1')
    stops = track['stops']
    segment = track['segments'][-1 if inbound else 0]
    road, = [t for t in paths['yard']['tracks'] if f"w{segment['way']}" in t['ids']]
    pad = paths['yard']['pads'][road['track']-1]
    berth = LONG_MARK if far else MARKS.get(key[0], pad['bufferZ']-pad['z'])
    half = long_distance.HEAD if far else HALVES.get(key[0], HALF)
    # How much of a train is on the far side of its place on the route when it leaves the map.
    beyond = long_distance.LONGEST-half if far else half
    passing = far or key in PASSING.values() or key in ONWARD.values()
    start = max(0, stops[0]['s']-TAIL) if inbound and not passing else 0
    end = axis.length if inbound or passing else min(axis.length, stops[-1]['s']+TAIL)
    length = end-start
    # Nobody rides the long-distance trains, so fewer points are enough for them.
    samples = np.linspace(start, end, int(np.ceil(length/(4 if far else 2)))+1)
    points = sh.get_coordinates(sh.line_interpolate_point(axis, samples))
    level = heights(points, paths['rata']['lines'])
    # The map can end before the line does.
    on = np.flatnonzero(np.isfinite(level))
    start, end = samples[on[[0, -1]]]
    length = end-start
    points, level, samples = points[on], level[on], samples[on]
    stops = [s for s in stops if start+half <= s['s'] <= end-half or s['name'] == 'Helsinki']
    if passing:
        # The whole train stays on the last metres of track when it leaves the map.
        edge = start+beyond if inbound else end-beyond
        # The signs in the train name the next station, also when it is outside the map.
        after = next((s['name'] for s in track['stops'] if s['s'] > end), track['after'])
        mark = dict(id='', code='', platform='', offset=0, edge=True, s=edge, name=track['ends'][0] if inbound else after)
        stops = [s for s in stops if abs(s['s']-edge) > beyond]
        stops = [mark, *stops] if inbound else [*stops, mark]
    if len(stops) < 2:
        raise ValueError(f'{key} has no track to run on')
    along = np.r_[0, np.cumsum(np.linalg.norm(np.diff(track['points'], axis=0), axis=1))]
    starts = along[[s['start'] for s in track['segments']]]
    posted = [s['speed'] for s in track['segments']]
    speed = []
    for i in np.searchsorted(starts, samples, side='right')-1:
        around = [next((v for v in part if v), None) for part in (posted[i::-1], posted[i:])]
        speed.append(min(long_distance.FASTEST if far else FASTEST, posted[i] or min(v for v in around if v)))
    islands = [sh.Polygon(np.array(i['points'])[:, ::2]) for i in paths['rata']['islands']]
    calls = []
    for call in stops:
        terminal = call['name'] == 'Helsinki'
        at = (length-berth if inbound else berth) if terminal else call['s']-start
        here, there = (np.array(axis.interpolate(start+at+d).coords[0]) for d in (0, 1))
        dx, dz = there-here
        if call.get('edge') or call.get('closed'):
            side = 1
        elif terminal:
            side = -pad['side'] if inbound else pad['side']
        else:
            reach = {s: min(g.distance(sh.Point(here+2.6*s*np.array([-dz, dx]))) for g in islands) for s in (-1, 1)}
            side = min(reach, key=reach.get)
            if reach[side] > .3:
                raise ValueError(f"No platform beside {call['name']} on {key}")
        calls.append(dict(call, s=round(at, 3), side=side, offset=3, x=round(here[0]-3*side*dz, 3),
                          z=round(here[1]+3*side*dx, 3), name_sv=call.get('name_sv') or swedish.get(call['name'], call['name']),
                          platform=pad['ref'] if terminal else call['platform']))
    destination = track['ends'][1] if passing else calls[-1]['name']
    return dict(line='IC' if far else key[0].upper(), vehicle='sm5', length=length, first=calls[0]['s'], last=calls[-1]['s'],
                destination=destination, destinationSV=swedish.get(destination, destination), stops=calls,
                **(dict(passing=True) if passing else {}), **(dict(far=True) if far else {}),
                points=np.column_stack((points[:, 0], level, points[:, 1])).round(3).tolist(), speed=speed)


def onward(line, inbound):
    """Split a line at its last station on the map: the part that players can ride, and the rest."""
    stops, count = line['stops'], len(line['points'])-1
    step = line['length']/count
    here = 1 if inbound else len(stops)-2
    # The whole train stands on both parts at the station.
    before = max(0, int(np.floor((stops[here]['s']-TAIL)/step)))
    after = min(count, int(np.ceil((stops[here]['s']+TAIL)/step)))

    def part(first, last, calls):
        calls = [dict(s, s=round(s['s']-first*step, 3)) for s in calls]
        return dict(line, length=(last-first)*step, stops=calls, first=calls[0]['s'], last=calls[-1]['s'],
                    points=line['points'][first:last+1], speed=line['speed'][first:last+1])
    out, back = part(0, after, stops[:here+1]), part(before, count, stops[here:])
    ridden, rest = (back, out) if inbound else (out, back)
    del ridden['passing']
    return ridden, rest


def times(line, track, run):
    """Give a run its times at the stops inside the map, and at the edge of it."""
    at = {s['id']: i for i, s in enumerate(track['stops'])}
    arrivals, departures = [], []
    for call in line['stops']:
        i = at.get(call['id'])
        arrivals.append(None if i is None else run['arrivals'][i])
        departures.append(None if i is None else run['departures'][i])
    speed = np.median(line['speed'])/3.6
    for end, near, way in ((0, 1, -1), (-1, -2, 1)):
        if line['stops'][end].get('edge'):
            # Half a minute for speeding up or braking at the nearest station.
            spent = round(abs(line['stops'][end]['s']-line['stops'][near]['s'])/speed+30)
            arrivals[end] = departures[end] = (departures if way > 0 else arrivals)[near]+way*spent
    return dict(arrivals=arrivals, departures=departures)


class Rails:
    """A finished route as the shared track compiler reads it."""

    def __init__(self, key, line):
        points = np.asarray(line['points'])
        self.key, self.stops = key, line['stops']
        self.station = np.linspace(0, line['length'], len(points))
        self.xy, self.h = points[:, ::2], points[:, 1]


def berths(paths, timetable, service, pbf):
    """Give the trains their tracks at Helsinki, and each one the run it makes next."""
    trains = {key: line for key, line in paths['routes'].items() if line.get('vehicle') == 'sm5'}
    far, runs = ({key: timetable['routes'][key] for key in trains if bool(trains[key].get('far')) == kind} for kind in (True, False))
    answer = rail_berths.plan(runs, rail_berths.shared_calls(trains, runs)) | long_distance.plan(far)
    for key in ONWARD.values():
        rail_berths.carry_on(answer, *((key, key+'x') if key.endswith('-0') else (key+'x', key)), timetable['routes'][key])
    yard = rail_berths.Yard(pbf)
    tracks, pads = ({t['track']: t for t in paths['yard'][name]} for name in ('tracks', 'pads'))
    whole, names, rows = {}, {}, {}
    for key, line in trains.items():
        for name, route, parts, runs in rail_berths.variants(
                key, line, timetable['routes'][key], answer, yard, tracks, pads, LONG_MARK if key in far else MARKS.get(key[0], TAIL)):
            paths['routes'][name], rows[name] = parts, []
            whole[name] = route
            for run in runs:
                uid = f"{run['date']}/{key}/{run['trip_id']}"
                names[uid] = f"{run['date']}/{name}/{run['trip_id']}"
                rows[name].append((run, answer.get(uid, {})))
    for name, runs in rows.items():
        timetable['routes'][name] = service['routes'][name] = [
            dict(run, **{k: turn[k] for k in ('ready', 'stay', 'through') if k in turn},
                 **(dict(next=names[turn['next']]) if 'next' in turn else {})) for run, turn in runs]
    paths['sharing']['meets'] = list(rail_berths.meets(whole))
    # The client works out the shared track of the other routes from these.
    # Only the Ring Rail trains go both out and back. Trains keep so far apart that 5 cm is exact enough.
    paths['sharing']['spans'] += compile_spans(
        [Rails(key, whole[key]) for key in trains], lambda a, b: a[2] == b[2] or a[0] in 'IP' or b[0] in 'IP', .05)[1]


def build(city, output, hsl, pbf, others=None):
    def read(name):
        with gzip.open(city/name) as stream:
            return json.load(stream)
    paths, network, timetable, service = map(read, ['paths.rc', 'network.rc', 'timetable.rc', 'service.rc'])
    beyond = {*PASSING.values(), *ONWARD.values()}
    tracks = ring_rail.railway(pbf, RELATIONS | PASSING | ONWARD, REPAIRS, beyond)
    with ZipFile(hsl) as feed:
        ring_rail.timetable(feed, date.fromisoformat(timetable['week']), tracks, ROUTES, beyond)
        swedish = {r['field_value']: r['translation'] for r in rows(feed, 'translations')
                   if (r['table_name'], r['field_name'], r['language']) == ('stops', 'stop_name', 'sv')}
    for key, track in tracks.items():
        line = route(key, track, paths, swedish)
        parts = {key: line}
        if key in ONWARD.values():
            parts = dict(zip((key, key+'x'), onward(line, key.endswith('-1')), strict=True))
            line = parts[key]
        for name, part in parts.items():
            if name in paths['routes'] or name in network['routes']:
                raise ValueError(f'{name} is taken by another line')
            paths['routes'][name] = part
            timetable['routes'][name] = service['routes'][name] = [
                dict(run, **times(part, track, run)) for run in track['runs']]
        if key in ONWARD.values():
            # The feed often gives one minute for both. The doors need a little time.
            before, after = parts if key.endswith('-0') else reversed(parts)
            for run, then in zip(timetable['routes'][before], timetable['routes'][after], strict=True):
                run['arrivals'][-1] = min(run['arrivals'][-1], then['departures'][0]-rail_berths.DWELL)
        # Only lines with a network entry show up in the line list and the map.
        if key in PASSING.values():
            continue
        shape = sh.LineString(np.array(line['points'])[:, ::2]).simplify(.5)
        network['routes'][key] = dict(line=line['line'], shape=list(shape.coords), headsign=line['destination'],
            headsign_sv=line['destinationSV'],
            stops=[[s['code'], s['name'], s['x'], s['z'], s['name_sv']] for s in line['stops']])
    if others:
        far = long_distance.patterns(long_distance.load(others, timetable['week']))
        lines = long_distance.tracks(long_distance.Tracks(pbf), far, tracks, {t['track']: t for t in paths['yard']['tracks']})
        for key, track in lines.items():
            if key in paths['routes'] or key in network['routes']:
                raise ValueError(f'{key} is taken by another line')
            line = paths['routes'][key] = route(key, track, paths, swedish, True)
            weekly = long_distance.runs(far[key])
            timetable['routes'][key] = service['routes'][key] = [dict(run, **times(line, track, run)) for run in weekly]
        for ways, commuters in (('NM', 'RZDT'), ('W', 'EULYh')):
            long_distance.come_early(timetable['routes'], [key for key in lines if key[0] in ways and key.endswith('-1')],
                                     [f'{name}-1' for name in commuters])
        long_distance.cross_over(timetable['routes'], [key for key in lines if key[0] == 'M' and key.endswith('-0')],
                                 [*(key for key in lines if key[0] == 'N' and key.endswith('-1')), 'R-1', 'Z-1', 'D-1', 'T-1'])
    berths(paths, timetable, service, pbf)
    output.mkdir(parents=True, exist_ok=True)
    for name, data in (('paths', paths), ('network', network), ('timetable', timetable), ('service', service)):
        pack(output/f'{name}.rc', data)
    return paths


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    for name in ('city', 'output', 'hsl', 'pbf'):
        parser.add_argument(name, type=Path)
    parser.add_argument('--long-distance', type=Path, help='made by compiler/sources/rails/long_distance.py')
    args = parser.parse_args()
    if args.city.resolve() == args.output.resolve():
        parser.error('Choose another output')
    build(args.city, args.output, args.hsl, args.pbf, args.long_distance)
