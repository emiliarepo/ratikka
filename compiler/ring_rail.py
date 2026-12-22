"""Compile the two directional Ring Rail walks and HSL service week offline."""
import argparse
from collections import Counter
from datetime import date, timedelta
from hashlib import sha256
from pathlib import Path
from zipfile import ZipFile

import numpy as np
import osmium
from shapely import LineString, Point

from compiler.sources.hsl.convert import PROJECT, locate, rows, service_days, stop_times
from .geo import compact, write, xz

RELATIONS = {358139: 'I', 357191: 'P'}
ROUTES = {'3001I': 'I', '3002P': 'P'}


def tikkurila_track_five(ids):
    # Relation 358139 follows track 204. HSL assigns the I to 205.
    old = [401430269, 401430285, 1325290839, 30743901]
    new = [30743894, 45787552, 401430321, 396926288]
    if 401430321 in ids and 401430285 not in ids:
        return ids
    if ids.count(old[0]) != 1:
        raise ValueError('Recheck Tikkurila approach against the HSL platform assignment')
    i = ids.index(old[0])
    if ids[i:i+len(old)] != old:
        raise ValueError('Tikkurila switch sequence changed')
    return ids[:i] + new + ids[i+len(old):]


REPAIRS = {'I': tikkurila_track_five}


def railway(pbf, relations=RELATIONS, repairs=REPAIRS, beyond=()):
    """Walk the tracks of each train. Lines in beyond may run off the map extract."""
    walks, ways = {}, {}

    class Relations(osmium.SimpleHandler):
        def relation(self, relation):
            line = relations.get(relation.id)
            if line and relation.tags.get('ref') == line.split('-')[0].upper() and relation.tags.get('route') == 'train':
                walks[line] = [m.ref for m in relation.members if m.type == 'w' and not m.role]

    Relations().apply_file(pbf)
    if set(walks) != set(relations.values()):
        raise ValueError('Missing train relation')
    for line in walks.keys() & repairs.keys():
        walks[line] = repairs[line](walks[line])
    wanted = set().union(*walks.values())

    class Rails(osmium.SimpleHandler):
        def way(self, way):
            if way.id in wanted:
                if way.tags.get('railway') != 'rail':
                    raise ValueError(f'Expected railway on w{way.id}')
                nodes = [(n.ref, *PROJECT.transform(n.lon, n.lat)) for n in way.nodes]
                speed = way.tags.get('maxspeed')
                ways[way.id] = (nodes, int(speed) if speed else None, way.tags.get('tunnel'))

    Rails().apply_file(pbf, locations=True)
    for line in set(beyond) & walks.keys():
        walks[line] = present(walks[line], ways)
    return {line: join(ids, ways) for line, ids in walks.items()}


def present(ids, ways):
    """The longest stretch of a walk without a missing way."""
    stretches = [[]]
    for ref in ids:
        if ref in ways:
            stretches[-1].append(ref)
        else:
            stretches.append([])
    return max(stretches, key=len)


def join(ids, ways):
    points, segments = [], []
    last = None
    for ref, after in zip(ids, [*ids[1:], None]):
        nodes, speed, tunnel = ways[ref]
        if last is None and after is not None:
            # The first way runs towards the one it shares a node with.
            backward = nodes[0][0] in {n[0] for n in ways[after][0]}
        else:
            backward = nodes[-1][0] == last
        if backward:
            nodes = nodes[::-1]
        if last is not None and nodes[0][0] != last:
            raise ValueError(f'Disconnected rail at w{ref} after n{last}')
        last = nodes[-1][0]
        segments.append(dict(way=ref, start=max(0, len(points)-1), speed=speed, tunnel=tunnel))
        points.extend((x, y) for _, x, y in (nodes[1:] if points else nodes))
    return dict(points=xz(points).round(3).tolist(), segments=segments)


def spot(stop):
    return xz([PROJECT.transform(float(stop['stop_lon']), float(stop['stop_lat']))])[0]


def timetable(feed, week, tracks, routes=ROUTES, beyond=()):
    days = service_days(rows(feed, 'calendar'), rows(feed, 'calendar_dates'),
                        [week + timedelta(days=i) for i in range(7)])
    trips = {t['trip_id']: t for t in rows(feed, 'trips')
             if t['route_id'] in routes and days[t['service_id']]}
    calls = stop_times(feed, trips)
    stops = {s['stop_id']: s for s in rows(feed, 'stops')}
    for line, track in tracks.items():
        runs = []
        pattern = None
        ends = Counter()
        path = LineString(track['points'])
        for key, trip in trips.items():
            # The Ring Rail lines run one way only and have no direction.
            if line not in (routes[trip['route_id']], routes[trip['route_id']]+'-'+trip['direction_id']):
                continue
            _, ids, arrivals, departures = zip(*sorted(calls[key]))
            ends[stops[ids[0]]['stop_name'], stops[ids[-1]]['stop_name']] += len(days[trip['service_id']])
            if line in beyond:
                # Trains to several towns share the part inside the map.
                # Helsinki has two points for all its tracks, up to 72 m from the outer ones.
                on = [i for i, ref in enumerate(ids) if path.distance(Point(spot(stops[ref]))) < 100]
                part = slice(on[0], on[-1]+1)
                # The next town is where a train leaving the map says it goes.
                track['after'] = stops[ids[part.stop]]['stop_name'] if part.stop < len(ids) else None
                ids, arrivals, departures = ids[part], arrivals[part], departures[part]
            if pattern and pattern != ids:
                raise ValueError(f'Unexpected stop pattern on {key}')
            pattern = ids
            for day in sorted(days[trip['service_id']]):
                runs.append(dict(date=day, trip_id=key, arrivals=arrivals, departures=departures))
        if not pattern:
            raise ValueError(f'No {line} service for {week}')
        platforms = [stops[i] for i in pattern]
        track['ends'] = ends.most_common(1)[0][0]
        coords = np.array([spot(s) for s in platforms])
        if line == 'I' and [s['platform_code'].strip() for s in platforms if s['stop_name'] == 'Tikkurila'] != ['5']:
            raise ValueError('Recheck Tikkurila track 205 for this service week')
        matches, track["length"] = locate(track['points'], coords)
        track['stops'] = [dict(id=s['stop_id'], code=s['stop_code'], name=s['stop_name'],
                               platform=s['platform_code'].strip(), wheelchair=s['wheelchair_boarding'],
                               s=round(float(at), 3), offset=round(float(error), 3))
                          for s, (at, error) in zip(platforms, matches, strict=True)]
        track['runs'] = sorted(runs, key=lambda r: (r['date'], r['departures'][0]))


def compile_week(hsl, pbf, week):
    tracks = railway(pbf)
    with ZipFile(hsl) as feed:
        timetable(feed, week, tracks)
        source = next(rows(feed, 'feed_info'))
    return dict(week=week.isoformat(), feed=source, routes=tracks,
                hashes={p.name: sha256(p.read_bytes()).hexdigest() for p in (hsl, pbf)})


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('sources', type=Path)
    parser.add_argument('output', type=Path)
    parser.add_argument('--week', type=date.fromisoformat, default=date(2026, 12, 14))
    args = parser.parse_args()
    data = compile_week(args.sources/'hsl/hsl.zip', args.sources/'osm/Helsinki.osm.pbf', args.week)
    write(args.output, compact(data))
    for label, route in data['routes'].items():
        print(label, round(LineString(route['points']).length), 'm', len(route['runs']), 'runs')
