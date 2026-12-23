"""Heights of buildings that have no surveyed shell.

First the height on the map, then the storeys of the map or the register, then nearby
surveyed peers, and only then a guess by floor area.
"""
from bisect import bisect_right
from collections import defaultdict
from math import ceil
import re
from statistics import median

import numpy as np

from .perustus import FITTED, SPECIAL


def storeys(feature):
    floors = feature.get('floors')
    return floors if type(floors) is int and 1 <= floors <= 45 else 0


def construction_year(feature):
    year = feature.get('year')
    return year if type(year) is int and 1500 <= year <= 2030 else None


def fallback(feature):
    floors = storeys(feature)
    if floors:
        return 1.65 + floors*(3.58 if (construction_year(feature) or feature.get('register_year') or 1980)<1945 else 3.08)
    if feature.get('tyyppi') in ('Asuinrakennus','Asuin- ja liikerakennus'):
        return 15.8 if feature.g.area>300 else 7.
    if feature.g.area > 650:
        return 11.
    return 3.8 if feature.g.area<120 else 6.35


def building_height(feature):
    height = feature.get('height_m')
    if type(height) in (float, int) and 1.5 < height < 230:
        return float(height)
    return fallback(feature)


def mapped_heights(source=None):
    """The height tag of every OpenStreetMap building, by building ID. The common extract omits it."""
    from .geo import GEODATA
    source = source or GEODATA/'osm/Helsinki.osm.pbf'
    if not source.is_file():
        return {}
    import osmium
    found = {}
    rows = osmium.FileProcessor(source, osmium.osm.WAY | osmium.osm.RELATION)
    for row in rows.with_filter(osmium.filter.KeyFilter('building')):
        text = re.fullmatch(r'\s*(\d+(?:[.,]\d+)?)\s*m?\s*', row.tags.get('height', ''))
        if text:
            found[('bw' if row.is_way() else 'br')+str(row.id)] = float(text[1].replace(',', '.'))
    return found


def whole_storeys(floors, area, footprint):
    """Storeys for one flat roof over the whole footprint.

    A register and a map count the highest part. When the registered floor area fills far fewer
    storeys, as in a mall with one tower, take those and one more."""
    if floors and area:
        return min(floors, ceil(area/footprint)+1)
    return floors


def record(buildings, register, heights):
    """Give unmeasured buildings the height and storeys that the sources know. Returns counts."""
    from .leikkaus import stations
    from .objects import CUSTOM
    counts = defaultdict(int)
    for f in buildings:
        if f.get('mesh_count') or f.id in SPECIAL or f.id in stations() or f.get('ratu') in FITTED or f.get('ratu') in CUSTOM:
            continue
        known = storeys(f)
        floors, area = register.size(f.g)
        n = whole_storeys(known or floors, area, f.g.area)
        if n and n != known:
            f.p['floors'] = n
            counts['cappedStoreys' if known else 'registeredStoreys'] += 1
            f.p['register_year'] = register.match(f.g)[0]
        height = heights.get(f.id)
        # A height below two metres a storey is a slip, such as the height of the roof alone.
        if height and 1.5 < height < 230 and height >= 2*known:
            f.p['height_m'] = height
            counts['mappedHeight'] += 1
    return counts


ABOVE = 2/3  # Of the height of a house on a slope, over the middle of the ground around it
BUILT_IN = ('bunker', 'garage', 'garages', 'parking')


def hillside(feature, base, height, samples):
    """Height above the low side of a slope, and the storeys that come with it.

    The height on a map or in a register does not say where on the slope it starts. Counted from the
    low corner, a low house drowns in the hill. Real ones have one more storey on the low side."""
    from .leikkaus import stations
    dry = samples[samples > .31]
    if (not len(dry) or feature.get('building') in BUILT_IN or feature.get('tyyppi') == 'Autotalli'
            or feature.get('location') == 'underground' or str(feature.get('layer') or '').startswith('-')
            or feature.get('trimmed') or feature.get('soffit') or feature.id in SPECIAL
            or feature.get('ratu') in FITTED or feature.id in stations()):
        return height, feature.get('floors')
    lift = float(np.median(dry))-base+ABOVE*height-height
    if lift <= 0:
        return height, feature.get('floors')
    floors = storeys(feature)
    return height+lift, floors+round(lift/3.08) if floors else feature.get('floors')


def supported(use, floors):
    return use == 'Asuinrakennus' or (use == 'Autotalli' and floors == 1)


def estimates(buildings, *, holdout=False):
    """Return ID to height. Holdout scores all uses with the target block removed."""
    from .objects import CUSTOM

    peers = defaultdict(list)
    targets = []
    for f in buildings:
        use, year, n = f.get('tyyppi'), construction_year(f), storeys(f)
        if not isinstance(use, str) or not use or not year or not 1 <= n <= 12:
            continue
        if not holdout and not supported(use, n):
            continue
        if f.get('trimmed') or f.id in SPECIAL or f.get('ratu') in FITTED or f.get('ratu') in CUSTOM:
            continue
        key = use, bisect_right((1920, 1945, 1970, 2000), year), n
        h = f.get('height_m')
        meshes = f.get('mesh_count', 0)
        if type(meshes) is not int:
            continue
        if type(h) in (int, float) and 1.5 < h < 230 and meshes > 0:
            x, z = f.g.centroid.coords[0]
            if 2.4*n < h < 5*n+4:
                peers[key].append((x, z, h))
            if holdout:
                targets.append((f, key, x, z))
        elif (not holdout and h is None and meshes == 0
              and f.get('roof_z') is None and f.get('base_z') is None):
            targets.append((f, key, *f.g.centroid.coords[0]))

    result = {}
    for f, key, x, z in targets:
        heights = [h for a, b, h in peers[key]
                   if (a-x)**2 + (b-z)**2 < 1536**2
                   and (not holdout or (a//768, b//768) != (x//768, z//768))]
        if len(heights) < 5:
            continue
        centre = median(heights)
        if median(abs(h-centre) for h in heights) > 1.5:
            continue
        old = fallback(f)
        result[f.id] = max(old-3, min(old+3, centre))
    return result
