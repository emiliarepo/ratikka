"""Estimate only unmeasured registry extrusions from nearby surveyed peers."""
from bisect import bisect_right
from collections import defaultdict
from statistics import median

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
        return 1.65 + floors*(3.58 if (construction_year(feature) or 1980)<1945 else 3.08)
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
