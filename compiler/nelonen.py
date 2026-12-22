"""Directed line 4 and 10 circuits before vertical fitting."""
import numpy as np
from scipy.ndimage import gaussian_filter1d
from scipy.interpolate import BSpline
from shapely import LineString, Point
from shapely.ops import substring

from .geo import CACHE, points_at, read, xz
from .kierros import LEAD, TAIL, _check_join
from .rail import Alignment

from . import kolmonen, vitolaiturit

CALLS = {'4-0': (22, 'H0421', 'H0127'), '4-1': (23, 'H0127', 'H0417'),
         '10-0': (18, 'H0708', 'H0148'), '10-1': (18, 'H0148', 'H0708')}
LOOP = (53185160, 689915824, 689915755, 689915751, 689915752, 35064845)


def turns(table):
    for key in CALLS:
        table[key] = dict(to=key[:-1]+str(1-int(key[-1])), reverse=False)
    table['4-1']['connector'] = True
    return table


def _loop(incoming, outgoing):
    tracks = read(CACHE/'rails/tracks.geojson')
    ways = {f['properties']['id']: list(map(tuple, f['geometry']['coordinates']))
            for f in tracks['features'] if f['properties']['id'] in LOOP
            and f['properties'].get('railway') == 'tram'
            and f['properties'].get('oneway') == 'yes'}
    if ways.keys() != set(LOOP):
        raise ValueError('Check Merisotilaantori one-way stock')
    path = ways[LOOP[0]]
    for previous, ident in zip(LOOP, LOOP[1:]):
        way = ways[ident]
        joints = set(ways[previous]) & set(way)
        if len(joints) != 1:
            raise ValueError(f'Check Merisotilaantori junction {ident}')
        joint, = joints
        path = path[:path.index(joint)] + way[way.index(joint):]
    line = LineString(path)
    a, b = Point(incoming.coords[-1]), Point(outgoing.coords[0])
    if max(line.distance(a), line.distance(b)) > .01:
        raise ValueError('Check H0417 and H0421 rail cuts')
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
    if not 160 < loop.length < 200 or loop.hausdorff_distance(raw) > .3:
        raise ValueError('Check Merisotilaantori connector fit')

    _check_join(loop, outgoing)
    return loop


def routes(service):
    links = turns({})
    lines = {}
    for key in CALLS:
        data = service[key]
        stops = data['stops']
        if (data['fallback'] or key != f"{data['line']}-{data['direction']}" or
                (len(stops), stops[0]['code'], stops[-1]['code']) != CALLS[key]):
            raise ValueError(f'Recheck full matched service {key}')
        lines[key] = LineString(data['points'])

    loop = _loop(lines['4-1'], lines['4-0'])
    lines['4-1'] = LineString([*lines['4-1'].coords, *list(loop.coords)[1:]])
    # Two source cuts coincide with bends. Fair both sides together.
    for a, b, cut in [('4-1', '4-1', len(service['4-1']['points'])-1),
                      ('10-0', '10-1', len(lines['10-0'].coords)-1)]:
        path = np.array(lines[a].coords if a == b else
                        [*lines[a].coords, *list(lines[b].coords)[1:]])
        window = path[cut-12:cut+13]
        smooth = gaussian_filter1d(window, 2, axis=0)
        if np.max(np.linalg.norm(smooth[6:-6]-window[6:-6], axis=1)) > .2:
            raise ValueError(f'Check bend at {a}')
        window[6:-6] = smooth[6:-6]
        # Keep the outside of the Korppaanmäki bend close to w53185055.
        # The platform ends here just before the turn into the loop.
        if a == '10-0':
            tangent = window[16]-window[12]
            normal = tangent[::-1]*(1, -1)/np.linalg.norm(tangent)
            path[cut-30:cut+11] += .065*np.hanning(41)[:, None]*normal
        if a == b:
            lines[a] = LineString(path)
        else:
            lines[a], lines[b] = LineString(path[:cut+1]), LineString(path[cut:])
    result = {}
    for key in CALLS:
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


_SHARED = ('H0101', 'H0102', 'H0103', 'H0104', 'H0105', 'H0106', 'H0107', 'H0108', 'H0109',
           'H0110', 'H0112', 'H0113', 'H0114', 'H0133', 'H0134', 'H0135', 'H0136', 'H0137',
           'H0401', 'H0402', 'H0403', 'H0404', 'H0405', 'H0406', 'H0407', 'H0408', 'H0409',
           'H0410', 'H0411', 'H0412', 'H0701', 'H0702')
# OSM platform way, YLRE part, offsets from projected HSL stop and width in metres.
_EDGES = {
    'H0421': (87260335, 201128, -35, 13.9, 2.5),
    'H0414': (0, 48594, -17.9, 15, 3.35),
    'H0111': (28579616, 51796, -63.6, 9, 1.9),
    'H0115': (27169290, 56553, -16, 18.3, 2.25),
    'H0117': (28578340, 56294, -23.6, 13.6, 3.51),
    'H0119': (28578341, 56295, -20, 12.8, 1.97),
    'H0121': (86750026, 55774, -24, 11.9, 1.99),
    'H0123': (86750021, 91773, -26.3, 11, 1.92),
    'H0125': (0, 91802, -25.7, 13.5, 2.5),
    'H0127': (0, 49153, -32, 8, 1.62),
    'H0126': (0, 47612, -26, 11, 2.47),
    'H0124': (86745296, 91787, -26, 10.9, 1.97),
    'H0122': (86750023, 55803, -29.2, 7, 1.96),
    'H0120': (28578342, 56296, -26.4, 6.7, 2.87),
    'H0118': (28578339, 56293, -22.7, 13.5, 2.29),
    'H0116': (28549753, 56554, -21, 13.5, 2.25),
    'H0413': (0, 48593, -24, 21, 2.45),
    'H0415': (689915748, 48675, -29, 12.8, 2.3),
    'H0417': (0, 48677, -31.5, 2.1, 3),
    'H0708': (28323096, 460591, -22.9, 14, 1.6),
    'H0705': (0, 46356, -26, 10.4, 3.39),
    'H0703': (28586044, 46041, -35, 10.5, 1.66),
    'H0139': (28549529, 51199, -32.4, 1.9, 2.61),
    'H0141': (1158275943, 55444, -39.6, 10, 2.5),
    'H0143': (79053780, 51257, -20.4, 7.1, 1.93),
    'H0145': (0, 29267, -28.7, 4.5, 3.03),
    'H0148': (88146894, 32364, -19.35, 6.05, 2.53),
    'H0146': (171810277, 29266, -22, 11.3, 1.97),
    'H0144': (171810276, 51258, -17.5, 9, 2.31),
    'H0142': (1158275942, 559470, -45.1, 13, 2.09),
    'H0140': (28549525, 51146, -25.3, 2.8, 2.56),
    'H0138': (28549555, 48847, -22.9, 9.1, 3.03),
    'H0704': (28842852, 46040, -33.5, 12.5, 2.09),
    'H0706': (0, 460301, -25.5, 6, 1.81),
}
PLATFORMS = {
    code: dict(length=round(b-a, 3), width=width,
               midOffset=round((a+b)/2-kolmonen._shift(a, b), 3),
               way=[f'w{way}'] if way else [])
    for code, (way, _, a, b, width) in _EDGES.items()
}
_prior = {**kolmonen.PLATFORMS, **vitolaiturit.PLATFORMS}
PLATFORMS.update({code: _prior[code] for code in _SHARED})


def correct(key, code, side, station, lead):
    if key not in CALLS or code not in PLATFORMS:
        return side, station
    if code in _EDGES:
        _, _, a, b, _ = _EDGES[code]
        return 1, station + kolmonen._shift(a, b)
    if code in kolmonen.PLATFORMS:
        return kolmonen.correct('3-0', code, side, station, lead)
    return vitolaiturit.correct('5-0', code, side, station, lead)


# Station including lead, local x/z, radius, rail N2000, slope, OSM structure.
# Dry bank samples replace zero-valued water cells. Baana shares the 2/3 slab.
CONTROLS = {
    '4-0': [
        (1077, 670, 170.9, 14, 4.56, -.010, 'w203854915'),
        (2636, -607.6, -273.1, 13, 9.46, .012, 'w4253744'),
        (6588, -3150.2, -2867.2, 10, 3.73, 0, 'w1196555233'),
        (6665, -3221, -2897.3, 14, 3.65, -.004, 'w41284830')],
    '4-1': [
        (1284, -3222.7, -2894.5, 14, 3.65, .004, 'w41284830'),
        (1360, -3152.7, -2865.1, 10, 3.73, 0, 'w1196555233'),
        (5312, -609.9, -270.8, 13, 9.46, -.012, 'w4253744'),
        (6872, 668.2, 173.4, 14, 4.56, .010, 'w203854915')],
    '10-0': [
        (1679, -607.8, -273.5, 13, 9.46, .012, 'w4253744'),
        (5150, -2467.8, -3069.7, 15, 13.72, -.008, 'w1103647933'),
        (6255, -2913.9, -3941.9, 11, 3.18, -.003, 'w1315510717')],
    '10-1': [
        (564, -2913, -3937.5, 11, 3.18, .003, 'w1315510717'),
        (1661, -2470.8, -3070.3, 15, 13.72, .008, 'w1103647933'),
        (5135, -610.2, -271.5, 13, 9.46, -.012, 'w4253744')],
}

# Structure, street, line, slab depth and upper bridge members. For land
# crossings the last tuple gives the lower way, half width and floor ties.
_SPANS = (
    ('w41284830', 'Paciuksenkatu', '4', .5,
     (28578343, 19851096, 19851092, 19851094, 19851098, 26448246), None),
    ('w1315510717', 'Korppaanmäentie', '10', .5,
     (28578951, 28578953, 19850957, 41226304, 88146884), None),
    ('w1196555233', 'Paciuksenkatu', '4', .43, (), ('w385796113', 4.7, .04, .02)),
    ('w1103647933', 'Mannerheimintie', '10', .64, (), ('w16732727', 8.6, 7.07, 7.49)),
)


# Follow the Helsinki surface polygons all the way to each extended end.
# Crossing ways on layer -1 and the lower pavements only belong to the ground.
_UPPER = {
    'w1196555233': (637059, 637061, 56310, 56321, 56463, 56320, 251577,
                    637063, 56275, 56269, 56270),
    'w1103647933': (90853, 90852, 90892, 90891, 90850, 55288, 48775, 48777,
                    51174, 51652, 51668, 51138, 51148, 55446),
    'w41284830': (49200, 55622, 49197, 49198, 49199, 49195, 49191, 49193, 49194),
    'w1315510717': (29280, 29281, 56618, 91603, 29265, 51656, 91614, 91623,
                    29262, 51237),
}


def upper_lanes(key, poly, streets, members):
    from .vallila import paths
    from .layout import ASPHALT_CYCLE, ROAD

    for kind, source, patch in paths(poly, streets, members, _UPPER[key]):
        # The reserved strip continues in light machine-laid asphalt on both banks.
        if source == 's56275' and kind == ROAD:
            kind = ASPHALT_CYCLE
        yield kind, source, patch


def _cut(city, deck, tunnel, sample):
    from .landings import Patch, ease
    from .vallila import wall

    key, width, left, right = tunnel
    way = city.ways.by_id[key]
    if way.get('tunnel') != 'yes':
        raise ValueError(f'Check underpass {key}')
    a, b = np.array(way.g.coords)[[0, -1]]
    if key == 'w385796113':
        # The adjacent pedestrian way shares this opening.
        a, b = (np.array([a, b])+np.array(city.ways.by_id['w1196555235'].g.coords)[[0, -1]])/2
    length = np.linalg.norm(b-a)
    u = (b-a)/length
    n = u[::-1]*(-1, 1)
    p = Patch(city.land, deck.g.buffer(12).bounds)
    s = ((p.pts-a)@u).reshape(p.h.shape)
    t = ((p.pts-a)@n).reshape(p.h.shape)
    floor = left+(right-left)*s/length
    p.blend(sample(p.pts).reshape(p.h.shape)-.02, ease((5-p.distance(deck.g))/4))
    p.blend(floor, ease((width+2.2-abs(t))/2)*ease((np.minimum(s, length-s)+6)/4))
    for sign in (-1, 1):
        ends = [a+sign*width*n, b+sign*width*n]
        wall(deck, *ends, min(left, right)-.2)
        city.kansi_blocks.append(LineString(ends).buffer(.18))


def prepare(city):
    """After kanava and ylitys, before railhead protection and city export."""
    import shapely as sh
    from shapely.affinity import translate
    from . import kanava
    from .geo import Layer
    from .vallila import frame, span

    routes_by_key = {r.key: r for r in city.routes}
    if not CALLS.keys() <= routes_by_key.keys():
        return
    ways = city.ways.by_id
    models = []
    for key, name, line, depth, ids, tunnel in _SPANS:
        rails = [routes_by_key[line+suffix] for suffix in ('-0', '-1')]
        members = [ways['w'+str(i)] for i in ids]
        poly = sh.Polygon(ways[key].g)
        if not poly.is_valid or any(r.line.intersection(poly).length < 8 for r in rails):
            raise ValueError(f'Check crossing {key}')
        direction = np.subtract(*np.array(rails[0].line.intersection(poly).coords)[[-1, 0]])
        # Continue over the one-metre terrain triangles behind the retaining
        # walls. The lower footpaths keep their surveyed cross section.
        u = direction/np.linalg.norm(direction)
        poly = sh.union_all([poly, translate(poly, *(3*u)), translate(poly, *(-3*u))])
        a, u, n, length = frame(poly, direction)
        axis, sample = kanava._surface(rails, a, u, n, length)
        deck = span(key, name, poly, axis, depth, upper_lanes(key, poly, city.streets, members),
                    members, True, sample)
        if tunnel:
            _cut(city, deck, tunnel, sample)
        else:
            kanava._land(city, deck, sample, a, u, n)
            kanava._coping(city.land, deck, sample, a, u, n)
        models.append(deck)

    # Kanavakatu is already registered by the shared 5/4 crossing.
    owned = {key for m in models for key in [m.id, *m.get('members')]}

    def retain(d):
        return d.id not in owned and owned.isdisjoint(d.get('members', ()))

    city.crossings = Layer([d for d in city.crossings if retain(d)]+models)
    city.shore.layer = Layer([d for d in city.shore.layer if retain(d)]+models)
    city.shore.by_way.update({k: m for m in models for k in m.get('members')})
    city.land.canals = [d for d in city.land.canals if retain(d)]+models


def approaches(city):
    """Carry the lower streets past both slab ends, after upper rail protection."""
    from .landings import Patch, ease

    _link(city)
    _underpasses(city)
    for _, _, _, _, _, tunnel in _SPANS:
        if not tunnel:
            continue
        key, width, left, right = tunnel
        a, b = np.array(city.ways.by_id[key].g.coords)[[0, -1]]
        bike = key == 'w385796113'
        if bike:
            a, b = (np.array([a, b])+np.array(city.ways.by_id['w1196555235'].g.coords)[[0, -1]])/2
        length = np.linalg.norm(b-a)
        u = (b-a)/length
        n = u[::-1]*(-1, 1)
        p = Patch(city.land, LineString([a, b]).buffer(28).bounds)
        s = ((p.pts-a)@u).reshape(p.h.shape)
        t = ((p.pts-a)@n).reshape(p.h.shape)
        if bike:
            # The original channel was below the sea plane. Tie the two
            # running surfaces to the dry banks without filling the bay.
            level = np.interp(s, [-15, 0, length, length+13], [.83, .46, .44, .75])
            longitudinal = ease((s+17)/8)*ease((length+15-s)/7)
            apron = width+.2
        else:
            # Tilkanvierto. The DEM catches the upper street at both mouths.
            # Continue the underpass grade to the actual roadway beyond it.
            level = np.interp(s, [-24, 0, length, length+13], [6.58, left, right, 8.29])
            longitudinal = ease((s+25)/6)*ease((length+17-s)/6)
            apron = width+.1
        # Do not drag a second trench through the previously fitted banks.
        # Inside the barrel, the retaining wall already hides the outer lip.
        edge = np.minimum(s, length-s)
        side = 1.1 + (0.8 if bike else 1.2)*ease((-edge-1)/7)
        if bike:
            t = t-np.interp(s, [-16, 0, length, length+15], [2, 0, 0, -1.6])
        p.blend(level, longitudinal*ease((apron+side-abs(t))/side))


def _underpasses(city):
    """Sort overlapping pavement by level within the two underpasses."""
    from .geo import Feature, Layer, area_only
    from .layout import ASPHALT_WALK, ASPHALT_CYCLE

    # The upper road and median still need their complete polygons in
    # upper_lanes. On the lower lattice keep the city's actual lane edges.
    fill = []
    for key, width, ids in (
        ('w385796113', 8, (537808, 537809)),
        ('w16732727', 16, (636825, 617798, 48905, 48910, 617788, 636829, 636831, 636833, 636835)),
    ):
        window = city.ways.by_id[key].g.buffer(width)
        for i in ids:
            f = city.surfaces.by_id['s'+str(i)]
            g = area_only(f.g.intersection(window))
            if g.is_empty:
                raise ValueError(f'Check lower pavement {f.id}')
            # The tunnel paths are recorded as park walks in YLRE.
            # Use their specific asphalt surfaces and modes from OSM.
            mat = {537808: ASPHALT_CYCLE, 537809: ASPHALT_WALK}.get(i, f.get('material'))
            fill.append(Feature('under-'+f.id, g, dict(f.p, priority=17, material=mat)))
    city.surfaces = Layer([*city.surfaces, *fill])
    city.counts['surfaces'] = len(city.surfaces)


def _link(city):
    """The one-storey glass connector over Tilkanvierto has no ground storeys."""
    import shapely as sh
    feature = city.buildings.by_id['b794033']
    if feature.get('ratu') != 65226 or feature.get('floors') != 1:
        raise ValueError('Recheck Tilkanvierto 4 connector')
    spans = [city.ways.by_id['w'+str(i)].g
             for i in (655705572, 655705570, 655705574, 674128809, 674128812)]
    if not all(feature.g.intersects(line) for line in spans[:3]):
        raise ValueError('Recheck Tilkanvierto road and pavements')
    # Two end returns and a bent at the change of alignment. Positions are
    # inferred from the surveyed outline, leaving the mapped passages clear.
    piers = sh.union_all([feature.g.intersection(sh.box(-2450, lo, -2435, hi))
                          for lo, hi in [(-3109, -3107.4), (-3083.0, -3081.6), (-3064.6, -3063)]])
    if len(piers.geoms) != 3 or piers.distance(sh.union_all(spans)) < .85:
        raise ValueError('Recheck Tilkanvierto supports')
    city.tilkka_piers = piers


def tilkka_mesh(mesh, piers):
    from .geo import Feature
    from .verkko import shell
    # The survey base slopes by 14 cm. Level its buried feet before using
    # the standard covered-passage builder. Keep the 18.70 m roof intact.
    if not np.all((mesh[:, :, 1] < 8.3) | (mesh[:, :, 1] > 18.6)):
        raise ValueError('Recheck Tilkanvierto shell levels')
    clean = mesh.copy()
    clean[:, :, 1] = np.where(mesh[:, :, 1] < 8.3, 7.55, mesh[:, :, 1])
    return shell(Feature('b794033', piers, {'soffit': 14.85}), clean)
