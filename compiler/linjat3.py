"""Street ties in Kallio. Coordinates in local metres, levels in N2000."""
import numpy as np
from shapely import Point, Polygon

from .landings import Patch, ease


def _siltasaari(city):
    # The 2021 survey sees both open excavations, down below sea level.
    # Trace the finished hill between b878828 (2023) and b879253 (2024).
    p = Patch(city.land, (146, -1371, 264, -1267))
    x, z = p.x, p.z
    centre = np.interp(z, [-1370, -1360, -1340, -1300, -1280, -1270],
                       [14.14, 13.60, 11.77, 7.87, 5.94, 5.40])
    u = x - 203 - .052*(z+1340)
    # From the south pavement of Kolmas linja down to the corner. The
    # centreline is steeper than Kolmas linja. Let their crossfall reverse.
    east = centre - np.maximum(0, u-5)*np.interp(
        z, [-1364, -1343, -1326, -1302, -1280], [.033, .018, .014, .005, -.011])
    # Meet the intact pavement on the last metres before the tracks.
    east -= .36*ease((x-246)/14)*ease((-1320-z)/9)
    # w1502195150 descends into the recessed entry. Preserve the landings
    # and a short inclined transition, distinct from the through pavement.
    entry = ease((x-211.5)/4)*ease((z+1342)/5)*ease((-1326-z)/5)
    east -= .85*entry*ease((226-x)/6)
    # Southern frontage on Toinen linja and northern service passage.
    west = centre - np.maximum(0, -u-6)*np.interp(
        z, [-1338, -1320, -1305, -1285, -1270], [.027, .022, .009, -.012, -.018])
    target = np.where(u > 0, east, west)
    office = city.buildings.by_id['b878828'].g
    shops = city.buildings.by_id['b879253'].g.convex_hull
    # The adjacent work pit also reaches the Toinen linja kerb.
    office = office.union(Point(153, -1308).buffer(3.2))
    distance = np.minimum(p.distance(office), p.distance(shops))
    weight = ease((5-distance)/2.5)*ease((p.clearance()-6)/5)
    # Both cuts extend under the LoD2 floors. Let the usual footprint
    # classification see those floors at street level.
    p.blend(np.maximum(p.h, target), weight)
    # A small mound remains in the staggered corner of s489647.
    corner = ease((4-abs(x-198))/2)*ease((7-abs(z+1285))/3)
    p.blend(centre, corner)


def _kaarlenkatu(city):
    # w37101057 follows the Agricolankatu 15 terrace above Kaarlenkatu. The urban
    # survey and rail conditioning pull its outer edge down toward the tram.
    # Keep the rise in the bank behind s163674 and clear of w30240570.
    p = Patch(city.land, (279, -1730, 306, -1607))
    x, z = p.x, p.z
    wall = 299.08 + .052*(z+1714.08)
    upper = np.interp(z, [-1730, -1713, -1680, -1655, -1635, -1620, -1608],
                      [25.1, 25.56, 25.77, 25.78, 25.53, 24.7, 23.54])
    weight = ease((x-279)/9)*ease((z+1730)/15)*ease((-1608-z)/10)
    p.blend(np.maximum(p.h, upper), weight*ease((wall-x)/1.8))
    # Contain the metre-lattice transition under the wall. Its outer
    # edge follows the surveyed stone face. Keep the lower walk open.
    def face(z):
        return 299.43 + .052*(z+1714.08)
    city.kansi_blocks.append(Polygon([
        (face(-1727), -1727), (face(-1612), -1612),
        (face(-1612)-2.4, -1612), (face(-1727)-2.4, -1727)]))


def _helsinginkatu(land):
    # Three isolated pits on otherwise continuous paved surfaces. Tie the
    # flanks to undamaged grades in the same row. Keep raised tree beds.
    for left, north, right, south in ((273, -1892, 281, -1883),
                                      (310, -1886, 317, -1877),
                                      (295, -1922, 305, -1910)):
        p = Patch(land, (left, north, right+1, south+1))
        t = (p.x-left)/(right-left)
        grade = (1-t)*p.h[:, :1] + t*p.h[:, -1:]
        p.blend(np.maximum(grade, p.h), ease(np.minimum(p.z-north, south-p.z)/2))


def _porthaninpuistikko(land):
    # From the lower entrance at w957547851, climb along the driveway
    # to the upper yard. Leave the play area on its own level.
    p = Patch(land, (340, -1496, 366, -1465))
    x, z = p.x, p.z
    along = .619*(x-347.1) - .785*(z+1473.7)
    across = .785*(x-347.1) + .619*(z+1473.7)
    apron = np.interp(along, [-3, 0, 18, 22], [18.26, 18.66, 20.86, 21.02])
    width = ease((6+across)/3)*ease((6-across)/3)
    # The approach turns nearly at right angles towards the passage.
    turnout = ease(across/2)*ease((9-across)/3)*ease((4-abs(along))/1.8)
    width = np.maximum(width, turnout)
    apron -= .39*ease((across-1)/6)*ease((6-abs(along))/3)
    p.blend(apron, width*ease((along+4)/3)*ease((24-along)/5))


def _alppirinne(land):
    # The service drive west of w137082075 really does descend. Keep
    # the upper footway on the street side, clear of the stair s67267.
    p = Patch(land, (127, -1834, 135, -1796))
    x, z = p.x, p.z
    wall = 128.7 + .06*(z+1832)
    grade = np.interp(z, [-1834, -1820, -1803, -1797], [18.19, 19.34, 20.91, 21.46])
    mask = ease((x-wall+.45)/1.05)*ease((134-x)/2)*ease((z+1834)/4)*ease((-1797-z)/4)
    p.blend(np.clip(grade-p.h, 0, .48)+p.h, mask)
    # Cap the north pavement along the top of w178119050. Leave its
    # lower courtyard and the stair return at the west end untouched.
    p = Patch(land, (142, -1788, 181, -1779))
    x, z = p.x, p.z
    edge = -1782.4 - .051*(x-141.5)
    grade = np.interp(x, [142, 154, 174, 180], [26.65, 26.98, 28.08, 28.27])
    mask = ease((z-edge+2.35)/2.15)*ease((x-142)/5)*ease((180-x)/5)*ease((-1780-z)/2)
    p.blend(np.maximum(p.h, grade), mask)


def _viipurinkatu(city):
    # w754303561 wraps around a rocky knoll. Trim the intrusion into
    # the asphalt but keep the crown, the yard and its drop to the west.
    p = Patch(city.land, (-104, -2338, -71, -2309))
    driveway = city.ways.by_id['w754303561'].g
    level = np.interp(p.z, [-2334, -2328, -2324, -2316, -2310],
                      [23.49, 23.75, 24.00, 24.88, 25.13])
    weight = ease((4.8-p.distance(driveway))/2.4)*ease((-2310-p.z)/6)
    p.blend(np.minimum(p.h, level), weight)


def prepare(city):
    """Call once for the southern bake after alignment and before street sampling."""
    if not {'3-0', '3-1'} <= {r.key for r in city.routes}:
        return
    for layer, key, x, z in (
        (city.buildings, 'b878828', 194, -1337),
        (city.buildings, 'b879253', 211, -1364),
        (city.streets, 's67122', 242.5, -1340.5),
        (city.streets, 's67110', 176.5, -1286.5),
        (city.ways, 'w1502195150', 213, -1335.5),
        (city.streets, 's163674', 299, -1714),
        (city.streets, 's489760', 298.4, -1727),
        (city.ways, 'w754303561', -98.09, -2324.53),
        (city.ways, 'w37101057', 293.8, -1674.8),
        (city.streets, 's76877', 314, -1881),
        (city.ways, 'w957547850', 347.1, -1473.7),
        (city.ways, 'w137082075', 130.5, -1802.1),
        (city.ways, 'w178119050', 174.5, -1784.1),
    ):
        f = layer.by_id.get(key)
        if f is None or f.g.distance(Point(x, z)) > 1:
            raise ValueError(f'Recheck Kallio street tie at {key}')
    if city.streets.by_id['s163674'].get('alatyyppi') != 'Tukimuuri':
        raise ValueError('Recheck Kaarlenkatu retaining wall')
    _siltasaari(city)
    _kaarlenkatu(city)
    _helsinginkatu(city.land)
    _porthaninpuistikko(city.land)
    _alppirinne(city.land)
    _viipurinkatu(city)
