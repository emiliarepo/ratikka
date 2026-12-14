"""Directed 2/3 circuit. Horizontal rail only, before grade and speed review."""
import numpy as np
from scipy.ndimage import gaussian_filter1d
from shapely import LineString, Point
from shapely.ops import substring

from .geo import CACHE, points_at, read, xz
from .rail import Alignment

ORDER = ('2-0', '2-1', '3-0', '3-1')
CALLS = (18, 17, 26, 25)
TERMINALS = ('H0435', 'H0614', 'H0434', 'H0132')
KUUSITIE = (544583190, 544583189, 18383480, 327000231, 327000304, 327000283, 327000240)
LEAD, TAIL = 65., 45.


def turns(table):
    for i, key in enumerate(ORDER):
        table[key] = dict(to=ORDER[(i+1) % len(ORDER)], reverse=False)
    table['3-0']['connector'] = True
    return table


def _kuusitie(incoming, outgoing, tracks):
    """Follow mapped one-way stock between the two clipped shape ends."""
    ways = {f['properties']['id']: LineString(f['geometry']['coordinates'])
            for f in tracks['features'] if f['properties']['id'] in KUUSITIE
            and f['properties'].get('railway') == 'tram'
            and f['properties'].get('oneway') == 'yes'}
    if ways.keys() != set(KUUSITIE):
        raise ValueError('Check Kuusitie one-way tram loop')
    path = []
    for ident in KUUSITIE:
        way = ways[ident]
        if path and path[-1] != way.coords[0]:
            raise ValueError(f'Disconnected Kuusitie way {ident}')
        path.extend(list(way.coords)[1:] if path else way.coords)
    line = LineString(path)
    a, b = Point(incoming.coords[-1]), Point(outgoing.coords[0])
    if a.distance(ways[KUUSITIE[0]]) > .01 or b.distance(ways[KUUSITIE[-1]]) > .01:
        raise ValueError('Recheck Kuusitie shape ends')
    raw = substring(line, line.project(a), line.project(b))
    # Ease uneven OSM chords. Fade to the exact stock alignment at both cuts.
    t = np.linspace(0, raw.length, int(np.ceil(raw.length*2))+1)
    xy = points_at(raw, t)
    weight = np.clip(np.minimum(t, raw.length-t)/10, 0, 1)
    smooth = gaussian_filter1d(xy, 6, axis=0)
    curve = xy + (smooth-xy)*(weight**2*(3-2*weight))[:, None]
    curve[0], curve[-1] = a.coords[0], b.coords[0]
    loop = LineString(curve)
    if not loop.is_simple or loop.hausdorff_distance(raw) > .45:
        raise ValueError('Review fit to Kuusitie loop')
    return loop


def _karjalankatu(line, tracks):
    # The two consecutive OSM chords on w330236615 meet with a 19° step.
    # Use their joint as a survey control, keeping the following tangents
    # and both branch cuts unchanged outside a 36 m interval.
    feature = next(f for f in tracks['features'] if f['properties']['id'] == 330236615)
    points = np.asarray(feature['geometry']['coordinates'])
    error = np.linalg.norm(points-[25496340.75,6675584.92],axis=1)
    if error.min()>.15:
        raise ValueError('Recheck Karjalankatu OSM bend')
    center = Point(points[error.argmin()])
    if center.distance(line)>.25:
        raise ValueError('Unmatched Karjalankatu track')
    station = line.project(center)
    xy = np.asarray(line.coords)
    ds = np.linalg.norm(np.diff(xy,axis=0),axis=1)
    where = np.abs(np.r_[0,np.cumsum(ds)]-station)
    local = where<18
    weight = np.clip((18-where[local])/8,0,1)
    x = xy[local]
    smooth = gaussian_filter1d(x,1.8/np.median(ds),axis=0)
    shift = (smooth-x)*(weight**2*(3-2*weight))[:,None]
    if np.max(np.linalg.norm(shift,axis=1))>.17:
        raise ValueError('Recheck Karjalankatu chord fit')
    xy[local] += shift
    return LineString(xy)


def _angle(u, v):
    return np.degrees(np.arctan2(abs(u[0]*v[1]-u[1]*v[0]), np.dot(u, v)))


def _check_join(a, b):
    tip = Point(a.coords[-1])
    u = np.subtract(a.coords[-1], a.interpolate(a.length-1).coords[0])
    v = np.subtract(b.interpolate(1).coords[0], b.coords[0])
    if tip.distance(Point(b.coords[0])) > .001 or _angle(u, v) > 3:
        raise ValueError('Disconnected or misdirected rail at ' + str(tip))


def routes(service, tracks=None):
    """Return ungraded Alignment objects keyed like north.extend, without mutating GTFS."""
    lines = {}
    for key, count, code in zip(ORDER, CALLS, TERMINALS):
        data = service[key]
        stops = data['stops']
        if (data['fallback'] or len(stops) != count or stops[0]['code'] != code
                or key != f"{data['line']}-{data['direction']}"):
            raise ValueError(f'Recheck full matched service {key}')
        lines[key] = LineString(data['points'])

    if service['3-0']['stops'][-1]['code'] != 'H0137':
        raise ValueError('Expected Kuusitie arrival H0137')
    if tracks is None:
        tracks = read(CACHE/'rails/tracks.geojson')
    lines['3-1'] = _karjalankatu(lines['3-1'], tracks)
    loop = _kuusitie(lines['3-0'], lines['3-1'], tracks)
    _check_join(lines['3-0'], loop)
    lines['3-0'] = LineString([*lines['3-0'].coords, *list(loop.coords)[1:]])
    result = {}
    for i, key in enumerate(ORDER):
        prev, following = ORDER[i-1], ORDER[(i+1) % len(ORDER)]
        before, line, after = lines[prev], lines[key], lines[following]
        _check_join(line, after)
        stops = service[key]['stops']
        departure = service[following]['stops'][0]
        if key == '3-0':
            platform = Point(departure['x'], departure['y'])
            stops = [*stops, dict(departure, s=line.project(platform),
                                  offset=line.distance(platform))]
        elif stops[-1]['id'] != departure['id']:
            raise ValueError(f'Different platforms at {key} through stop')
        props = dict(service[key], stops=stops, points=list(line.coords), length=line.length)
        lead = substring(before, before.length-LEAD, before.length)
        tail = substring(after, 0, TAIL)
        path = [*list(lead.coords)[:-1], *line.coords, *list(tail.coords)[1:]]
        route = Alignment(key, props, xz(path), lead.length)
        s = np.array([p['s'] for p in route.stops])
        if (not np.isfinite(s).all() or s[0] < 30 or s[-1]+30 > route.line.length
                or np.any(np.diff(s) <= 0)):
            raise ValueError(f'Check 34 m car coverage and stop order on {key}')
        if key == '3-0':
            route.loop = (route.station >= s[-2]) & (route.station <= s[-1])
        result[key] = route
    verify(result)
    return result


def verify(result):
    """Compare both sampled representations across the car and controller blend."""
    def sample(r, s):
        return np.column_stack([np.interp(s, r.station, col) for col in r.xy.T])

    for key, turn in turns({}).items():
        a, b = result[key], result[turn['to']]
        d = np.arange(-30, 30.01, .25)
        p = sample(a, a.stops[-1]['s']+d)
        q = sample(b, b.stops[0]['s']+d)
        if (np.max(np.linalg.norm(p-q, axis=1)) > .02 or
                max(_angle(u, v) for u, v in zip(p[16:]-p[:-16], q[16:]-q[:-16])) > .5):
            raise ValueError(f'Diverging position or bearing across {key} handoff')
