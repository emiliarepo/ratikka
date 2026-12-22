"""Long-distance trains between Helsinki and the edges of the map.

Their timetable comes from compiler/sources/rails/long_distance.py. No commuter train takes all of their tracks, so
the way between the platforms is the shortest one through the switches.
"""
from collections import defaultdict
import heapq
import json

import numpy as np
import osmium
import shapely as sh

from .rail_berths import SHORTEST
from .ring_rail import PROJECT, xz

# The middle of each platform track that these trains use, as a way in OpenStreetMap.
PLATFORMS = {
    'Pasila': {3: 1342132553, 4: 1342132554, 5: 1342132555, 6: 790964439, 8: 790964425, 9: 790964424},
    'Tikkurila': {1: 401430328, 2: 1443907345, 3: 30743891},
    'Leppävaara': {1: 388136651, 2: 388136653}}
# Night trains take car wagons on or off north of Pasila. They stand on this track for about half an hour.
LOADING = 216891997
LOADER = 'Pasila autojuna-asema', 'Böle biltågstation'
# Seconds between there and the platforms at Pasila and Tikkurila.
TO_PASILA, TO_TIKKURILA = 240, 750
# Commuter lines that take the same way out of the map: where to find the last track and the platforms.
LIKE = {('N', False): 'R-0', ('N', True): 'R-1', ('M', False): 'R-0', ('M', True): 'R-1', ('W', False): 'Y-0', ('W', True): 'Y-1'}
TOWNS = {
    'HNK': ('Hanko', 'Hangö'), 'IMR': ('Imatra', 'Imatra'), 'JNS': ('Joensuu', 'Joensuu'),
    'JY': ('Jyväskylä', 'Jyväskylä'), 'KAJ': ('Kajaani', 'Kajana'), 'KJÄ': ('Kemijärvi', 'Kemijärvi'),
    'KLI': ('Kolari', 'Kolari'), 'KUO': ('Kuopio', 'Kuopio'), 'KV': ('Kouvola', 'Kouvola'),
    'LR': ('Lappeenranta', 'Villmanstrand'), 'OL': ('Oulu', 'Uleåborg'), 'PM': ('Pieksämäki', 'Pieksämäki'),
    'PRI': ('Pori', 'Björneborg'), 'ROI': ('Rovaniemi', 'Rovaniemi'), 'TKU': ('Turku', 'Åbo'),
    'TPE': ('Tampere', 'Tammerfors'), 'TUS': ('Turku satama', 'Åbo hamn'), 'VS': ('Vaasa', 'Vasa')}
# Tracks at Helsinki that the commuter trains leave free.
TRACKS = (8, 9, 10, 11, 12, 13)
# A longer train would stand on the switches behind this track.
ROOM = {13: 310}
# A train's place on its route is this far from the end that stands at the buffers, whatever its length.
# So every train stops at the same point, and stays where it is when it turns round.
HEAD = 54
# The whole longest train stays on the track at the edge of the map.
LONGEST = 360
# Half of a common train. It stops with its middle at the middle of the platform.
MIDDLE = 89
FASTEST = 200
# The longest time between two runs at the platform, and how long a train stands that goes to the depot or
# comes from there. All in seconds. The last value is the least that it can be when the tracks are full.
LONGEST_TURN = 110*60
AFTER, BEFORE = (900, 600, 300), (1800, 1200, 900, 600, 300)
# Seconds that a train can be early at Helsinki, and those it needs behind the one before.
EARLY = (60, 90, 120, 150)
BEHIND = 150
# Seconds after a night train leaves Pasila when another one that comes to Pasila would meet it in the switches.
CROSSING = 60, 270
# These trains wait for others more often than commuter trains, so leave more time between two on a track.
CLEAR = 270


class Tracks:
    """All railway tracks as a graph that a train can only go through forwards."""

    def __init__(self, pbf):
        self.at, self.links, self.ways = {}, defaultdict(dict), {}

        class Rails(osmium.SimpleHandler):
            def way(_, way):
                tags = way.tags
                if tags.get('railway') != 'rail' or not all(n.location.valid() for n in way.nodes):
                    return
                refs = [n.ref for n in way.nodes]
                self.at.update(zip(refs, xz([PROJECT.transform(n.lon, n.lat) for n in way.nodes])))
                speed = tags.get('maxspeed')
                usual = tags.get('railway:preferred_direction')
                # Stay on the fast tracks. The commuter trains have the others.
                slow = 1.5 if 'service' in tags or 'kaupunkirata' in tags.get('name', '') else 1
                self.ways[way.id] = refs, int(speed) if speed and speed.isdigit() else None
                for a, b in zip(refs, refs[1:]):
                    # A way against the usual direction is only for when there is no other.
                    self.links[a][b] = way.id, slow*(1 if usual != 'backward' else 3)
                    self.links[b][a] = way.id, slow*(1 if usual != 'forward' else 3)

        Rails().apply_file(pbf, locations=True)

    def walk(self, start, through, goal, inbound=False):
        """The nodes from one node to another over the given ways, and the way before each but the first.

        Search from Helsinki also when the train comes in. Only the usual directions differ.
        """
        queue, back = [(0, i, (start, b), 0, None) for i, b in enumerate(self.links[start])], {}
        count = len(queue)
        heapq.heapify(queue)
        while queue:
            gone, _, step, done, before = heapq.heappop(queue)
            if (step, done) in back:
                continue
            back[step, done] = before
            a, b = step
            state = step, done
            if done < len(through) and self.links[a][b][0] == through[done]:
                done += 1
            if b == goal and done == len(through):
                walk = [b]
                while state:
                    walk.append(state[0][0])
                    state = back[state]
                walk = walk[::-1 if not inbound else 1]
                return walk, [self.links[a][b][0] for a, b in zip(walk, walk[1:])]
            ahead = self.at[b]-self.at[a]
            for c in self.links[b]:
                turn = self.at[c]-self.at[b]
                if c != a and turn @ ahead > .97*np.linalg.norm(ahead)*np.linalg.norm(turn):
                    cost = self.links[c][b][1] if inbound else self.links[b][c][1]
                    count += 1
                    heapq.heappush(queue, (gone+cost*np.linalg.norm(turn), count, (b, c), done, state))
        raise ValueError(f'No way from n{start} to n{goal} over {through}')

    def track(self, *args, **options):
        nodes, ways = self.walk(*args, **options)
        starts = [i for i, way in enumerate(ways) if not i or way != ways[i-1]]
        return dict(points=np.array([self.at[n] for n in nodes]).round(3).tolist(),
                    segments=[dict(way=ways[i], start=i, speed=self.ways[ways[i]][1]) for i in starts])


def coupled(trains):
    """Two trains that leave or arrive as one, and part further away, are one train here."""
    out = {}
    for train in trains:
        home = train['calls']['HKI']
        first = out.setdefault((train['date'], train['inbound'], home['track'], home.get('arrival', home.get('departure'))), train)
        if first is not train:
            first.update(cars=f"{first['cars']} {train['cars']}", length=round(first['length']+train['length'], 1))
    return list(out.values())


def patterns(trains):
    """Sort the trains by the tracks that they take.

    N goes north, M north over the car loading tracks and W west. Then come the platform tracks.
    """
    out, busy = defaultdict(list), defaultdict(list)
    for train in sorted(trains, key=lambda t: (t['date'], t['calls']['PSL']['arrival'])):
        calls = train['calls']
        way = 'W' if 'LPV' in calls else 'M' if train['kind'] == 'PYO' else 'N'
        far = calls.get('LPV' if way == 'W' else 'TKL')
        # A train that skips the other station would need a route of its own.
        if far is None or calls['PSL']['track'] not in PLATFORMS['Pasila'] or \
                far['track'] not in PLATFORMS['Leppävaara' if way == 'W' else 'Tikkurila']:
            raise ValueError(f"Train {train['number']} on {train['date']} takes unknown tracks")
        if way == 'M':
            near = calls['PSL']
            stay = (far['departure']+TO_TIKKURILA, near['arrival']-TO_PASILA) if train['inbound'] else \
                (near['departure']+TO_PASILA, far['arrival']-TO_TIKKURILA)
            if any(stay[0] < b and a < stay[1] for a, b in busy[train['date']]):
                raise ValueError(f"Train {train['number']} on {train['date']} has no track for its cars")
            busy[train['date']].append(stay)
            train = dict(train, calls=dict(calls, PAU=dict(arrival=stay[0], departure=stay[1])))
        out[f"{way}{calls['PSL']['track']}{far['track']}-{int(train['inbound'])}"].append(train)
    return dict(sorted(out.items()))


def tracks(rails, groups, lines, yard):
    """The track of each group, with its stops at the same places as on the commuter line beside it."""
    out = {}
    for key, trains in groups.items():
        inbound = key.endswith('-1')
        like = lines[LIKE[key[0], inbound]]
        far = 'Leppävaara' if key[0] == 'W' else 'Tikkurila'
        numbers = {'Pasila': int(key[1]), far: int(key[2])}
        last = like['points'][0 if inbound else -1]
        goal = min(rails.at, key=lambda n: float(np.hypot(*(rails.at[n]-last))))
        through = [PLATFORMS[name][numbers[name]] for name in ('Pasila', far)]
        if key[0] == 'M':
            through.insert(1, LOADING)
        track = rails.track(int(yard[TRACKS[0]]['buffer'][1:]), through, goal, inbound=inbound)
        axis = sh.LineString(track['points'])
        coast = sh.LineString(like['points'])
        turn = -1 if inbound else 1
        stops = []
        for stop in like['stops']:
            if stop['name'] == 'Helsinki':
                s = axis.length if inbound else 0
            elif stop['name'] in numbers:
                # The place on the route is nearer to Helsinki than the middle of the train.
                s = axis.project(coast.interpolate(stop['s']))-turn*(MIDDLE-HEAD)
            else:
                continue
            number = numbers.get(stop['name'], TRACKS[0])
            stops.append(dict(stop, platform=str(number), s=round(float(s), 3), offset=0))
        if key[0] == 'M':
            refs = rails.ways[LOADING][0]
            s = np.mean([axis.project(sh.Point(rails.at[ref])) for ref in (refs[0], refs[-1])])
            stops.append(dict(id='loading', code='', name=LOADER[0], name_sv=LOADER[1], platform='', offset=0, closed=True,
                              s=round(float(s)-turn*(MIDDLE-HEAD), 3)))
            stops.sort(key=lambda stop: stop['s'])
        town = TOWNS[trains[0]['town']][0]
        track.update(stops=stops, ends=(town, 'Helsinki') if inbound else ('Helsinki', town), after=town, length=axis.length)
        out[key] = track
    return out


def runs(trains):
    """Timetable rows for one route."""
    rows = []
    for train in trains:
        times = [train['calls'][code] for code in ('HKI', 'TKL', 'LPV', 'PSL', 'PAU') if code in train['calls']]
        near = sorted(times[1:], key=lambda c: c['arrival'])
        times = [*near, times[0]] if train['inbound'] else [times[0], *near]
        arrivals = [c.get('arrival', c.get('departure')) for c in times]
        departures = [c.get('departure', c.get('arrival')) for c in times]
        fi, sv = TOWNS[train['town']]
        rows.append(dict(date=train['date'], trip_id=str(train['number']), arrivals=arrivals, departures=departures,
                         name=f"{train['kind']} {train['number']}",
                         town=[fi, sv], cars=train['cars'], length=train['length']))
    return sorted(rows, key=lambda r: (r['date'], r['departures'][0]))


def come_early(timetable, keys, others):
    """Let trains come to Helsinki a little before their time, but not close behind another one on the same line."""
    ahead = defaultdict(list)
    for key in (*keys, *others):
        for run in timetable[key]:
            ahead[run['date']].append(run['arrivals'][-1])
    for key in keys:
        for run in timetable[key]:
            at = run['arrivals'][-1]
            before = max((t for t in ahead[run['date']] if t < at), default=0)
            wish = EARLY[int(run['trip_id']) % len(EARLY)]
            run['arrivals'][-1] -= max(0, min(wish, at-before-BEHIND))


def cross_over(timetable, keys, others):
    """Let night trains leave Pasila between the trains that come in, because their way crosses that track."""
    into = defaultdict(list)
    for key in others:
        for run in timetable[key]:
            into[run['date']].append(run['arrivals'][-2])
    for key in keys:
        for run in timetable[key]:
            leaves = run['departures'][1]
            for at in sorted(into[run['date']]):
                if leaves+CROSSING[0] < at < leaves+CROSSING[1]:
                    leaves = at-CROSSING[0]
            late = leaves-run['departures'][1]
            run['departures'][1] += late
            run['arrivals'][2] += late


def turned(cars):
    return ' '.join(reversed(cars.split()))


def plan(rows, taken=()):
    """Tracks at Helsinki for a week of trains, and the run each train makes next.

    The answer looks like that of rail_berths.plan. A train goes on as the first one that leaves with the same
    carriages, seen from the other end. taken are other trains on the same tracks: (date, track, arrival, departure).
    """
    def events(inbound):
        return sorted((dict(uid=f"{r['date']}/{key}/{r['trip_id']}", date=r['date'], cars=r['cars'], length=r['length'],
                            at=r['arrivals'][-1] if inbound else r['departures'][0])
                       for key, runs in rows.items() if key.endswith('-1') == inbound for r in runs),
                      key=lambda e: (e['date'], e['at'], e['uid']))
    departures, visits, used = events(False), [], set()
    for a in events(True):
        d = next((d for d in departures if d['uid'] not in used and d['date'] == a['date'] and
                  a['at']+SHORTEST <= d['at'] <= a['at']+LONGEST_TURN and d['cars'] == turned(a['cars'])), None)
        if d:
            used.add(d['uid'])
        visits.append((a['date'], a['at'], a, d))
    visits += [(d['date'], d['at']-BEFORE[-1], None, d) for d in departures if d['uid'] not in used]
    answer, busy = defaultdict(dict), defaultdict(list)
    for day, track, start, end in taken:
        busy[day, track].append((start, end))

    def free(day, start, end, length):
        fits = [t for t in TRACKS if length <= ROOM.get(t, LONGEST) and all(end+CLEAR <= s or e+CLEAR <= start for s, e in busy[day, t])]
        # The track that was empty for the shortest time leaves the others for long stays.
        return max(fits, key=lambda t: max((e for _, e in busy[day, t] if e <= start), default=-1), default=None)

    # Trains that turn have no choice. The others stand for as long as there is room.
    for day, _, a, d in sorted(visits, key=lambda v: (not (v[2] and v[3]), v[0], v[1])):
        spans = [(a['at'], d['at'])] if a and d else [(a['at'], a['at']+s) for s in AFTER] if a else \
            [(d['at']-s, d['at']) for s in BEFORE]
        start, end, track = next(((s, e, t) for s, e in spans if (t := free(day, s, e, (a or d)['length']))), (0, 0, None))
        if track is None:
            raise ValueError(f"No free track for {(a or d)['uid']}")
        busy[day, track].append((start, end))
        if a:
            answer[a['uid']].update(dict(end=track), **(dict(next=d['uid']) if d else dict(stay=end-start)))
        if d:
            answer[d['uid']].update(dict(start=track), **({} if a else dict(ready=end-start)))
    return dict(answer)


def load(path, week):
    data = json.loads(path.read_text())
    if data['week'] != week:
        raise ValueError(f"The long-distance trains are for {data['week']}, not {week}")
    return coupled(data['trains'])
