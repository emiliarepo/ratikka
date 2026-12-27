"""Line 1, 1T, 5T and 9 vertical controls. See docs/track-evidence.md."""
import numpy as np
import shapely as sh

from .crossings import grade
from .terrain import project_rail


def _north(offset):
    return [(2604.5+offset, -606, -269.6, 13, 9.43, .012, 'w4253744'),
            (4448+offset, -518, -1728, 48, 3.08, .002, 'w205152112'),
            (4845+offset, -135.3, -1833.1, 20, 17.58, .009, 'w5236092'),
            (6134.74+offset, 1011.78, -2172.40, 23, 20.44, -.004, 'w28563029'),
            (7671.24+offset, 9.74, -3299.41, 16, 14.67, -.037, 'w21486415')]


def _south():
    return [(2444.23, 7.41, -3296.86, 16, 14.67, .037, 'w21486415'),
            (3977.29, 1008.77, -2173.12, 23, 20.44, .004, 'w26427987'),
            (5264, -135.9, -1836.5, 20, 17.58, -.009, 'w5236092'),
            (5661, -518.5, -1731.9, 48, 3.08, -.002, 'w205152112'),
            (7511.69, -608.4, -267.8, 13, 9.43, -.012, 'w4253744')]


def _out():
    return [(213.54, -1792.9, 2100.1, 21, 5.42, .032, 'w772942444'),
            (306.3, -1869.91, 2048.70, 74, 6.17, -.0035, 'w772942444')]


def _back(station):
    return [(station, -1869.76, 2052.78, 74, 6.17, .0035, 'w772942447'),
            (station+93, -1792.14, 2104.11, 21, 5.42, -.032, 'w772942447')]


# 5T also shares the solved line 5 profile across both kanava decks.
CONTROLS = {
    '1-0': _north(0), '1-1': _south(),
    '1T-0': _north(1014.17), '1T-1': _south(),
    '5T-0': _out(), '5T-1': _back(5849),
    '9-0': _out() + [(1370, -1662, 1201.2, 16, 5.42, .006, 'w648203160'),
                     (7505, -276.1, -3059.6, 13, 24.91, .024, 'w17118436'),
                     (7580, -296.8, -3131.6, 18, 26.65, .006, 'w24552631')],
    '9-1': [(2412, -309.4, -3128.7, 18, 26.6, -.006, 'w26345573'),
            (2487, -292.3, -3055.6, 13, 24.92, -.024, 'w17118436'),
            (8619, -1663.3, 1198.7, 16, 5.42, -.006, 'w495763069')] + _back(9691),
}


def register(bridges, routes, existing):
    """Line 9 follows 12 across both dry ends of Pitkäsilta."""
    base = existing if hasattr(existing, 'keys') else {r.key: r for r in existing}
    for direction, prefix in enumerate(('s', 'r')):
        key = f'9-{direction}'
        if key not in routes:
            continue
        bridge = next(b for b in bridges if b['way'] == 'w34140075')
        ref = base[f'12-{direction}']
        ends = [bridge[prefix+str(i)] for i in range(2)]
        d, station, _ = project_rail(routes[key], ref.pose(ends)[:, [0, 2]])
        if d.max() > .1 or abs(np.diff(ends)[0]-np.diff(station)[0]) > .1:
            raise ValueError(f'Recheck Pitkäsilta on {key}')
        bridge.setdefault('ranges', {})[key] = station.round(4).tolist()


# Route prefixes, OSM members, YLRE panels, positive axis, end levels, crown, depth.
UPPER = (
    (('1-', '1T-'), (23909508,), (355203,), (-13, -58), 9.10, 9.74, 0., .39),
    (('1-', '1T-'), (5236092, 31340848, 31340852), (*range(548294, 548299),
        *range(548303, 548308)), (12, 49), 24.41, 25.82, 0., .87),
    ('9-', (495763069, 648203160), (566164, 566167, 566175, 566176, 566177, 566178),
     (-24, -34), 12.22, 11.63, .54, .52),
    ('9-', (17118436,), (43614,), (42, -10), 30.93, 30.88, .10, .38),
    ('9-', (24552631, 26345573), (43601, 578408, 578409, 578410, 578411, 578412, 578413),
     (42, -10), 32.31, 32.18, .10, .37),
)


def _check(deck, rail, *, below=False, tolerance=.09):
    xy = sh.get_coordinates(deck.g.intersection(rail.line).segmentize(.1))
    if not len(xy):
        raise ValueError(f'Missing {deck.id} crossing on {rail.key}')
    difference = grade(deck.get('axis'), xy)-project_rail(rail, xy)[2]
    if below:
        minimum = {'w24552448': 4.93, 'w24424772': 5.8, 'w21486415': 5.5}.get(deck.id, 5.)
        if np.min(difference)-deck.get('depth') < minimum:
            raise ValueError(f'Check {deck.id} soffit over {rail.key}')
    elif np.max(abs(difference+.035)) > tolerance:
        raise ValueError(f'Check {deck.id} support on {rail.key}')


def cross_paths(poly, members, ways):
    """Keep openings between bridge panels except where a mapped path connects their two sides."""
    from .crossings import walkway_width

    if not poly.interiors or len(members) < 2:
        return poly, members
    outline = sh.Polygon(poly.exterior)
    links = []
    for path in ways.near(poly):
        if (path.get('highway') not in ('cycleway', 'footway', 'path') or path.get('bridge') != 'yes'
                or path.g.geom_type != 'LineString' or not outline.covers(path.g) or poly.covers(path.g)):
            continue
        a, b = path.g.coords[0], path.g.coords[-1]
        same = [w for w in members if w.get('layer', '0') == path.get('layer', '0') and w.id != path.id]
        if any(a in u.g.coords and b in v.g.coords for u in same for v in same if u.id != v.id):
            links.append(path)
    for path in links:
        strip = path.g.buffer(walkway_width(path)/2, cap_style='flat')
        poly = poly.union(strip.intersection(outline))
    return poly, members+links


def _upper(city, rails, ids, parts, direction, start, end, rise, depth):
    from .crossings import lanes
    from .landings import Patch, ease
    from .vallila import frame, span
    from .ylitys import _street

    ways = [city.ways.by_id[f'w{i}'] for i in ids]
    poly = sh.union_all([city.streets.by_id[f's{i}'].g for i in parts])
    if poly.geom_type != 'Polygon':
        poly = poly.buffer(.15, join_style='mitre').buffer(-.15, join_style='mitre')
    if poly.geom_type != 'Polygon' or not poly.is_valid or any(
            w.get('bridge') != 'yes' or w.g.intersection(poly.buffer(.6)).length < 2
            for w in ways):
        raise ValueError(f'Recheck bridge inventory at {ids}')
    poly, ways = cross_paths(poly, ways, city.ways)
    a, u, _, length = frame(poly, direction)
    axis = [*a, *u, length, start, end, rise]
    deck = span(ways[0].id, ways[0].get('name'), poly, axis, depth,
                lanes(poly, city.streets, ways), ways, True)
    deck.p.update(kansi=[], flanks=[])
    for r in rails:
        _check(deck, r, below=True)
    patch = Patch(city.land, poly.buffer(10).bounds)
    s = ((patch.pts-a)@u).reshape(patch.h.shape)
    inside = np.minimum(s, length-s)
    _street(patch, rails, min(15, length*.25))
    patch.blend(grade(axis, patch.pts).reshape(s.shape)-.025,
                ease((7-patch.distance(poly))/6)*ease((6-inside)/4))
    return deck


def _railway(city, rails):
    from .landings import Patch
    from .ylitys import _street

    slab = next(s for s in city.rata['spans'] if s['id'] == 'w205152112')
    rim = np.array(slab['points'])
    poly = sh.Polygon(rim[:, ::2])
    soffit = rim[:, 1].min()-slab['thickness']
    for r in rails:
        xy = sh.get_coordinates(poly.intersection(r.line).segmentize(.1))
        if not len(xy) or soffit-project_rail(r, xy)[2].max() < 5.5:
            raise ValueError(f'Check Helsinginkatu railway clearance on {r.key}')
    _street(Patch(city.land, poly.buffer(10).bounds), rails, 14)


def _canal(city, rail):
    from .terrain import SEA_LEVEL

    for key in ('w26829967', 'w26829981'):
        water = city.ways.by_id[key]
        xy = sh.get_coordinates(water.g.intersection(rail.line))
        if (water.get('tunnel') != 'yes' or water.get('layer') != '-1' or
                len(xy) != 1 or project_rail(rail, xy)[2][0] < SEA_LEVEL+3):
            raise ValueError(f'Check Ruoholahdenkanava {key} under {rail.key}')


def prepare(city):
    """Run after rata, kansi, ylitys, seiska and kanava, before railhead protection."""
    from .geo import Layer

    routes = {r.key: r for r in city.routes if r.key in CONTROLS}
    if not routes:
        return
    decks = city.crossings.by_id
    lower = []
    for key, r in routes.items():
        if key.startswith(('1-', '1T-')):
            lower.append(r)
            _check(decks['w4253744'], r)
            _check(decks['w203860681'], r)
            _check(decks['w21486415'], r, below=True)
        if key.startswith(('1T-', '9-')):
            _canal(city, r)
        if key.startswith(('5T-', '9-')):
            _check(decks['w696192175'], r)
        if key.startswith('5T-'):
            for deck in ('w205322688', 'w203854915'):
                _check(decks[deck], r, tolerance=.115)
        if key.startswith('9-'):
            for deck in ('w24424772', 'w24552448'):
                _check(decks[deck], r, below=True)
    if lower:
        _railway(city, lower)
    models = []
    for prefix, *args in UPPER:
        rails = [r for key, r in routes.items() if key.startswith(prefix)]
        if rails:
            models.append(_upper(city, rails, *args))
    owned = {key for m in models for key in [m.id, *m.get('members')]}
    def retain(d):
        return d.id not in owned and owned.isdisjoint(d.get('members', ()))
    city.crossings = Layer([d for d in city.crossings if retain(d)]+models)
    city.shore.layer = Layer([d for d in city.shore.layer if retain(d)]+models)
    city.shore.by_way.update({k: m for m in models for k in m.get('members')})
