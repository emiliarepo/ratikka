"""Separate the Kluuvi exit and Vuorikatu sublevels from adjacent streets and paths."""
import numpy as np
from shapely import Polygon, box

from .geo import Feature, Layer, X0, Z0
from .layout import CAST_ROAD, STONE
from .terrain import smooth


def upper(z):
    # N2000, from the street north and south of the ramp and the west pavement.
    return np.interp(z, [-305, -300, -290, -280, -272, -266],
                     [5., 5.08, 5.36, 5.79, 6.24, 6.65])


def lower(z):
    return np.interp(z, [-300, -296, -275, -272], [5.08, 4.81, 2.92, 2.72])


def grade(land):
    # The DEM captured the excavation for b878747. Its finished base is at
    # +8.92, with the west park path about a metre above the east pavement.
    # Extend the fill under both neighbouring foundations to avoid a scarp
    # on w23556211, including the seam between tiles 0_-3 and 0_-2.
    x, z = np.meshgrid(np.arange(20, 78), np.arange(-402, -330))
    at = np.s_[-402-Z0:-330-Z0, 20-X0:78-X0]
    area = land.h[at]
    west = np.interp(z, [-397, -381, -365, -348], [9.97, 9.96, 10.04, 10.15])
    east = np.interp(z, [-397, -384, -366, -354, -341], [9., 9.25, 9.11, 8.98, 9.13])
    target = west + (east-west)*np.clip((x-32)/39, 0, 1)
    w = smooth((x-20)/11)*smooth((77-x)/6)*smooth((z+402)/7)*smooth((-331-z)/15)
    land.put(at, area+(np.maximum(area, target)-area)*w)

    # Recover the grade either side of the -1 flight w303856353. Leave the
    # north stairs, their recessed lobby and the top landing untouched.
    rows = land.h[-147-Z0:-126-Z0, 85-X0:92-X0]
    land.put(np.s_[-147-Z0:-126-Z0, 86-X0:91-X0], rows[:, :1] + (rows[:, -1:] - rows[:, :1])*np.arange(1, 6)/6)

    # w339719038 is at street level. w1549413247 rises from w1321510987.
    # Confine the one-cell transitions to the retaining walls and portal.
    x, z = np.meshgrid(np.arange(157, 181), np.arange(-305, -265))
    at = np.s_[-305-Z0:-265-Z0, 157-X0:181-X0]
    area = land.h[at]
    w = smooth((x-157)/5)*smooth((180-x)/6)*smooth((z+305)/5)*smooth((-266-z)/5)
    # The upper and lower lanes both bend east at the portal. Move the
    # buried transition one lattice cell east under the wider west cheek.
    west = np.where(z >= -280, 168, 167)
    target = np.where((x>=west)&(x<=172)&(z>=-300)&(z<=-272), lower(z), upper(z))
    land.put(at, area+(target-area)*w)


def prepare(city):
    grade(city.land)
    # Complete the paved court and the gaps over and beside both structures.
    additions = [
        Feature('w23556211-court', Polygon([(33, -346), (71, -347.5), (71, -360),
                                            (33, -358)]), dict(material=STONE, priority=10)),
        Feature('w303856353-apron', box(84, -149, 94, -122.8), dict(material=STONE, priority=19)),
        Feature('w1549413247-bed', box(166.5, -300, 172.5, -271.5), dict(material=CAST_ROAD, priority=19)),
        Feature('w1549413247-walk', box(172.5, -300, 176, -267), dict(material=STONE, priority=19)),
    ]
    city.surfaces = Layer([*city.surfaces, *additions])
    city.counts['surfaces'] = len(city.surfaces)


def exclude(blocks):
    # Neither the enclosed stair nor the exit (foot=no) is a through footway.
    blocks[-300-Z0:-270-Z0, 166-X0:174-X0] = True
    blocks[-145-Z0:-130-Z0, 87-X0:90-X0] = True


def structures():
    """Sloped cuboids, specified as x range, z range, base and top at both ends."""
    parts = []

    def slab(x, r, a, b, y, height, colour):
        lo, hi = y(a), y(b)
        parts.append([x, r, a, b, round(lo, 3), round(hi, 3), height, colour])

    # Wings enclose the entire lateral DEM transition, with a raised coping
    # and steel guarding. Each cross-section follows the upper street.
    for x, r in [(166, 167.45), (171.55, 173)]:
        centre = (x+r)/2
        for a, b in [(-300, -290), (-290, -280), (-280, -272), (-272, -271)]:
            slab(x, r, a, b, lambda z: upper(z)-4, 4.26, 0x918b82)
            slab(x-.035, r+.035, a, b, lambda z: upper(z)+.26, .08, 0xbfb8ab)
            for rise in (.68, 1.04):
                slab(centre-.04, centre+.04, a, b, lambda z: upper(z)+rise, .06, 0x424949)
        for z in range(-300, -270, 2):
            slab(centre-.05, centre+.05, z, z+.09, upper, 1.08, 0x414949)
    # Enclose the extra metre of high ground without narrowing the mouth
    # beyond the western edge of the ramp's measured centre section.
    for a, b in [(-281, -280), (-280, -272), (-272, -271)]:
        slab(167.45, 168, a, b, lambda z: upper(z)-4, 4.26, 0x918b82)
        slab(167.45, 168.035, a, b, lambda z: upper(z)+.26, .08, 0xbfb8ab)
    slab(167.45, 171.55, -273, -271, lambda z: upper(z)-.44, .7, 0x938e86)
    slab(167.45, 171.55, -272.25, -271, lambda z: 2., 3.78, 0x171b1f)
    # Framed glass cover over the second flight, behind the public landing.
    for x, r in [(86.55, 86.8), (89.2, 89.45)]:
        slab(x, r, -145.4, -130.6, lambda z: 10., 1.87, 0x9b8276)
    slab(86.8, 89.2, -145.4, -130.6, lambda z: 10., 1.83, 0x344c56)
    for i in range(13):
        z = -145.4 + i*1.22
        slab(86.67, 89.33, z, z+.08, lambda z: 11.83, .09, 0x697478)
    slab(87.96, 88.04, -145.4, -130.6, lambda z: 11.83, .08, 0x687379)
    return parts


def add_walls(walls):
    """Match the two solid exclusions when polygon collision replaces the raster."""
    for key, tile, x, r, a, b in [
        ('w303856353', (0, -1), 86.55, 89.45, -145.4, -130.6),
        ('w1549413247', (0, -2), 165.96, 173.04, -300, -270.91),
    ]:
        # Both outlines, including the movement halo, fit inside their cell.
        walls[tile].append([key, [[[x, a], [r, a], [r, b], [x, b]]]])
