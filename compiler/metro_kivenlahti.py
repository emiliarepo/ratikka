"""Compile the offline Kivenlahti supplement. See docs/metro-kivenlahti-track.md."""
import argparse
import json
from pathlib import Path

from compiler.metro import CACHE, require
from compiler.metro_west_extension import assemble_extension, extension_inputs, extension_track

# Platform design levels, Länsimetro project plan 22 May 2012, PDF pp. 59, 49, 43, 37, 32.
STATIONS = [
    dict(id='2000111', fi='Kivenlahti', sv='Stensvik', level=-24.0,
         stop_ids=['2413601', '2413602'], platforms=[1113636367, 1113636368]),
    dict(id='2000110', fi='Espoonlahti', sv='Esboviken', level=-13.5,
         stop_ids=['2411601', '2411602'], platforms=[1112007778, 1112007779]),
    dict(id='2000109', fi='Soukka', sv='Sökö', level=-13.7,
         stop_ids=['2412601', '2412602'], platforms=[1109614226, 1109614227]),
    dict(id='2000108', fi='Kaitaa', sv='Kaitans', level=-14.7,
         stop_ids=['2441603', '2441604'], platforms=[1107073735, 1107073734]),
    dict(id='2000107', fi='Finnoo', sv='Finno', level=-35.7,
         stop_ids=['2441601', '2441602'], platforms=[1107365177, 1107365178]),
]
TRACKS = [
    dict(relations=[2390282], ways=[543302059], terminal_way=1119332537),
    dict(relations=[2390310], ways=[543302060], terminal_way=1119332538, smoothing=35),
]


def extend_patterns(route, patterns, calls):
    i = route['id']
    pending = {ids: pattern for ids, pattern in patterns.items() if pattern['direction'] == i}
    result = []
    for old in route['patterns']:
        ids = tuple(old['sourceStopIds'])
        require(ids in pending, 'unmatched Metro pattern')
        source = pending.pop(ids)
        stops = old['stops']
        through = stops[-i]['station'] == '2000106'
        require(through or stops[-i]['station'] == '2000103', 'western boundary')
        expanded = stops
        if through:
            expanded = stops+calls if i else calls+stops
        access = 'through' if through else ('drop-off only' if i else 'pick-up only')
        start = ids.index(expanded[0]['stopId'])
        end = start+len(expanded)
        require((end == len(ids) if i else start == 0), 'western terminus')
        for stop, call in zip(expanded, source['calls'][start:end], strict=True):
            require(all(stop[k] == call[k] for k in ('station', 'stopId', 'code')), call)
        offset = end-len(stops) if not i else start
        previous = slice(offset, offset+len(stops))
        runs = {(t['date'], t['id']): t for t in source['runs']}
        require(len(runs) == len(source['runs']), 'duplicate Metro run')
        trips = []
        for trip in old['trips']:
            key = trip['date'], trip['id']
            run = runs.pop(key, None)
            require(run is not None, key)
            require(trip == dict(run, tapiolaCall=access, arrivals=run['arrivals'][previous],
                                 departures=run['departures'][previous]), key)
            trips.append(dict(trip, arrivals=run['arrivals'][start:end], departures=run['departures'][start:end]))
        require(not runs, 'missing Metro trips')
        result.append(dict(sourceStopIds=ids, stops=expanded, trips=trips))
    require(not pending, 'missing Metro pattern')
    return result


def compile_kivenlahti(supplement, sources=CACHE):
    require([r['id'] for r in supplement['tracks']] == [0, 1], 'both Metro directions')
    tags, ways, patterns = extension_inputs(supplement['week'], sources, STATIONS, TRACKS)
    tracks, edges = [], []
    for route in supplement['tracks']:
        i = route['id']
        track, edge = extension_track(route, ways, STATIONS, TRACKS)
        for stop, station in zip(track['stops'], STATIONS[::-1] if i else STATIONS, strict=True):
            stop['code'] = tags[station['platforms'][i]]['ref']
        track['patterns'] = extend_patterns(route, patterns, track['stops'])
        tracks.append(track)
        edges.append(edge)
    return assemble_extension(supplement['week'], STATIONS, tracks, edges)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('local', type=Path, help='directory containing sources')
    parser.add_argument('matinkyla', type=Path, help='Matinkylä supplement JSON')
    args = parser.parse_args()
    plan = compile_kivenlahti(json.loads(args.matinkyla.read_bytes()), args.local/'sources')
    print(json.dumps(plan, ensure_ascii=False, separators=(',', ':'), allow_nan=False))
