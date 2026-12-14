"""Line 9 with the 5/7 service set. Horizontal only, before grading."""
import numpy as np
from scipy.interpolate import BSpline
from shapely import LineString, Point
from shapely.ops import substring

from . import kolmonen, laiturit, vitolaiturit, vitoset
from .geo import CACHE, points_at, read, xz
from .kierros import LEAD, TAIL, _check_join
from .rail import Alignment

CALLS = {'9-0': (27, 'H0238', 'H0623'), '9-1': (27, 'H0622', 'H0239')}
LOOP = (830220091, 1313746908, 830220092)

# OSM way, YLRE part, usable limits projected from HSL, walking width (m).
_EDGES = {
    'H0343': (696192176, 654626, -58.6, 14.5, 2.31),
    'H0288': (537921084, 587681, -49.6, 21.7, 2.6),
    'H0286': (1135804239, 587673, -33.1, 13.7, 2.6),
    'H0653': (1419248238, 440496, -21.9, 14.8, 2.05),
    'H0655': (28293103, 440704, -38.8, 8.6, 1.67),
    'H0657': (28593084, 440698, -27.6, 7.1, 1.91),
    'H0659': (1423276211, 440769, -25.5, 5.8, 1.62),
    'H0661': (1273403080, 441668, -39.6, 9.8, 1.82),
    'H0663': (56191905, 639175, -39.8, 5.8, 2.85),
    'H0625': (1206431750, 618432, -42.1, 12.9, 3.17),
    'H0627': (1004366194, 617292, -41.5, 13.5, 2.42),
    'H0623': (0, 44590, -40, 7.1, 2.69),
    'H0622': (1092837651, 570367, -31.5, 9.4, 2.12),
    'H0626': (973978046, 617291, -13, 42.1, 2.42),
    'H0624': (1206431749, 618431, -42.6, 12.5, 3.17),
    'H0609': (880901745, 618528, -41, 13.4, 3.17),
    'H0662': (1273404528, 441750, -27.3, 10.2, 1.92),
    'H0660': (1423276218, 441672, -18.6, 11.6, 2.42),
    'H0658': (1423276214, 440767, -22.3, 10, 1.7),
    'H0656': (28593082, 440697, -26.2, 9.5, 1.92),
    'H0654': (28293102, 440703, -37.6, 9.7, 1.67),
    'H0652': (1307542548, 440513, -22.4, 5.1, 2.52),
    'H0250': (28582673, 546776, -43.3, 14, 1.92),
    'H0287': (1135804240, 587672, -33, 13.8, 2.6),
    'H0277': (537921083, 587680, -48.8, 22.5, 2.6),
}
_SHARED = ('H0238 H0833 H0820 H0822 H0824 H0232 H0301 H0303 H0305 H0251 H0253 '
           'H0255 H0257 H0664 H0610 H0665 H0256 H0254 H0252 H0306 H0304 H0302 '
           'H0231 H0825 H0823 H0821 H0832 H0344 H0239').split()
PLATFORMS = {
    code: dict(length=round(b-a, 3), width=width,
               midOffset=round((a+b)/2-kolmonen._shift(a, b), 3),
               way=[f'w{way}'] if way else [])
    for code, (way, _, a, b, width) in _EDGES.items()
}
_prior = {**laiturit.PLATFORMS, **kolmonen.PLATFORMS, **vitolaiturit.PLATFORMS}
PLATFORMS.update({code: _prior[code] for code in _SHARED})


def _boarding(key, code, station, lead):
    if code in _EDGES:
        _, _, a, b, _ = _EDGES[code]
        return 1, station + kolmonen._shift(a, b)
    if code in vitolaiturit.PLATFORMS:
        return vitolaiturit.correct('7-'+key[-1], code, 1, station, lead)
    if code in kolmonen.PLATFORMS:
        return kolmonen.correct('3-'+key[-1], code, 1, station, lead)
    if code == 'H0610':
        return laiturit.correct('13-0', code, 1, station, lead)
    raise ValueError(f'Check line 9 platform {code}')


def turns(table):
    vitoset.turns(table, include7=True, through9=True)
    table['9-0'] = dict(to='9-1', reverse=False, connector=True)
    return table


def square(land, ways):
    """Use the walking level of the terminal square for both rail and ground."""
    from shapely import Polygon
    from .landings import Patch, ease

    outline = ways.by_id['w457493348']
    if not outline.g.is_ring or outline.get('name') != 'Ilmalantori':
        raise ValueError('Recheck the elevated Ilmalantori pedestrian square')
    deck = Polygon(outline.g)
    # The DEM descends to the construction site on the station side. Use
    # the +40 m public level, tied into the surviving south paving samples.
    # Include the strip of Ilmalankuja between the square and the inbound
    # rail, and end the apron well before the lower Hakamäentie carriageway.
    mouth = LineString([(-1444, -4072), (-1424, -4110), (-1404, -4149)])
    patch = Patch(land, deck.union(mouth).buffer(17).bounds)
    weight = np.maximum(ease((12 - patch.distance(deck))/9),
                        ease((16 - patch.distance(mouth))/9))
    level = 40.37 + .003*(patch.x + 1424) + .002*(patch.z + 4110)
    patch.blend(level, weight)


def _ilmala(incoming, outgoing):
    """Use the outer one-way road serving H0622, bypassing the inner siding."""
    ways = {f['properties']['id']: f['geometry']['coordinates']
            for f in read(CACHE/'rails/tracks.geojson')['features']
            if f['properties']['id'] in LOOP and f['properties'].get('railway') == 'tram'
            and f['properties'].get('oneway') == 'yes'}
    if ways.keys() != set(LOOP) or any(ways[i][-1] != ways[j][0] for i, j in zip(LOOP, LOOP[1:])):
        raise ValueError('Check Ilmalantori one-way ways')
    path = LineString([*ways[LOOP[0]], *ways[LOOP[1]][1:], *ways[LOOP[2]][1:]])
    a, b = Point(incoming.coords[-1]), Point(outgoing.coords[0])
    if max(path.distance(a), path.distance(b)) > .01:
        raise ValueError('Check Ilmalantori cuts')
    raw = substring(path, path.project(a), path.project(b))
    # Match the 2.5 m cubic of vitoset._loop, including the 22 cm cap.
    n = int(np.ceil(raw.length/2.5))
    controls = points_at(raw, np.linspace(0, raw.length, n+1))
    coeff = np.vstack((2*controls[0]-controls[1], controls, 2*controls[-1]-controls[-2]))
    t = np.linspace(0, n, 3*n+1)
    xy = points_at(raw, t*raw.length/n)
    delta = BSpline(np.arange(-3, n+4), coeff, 3)(t) - xy
    curve = xy + delta/np.maximum(1, np.linalg.norm(delta, axis=1)/.22)[:, None]
    curve[0], curve[-1] = a.coords[0], b.coords[0]
    loop = LineString(curve)
    if not 110 < loop.length < 135 or loop.hausdorff_distance(raw) > .3:
        raise ValueError('Check Ilmalantori outer curve')
    _check_join(incoming, loop)
    _check_join(loop, outgoing)
    return loop


def routes(service):
    """Return 5, through 7 and 9 together. Leave standalone vitoset unchanged."""
    result = vitoset.routes(service, include7=True, through9=True)
    links = turns({})
    lines = {k: LineString(service[k]['points']) for k in links}
    for key, expected in CALLS.items():
        data = service[key]
        stops = data['stops']
        if (key != f"{data['line']}-{data['direction']}" or
                (len(stops), stops[0]['code'], stops[-1]['code']) != expected):
            raise ValueError(f'Recheck full matched service {key}')
    loop = _ilmala(lines['9-0'], lines['9-1'])
    lines['9-0'] = LineString([*lines['9-0'].coords, *list(loop.coords)[1:]])
    for key in CALLS:
        line = lines[key]
        before = lines[next(k for k, link in links.items() if link['to'] == key)]
        lead = substring(before, before.length-LEAD, before.length)
        tail = substring(lines[links[key]['to']], 0, TAIL)
        stops = service[key]['stops']
        if key == '9-0':
            marker = service['9-1']['stops'][0]
            stops = [*stops, dict(marker, s=line.length)]
        props = dict(service[key], stops=stops, points=list(line.coords), length=line.length)
        path = [*list(lead.coords)[:-1], *line.coords, *list(tail.coords)[1:]]
        route = Alignment(key, props, xz(path), lead.length)
        for t in route.stops:
            t['side'], station = _boarding(key, t['code'], t['s'], route.lead)
            t['s'] = round(station, 3)
        s = np.array([t['s'] for t in route.stops])
        if (not np.isfinite(s).all() or s[0] < 30 or s[-1]+30 > route.line.length
                or np.any(np.diff(s) <= 0)):
            raise ValueError(f'Check car coverage and stop order on {key}')
        if key == '9-0':
            route.loop = (route.station >= s[-2]) & (route.station <= s[-1])
        result[key] = route
    return result
