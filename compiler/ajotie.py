"""Reviewed street conflicts between YLRE, surface ways and the two ground surveys."""
import numpy as np
from shapely import box

from .geo import Feature, X0, Z0
from .layout import GRASS, ROAD, SETT, main_surface, width
from .terrain import smooth


def hallituskatu(city, mml):
    """Use MML in the Hallituskatu survey depression before fitting street guides."""
    # The city model drops below +2 at the east approach to Mariankatu.
    # MML follows the +9 street through it. Feather below adjacent foundations,
    # retaining any higher municipal elevations and leaving the coast untouched.
    area = np.s_[-54-Z0:13-Z0, 528-X0:602-X0]
    h, reference = city[area], mml[area]
    x, z = np.meshgrid(np.arange(528, 602), np.arange(-54, 13))
    weight = smooth(np.minimum(x-528, 601-x)/9)*smooth(np.minimum(z+54, 12-z)/12)
    h += weight*np.maximum(0, reference-h)


def throats(city):
    """Limit replacements to reviewed YLRE fragments inside the paved approaches."""
    for key, way_id, material, window in (
        ('s70487', 'w949511623', SETT, box(5782, -943, 5789, -917)),
        ('s70454', 'w949511623', GRASS, box(5787, -943, 5790, -917)),
        ('s70456', 'w1158815079', GRASS, box(5809, -943, 5815, -915.8)),
        ('s70458', 'w1158815079', GRASS, box(5796, -943, 5803, -915.8)),
        ('s70488', 'w1158815079', SETT, box(5813, -943, 5821, -917)),
        ('s71829', 'w1005546551', GRASS, box(5539, -557, 5545, -548)),
    ):
        f = city.streets.by_id[key]
        way = city.ways.by_id[way_id]
        if (f.get('material') != material or way.get('surface') != 'asphalt'
                or not main_surface(way) or way.get('layer','0') != '0'
                or way.get('level','0') != '0' or way.get('covered') == 'yes'
                or not f.g.intersects(way.g.intersection(window))):
            raise ValueError(f'Recheck junction sources {key} and {way_id}')
        # At Reposalmentie the entire crossing box between the four zebra
        # crossings is paved, including the transverse light rail passage.
        # At the T junction only bridge the seam within the western road.
        g = f.g.intersection(window)
        if key == 's71829':
            g = g.intersection(way.g.buffer(width(way, way.get('highway'))/2))
        if (city.bridges.touches(g) or city.crossings.touches(g)
                or city.platforms.touches(g) or city.land.sea.touches(g)):
            raise ValueError(f'Recheck street level at {key}')
        yield Feature(f'{key}-{way_id}', g, dict(material=ROAD, priority=12.5,
                                                 road=True, alatyyppi='Ajorata'))
