"""Reviewed exterior entry pins for ordinary eastern Line 12 streets.

OSM node, building ID, owning tile, and oriented packed wall ends in game metres.
No entrances are generated on unreviewed walls, and decals never grant access.
"""
from collections import Counter

import numpy as np


ENTRANCES = (
    (7671130331, 'b794350', '25_-2', (4910.20,-255.37,4906.66,-238.86)),
    (7671130356, 'b794349', '25_-2', (4878.21,-209.91,4877.57,-205.74)),
    (7676685636, 'b794180', '25_-2', (4863.15,-304.01,4896.89,-338.58)),
    (7676685680, 'b793431', '25_-2', (4808.40,-247.60,4847.63,-287.90)),
    (7676685682, 'b793431', '25_-2', (4808.40,-247.60,4847.63,-287.90)),
    (1772928235, 'b756403', '26_-3', (5063.11,-420.58,5080.94,-415.07)),
    (1772928238, 'b756250', '26_-3', (5109.56,-425.09,5102.54,-427.30)),
    (7676412915, 'b872919', '26_-3', (5068.13,-533.92,5074.81,-531.80)),
    (7676412917, 'b872919', '26_-3', (5049.20,-508.24,5069.37,-517.01)),
    (9893730268, 'b794489', '30_-6', (5877.35,-1120.18,5838.54,-1111.51)),
    (9893730283, 'b794489', '30_-6', (5881.72,-1094.25,5881.49,-1101.65)),
    (9893730292, 'b794489', '30_-6', (5898.55,-1019.17,5895.10,-1034.58)),
)
PAVEMENT = frozenset(('asphalt pavement', 'pavement', 'setts', 'concrete', 'granite'))


def door_on_wall(entry, ends, address, at):
    tags, point = entry
    kind = tags.get('entrance')
    # Unlevelled residential staircases can qualify on a matched exterior
    # pavement; mall doors must be explicitly at ground level.
    if kind not in ('main', 'staircase', 'yes') or tags.get('level', '0' if kind == 'staircase' else '') != '0':
        return 'level-or-kind', None
    if not address or (tags.get('addr:street') and tags['addr:street'] != address.rsplit(' ', 1)[0]):
        return 'address', None
    number = address.rsplit(' ', 1)[-1]
    if tags.get('addr:housenumber', number) != number:
        return 'address', None
    p, q = np.asarray(ends)
    width = np.linalg.norm(q-p)
    if width < 1.90:
        return 'wall-margin', None
    u = (q-p)/width
    outward = np.array([-u[1], u[0]])
    delta = point-p
    x = float(delta@u)
    if abs(delta@outward) > .75 or not .95 <= x <= width-.95:
        return 'wall-margin', None
    near = at(*(p+x*u+.32*outward))
    approach = at(*(p+x*u+1*outward))
    if (not near or not approach or near[0] not in PAVEMENT or approach[0] not in PAVEMENT
            or near[2] or approach[2] or abs(near[1]-approach[1]) > .30):
        return 'approach', None
    # The source contains access and other residential metadata. Do not copy
    # it into the visual output; display just the public street number.
    return 'accepted', dict(x=round(x,3), y=round(near[1],3), label=number)


def decorate(records, buildings, tags, city, plane):
    counts = Counter()
    walls = {}
    for node, key, tile, hint in ENTRANCES:
        if tile not in city.keys:
            counts['not-covered'] += 1
            continue
        if key not in buildings or node not in tags:
            counts['source-or-building'] += 1
            continue
        b, center = buildings[key]
        if not b.get('tri'):
            counts['wall-change'] += 1
            continue
        try:
            ends = plane(b, center, hint)
        except ValueError:
            counts['wall-change'] += 1
            continue
        status, door = door_on_wall(tags[node], ends, b.get('address'), city.at)
        counts[status] += 1
        if door:
            wall = walls.setdefault((key,hint), dict(wall=np.round(ends.ravel(),2).tolist(), shops=[], doors=[]))
            wall['doors'].append(dict(id=f'n{node}', **door))
    for (key,_), wall in walls.items():
        records.setdefault(key, []).append(wall)
    return dict(sorted(counts.items()))
