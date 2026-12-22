"""Directed 5 and optional 7 before grade, traffic and speed assignment."""
import numpy as np
from scipy.interpolate import BSpline
from shapely import LineString, Point
from shapely.ops import substring

from .geo import CACHE, points_at, read, xz
from .kierros import LEAD, TAIL, _check_join
from .rail import Alignment

CALLS = {'5-0': (17, 'H0345', 'H0420'), '5-1': (18, 'H0420', 'H0345'),
         '7-0': (30, 'H0239', 'H0131'), '7-1': (29, 'H0131', 'H0238')}
# Via Tahitinkatu. Switch at shared vertices, never turn at the diamond.
LOOP = (1013167454, 772942445, 772942444, 696091795, 1194934630, 1312641718,
        696404737, 1194934628, 1312641719, 697129406, 772942447, 772942446,
        943313200, 695026311, 695026312)


def turns(table, include7=False, *, through9=False):
    if through9 and not include7:
        raise ValueError('Line 9 through working needs line 7')
    for line in ('5', '7') if include7 else ('5',):
        table[line+'-0'] = dict(to=line+'-1', reverse=False)
        table[line+'-1'] = dict(to=line+'-0', reverse=False)
    if through9:
        table['7-1']['to'] = '9-0'
        table['9-1'] = dict(to='7-0', reverse=False)
    elif include7:
        table['7-1']['connector'] = True
    return table


def _loop(incoming, outgoing):
    tracks = read(CACHE/'rails/tracks.geojson')
    ways = {f['properties']['id']: list(map(tuple, f['geometry']['coordinates']))
            for f in tracks['features'] if f['properties']['id'] in LOOP
            and f['properties'].get('railway') == 'tram'
            and f['properties'].get('oneway') == 'yes'}
    if ways.keys() != set(LOOP):
        raise ValueError('Check Länsiterminaali one-way stock')
    path = ways[LOOP[0]]
    for previous, ident in zip(LOOP, LOOP[1:]):
        way = ways[ident]
        joints = set(ways[previous]) & set(way)
        if len(joints) != 1:
            raise ValueError(f'Check Länsiterminaali junction {ident}')
        joint, = joints
        path = path[:path.index(joint)] + way[way.index(joint):]
    line = LineString(path)
    a, b = Point(incoming.coords[-1]), Point(outgoing.coords[0])
    if max(line.distance(a), line.distance(b)) > .01:
        raise ValueError('Check H0238 and H0239 rail cuts')
    raw = substring(line, line.project(a), line.project(b))
    # Same 2.5 m cubic control spacing and 22 cm cap as compiler/sources/rails/match.
    n = int(np.ceil(raw.length/2.5))
    controls = points_at(raw, np.linspace(0, raw.length, n+1))
    coeff = np.vstack((2*controls[0]-controls[1], controls, 2*controls[-1]-controls[-2]))
    t = np.linspace(0, n, 3*n+1)
    xy = points_at(raw, t*raw.length/n)
    delta = BSpline(np.arange(-3, n+4), coeff, 3)(t) - xy
    curve = xy + delta/np.maximum(1, np.linalg.norm(delta, axis=1)/.22)[:, None]
    curve[0], curve[-1] = a.coords[0], b.coords[0]
    loop = LineString(curve)
    if not 1200 < loop.length < 1260 or loop.hausdorff_distance(raw) > .3:
        raise ValueError('Check Tahitinkatu connector fit')
    _check_join(incoming, loop)
    _check_join(loop, outgoing)
    return loop


def routes(service, include7=False, *, through9=False):
    """Build only playable legs. Keep the original HSL arrays unchanged."""
    links = turns({}, include7, through9=through9)
    lines = {}
    for key in CALLS:
        if key not in links:
            continue
        data = service[key]
        stops = data['stops']
        if (data['fallback'] or key != f"{data['line']}-{data['direction']}" or
                (len(stops), stops[0]['code'], stops[-1]['code']) != CALLS[key]):
            raise ValueError(f'Recheck full matched service {key}')
        lines[key] = LineString(data['points'])

    if through9:
        for key in ('9-0', '9-1'):
            if service[key]['fallback']:
                raise ValueError(f'Unmatched through leg {key}')
            lines[key] = LineString(service[key]['points'])
        _check_join(lines['9-1'], lines['7-0'])
        if service['9-1']['stops'][-1]['id'] != service['7-0']['stops'][0]['id']:
            raise ValueError('Check H0239 through stop')
    elif include7:
        loop = _loop(lines['7-1'], lines['7-0'])
        lines['7-1'] = LineString([*lines['7-1'].coords, *list(loop.coords)[1:]])
    result = {}
    for key in CALLS:
        if key not in links:
            continue
        turn = links[key]
        following = turn['to']
        line, other = lines[key], lines[following]
        _check_join(line, other)
        stops = service[key]['stops']
        departure = service[following]['stops'][0]
        if turn.get('connector'):
            # Project on the final approach only. The arrival road is adjacent.
            end = substring(line, line.length-60, line.length)
            p = Point(departure['x'], departure['y'])
            stops = [*stops, dict(departure, s=line.length-60+end.project(p),
                                  offset=end.distance(p))]
        elif stops[-1]['id'] != departure['id']:
            raise ValueError(f'Different platforms at {key} through stop')
        props = dict(service[key], stops=stops, points=list(line.coords), length=line.length)
        before = lines[next(k for k, link in links.items() if link['to'] == key)]
        lead = substring(before, before.length-LEAD, before.length)
        tail = substring(other, 0, TAIL)
        path = [*list(lead.coords)[:-1], *line.coords, *list(tail.coords)[1:]]
        route = Alignment(key, props, xz(path), lead.length)
        s = np.array([p['s'] for p in route.stops])
        if (not np.isfinite(s).all() or s[0] < 30 or s[-1]+30 > route.line.length
                or np.any(np.diff(s) <= 0)):
            raise ValueError(f'Check car coverage and stop order on {key}')
        if turn.get('connector'):
            route.loop = (route.station >= s[-2]) & (route.station <= s[-1])
        result[key] = route
    return result
