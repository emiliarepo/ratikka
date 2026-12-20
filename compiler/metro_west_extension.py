"""Matinkylä supplement for the pinned 16-stop city. See docs/metro-matinkyla-track.md."""
import argparse
import gzip
import hashlib
import json
from pathlib import Path
from zipfile import ZipFile

import numpy as np
from scipy import sparse
from scipy.sparse.linalg import spsolve
from shapely import LineString, Point, Polygon

from compiler.metro import CACHE, EDGE, TAIL, TRAIN, compile_patterns, read_osm, require, running_ways, selection

URHEILUPUISTO = dict(id='2000104', fi='Urheilupuisto', sv='Idrottsparken',
                     level=-20, stop_ids=['2214601', '2214602'], platforms=[559493969, 489592917])
TAPIOLA = dict(id='2000103', fi='Tapiola', sv='Hagalund', platforms=[559493968, 474426739])
STATIONS = [
    dict(id='2000106', fi='Matinkylä', sv='Mattby', level=-20,
         stop_ids=['2314601', '2314602'], platforms=[559493971, 490072431]),
    dict(id='2000105', fi='Niittykumpu', sv='Ängskulla', level=-25,
         stop_ids=['2214603', '2214604'], platforms=[559493970, 489603958]),
    URHEILUPUISTO,
]
TRACKS = [
    dict(relations=[2390282], ways=[543302059, 207518502, 207528200, 207528201, 559436179]),
    dict(relations=[2390310], ways=[390061011, 559401421, 390061014, 390062640, 543302060]),
]


def extension_track(route, ways, stations=STATIONS, tracks=TRACKS):
    i = route['id']
    # Fit outwards from the existing endpoint in both directions.
    step = 2*i-1
    running = running_ways(tracks[i], i)
    raw = LineString([p for w in running for p in ways[w].coords][::step])
    end, neighbour = route['points'][-2:][::-1] if i else route['points'][:2]
    join = np.array(end[1::2])
    tangent = join - neighbour[1::2]
    tangent /= np.linalg.norm(tangent)
    start = raw.project(Point(join))
    require(raw.distance(Point(join)) < 2, 'western join')
    centres = []
    for station in reversed(stations):
        outline = ways[station['platforms'][i]]
        require(outline.is_ring and Polygon(outline).is_valid, station['fi'])
        centres.append(Polygon(outline).centroid)
    spans = [raw.project(centre)-start for centre in centres]
    require(min(np.diff([0, *spans])) > TAIL and start+spans[-1]+TAIL+5 < raw.length,
            'western approaches')

    end_offset = spans[-1]+TAIL+5
    offset = np.arange(0, min(end_offset+100, raw.length-start))
    samples = np.array([raw.interpolate(start+d).coords[0] for d in offset])
    fixed = offset < 2
    for span in spans:
        berth = abs(offset-span) < 48
        slope, origin = np.polyfit(offset[berth]-span, samples[berth], 1)
        samples[berth] = origin + (offset[berth]-span)[:, None]*slope
        fixed |= berth
    samples[:2] = join, join+tangent
    n = len(offset)
    bends = sparse.diags([1., -2., 1.], [0, 1, 2], shape=(n-2, n))
    # Minimise bending while holding the join and straight berths fixed.
    system = (sparse.eye(n) + tracks[i].get('smoothing', 41)**4 * (bends.T @ bends)).tocsr()
    rhs = samples[~fixed] - system[~fixed][:, fixed] @ samples[fixed]
    samples[~fixed] = spsolve(system[~fixed][:, ~fixed], rhs)
    samples = samples[offset < end_offset]
    axis = LineString(samples)
    distances = [axis.project(centre) for centre in centres]
    require(axis.is_simple and axis.length-distances[-1] >= TAIL, stations[0]['fi']+' tail')
    s = np.r_[0., np.linalg.norm(np.diff(samples, axis=0), axis=1).cumsum()]
    unit = np.diff(samples, axis=0) / np.diff(s)[:, None]
    curvature = np.linalg.norm(np.diff(unit, axis=0), axis=1) / ((s[2:]-s[:-2])/2)
    require(curvature.max() < 1/190, 'western curve')
    require(max(raw.distance(Point(p)) for p in samples) < 3, 'western track displacement')
    # Blend between level 90 m decks, starting level at the existing join.
    height = np.full_like(s, end[2])
    previous, level = 0., end[2]
    stops, edges = [], {}
    for station, distance in zip(reversed(stations), distances, strict=True):
        t = np.clip((s-previous)/(distance-45-previous), 0, 1)
        rail = station['level']-TRAIN['floor']
        height += (rail-level)*t*t*(3-2*t)
        previous, level = distance+45, rail
        a, b = np.array([axis.interpolate(distance+d).coords[0] for d in (-45, 45)])[::step]
        left = np.array([b[1]-a[1], a[0]-b[0]]) / np.linalg.norm(b-a)
        edges[station['id']] = np.array([a, b])+left*EDGE
        stops.append(dict(station=station['id'], s=float(end[0]+step*distance), side='left',
                          stopId=station['stop_ids'][i]))
    require(np.max(abs(np.diff(height)/np.diff(s))) < .032, 'western grade')
    points = np.column_stack((end[0]+step*s, samples[:, 0], height, samples[:, 1]))[::step]
    return dict(id=i, points=points.round(5).tolist(), stops=stops[::step]), edges


def service_patterns(route, patterns, calls):
    i = route['id']
    trunk = tuple(stop['stopId'] for stop in route['stops'])
    require(len(trunk) == 16 and route['stops'][-i]['station'] == TAPIOLA['id'], 'Tapiola trunk')
    packed = {(t['date'], t['id']): t for t in route['trips']}
    require(len(packed) == len(route['trips']), 'duplicate packed trip')
    result = []
    for ids, pattern in patterns.items():
        if pattern['direction'] != i:
            continue
        start = ids.index(trunk[0])
        end = start+len(trunk)
        require(ids[start:end] == trunk, 'directed trunk platforms')
        through = end < len(ids) if i else start > 0
        access = 'through' if through else ('drop-off only' if i else 'pick-up only')
        stops = list(route['stops'])
        section = slice(start, end)
        if through:
            section = slice(start, end+3) if i else slice(start-3, end)
            extra = pattern['calls'][end:end+3] if i else pattern['calls'][start-3:start]
            require(len(extra) == len(calls) == 3, 'western calls')
            for call, stop in zip(extra, calls, strict=True):
                require(all(call[k] == stop[k] for k in ('station', 'code', 'stopId')),
                        stop['station'])
            stops = stops+calls if i else calls+stops
        runs = []
        for run in pattern['runs']:
            key = run['date'], run['id']
            previous = packed.pop(key, None)
            require(previous == dict(run, tapiolaCall=access, arrivals=run['arrivals'][start:end],
                                     departures=run['departures'][start:end]), key)
            runs.append(dict(previous, arrivals=run['arrivals'][section], departures=run['departures'][section]))
        result.append(dict(sourceStopIds=ids, stops=stops, trips=runs))
    require(not packed, 'unmatched packed trips')
    return result


def extension_inputs(week, sources, stations, tracks):
    pins = selection(False)
    pbf, feed = sources/'osm/Helsinki.osm.pbf', sources/'hsl/hsl.zip'
    require(week == pins['week'], 'service week')
    for path, digest in [(pbf, pins['pbf']), (feed, pins['gtfs'])]:
        with path.open('rb') as file:
            require(hashlib.file_digest(file, 'sha256').hexdigest() == digest, path)
    tags, _, ways = read_osm(pbf, dict(stations=stations, tracks=tracks))
    with ZipFile(feed) as file:
        patterns = compile_patterns(file, week)
    return tags, ways, patterns


def compile_west_extension(pack, sources=CACHE):
    """Return a rail supplement to the 16-stop pack, leaving its pocket intact."""
    require([r['id'] for r in pack['directions']] == [0, 1], 'both Metro directions')
    tags, ways, patterns = extension_inputs(pack['week'], sources, STATIONS+[TAPIOLA], TRACKS)
    tracks, edges = [], []
    for route in pack['directions']:
        track, edge = extension_track(route, ways)
        ordered = STATIONS[::-1] if route['id'] else STATIONS
        for stop, station in zip(track['stops'], ordered, strict=True):
            stop['code'] = tags[station['platforms'][route['id']]]['ref']
        track['patterns'] = service_patterns(route, patterns, track['stops'])
        tracks.append(track)
        edges.append(edge)
    return assemble_extension(pack['week'], STATIONS, tracks, edges)


def assemble_extension(week, definitions, tracks, edges):
    stations = []
    axes = [LineString(np.asarray(track['points'])[:, [1, 3]]) for track in tracks]
    require(axes[0].distance(axes[1]) > TRAIN['width'], 'western running clearance')
    for station in definitions:
        corners = np.vstack([edge[station['id']] for edge in edges]).round(4)
        island = Polygon(corners)
        require(island.is_valid and not island.buffer(-4).is_empty, station['fi'])
        require(all(abs(axis.distance(island)-EDGE) < .001 for axis in axes), 'island clearance')
        stations.append(dict(id=station['id'], fi=station['fi'], sv=station['sv'], entrances=[],
                             platform=[[x, station['level'], z] for x, z in corners]))
    return dict(week=week, stations=stations, tracks=tracks)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('local', type=Path, help='directory containing geometry20 and sources')
    args = parser.parse_args()
    with gzip.open(args.local/'geometry20/metro.rc') as file:
        supplement = compile_west_extension(json.load(file), args.local/'sources')
    print(json.dumps(supplement, ensure_ascii=False, separators=(',', ':'), allow_nan=False))
