"""Heights of buildings that have no surveyed shell.

First the city's own measured roof, then the height on the map, then the storeys of the map or the register, then nearby
surveyed peers, and only then a guess by floor area.
"""
from bisect import bisect_right
from collections import defaultdict
from math import ceil
from statistics import median

import numpy as np
import shapely as sh

from .perustus import FITTED, SPECIAL
from .roofs import LEVEL

HOMES = ('house', 'detached', 'semidetached_house', 'terrace', 'bungalow', 'residential', 'apartments')
PARKING = ('parking', 'garage', 'garages')
OUTBUILDINGS = ('shed', 'service', 'garage', 'garages', 'hut', 'kiosk', 'toilets')
SMALL = 60  # Square metres
LOWEST = 1.6  # Metres of the lowest house that the city draws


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
    """The height of every OpenStreetMap building with such a tag, by building ID. The common extract omits it.

    We draw flat roofs. A tall roof that makes up most of the height, such as the arch of a hall or
    a slope down to the ground, counts by half: Keilaniemen Portti is 56 m high at one end only."""
    from .canopies import metres
    from .geo import GEODATA
    source = source or GEODATA/'osm/Helsinki.osm.pbf'
    if not source.is_file():
        return {}
    import osmium
    found = {}
    rows = osmium.FileProcessor(source, osmium.osm.WAY | osmium.osm.RELATION)
    for row in rows.with_filter(osmium.filter.KeyFilter('building')):
        height, roof = metres(row.tags.get('height')), metres(row.tags.get('roof:height'))
        if height:
            found[('bw' if row.is_way() else 'br')+str(row.id)] = height-roof/2 if height > 10 and height/2 < roof <= height else height
    return found


def whole_storeys(floors, area, footprint):
    """Storeys for one flat roof over the whole footprint.

    A register and a map count the highest part. When the registered floor area fills less than
    two fifths of them, as in a mall with one tower, take those that it fills and one more. A slim tower
    fills about three quarters, because walls and balconies are no floor area."""
    if floors and area and area < .4*floors*footprint:
        return min(floors, ceil(area/footprint)+1)
    return floors


def whole_roof(measured, expected):
    """One flat roof for a measured (mean, highest part). `expected` is the height by the map or the storeys.

    A tower on a wide base keeps its expected height, up to its top. The top never raises a house, because the whole
    footprint is one block."""
    mean, high, _ = measured
    if not expected or expected <= mean or high <= mean+LEVEL:
        return mean
    return min(high, expected)


def borrowed(f, measured, expected):
    """True for a small house that would take the roof of the larger building around it, such as a shed inside a block.

    A home in a row is about as tall as its storeys, and a larger part of a split house keeps the measured roof."""
    mean, _, part = measured
    return part and (f.get('building') in OUTBUILDINGS or f.g.area < SMALL and mean > expected+LEVEL)


def record(buildings, register, heights, roofs=None):
    """Give unmeasured buildings the height and storeys that the sources know. Returns counts.

    `register` holds storeys, `heights` those on the map by ID and `roofs` the measured ones (roofs.py)."""
    from .canopies import hangs
    from .leikkaus import stations
    from .objects import CUSTOM
    counts = defaultdict(int)
    for f in buildings:
        if f.get('mesh_count') or f.id in SPECIAL or f.id in stations() or f.get('ratu') in FITTED or f.get('ratu') in CUSTOM:
            continue
        known = storeys(f)
        floors, area = register.size(f.g)
        # Parking decks are no floor area in the register. Where only the register has storeys and an area
        # of more than one of them, they belong to the house below the parking.
        parking = f.get('building') in PARKING or f.get('amenity') == 'parking'
        if parking and (known or area and area < f.g.area):
            area = None
        n = whole_storeys(known or floors, area, f.g.area)
        if n and n != known:
            f.p['floors'] = n
            counts['cappedStoreys' if known else 'registeredStoreys'] += 1
            f.p['register_year'] = register.match(f.g)[0]
        # A house on posts or on a deck starts above the ground, and the model may hold only a part of it.
        raised = f.get('min_height') or f.get('building:min_level') or f.get('building') in ('roof', 'canopy', 'carport')
        measured = roofs.heights(f.g) if roofs and not raised else None
        # A roof far below its storeys belongs to a house that was not finished when the model was made.
        if measured and borrowed(f, measured, heights.get(f.id) or fallback(f)):
            measured = None
            counts['borrowedRoof'] += 1
        if measured and max(LOWEST, 1.4*n if n and n > 1 else 0) < measured[0] < 230:
            f.p['height_m'] = whole_roof(measured, heights.get(f.id) or n and fallback(f))
            counts['measuredRoof'] += 1
            continue
        height = heights.get(f.id)
        # A height below 2.4 metres a storey is a slip, such as 4 m for a mall with two. The decks of a car park and
        # a single storey may have two. A home of 2 m is a slip too, and so is one of 23 m with three storeys.
        home, highest = f.get('building') in HOMES, known or floors
        least = max((2 if parking or n == 1 else 2.4)*(n or 0), 2.5 if home else 0)
        most = 5*highest+4+hangs(f) if home and highest else 230
        if height and LOWEST < height < 230 and least <= height <= most:
            f.p['height_m'] = height
            counts['mappedHeight'] += 1
    return counts


ABOVE = 2/3  # Of the height of a house on a slope, over the middle of the ground around it
BUILT_IN = ('bunker', *PARKING)


def ground_around(land, outline):
    """The ground under the corners of a house, and every 2 m along its walls.

    Read it before a cutting is dug next to the house, or the house follows the pit."""
    return land.height(sh.get_coordinates(outline)), land.height(sh.get_coordinates(sh.segmentize(outline, 2)))


def hillside(feature, base, height, samples):
    """Height above the low side of a slope, and the storeys that come with it.

    The height on a map or in a register does not say where on the slope it starts. Counted from the
    low corner, a low house drowns in the hill. Real ones have one more storey on the low side."""
    from .leikkaus import stations
    dry = samples[samples > .31]
    if (not len(dry) or feature.get('building') in BUILT_IN or feature.get('amenity') == 'parking'
            or feature.get('tyyppi') == 'Autotalli'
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
