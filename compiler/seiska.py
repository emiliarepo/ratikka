"""Line 7 vertical controls and independent upper and lower streets."""
import numpy as np
import shapely as sh

from .crossings import grade, lanes
from .geo import Layer
from .landings import Patch, ease
from .layout import PAVE
from .terrain import project_rail
from .vallila import frame, span, wall
from .ylitys import _street

# Station incl. lead, x, z, half length, N2000, grade, OSM source.
# The same return leg crosses Atlantinsilta twice on separate tracks.
CONTROLS = {
    '7-0': [(6565, 1011.78, -2172.40, 23, 20.44, -.004, 'w28563029'),
            (8101, 9.74, -3299.41, 16, 14.67, -.037, 'w21486415')],
    '7-1': [(3172, 7.41, -3296.86, 16, 14.67, .037, 'w21486415'),
            (4705, 1008.77, -2173.12, 23, 20.44, .004, 'w26427987'),
            (11382, -1792.9, 2100.1, 21, 5.42, .032, 'w772942444'),
            (11475, -1869.91, 2048.70, 74, 6.17, -.0035, 'w772942444'),
            (12210, -1869.76, 2052.78, 74, 6.17, .0035, 'w772942447'),
            (12303, -1792.14, 2104.11, 21, 5.42, -.032, 'w772942447')],
}


def register(bridges, routes, existing):
    """Reuse the full engineered span on 12, including both dry landings."""
    base = existing if hasattr(existing, 'keys') else {r.key: r for r in existing}
    bridge = next(b for b in bridges if b['way'] == 'w34140075')
    for direction, prefix in enumerate(('s', 'r')):
        ref = base[f'12-{direction}']
        route = routes[f'7-{direction}']
        ends = [bridge[prefix+str(i)] for i in range(2)]
        d, station, _ = project_rail(route, ref.pose(ends)[:, [0, 2]])
        if d.max() > .1 or abs(np.diff(ends)[0]-np.diff(station)[0]) > .1:
            raise ValueError(f'Recheck Pitkäsilta endpoints on {route.key}')
        bridge.setdefault('ranges', {})[route.key] = station.round(4).tolist()


def _members(city, ids, poly):
    ways = [city.ways.by_id[f'w{i}'] for i in ids]
    if (not poly.is_valid or poly.geom_type != 'Polygon' or
            any(w.get('bridge') != 'yes' or w.g.intersection(poly.buffer(.6)).length < 1
                for w in ways)):
        raise ValueError(f'Check line 7 crossing {ids}')
    return ways


def _atlantti(city):
    key = 'w696192175'
    poly = sh.Polygon(city.ways.by_id[key].g)
    ways = _members(city, (772942444, 772942447, 696192131, 696192133, 696192163,
                           696192164, 696192167, 696192168, 696192172), poly)
    a, u, n, length = frame(poly, (80, 67))
    axis = [*a, *u, length, 5.918, 6.36, 0.]
    deck = span(key, 'Atlantinsilta', poly, axis, .96,
                lanes(poly, city.streets, ways), ways, True)
    p = Patch(city.land, poly.buffer(13).bounds)
    p.blend(grade(axis, p.pts).reshape(p.h.shape)-.02, ease((11-p.distance(poly))/9))
    # Keep a navigation opening in the middle of the basin.
    for s in (29, length-29):
        for offset in (-4, 9):
            pt = a+s*u+offset*n
            deck.p['supports'].append([pt[0], float(grade(axis, pt)), pt[1], *u, False])
    return deck


def _junatie(city):
    key = 'w203860681'
    outline = sh.Polygon(city.ways.by_id[key].g)
    ways = _members(city, (28563029, 26427987, 26427985, 26427986, 26427992, 28582275),
                    outline)
    # The mapped outline stops at the cycleway centre. Continue to the
    # abutments within the longer YLRE approaches s61822 and s61823.
    centre = np.array([1010., -2172.])
    east = np.array([.964, .266])
    east /= np.linalg.norm(east)
    south = east[::-1]*(-1, 1)
    along = (sh.get_coordinates(outline)-centre)@east
    lo, hi = along.min(), along.max()
    poly = sh.Polygon([centre+east*x+south*z for x, z in
                       ((lo, -17), (hi, -17), (hi, 14), (lo, 14))])
    a, u, _, length = frame(poly, south)
    axis = [*a, *u, length, 20.35, 20.45, 0.]
    deck = span(key, 'Hämeentie', poly, axis, .85,
                lanes(poly, city.streets, ways), ways, True)
    p = Patch(city.land, poly.buffer(21).bounds)
    s = ((p.pts-centre)@east).reshape(p.h.shape)
    t = ((p.pts-centre)@south).reshape(p.h.shape)
    p.blend(grade(axis, p.pts).reshape(p.h.shape)-.02, ease((7-p.distance(poly))/6))
    # Restore the Junatie lanes and the northern cycleway below the slab.
    # Roll off outside the openings to meet the exposed carriageway.
    floor = 13.27-.005*s
    edge = np.minimum(t+12.6, 9.6-t)
    p.blend(floor, ease((edge+2.55)/1.55)*ease((35-abs(s))/12))
    for z in (-12.6, 9.6):
        ends = [centre+x*east+z*south for x in (lo, hi)]
        wall(deck, *ends, 12.)
        city.kansi_blocks.append(sh.LineString(ends).buffer(.18))
    return deck


def _velodromi(city, rails):
    parts = [city.streets.by_id[f's{k}'] for k in (413245, 413374)]
    poly = sh.union_all([part.g for part in parts])
    ways = _members(city, (21486415, 82888419), poly)
    a, u, n, length = frame(poly, (1, -.72))
    axis = [*a, *u, length, 20.10, 19.82, 1.24]
    deck = span(ways[0].id, None, poly, axis, .45,
                [(PAVE, f.id, f.g) for f in parts], ways, True)
    deck.p.update(kansi=[], flanks=[])
    for r in rails:
        xy = sh.get_coordinates(poly.intersection(r.line).segmentize(.1))
        if not len(xy) or np.min(grade(axis, xy)-.45-project_rail(r, xy)[2]) < 5.5:
            raise ValueError(f'Check Velodromi soffit on {r.key}')
    p = Patch(city.land, poly.buffer(12).bounds)
    _street(p, rails, 24)
    s = ((p.pts-a)@u).reshape(p.h.shape)
    inside = np.minimum(s, length-s)
    p.blend(grade(axis, p.pts).reshape(p.h.shape)-.025,
            ease((8-p.distance(poly))/6)*ease((8-inside)/5))
    for station in (5, length-5):
        c = a+station*u
        ends = sh.get_coordinates(poly.intersection(sh.LineString([c-8*n, c+8*n])))
        wall(deck, *ends, 11.)
        city.kansi_blocks.append(sh.LineString(ends).buffer(.18))
    return deck


def prepare(city):
    """After ylitys.prepare, before deck profiles and railhead protection."""
    routes = {r.key: r for r in city.routes}
    if not routes.keys() & CONTROLS.keys():
        return
    rails = [routes[k] for k in CONTROLS]
    # In a joint build 6 and 8 supply the common Hämeentie deck and both
    # abutments using the crossfall of the fitted shared rails.
    upper = [_atlantti(city)]
    if '6-0' not in routes:
        upper.append(_junatie(city))
    # A standalone 7 goes around the Tahitinkatu loop, while a through
    # car continues as 9. On that circuit 9 owns both Atlantinsilta runs.
    loop = [0, 0] if '9-0' in routes else [0, 2]
    for deck, expected in zip(upper, (loop, [1, 1])):
        for r, count in zip(rails, expected):
            hit = deck.g.intersection(r.line)
            if (0 if hit.is_empty else sh.get_num_geometries(hit)) != count:
                raise ValueError(f'Recheck {deck.id} spans on {r.key}')
            xy = sh.get_coordinates(hit.segmentize(.2))
            if len(xy) and np.max(abs(grade(deck.get('axis'), xy)+.035-
                                      project_rail(r, xy)[2])) > .09:
                raise ValueError(f'Recheck {deck.id} grade on {r.key}')
    models = [*upper, _velodromi(city, rails)]
    owned = {key for d in models for key in [d.id, *d.get('members')]}
    city.crossings = Layer([d for d in city.crossings if d.id not in owned and
                            owned.isdisjoint(d.get('members', ()))] + models)
    city.land.canals = [d for d in city.land.canals if d.id not in owned] + upper
    for d in models:
        city.shore.by_way.update(dict.fromkeys(d.get('members'), d))
