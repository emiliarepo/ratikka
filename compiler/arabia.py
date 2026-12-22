"""Directed Arabia services. Apply correct once inside rail.Alignment."""
import numpy as np
import shapely as sh
from scipy.interpolate import BSpline
from shapely import LineString, Point
from shapely.ops import substring

from . import kolmonen
from .geo import CACHE, points_at, read, xz
from .kierros import LEAD, TAIL, _check_join
from .rail import Alignment
from .viikonloppu import HIETALAHDENTORI_OUTBOUND

CALLS = {'6-0': (23, 'H0827', 'H0327'), '6-1': (21, 'H0327', 'H0826'),
         '8-0': (15, 'H0128', 'H0327'), '8-1': (15, 'H0327', 'H0129')}

# Signed OSM ways. The two negative sections are bidirectional depot leads.
LOOPS = {
    '6-1': (1013573349, 1013573348, 731580349),
    '8-1': (378009998, 369507171, 378010072, 369507172, 28580167, 35925506,
            -378010003, -378010065, 18367364, 378010080, 28579646, 378009983,
            369507180, 378010009, 369507179, 378010039),
}

# OSM edge, Helsinki YLRE part, rear/front metres from projected stop, width.
_EDGES = {
    'H0827': (0, 0, -21, 9, 2.3),
    'H0829': (732367545, 621705, -34.7, 16.6, 2.5),
    'H0831': (732367536, 621631, -29.6, 19.8, 2.1),
    'H0807': HIETALAHDENTORI_OUTBOUND,
    'H0805': (209288660, 469255, -23.2, 19.2, 2.4),
    'H0315': (27176217, 61572, -40.9, 16.7, 2.2),
    'H0317': (28563365, 0, -30.3, 11.4, 1.8),
    'H0319': (27285560, 61580, -29.1, 12.8, 2),
    'H0321': (28582118, 61482, -17.8, 7.9, 2.5),
    'H0323': (27286197, 88942, -31.5, 10, 2.6),
    'H0325': (28581834, 88945, -26.5, 11.6, 2.3),
    'H0335': (1424740996, 53194, -10.9, 26.1, 2),
    'H0327': (0, 53201, -30, 10, 3.8),
    'H0336': (1424740997, 53195, -23.6, 13.3, 2),
    'H0328': (28581835, 88944, -28.6, 9.4, 2.8),
    'H0326': (27286199, 53270, -20.6, 15.3, 2.5),
    'H0330': (28582120, 61485, -15.6, 11.1, 2.5),
    'H0320': (27285559, 61579, -19, 9, 1.8),
    'H0318': (28563364, 61573, -27.2, 10.9, 1.7),
    'H0316': (27176216, 61571, -42, 9.9, 2.2),
    'H0808': (827361733, 621942, -28.2, 15, 2.5),
    'H0830': (732367535, 621630, -35.9, 13.5, 2.1),
    'H0828': (732367544, 621704, -33.4, 17.9, 2.5),
    'H0826': (836070502, 0, -30.4, 18, 2.3),
    'H0128': (1535829230, 0, -22.5, 3.7, 2.5),
    'H0241': (27177803, 51847, -60, 32.8, 2.5),
    'H0243': (28564643, 56004, -31.5, 11.8, 1.6),
    'H0245': (28564523, 76800, -26.5, 8.6, 2.7),
    'H0249': (28582676, 76835, -27.6, 6.6, 2.4),
    'H0314': (799503138, 546911, -37, 12.3, 2),
    'H0250': (28582673, 546776, -43.3, 14, 1.92),
    'H0248': (27176984, 76815, -41.7, 18.6, 2.6),
    'H0246': (28564522, 76799, -22, 13.8, 2.5),
    'H0244': (28564644, 97835, -28, 15.2, 3.2),
    'H0242': (27177804, 51848, -81.4, 29.7, 2.6),
    'H0129': (1535829229, 0, -10.9, 15.2, 2.5),
    'H0307': (1113145704, 67981, -61, 30.6, 4.05),
    'H0309': (676549590, 613536, -80, 7, 2.43),
    'H0311': (676058170, 67333, -53.2, 11.9, 1.91),
    'H0313': (799257742, 76777, -44, 11.2, 3.57),
    'H0312': (676058174, 613561, -40, 26, 2.11),
    'H0310': (676549589, 613533, -71.6, 15, 2.42),
    'H0308': (1445401188, 67980, -77, 14.7, 3.1),
}
_SHARED = 'H0803 H0801 H0701 H0301 H0303 H0305 H0306 H0304 H0302 H0702 H0802 H0804 H0278'.split()
PLATFORMS = {
    code: dict(length=round(b-a, 3), width=width,
               midOffset=round((a+b)/2-kolmonen._shift(a, b), 3),
               way=[f'w{way}'] if way else [])
    for code, (way, _, a, b, width) in _EDGES.items()
}
PLATFORMS.update({code: kolmonen.PLATFORMS[code] for code in _SHARED})


def correct(key, code, side, station, lead):
    if key not in CALLS:
        return side, station
    if code in _SHARED:
        return kolmonen.correct('3-'+key[-1], code, side, station, lead)
    _, _, a, b, _ = _EDGES[code]
    return 1, station + kolmonen._shift(a, b)


def turns(table):
    for line in ('6', '8'):
        table[line+'-0'] = dict(to=line+'-1', reverse=False)
        table[line+'-1'] = dict(to=line+'-0', reverse=False, connector=True)
    return table


def _loop(incoming, outgoing, ids, tracks):
    ways = {}
    for ident in ids:
        f = tracks[abs(ident)]
        p = f['properties']
        if p.get('railway') != 'tram' or (ident < 0 and p.get('oneway') == 'yes'):
            raise ValueError(f'Check tram direction {ident}')
        ways[ident] = list(map(tuple, f['geometry']['coordinates']))[::1 if ident > 0 else -1]
    path = ways[ids[0]]
    for previous, ident in zip(ids, ids[1:]):
        way = ways[ident]
        joint, = set(ways[previous]) & set(way)
        path = path[:path.index(joint)] + way[way.index(joint):]
    line = LineString(path)
    a, b = Point(incoming.coords[-1]), Point(outgoing.coords[0])
    if max(line.distance(a), line.distance(b)) > .01:
        raise ValueError('Check Arabia connector cuts')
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
    _check_join(incoming, loop)
    _check_join(loop, outgoing)
    return loop


def routes(service):
    links = turns({})
    tracks = {f['properties']['id']: f for f in read(CACHE/'rails/tracks.geojson')['features']}
    lines = {}
    for key, expected in CALLS.items():
        data = service[key]
        stops = data['stops']
        if data['fallback'] or (len(stops), stops[0]['code'], stops[-1]['code']) != expected:
            raise ValueError(f'Check matched service {key}')
        lines[key] = LineString(data['points'])
    for key, ids in LOOPS.items():
        loop = _loop(lines[key], lines[links[key]['to']], ids, tracks)
        lines[key] = LineString([*lines[key].coords, *list(loop.coords)[1:]])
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

# Station including lead, x, z, half length, level, grade, OSM outline.
# Pitkäsilta also takes the shared line 12 engineering ties. The long
# Hämeentie crown is sampled in short bands from vallila.hame's parabola.
CONTROLS = {
    '6-0': [(3717, 236, -722, 34, 5.35, .003, 'w34140075')],
    '6-1': [(4477, 232.9, -722.2, 34, 5.35, -.003, 'w34140075')],
    '8-0': [(901, -520.2, -1727.2, 36, 2.98, 0, 'w205152112'),
            (1063, -364.8, -1772.73, 135, 9.595, .049, 'w205152112'),
            (1301, -134.9, -1833.2, 29, 17.59, .01, 'w203856080')],
    '8-1': [(4391, -520.5, -1731.38, 36, 2.98, 0, 'w205152112'),
            (4229, -364.81, -1776.09, 135, 9.595, -.049, 'w205152112'),
            (3991, -135.2, -1836.6, 29, 17.59, -.01, 'w203856080')],
}
for _key, _s, _centre in [('6-0', 5486.6, 6768.44), ('8-0', 2589.92, 3871.76),
                           ('6-1', 2705.88, 1423.65), ('8-1', 2705.87, 1423.65)]:
    _sign = 1 if _key.endswith('1') else -1
    _pos = (1008.68, -2172.7) if _sign == 1 else (1011.69, -2171.99)
    CONTROLS[_key].append((_s, *_pos, 15, 20.48, .009*_sign, 'w203860681'))
    _samples = (
        [(891.46,-3336.72), (895.45,-3356.32), (899.8,-3375.84), (904.55,-3395.27),
         (910.04,-3414.50), (916.37,-3433.47), (923.19,-3452.27), (930.49,-3470.89),
         (938.43,-3489.24), (946.36,-3507.60)] if _sign < 0 else
        [(943.57,-3508.52), (935.46,-3490.24), (927.45,-3471.91), (920.15,-3453.30),
         (913.33,-3434.50), (906.98,-3415.53), (901.51,-3396.30), (896.73,-3376.88),
         (892.44,-3357.34), (888.43,-3337.75)])
    for _delta, (_x, _z) in zip(range(-90, 91, 20), _samples):
        _t = ((946.144-_x)*.306915 + (_z+3519.249)*.951737)/201.617
        _h = 9.975 - .18*_t + 4.6*_t*(1-_t)
        _g = _sign*(4.42-9.2*_t)/201.617
        CONTROLS[_key].append((_centre+_delta, _x, _z, 10.1, _h, _g, 'w30262108'))


def supported(land, r, ground):
    """Sample upper roads only. The 11/13 rails stay on the valley floor."""
    import shapely as sh
    from .crossings import grade
    if r.key in CALLS:
        for deck in getattr(land, 'arabia_decks', ()):
            hit = sh.intersects_xy(deck.g, *r.xy.T)
            ground[hit] = grade(deck.get('axis'), r.xy[hit])
    return ground


def _span(city, key, name, ids, direction, ya, yb, rise, depth):
    import shapely as sh
    from .crossings import grade, lanes
    from .geo import Layer
    from .landings import Patch, ease
    from .vallila import frame, span, wall

    poly = sh.Polygon(city.ways.by_id[key].g)
    members = [city.ways.by_id[f'w{i}'] for i in ids]
    a, u, n, length = frame(poly, direction)
    axis = [*a, *u, length, ya, yb, rise]
    apron = 2.5 if key == 'w203860681' else 0.
    if apron:
        # The surveyed edges cross the abutments on a skew. Carry the
        # wearing course over the bank triangles, without moving the lower
        # road, walls or the surveyed gradient between bearings.
        from shapely.affinity import translate
        poly = sh.union_all([poly,translate(poly,*(apron*u)),translate(poly,*(-apron*u))])
        # Reserve the tram strip before the municipal carriageway polygons.
        strips = lanes(poly, Layer([]), members[:2])
        rest = strips.pop()[2]
        parts = strips + lanes(rest, city.streets, members[2:])
    else:
        parts = lanes(poly, city.streets, members)
    model = span(key, name, poly, axis, depth, parts, members, True, overhang=apron)
    p = Patch(city.land, poly.buffer(10).bounds)
    along = (p.pts-a)@u
    depth_in = np.minimum(along, length-along)
    crown = grade(axis, p.pts)-.035
    if key == 'w203860681':
        # Junatie passes underneath, falling eastwards between the DEM ties.
        floor = 13.42-.009*(p.pts[:, 0]-1010)
        recess = 1.4
        low = 12.8
    else:
        # Keep Helsinginkatu open under Wallininkatu. Preserve both banks.
        floor = 17.56+.01*(p.pts[:, 0]+135)
        recess = 10.
        low = 17.
    mix = ease((depth_in-.25)/(recess+1.25))
    level = crown + mix*(floor-crown)
    weight = ease((7-p.distance(poly))/5)
    p.blend(level.reshape(p.h.shape), weight)
    for station in (recess, length-recess):
        c = a+station*u
        section = poly.intersection(LineString([c-n*28, c+n*28]))
        for line in sh.get_parts(section):
            if line.length > .1:
                wall(model, *np.asarray(line.coords)[[0,-1]], low)
                city.vallila_blocks.append(line.buffer(.25))
    return model


def prepare(city):
    """After vallila, rata and ylitys, before railhead clearance."""
    from .geo import Layer
    from .landings import Patch
    from .vallila import HAME
    from .ylitys import _street
    rails = [r for r in city.routes if r.key in CALLS]
    if not rails:
        return
    hame = city.crossings.by_id[HAME]
    # The playable network supplies running rails and overhead for these ways.
    hame.p.pop('tramway', None)
    hame.p.pop('suspension', None)
    junatie = _span(city, 'w203860681', 'Hämeentie',
                    (26427987, 28563029, 26427985, 26427986, 26427992, 28582275),
                    (.23, -.975), 20.54, 20.35, 0., .82)
    wallini = _span(city, 'w203856080', 'Wallininkatu',
                    (5236092, 189765350, 31340848, 31340852),
                    (.219, -.976), 24.62, 24.48, .54, .82)
    from .terrain import project_rail
    from .crossings import grade
    for route in city.routes:
        xy = sh.get_coordinates(junatie.g.intersection(route.line).segmentize(.2))
        if len(xy) and np.max(np.abs(grade(junatie.get('axis'), xy)+.035-
                                      project_rail(route, xy)[2])) > .09:
            raise ValueError(f'Check shared Hämeentie deck on {route.key}')
    city.land.arabia_decks = (hame, junatie)
    if hasattr(city.land, 'canals'):
        city.land.canals = [d for d in city.land.canals if d.id != junatie.id] + [junatie]
    models = [junatie, wallini]
    owned = {key for m in models for key in [m.id, *m.get('members')]}
    city.crossings = Layer([d for d in city.crossings if d.id not in owned
                            and owned.isdisjoint(d.get('members', ()))] + models)
    for m in models:
        city.shore.by_way.update(dict.fromkeys(m.get('members'), m))
    west = [r for r in rails if r.key.startswith('8-')]
    if west:
        # Restore the street gradient after rata clears the railway embankment.
        _street(Patch(city.land, (-596, -1785, -433, -1669)), west, 14)
        _street(Patch(city.land, (-164, -1861, -104, -1809)), west, 14)
