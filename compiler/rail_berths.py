"""Platforms for the trains at Helsinki Central.

A train stands at Helsinki for ten minutes or more, and by then the next one has come. So each line
gets several tracks. OpenStreetMap's train relations only name one, so the way from the others is the
shortest one through the switches.
"""
import heapq
from collections import defaultdict
from itertools import combinations

import numpy as np
import osmium
from scipy.spatial import cKDTree
import shapely as sh

from .ring_rail import PROJECT, xz

# Where the switches are, from the buffers to the far side of Pasila.
YARD = (-1500, -4200, 1500, 0)


class Yard:
    """The tracks near Helsinki as a graph that a train can only leave forwards."""

    def __init__(self, pbf):
        nodes, links = {}, defaultdict(list)

        class Tracks(osmium.SimpleHandler):
            def way(self, way):
                if way.tags.get('railway') != 'rail' or not all(n.location.valid() for n in way.nodes):
                    return
                at = xz([PROJECT.transform(n.lon, n.lat) for n in way.nodes])
                if not sh.box(*YARD).intersects(sh.LineString(at)):
                    return
                for ref, point in zip((n.ref for n in way.nodes), at):
                    nodes[ref] = point
                for a, b in zip(way.nodes, list(way.nodes)[1:]):
                    links[a.ref].append(b.ref)
                    links[b.ref].append(a.ref)

        Tracks().apply_file(pbf, locations=True)
        self.nodes, self.links = nodes, links

    def lead(self, buffer, axis):
        """The shortest way from a buffer to the line. Return its points and where it meets the line."""
        # The rails go on a little behind the stop. The way out is north.
        first = min(self.links[buffer], key=lambda ref: self.nodes[ref][1])
        # A train can't turn at a switch, so remember where it came from.
        queue, back = [(0, buffer, first, None)], {}
        found = None
        while queue:
            gone, a, b, before = heapq.heappop(queue)
            if (a, b) in back:
                continue
            back[a, b] = before
            step = self.nodes[b]-self.nodes[a]
            length = np.linalg.norm(step)
            s = axis.project(sh.Point(self.nodes[b]))
            on = np.array([axis.interpolate(s+d).coords[0] for d in (-1, 1)])
            along = (on[1]-on[0]) @ step/length/np.linalg.norm(on[1]-on[0])
            if axis.distance(sh.Point(self.nodes[b])) < .05 and along > .9995 and s > 60:
                found = a, b, s
                break
            for c in self.links[b]:
                turn = self.nodes[c]-self.nodes[b]
                if c != a and turn @ step > .97*length*np.linalg.norm(turn):
                    heapq.heappush(queue, (gone+length, b, c, (a, b)))
        if not found:
            raise ValueError(f'No way from n{buffer} to the line')
        a, b, s = found
        points, link = [self.nodes[b]], (a, b)
        while link:
            points.append(self.nodes[link[0]])
            link = back[link]
        return np.array(points[::-1]), s


def lead(line, yard, track, pad, mark, inbound):
    """The part of a route between its line and one track at Helsinki.

    at is the point of the route where the part joins it. The points there and beyond stay the same.
    """
    turn = -1 if inbound else 1
    old, speed = np.asarray(line['points'])[::turn], np.asarray(line['speed'])[::turn]
    axis = sh.LineString(old[:, ::2])
    path, s = yard.lead(int(track['buffer'][1:]), axis)
    step = line['length']/(len(old)-1)
    at = int(np.ceil(s/step))+1
    path = np.vstack((path, [axis.interpolate(d).coords[0] for d in (s+1e-3, at*step)]))
    along = np.r_[0, np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))]
    # A route has equal steps, so stretch these by up to a metre in all.
    count = round(along[-1]/step)
    samples = np.linspace(0, along[-1], count+1)[:-1]
    flat = np.column_stack([np.interp(samples, along, path[:, i]) for i in (0, 1)])
    # The yard is level, so the height and the limit only depend on how far out a train is.
    source = np.clip(np.arange(count)+at-count, 0, None)
    points = np.column_stack((flat[:, 0], old[source, 1], flat[:, 1])).round(3)
    here, there = (np.array([np.interp(mark+d, along, path[:, i]) for i in (0, 1)]) for d in (0, 1))
    dx, dz = (there-here)*turn
    side = pad['side']*turn
    stop = dict(side=side, platform=pad['ref'], x=round(here[0]-3*side*dz, 3), z=round(here[1]+3*side*dx, 3))
    last = len(old)-1
    return dict(at=last-at if inbound else at, points=points[::turn].tolist(),
                speed=speed[source][::turn].tolist()), stop


def joined(line, start=None, end=None, mark=42):
    """Give a route other tracks at its ends. Each is the answer of lead. Also return what a client needs to do it."""
    count = len(line['points'])-1
    step = line['length']/count
    first = start[0]['at'] if start else 0
    last = end[0]['at'] if end else count
    head, tail = (part[0] if part else dict(points=[], speed=[]) for part in (start, end))
    shift = (len(head['points'])-first)*step
    whole = {key: [*head[key], *line[key][first:last+1], *tail[key]] for key in ('points', 'speed')}
    length = (len(whole['points'])-1)*step
    stops = [dict(stop, s=round(stop['s']+shift, 3)) for stop in line['stops']]
    if start:
        stops[0].update(start[1], s=mark)
    if end:
        stops[-1].update(end[1], s=round(length-mark, 3))
    rest = dict(length=length, first=stops[0]['s'], last=stops[-1]['s'], stops=stops)
    ends = {name: part[0] for name, part in (('start', start), ('end', end)) if part}
    return dict(line, **whole, **rest), dict(rest, **ends)


# Which train leaves as which, the tracks they get at Helsinki, and the longest stay in minutes. From the tracks
# and stays of every train on 15 and 19 December 2026. Tracks 8 to 13 stay free for the long-distance trains.
TURNS = [
    (('K-1',), ('I-0',), (3, 4), 16),
    (('I-0',), ('P-0',), (18, 19), 16),
    (('P-0',), ('K-0',), (1, 2), 16),
    (('A-1',), ('A-0',), (16, 17), 16),
    (('E-1', 'U-1', 'L-1', 'Y-1', 'h-1'), ('E-0', 'U-0', 'L-0', 'Y-0', 'h-0'), (14, 15), 16),
    (('R-1', 'Z-1', 'D-1'), ('R-0', 'Z-0', 'D-0'), (5, 6, 7), 32),
    (('T-1',), ('T-0',), (5, 6, 7), 32),
    # These turn at the other end, on the one track that their route has there.
    (('A-0',), ('A-1',), ('Leppävaara',), 16),
    (('E-0',), ('E-1',), ('Kauklahti',), 32),
]
# A train that ends the day here stands for a while. One that starts here has come early.
LAST, FIRST = 180, 300
# Time for the switches before a train comes and after it leaves.
CLEAR = 90
# Half of the longest train.
HALF = 54
# A train that would wait longer goes to the depot, and another one comes for the departure.
SHORTEST = 5*60
# A train that only changes its run stands for as long as at any station.
DWELL = 20


def pairs(arrivals, departures, longest):
    """Each arrival leaves again as the first departure it can make. Both are sorted."""
    out, i = {}, 0
    for run in arrivals:
        while i < len(departures) and (departures[i]['date'], departures[i]['at']) < (run['date'], run['at']+SHORTEST):
            i += 1
        if i < len(departures) and departures[i]['at'] <= run['at']+longest*60 and departures[i]['date'] == run['date']:
            out[run['uid']] = departures[i]
            i += 1
    return out


def plan(runs, calls=()):
    """Give every run its tracks at Helsinki, and the run its train makes next.

    runs maps a route key to its timetable rows. The answer maps date/key/trip to a dict with start and end,
    which are tracks, and next, the run the train goes on with. A train without a run before this one stands for
    ready seconds first. One without a run after it stands for stay seconds. calls are the trains that only stop on
    a track where others turn: (date, track, arrival, departure).
    """
    def events(keys, inbound):
        return sorted((dict(uid=f"{r['date']}/{key}/{r['trip_id']}", date=r['date'],
                            at=r['arrivals'][-1] if inbound else r['departures'][0])
                       for key in keys for r in runs.get(key, ())), key=lambda e: (e['date'], e['at'], e['uid']))
    answer = defaultdict(dict)
    taken = defaultdict(list)
    for day, track, start, end in calls:
        taken[day, track].append((start, end))
    for comes, goes, tracks, longest in TURNS:
        arrivals, departures = events(comes, True), events(goes, False)
        linked = pairs(arrivals, departures, longest)
        visits = [(a['date'], a['at'], linked[a['uid']]['at'] if a['uid'] in linked else a['at']+LAST, a, linked.get(a['uid']))
                  for a in arrivals]
        later = {d['uid'] for d in linked.values()}
        visits += [(d['date'], d['at']-FIRST, d['at'], None, d) for d in departures if d['uid'] not in later]
        for day, start, end, a, d in sorted(visits, key=lambda v: v[:3]):
            # A train alone can come later or leave sooner when others need the track.
            for spare in (0,) if a and d else (0, 120, 240):
                begin, until = (start, end-min(spare, LAST-60)) if a else (start+spare, end)
                free = [t for t in tracks if all(until+CLEAR <= s or e+CLEAR <= begin for s, e in taken[day, t])]
                if free:
                    break
            start, end = begin, until
            if not free:
                raise ValueError(f"No free track for {(a or d)['uid']}")
            # A train that starts on the first track of a pair ends on the first of the next, so a line needs few routes.
            before = answer[a['uid']].get('start') if a else None
            wanted = next((ts.index(before) for _, _, ts, _ in TURNS if before in ts), len(tracks))
            if wanted < len(tracks) and tracks[wanted] in free:
                track = tracks[wanted]
            else:
                track = min(free, key=lambda t: max((e for _, e in taken[day, t]), default=-1))
            taken[day, track].append((start, end))
            if a:
                answer[a['uid']]['end'] = track
            if d:
                answer[d['uid']]['start'] = track
            if a and d:
                answer[a['uid']]['next'] = d['uid']
            elif a:
                answer[a['uid']]['stay'] = end-start
            else:
                answer[d['uid']]['ready'] = end-start
    return dict(answer)


def carry_on(answer, first, then, runs):
    """The same train makes both parts of these runs and doesn't turn in between."""
    for run in runs:
        before, after = (f"{run['date']}/{key}/{run['trip_id']}" for key in (first, then))
        answer.setdefault(before, {}).update(next=after, through=True)


def shared_calls(routes, runs):
    """When other trains stop where the trains of TURNS turn on the way: (date, station, arrival, departure)."""
    for _, (key, *_), (place, *_), _ in TURNS:
        if isinstance(place, int) or key not in routes:
            continue
        line = routes[key]
        points = np.asarray(line['points'])[:, ::2]
        at = sh.Point(points[round(line['stops'][0]['s']/line['length']*(len(points)-1))])
        for other, route in routes.items():
            i = next((i for i, stop in enumerate(route['stops'][:-1]) if i and stop['name'] == place), None)
            if i and sh.LineString(np.asarray(route['points'])[:, ::2]).distance(at) < 1:
                for run in runs[other]:
                    yield run['date'], place, run['arrivals'][i], run['departures'][i]


def direction(key):
    """0 away from Helsinki, 1 towards it: 'N32-0b' goes out."""
    return key.split('-')[1][0]


def same_way(a, b):
    """Whether two lines can run the same way on one track. Only the Ring Rail trains go both out and back."""
    return direction(a) == direction(b) or a[0] in 'IP' or b[0] in 'IP'


def _even(line):
    """Metres along a route and the points there. Some lines have points too far apart to measure from one to the next."""
    points = np.asarray(line['points'])
    along = np.linspace(0, line['length'], len(points))
    even = np.linspace(0, line['length'], round(line['length']/2)+1)
    return even, np.column_stack([np.interp(even, along, points[:, i]) for i in range(3)])


def opposed(routes, close=3.3, longest=500):
    """Where two trains would run towards each other on one track, or cross: (a, b, from, to, from, to) in metres.

    Long-distance trains change to the other side between stations. The timetable keeps them clear of each other
    there, but late trains have to wait. The ends of the lines are in `meets`.

    Two that go the same way are listed where one changes to the other side of the other within `longest` metres.
    Where they run on one track or join it, they follow each other instead."""
    lines = {}
    for key, line in routes.items():
        along, points = _even(line)
        lines[key] = along, points[:, ::2], points[:, 1], np.gradient(points[:, ::2], along, axis=0), cKDTree(points[:, ::2])
    for a, b in combinations(lines, 2):
        (s, at, high, way, _), (t, there, level, back, tree) = lines[a], lines[b]
        distance, index = tree.query(at, distance_upper_bound=close)
        hits = np.flatnonzero(np.isfinite(distance))
        other = index[hits]
        flat = abs(high[hits]-level[other]) < 3
        towards = (way[hits]*back[other]).sum(1) < -.5
        for facing, some, gap in ((True, hits[flat & towards], 100), (False, hits[flat & ~towards], 20)):
            for group in np.split(some, np.flatnonzero(np.diff(s[some]) > gap)+1):
                if not len(group):
                    continue
                if not facing:
                    ends = group[[0, -1]]
                    along, off = back[index[ends]], at[ends]-there[index[ends]]
                    side = along[:, 0]*off[:, 1]-along[:, 1]*off[:, 0]
                    if s[ends[1]]-s[ends[0]] > longest or min(abs(side)) < 1.5 or side[0]*side[1] > 0:
                        continue
                those = t[index[group]]
                yield [a, b, *(round(float(v), 1) for v in (s[group[0]], s[group[-1]], those.min(), those.max()))]


def apart(places, known):
    """The places that are not in the known ones, whichever train comes first there."""
    taken = defaultdict(list)
    for a, b, start, end, *_ in known:
        taken[a, b].append((start, end))
    for a, b, *_, start, end in known:
        taken[b, a].append((start, end))
    return [p for p in places if not any(p[2] <= end and p[3] >= start for start, end in taken[p[0], p[1]])]


def meets(routes, close=3.3, reach=3000):
    """Where a train that starts would touch one that comes in: (out, into, from, to, from, to) in metres.

    At Helsinki that is any train that ends there. Elsewhere it is any train the other way that calls there."""
    begin, arrive = [], []
    for key, line in routes.items():
        along, points = _even(line)
        points = points[:, ::2]
        first, second = line['stops'][:2]
        # The rest of a passing train is no start, and one that comes from outside the map does not stop here.
        if not first.get('edge') and not line.get('passing', False) or first['name'] == 'Helsinki':
            near = along < (reach if first['name'] == 'Helsinki' else min(reach, second['s']))
            begin.append((key, first['name'], along[near], points[near]))
        for stop in line['stops'][1:]:
            if not stop.get('edge'):
                near = (along > stop['s']-reach) & (along < stop['s']+HALF)
                arrive.append((key, stop['name'], along[near], points[near]))
    for out, place, s, a in begin:
        for into, name, t, b in arrive:
            if name != place or direction(into) == direction(out) and place != 'Helsinki':
                continue
            distance, index = cKDTree(b).query(a, distance_upper_bound=close)
            hits = np.flatnonzero(np.isfinite(distance))
            for group in np.split(hits, np.flatnonzero(np.diff(s[hits]) > 100)+1):
                if len(group):
                    other = t[index[group]]
                    yield [out, into, *(round(float(v), 1) for v in (s[group[0]], s[group[-1]], other.min(), other.max()))]


def variants(key, line, runs, answer, yard, tracks, pads, mark):
    """Split a line by the tracks its runs use at Helsinki.

    The most common pair keeps the key and the whole route. The others get a letter, and only the parts where
    they differ. Yield (key, whole route, what the client reads, runs).
    """
    groups = defaultdict(list)
    for run in runs:
        turn = answer.get(f"{run['date']}/{key}/{run['trip_id']}", {})
        groups[tuple(t if isinstance(t, int) else None for t in (turn.get('start'), turn.get('end')))].append(run)

    def route(base, pair):
        ends = []
        for stop, track, inbound in zip((base['stops'][0], base['stops'][-1]), pair, (False, True)):
            if track is not None and stop['name'] != 'Helsinki':
                raise ValueError(f"{key} ends at {stop['name']}, not at Helsinki")
            same = track is None or stop['platform'] == str(track)
            ends.append(None if same else lead(base, yard, tracks[track], pads[track], mark, inbound))
        return joined(base, *ends, mark=mark)

    ordered = sorted(groups.items(), key=lambda g: (-len(g[1]), str(g[0])))
    for letter, (pair, rows) in zip(('', *'bcdefghijklm'), ordered, strict=False):
        whole, parts = route(line, pair)
        if not letter:
            line = parts = whole
        yield key+letter, whole, dict(parts, of=key) if letter else whole, rows
