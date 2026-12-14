"""Short pavement repairs on the northwestern lines and in Käpylä."""
import numpy as np
from scipy.ndimage import gaussian_filter
import shapely as sh

from .geo import Feature, Layer
from .landings import Patch, ease
from .layout import ASPHALT_WALK, GRASS, SETT
from .railcross import at_grade
from .terrain import project_rail


def _metsolantie(city):
    """Keep the mapped short walks across the five Pohjolankatu grass strips."""
    for lawn, key, surface in (
        ('s25345', 'w542136652', 'paving_stones'),
        ('s88241', 'w542136653', 'paving_stones'),
        ('s25500', 'w542136654', 'paving_stones'),
        ('s25498', 'w542136655', 'paving_stones'),
        ('s25502', 'w875414794', 'asphalt'),
    ):
        grass = city.streets.by_id.get(lawn)
        way = city.ways.by_id.get(key)
        walk = city.surfaces.by_id.get(key)
        if grass is None or way is None or walk is None:
            raise ValueError(f'Missing Metsolantie sources {key} or {lawn}')
        # Reuse the compiled width, only giving the missing part precedence
        # over lawn (12). Municipal walks (13) and roads (14) still win.
        g = walk.g.intersection(grass.g)
        if (grass.get('alueen_nimi') != 'Pohjolankatu' or grass.get('material') != GRASS
                or way.get('highway') != 'footway' or way.get('surface') != surface
                or not at_grade(way) or not 4 < g.area < 13
                or not sh.box(130, -5066, 186, -5021).contains(g)
                or city.platforms.touches(g) or city.tracks.touches(g, 3.5)
                or city.bridges.touches(g) or city.crossings.touches(g)):
            raise ValueError(f'Recheck Metsolantie walk {key} through {lawn}')
        for tree in city.trees.near(g, .36):
            g = g.difference(tree.g.buffer(.36))
        mat = SETT if surface == 'paving_stones' else ASPHALT_WALK
        yield Feature(f'{lawn}-{key}', g, dict(material=mat, priority=12.5, path=True, source=key))


def _blend(city, p, grade, weight):
    # Keep every alignment, including non-service track, and independent
    # boarding surfaces out of the taper. Clip long routes before sampling.
    low, high = p.pts.min(axis=0), p.pts.max(axis=0)
    for layer, margin in ((city.tracks, 6), (city.platforms, 2),
                          (city.bridges, 2), (city.crossings, 2)):
        window = sh.box(*(low-margin-2), *(high+margin+2))
        nearby = layer.near(window)
        if nearby:
            mask = sh.GeometryCollection([f.g.intersection(window) for f in nearby])
            weight *= ease((p.distance(mask)-margin)/2)
    p.blend(grade, weight)


def _banks(city, routes):
    # The upper bank on Mäkelänkatu and the lower level on Paciuksenkatu
    # intrude into the outer metre of pavement. Follow the street longitudinally,
    # preserving each stretch's crossfall from the carriageway at 14 m.
    for key, route, start, end, fall, bounds in (
        ('s24841', '1-1', 964, 997, .007, (-157, -4761, -119, -4699)),
        ('s87864', '1-0', 9115, 9192, -.014, (-127, -4799, -80, -4696)),
        ('s120995', '4-1', 1840, 1944, -.038, (-2806, -2554, -2694, -2475)),
    ):
        strip = city.streets.by_id[key].g
        p = Patch(city.land, bounds)
        d, s, y = (a.reshape(p.h.shape) for a in project_rail(routes[route], p.pts))
        grade = y-.035+fall*(d-14)
        weight = ease((6.6-p.distance(strip))/5.8)*ease((d-12)/3)
        weight *= ease((s-start)/8)*ease((end-s)/12)
        for building in city.buildings.near(sh.box(*bounds), 4):
            weight *= ease((p.distance(building.g)-1.6)/1.8)
        _blend(city, p, grade, weight)


def _walks(city):
    # Meet the first descent into Hesperianpuisto from Helsinginkatu.
    # Fill just the hollow before the paths split, above the park wall.
    p = Patch(city.land, (-825, -1460, -799, -1440))
    x, z = p.x, p.z
    grade = 4.945-.099*np.maximum(x+814, 0)-.025*(z+1448)
    weight = ease((x+824)/7)*ease((-800-x)/6)*ease((z+1459)/6)*ease((-1441-z)/5)
    _blend(city, p, np.maximum(p.h, np.minimum(grade, 4.95)), weight)

    # The two walks at Korppaanmäentie meet across a single lattice step.
    # Spread it across the approach without moving the ends of the terrace.
    p = Patch(city.land, (-3001, -4277, -2950, -4223))
    x, z = p.x, p.z
    weight = ease((x+2985)/5)*ease((-2967-x)/5)*ease((z+4261)/9)*ease((-4240-z)/4)
    _blend(city, p, gaussian_filter(p.h, 3.8), weight)

    # Munkkiniemen puistotie 15. Carry the driveway's rise across the
    # pedestrian apron to the surveyed ground floor of b750276 (+3.853).
    p = Patch(city.land, (-3742, -3148, -3713, -3127))
    weight = ease((6-p.distance(city.surfaces.by_id['w1229897180'].g))/4.5)
    weight *= ease((p.z+3147)/5)*ease((-3128-p.z)/4)
    _blend(city, p, np.maximum(p.h, 3.84-.032*(p.z+3128)), weight)


def prepare(city):
    """Run once after meilahti.prepare, before safety checks and Space."""
    routes = {r.key: r for r in city.routes}
    if any(f'{line}-{side}' not in routes for line in ('1', '1T', '4', '8', '10') for side in '01'):
        return
    for layer, key, x, z in (
        (city.streets, 's24841', -139.5, -4721.5),
        (city.streets, 's87864', -100.5, -4739.5),
        (city.streets, 's120995', -2747.5, -2515.5),
        (city.streets, 's52410', -812.5, -1450.5),
        (city.ways, 'w23815392', -814.1, -1447.9),
        (city.streets, 's29272', -2976.5, -4244.5),
        (city.ways, 'w88146886', -2977.6, -4245.5),
        (city.surfaces, 'w1229897180', -3726.5, -3137.5),
        (city.buildings, 'b750276', -3725, -3136),
    ):
        feature = layer.by_id.get(key)
        if feature is None or not feature.g.dwithin(sh.Point(x, z), .5):
            raise ValueError(f'Recheck pavement at {key}')
    links = list(_metsolantie(city))
    city.surfaces = Layer([*city.surfaces, *links])
    city.counts['surfaces'] = len(city.surfaces)
    _banks(city, routes)
    _walks(city)
