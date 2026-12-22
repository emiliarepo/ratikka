"""Physical crossings on the fitted 2/3 circuit. See docs/track-evidence.md."""
import numpy as np
import shapely as sh

from .crossings import grade
from .geo import Layer
from .kierros import ORDER
from .landings import Patch, ease
from .layout import PAVE, ROAD, STONE
from .terrain import project_rail
from .vallila import frame, span, wall

# YLRE part, deck ID, upper OSM ways, direction, N2000 ties, rise and depth.
EAST = (.97376, -.2276)
SPANS = (
    (570171, 'w385257578', (134200251,), (-75, -117), 11.65, 10.46, 2.20, .52),
    (43477, 'w15242092', (15242092, 52098517), EAST, 23.88, 23.78, .12, .39),
    (43300, 'w12764878', (12764878, 26345870, 26345865, 26345866, 60431351),
     (.2276, .97376), 22.53, 22.48, .08, .39),
    (640147, 'w358243282', (358243282, 469962766, 24253733, 28477304),
     EAST, 32.82, 32.65, .12, .42),
)


def _street(p, rails, width):
    """Keep the two street rails and their crossfall under an elevated return."""
    samples = np.array([project_rail(r, p.pts) for r in rails])
    d, _, h = samples[np.argmin(samples[:, 0], axis=0), :, np.arange(len(p.pts))].T
    p.blend((h-.035).reshape(p.h.shape), ease((width-d.reshape(p.h.shape))/3))


def _approaches(poly, direction, west, east):
    """Extend only the outer edges of a paired walk, retaining its light wells."""
    a, u, _, length = frame(poly, direction)

    def extend(xy):
        s = (xy-a)@u
        shift = np.where(s < .02, -west, np.where(s > length-.02, east, 0))
        return xy+np.outer(shift, u)

    return sh.transform(poly, extend)


def _opastinsilta(city, poly, direction):
    # The registry footprint of Opastinsilta 12 includes the bridge.
    # After clipping for tram clearance a generic eight-storey extrusion
    # would seal both carriageways and both upper walks. Retain the actual
    # office east of the connector and let s640147 own the shared volume.
    office = city.buildings.by_id['b739658']
    a, u, n, _ = frame(poly, direction)
    connector = sh.Polygon([a+s*u+t*n for s,t in
                            ((-1,-8), (38.35,-8), (38.35,8), (-1,8))])
    if (office.get('ratu') != 3983 or office.get('mesh_count')
            or not 300 < office.g.intersection(connector).area < 550):
        raise ValueError('Recheck Opastinsilta 12 and Ratapihantie clearance')
    cut = office.cut(connector)
    city.buildings = Layer(cut if f is office else f for f in city.buildings)
    # Meet the closed façades of Tripla and the office at deck level.
    return _approaches(poly, direction, 1.48, .35)


def _upper(city, rails, part, key, ids, direction, ya, yb, rise, depth):
    street = city.streets.by_id[f's{part}']
    poly = street.g
    members = [city.ways.by_id[f'w{i}'] for i in ids]
    if (not poly.is_valid or poly.geom_type != 'Polygon' or
            any(m.get('bridge') != 'yes' or m.g.intersection(poly.buffer(.6)).length < 1 for m in members)):
        raise ValueError(f'Recheck elevated walks at {key}')
    # In a streets-only model there are no façade thresholds to meet.
    enclosed = part == 640147 and getattr(city, 'buildings', None) is not None
    if enclosed:
        poly = _opastinsilta(city, poly, direction)
    if part == 43477:
        # s43469 / s100492 and s43478 / s43479 continue the paired walks.
        # Carry their landings past w79613412 and w80861355 below.
        poly = _approaches(poly, direction, 6.5, 8.)
    a, u, n, length = frame(poly, direction)
    axis = [*a, *u, length, ya, yb, rise]
    material = STONE if members[0].get('surface') == 'paving_stones' else PAVE
    model = span(key, members[0].get('name'), poly, axis, depth,
                 [(material, street.id, poly)], members, True, lambda xy: grade(axis, xy))
    # Kansi's existing collector envelope also applies to the low west span.
    model.p.update(kansi=[], flanks=[])
    for hole in poly.interiors:
        xy = sh.get_coordinates(hole.segmentize(1.7))
        model.p['flanks'].append(np.column_stack((
            xy[:, 0], grade(axis, xy), xy[:, 1], np.ones(len(xy)))).round(3).tolist())

    below = [r for r in rails if r.line.intersects(poly)]
    if not below:
        raise ValueError(f'Missing tram under {key}')
    for r in below:
        xy = sh.get_coordinates(r.line.intersection(poly).segmentize(.1))
        if np.min(grade(axis, xy)-depth-project_rail(r, xy)[2]) < 5:
            raise ValueError(f'Check {key} soffit over {r.key}')

    p = Patch(city.land, poly.buffer(18 if part == 43477 or enclosed else 12).bounds)
    s = (p.pts-a)@u
    inside = np.minimum(s, length-s).reshape(p.h.shape)
    # Clear the raster deck while retaining the hills away from the tramway.
    if part == 43477 or enclosed:
        # Keep both carriageways and the ground-level crossing on the
        # lower street grade. The DEM also contains the upper cycleway.
        across = abs((p.pts-a)@n).reshape(p.h.shape)
        floor = project_rail(below[0], p.pts)[2].reshape(p.h.shape)-.035
        bank = ease((inside+6)/5) if enclosed else ease((inside+1)/4)
        p.blend(floor, ease((19-across)/7)*bank)
    else:
        _street(p, below, 14)
    if not enclosed:
        # Open ends including the skewed pavements at Auroransilta.
        distance = p.distance(poly)
        landing = grade(axis, p.pts).reshape(p.h.shape)-.025
        p.blend(landing, ease((9-distance)/6)*ease((5.5-inside)/2.5))
    # Recess the abutments behind the shoulders. Split them at light wells
    # and keep the ground barriers clear of all running paths.
    recess = 6 if part == 43477 else 3.8
    ends = (1.5, length-.45) if enclosed else (recess, length-recess)
    for station in ends:
        c = a+station*u
        section = poly.intersection(sh.LineString([c-20*n, c+20*n]))
        if enclosed and station == ends[1]:
            # Keep two wings either side of the eastern entrance.
            section = section.difference(sh.LineString([c-u, c+u]).buffer(1.25))
        for line in sh.get_parts(section):
            if line.length < .1:
                continue
            if any(line.distance(r.line) < 2.6 for r in city.routes):
                raise ValueError(f'Check abutment at {key}')
            xy = np.array(line.coords)[[0, -1]]
            levels = grade(axis, xy)
            panel = np.column_stack((xy[:, 0], levels, xy[:, 1]))
            model.p['kansi'].append([*panel.tolist(), float(levels.min()-8)])
            city.kansi_blocks.append(line.buffer(.18))
    return model


def _baana(city, rails):
    """A street slab across the cycle cut. The tunnel way stays on the floor."""
    tunnel = city.ways.by_id['w4253744']
    if tunnel.get('tunnel') != 'yes' or tunnel.get('layer') != '-1':
        raise ValueError('Recheck Baana tunnel')
    a, b = np.array(tunnel.g.coords)[[0, -1]]
    length = np.linalg.norm(b-a)
    u = (b-a)/length
    n = u[::-1]*(-1, 1)
    poly = sh.Polygon([a-6*n, b-6*n, b+6*n, a+6*n])
    axis = [*((a+b)/2-6*n), *n, 12., 9.34, 9.46, .01]
    deck = span(tunnel.id, 'Mannerheimintie', poly, axis, .65,
                [(ROAD, tunnel.id, poly)], [], True)
    for r in rails:
        xy = sh.get_coordinates(r.line.intersection(poly).segmentize(.1))
        if not len(xy) or np.max(abs(grade(axis, xy)+.035-project_rail(r, xy)[2])) > .09:
            raise ValueError(f'Recheck Baana deck below {r.key}')
    p = Patch(city.land, poly.buffer(12).bounds)
    t = np.abs((p.pts-a)@n).reshape(p.h.shape)
    s = ((p.pts-a)@u).reshape(p.h.shape)
    ends = np.minimum(s, length-s)
    p.blend(grade(axis, p.pts).reshape(p.h.shape), ease((10-t)/3)*ease((ends+2)/2))
    p.blend(4.26+.02*s/length, ease((5.5-t)/1.8)*ease((ends+10)/6))
    for side in (-1, 1):
        offset = 3.25*side*n
        wall(deck, a+offset, b+offset, 4.)
        city.kansi_blocks.append(sh.LineString([a+offset, b+offset]).buffer(.18))
    return deck


def prepare(city):
    """Run after kansi, pasilansilta and rata, before protecting railheads."""
    routes = {r.key: r for r in city.routes}
    if not routes.keys() & set(ORDER):
        return
    rails = [routes[k] for k in ORDER]
    models = [_upper(city, rails, *row) for row in SPANS]
    # Rata's two railway slabs stay intact. Its lower street was flat at +9.14.
    _street(Patch(city.land, (-763, -2635, -617, -2525)), rails[2:], 14)
    deck = _baana(city, rails[:2])
    models.append(deck)
    # north.supported samples this list at the running level, above the cut.
    city.land.canals = [d for d in city.land.canals if d.id != deck.id] + [deck]
    owned = {k for m in models for k in [m.id, *m.get('members')]}
    city.crossings = Layer([d for d in city.crossings if d.id not in owned
                            and owned.isdisjoint(d.get('members', ()))] + models)
    for m in models:
        city.shore.by_way.update(dict.fromkeys(m.get('members'), m))
