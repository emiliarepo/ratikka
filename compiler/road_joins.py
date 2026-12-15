"""Support dry asphalt where a shared terrain triangle descends to the seabed."""
from base64 import b64decode
import gzip
import json

import numpy as np
import shapely as sh

from .crossings import grade
from .geo import T, parts
from .layout import ROAD, ROAD_WIDTH, width

SOURCE = 'road-join'
SEABED_CM = -160  # Land.adjust sets all water vertices to -1.60 m.


def shoreline(tile):
    """Metre squares with a seabed corner and asphalt in the packed texture."""
    h = np.frombuffer(b64decode(tile['h']), '<i2').reshape(T+1, T+1)
    wet = h == SEABED_CM
    if not wet.any() or wet.all():
        return
    f = tile['factor']
    texture = np.frombuffer(b64decode(tile['ground']), 'u1').reshape(T*f+2, T*f+2)
    road = (texture[1:-1, 1:-1] == ROAD).reshape(T, f, T, f)
    blocked = np.unpackbits(np.frombuffer(b64decode(tile['blocked']), 'u1'),
                            bitorder='little', count=(T+1)**2).reshape(h.shape)
    corners = np.lib.stride_tricks.sliding_window_view(wet, (2, 2))
    mixed = corners.any((2, 3)) & ~corners.all((2, 3))
    for k, i in zip(*np.where(mixed & road.any((1, 3)))):
        x, z = tile['i']*T+int(i), tile['k']*T+int(k)
        cell = sh.box(x, z, x+1, z+1)
        if not road[k, :, i, :].all() or blocked[k:k+2, i:i+2].any():
            yield cell, None
        else:
            yield cell, h[k:k+2, i:i+2].ravel()


def at_grade(f):
    return (str(f.get('layer', '0')) == str(f.get('level', '0')) == '0' and
            all(f.get(key, 'no') == 'no' for key in ('tunnel', 'covered', 'bridge', 'indoor')) and
            not f.get('incline') and not f.get('railway') and f.get('area') != 'yes')


def approaches(deck, cell, ways):
    for member in deck.get('members', ()):
        span = ways.by_id.get(member)
        if (not span or span.get('highway') not in ROAD_WIDTH or span.get('bridge') != 'yes' or
                span.get('layer', '1') != '1' or span.get('tunnel', 'no') != 'no' or
                span.get('level', '0') != '0' or span.get('covered', 'no') != 'no'):
            continue
        for end in span.g.boundary.geoms:
            for bank in ways.near(end):
                kind = bank.get('highway')
                if (kind == span.get('highway') and at_grade(bank) and
                        bank.g.boundary.intersects(end) and
                        bank.g.buffer(width(bank, kind)/2).covers(cell)):
                    yield bank, span


def road_owner(deck, cell, land, ways, streets):
    outline = ways.by_id.get(deck['way'])
    if (deck.get('source') != 'outline' or deck.get('meshLevels') or not outline or
            outline.get('man_made') != 'bridge' or outline.get('layer') != '1' or
            not outline.g.is_ring or not sh.Polygon(outline.g).is_valid):
        return
    roads = streets.near(land)
    if len(roads) != 1:
        return
    owner = roads[0]
    if (not owner.g.is_valid or not owner.g.covers(land) or not at_grade(owner) or
            owner.get('paatyyppi') != 'Ajorata' or owner.get('alatyyppi') != 'Ajorata' or
            owner.get('materiaali') != 'Asfalttibetoni'):
        return
    options = list(approaches(deck, cell, ways))
    if len(options) != 1:
        return
    bank, span = options[0]
    # The approach may be split at a change of paving. Keep independently
    # mapped paths clear even when their centrelines miss this metre square.
    for other in ways.near(cell, 11):
        if other.id in (bank.id, span.id, outline.id):
            continue
        road = other.get('highway')
        if (road == bank.get('highway') and at_grade(other) and
                bank.g.boundary.intersects(other.g.boundary)):
            continue
        if (other.get('railway') or other.get('tunnel') or other.get('building') or
                (other.get('bridge') and not road) or road and other.g.distance(cell) <= width(other, road)/2):
            return
    return owner


def protected_cell(tile, cell, deck):
    for _, rings in tile['walls']:
        if any(sh.Polygon(ring).intersects(cell) for ring in rings):
            return True
    for _, points in tile['paths']:
        if len(points) > 1 and sh.LineString([(x,z) for x,_,z in points]).intersects(cell):
            return True
    for rim in [deck['rim'], *deck.get('flanks', [])]:
        for a,b in zip(rim, rim[1:]):
            if a[3] and sh.LineString([a[::2], b[::2]]).distance(cell) < .27:
                return True
    return False


def apron(deck, boundary, cell, heights, land, sea):
    x, z, _, _ = cell.bounds
    xy = np.array([[x,z], [x+1,z], [x,z+1], [x+1,z+1]])
    wet = heights == SEABED_CM
    levels = grade(deck['axis'], xy)
    dry = heights[~wet] / 100
    # The dry bank must already meet this deck. Never raise a lower passage.
    if min(dry) <= .7 or np.max(abs(levels[~wet]-dry)) > .1:
        return []
    levels[~wet] = dry
    if not sea.touches(cell):
        return []
    for water in sea.near(cell):
        land = land.difference(water.g)
    coords = []
    for indices in ([0, 1, 2], [3, 2, 1]):
        if not wet[indices].any() or wet[indices].all():
            continue
        triangle = sh.Polygon(xy[indices])
        a, b, c = levels[indices]
        sign = 1 if indices[0] == 0 else -1
        for piece in parts(triangle.intersection(land)):
            if piece.area <= 0 or piece.distance(boundary) > 1e-8:
                continue
            for tri in sh.constrained_delaunay_triangles(piece).geoms:
                for u,v in sh.orient_polygons(tri, exterior_cw=True).exterior.coords[:-1]:
                    dx, dz = (np.array([u,v])-xy[indices[0]])*sign
                    coords.extend([u, float(a+(b-a)*dx+(c-a)*dz), v])
    return coords


def repair(paths, cells, root, ways, streets, sea, *, audit=False):
    """Rebuild only generated road faces from immutable source layers and packed tiles."""
    decks = [d for d in paths['crossings'] if d.get('source') != SOURCE]
    shapes = [sh.Polygon(d['outline']) for d in decks]
    index = sh.STRtree(shapes)
    protected = sh.STRtree([sh.LineString([(x,z) for x,_,z,*_ in d['points']])
                            for d in paths['bridges']+paths['platforms']])
    reports = []
    joins = []
    for key in sorted(cells):
        i,k = map(int, key.split('_'))
        if not audit and not index.query(sh.box(i*T,k*T,(i+1)*T,(k+1)*T)).size:
            continue
        with gzip.open(root/'tiles'/f'{key}.rc') as stream:
            tile = json.load(stream)
        if (tile['i'], tile['k']) != (i,k):
            raise ValueError(f'Wrong road tile {key}')
        for cell, heights in shoreline(tile):
            near = index.query(cell, predicate='intersects')
            if len(near) != 1:
                continue
            j = near[0]
            deck, shape = decks[j], shapes[j]
            if not shape.is_valid or shape.covers(cell):
                continue
            x,z = map(int, cell.bounds[:2])
            row = dict(tile=key, x=x, z=z, way=deck['way'], reason='protected or mixed material')
            reports.append(row)
            if (heights is None or protected.query(cell, predicate='dwithin', distance=5).size or
                    protected_cell(tile, cell, deck)):
                continue
            row['reason'] = 'unconfirmed ownership'
            land = cell.difference(shape)
            owner = road_owner(deck, cell, land, ways, streets)
            if not owner:
                continue
            row.update(owner=owner.id, reason='no dry join at deck grade')
            coords = apron(deck, shape, cell, heights, land, sea)
            if not coords:
                continue
            row['reason'] = 'supported'
            joins.append(dict(way=f"{deck['way']}:road:{x}:{z}", name='', source=SOURCE,
                              members=[], meshLevels=True, supports=[], axis=deck['axis'],
                              outline=[list(p) for p in cell.exterior.coords[:-1]], rim=[], kinds=[ROAD],
                              faces=[[ROAD, owner.id, coords]]))
    paths['crossings'] = decks + joins
    return reports
