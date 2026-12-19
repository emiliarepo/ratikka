"""Opt-in Urheilupuisto plan. Track samples are [s, x, z] in local metres.

Chainage continues the pack at its western endpoint, so eastbound samples
before the join have negative s. No railhead or platform heights are implied.
"""
import hashlib
from zipfile import ZipFile

import numpy as np
from scipy import sparse
from scipy.sparse.linalg import spsolve
from shapely import LineString, Point, Polygon

from compiler.metro import CACHE, TAIL, compile_patterns, read_osm, require, selection

URHEILUPUISTO = dict(id='2000104', fi='Urheilupuisto', sv='Idrottsparken',
                     platforms=[559493969, 489592917])
TAPIOLA = dict(id='2000103', fi='Tapiola', sv='Hagalund', platforms=[559493968, 474426739])
TRACKS = [
    dict(relations=[2390282], ways=[207528200, 207528201, 559436179]),
    dict(relations=[2390310], ways=[390061011, 559401421, 390061014]),
]


def extension_track(route, ways):
    i = route['id']
    # Fit outwards from the existing endpoint in both directions.
    step = 2*i-1
    raw = LineString([p for w in TRACKS[i]['ways'] for p in ways[w].coords][::step])
    end, neighbour = route['points'][-2:][::-1] if i else route['points'][:2]
    join = np.array(end[1::2])
    tangent = join - neighbour[1::2]
    tangent /= np.linalg.norm(tangent)
    start = raw.project(Point(join))
    require(raw.distance(Point(join)) < 2, 'western join')
    platform = ways[URHEILUPUISTO['platforms'][i]]
    require(platform.is_ring and Polygon(platform).is_valid, 'Urheilupuisto outline')
    centre = Polygon(platform).centroid
    span = raw.project(centre) - start
    require(span > TAIL and start+span+TAIL+105 < raw.length, 'Urheilupuisto approach')

    # Use the trunk compiler's bending penalty with a fixed join and a
    # straight train-length berth. The mapped platform stays untouched.
    offset = np.arange(0, span+TAIL+105)
    samples = np.array([raw.interpolate(start+d).coords[0] for d in offset])
    berth = abs(offset-span) < 48
    slope, origin = np.polyfit(offset[berth]-span, samples[berth], 1)
    samples[berth] = origin + (offset[berth]-span)[:, None]*slope
    samples[:2] = join, join+tangent
    fixed = berth | (offset < 2)
    n = len(offset)
    bends = sparse.diags([1., -2., 1.], [0, 1, 2], shape=(n-2, n))
    # A 41 m smoothing scale keeps the join above the trunk's 190 m radius.
    system = (sparse.eye(n) + 41**4 * (bends.T @ bends)).tocsr()
    rhs = samples[~fixed] - system[~fixed][:, fixed] @ samples[fixed]
    samples[~fixed] = spsolve(system[~fixed][:, ~fixed], rhs)
    samples = samples[:-100]
    axis = LineString(samples)
    stop = axis.project(centre)
    require(axis.is_simple and axis.length-stop >= TAIL, 'Urheilupuisto tail')
    s = np.r_[0., np.linalg.norm(np.diff(samples, axis=0), axis=1).cumsum()]
    unit = np.diff(samples, axis=0) / np.diff(s)[:, None]
    curvature = np.linalg.norm(np.diff(unit, axis=0), axis=1) / ((s[2:]-s[:-2])/2)
    require(curvature.max() < 1/190, 'western curve')
    require(max(raw.distance(Point(p)) for p in samples) < 3, 'western track displacement')
    points = np.column_stack((end[0]+step*s, samples))[::step]
    return dict(id=i, points=points.tolist(), platform=list(platform.coords),
                stopS=float(end[0]+step*stop))


def service_patterns(route, patterns, code, stop_s):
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
            call = pattern['calls'][end if i else start-1]
            require(call['station'] == URHEILUPUISTO['id'] and call['code'] == code, code)
            stops.insert(len(stops) if i else 0, dict(call, s=stop_s, side='left'))
            section = slice(start if i else start-1, end+1 if i else end)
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


def compile_west_extension(pack, sources=CACHE):
    """Return a horizontal supplement to the 16-stop pack, leaving its pocket intact."""
    pins = selection(False)
    pbf, feed = sources/'osm/Helsinki.osm.pbf', sources/'hsl/hsl.zip'
    require([r['id'] for r in pack['directions']] == [0, 1], 'both Metro directions')
    require(pack['week'] == pins['week'], 'service week')
    for path, digest in [(pbf, pins['pbf']), (feed, pins['gtfs'])]:
        with path.open('rb') as file:
            require(hashlib.file_digest(file, 'sha256').hexdigest() == digest, path)
    tags, _, ways = read_osm(pbf, dict(stations=[URHEILUPUISTO, TAPIOLA], tracks=TRACKS))
    with ZipFile(feed) as file:
        patterns = compile_patterns(file, pack['week'])
    tracks = []
    for route in pack['directions']:
        track = extension_track(route, ways)
        platform = URHEILUPUISTO['platforms'][route['id']]
        track['patterns'] = service_patterns(route, patterns, tags[platform]['ref'], track['stopS'])
        tracks.append(track)
    return dict(playable=False, week=pack['week'], tracks=tracks)
