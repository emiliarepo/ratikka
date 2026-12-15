"""Terrain, surface and prop sanity checks over packed city tiles."""
import gzip
import json
from base64 import b64decode

import numpy as np
from shapely import Point, Polygon, STRtree

from compiler.geo import T
from compiler.layout import PAVE, STONE, SETT, ROAD, CYCLE, DECKING, CONCRETE, CROSSING

WALKABLE = (PAVE, STONE, SETT, ROAD, CYCLE)
# Authored decks and crossings carry their own geometry and may be steep.
EXEMPT = (DECKING, CONCRETE, CROSSING)
STEEP = .45
PROPS = ('light', 'bin', 'seat', 'rack', 'parked_car')
WATER_Y = .3
GROUND_TOLERANCE = .6
WORST = 5


def raw_tile(path, key):
    with gzip.open(path/'tiles'/(key+'.rc')) as src:
        return json.load(src)


def heights(tile):
    return np.frombuffer(b64decode(tile['h']), '<i2').reshape(T+1, T+1)*.01


def slope(h):
    dz, dx = np.gradient(h)
    return np.hypot(dx, dz)


def steep_surfaces(tile, limit=STEEP):
    """Return walkable ground cells whose terrain slope exceeds the limit."""
    h, factor = heights(tile), tile['factor']
    dim = T*factor+2
    ground = np.frombuffer(b64decode(tile['ground']), np.uint8).reshape(dim, dim)[1:-1, 1:-1]
    cells = np.minimum(np.rint((np.arange(T*factor)+.5)/factor).astype(int), T)
    steep = slope(h)[np.ix_(cells, cells)]
    mask = np.isin(ground, WALKABLE) & (steep > limit)
    rows = []
    for r, c in zip(*np.nonzero(mask)):
        rows.append(dict(material=int(ground[r, c]), slope=round(float(steep[r, c]), 3),
                         x=round(tile['i']*T+(c+.5)/factor, 1), z=round(tile['k']*T+(r+.5)/factor, 1)))
    return rows


def surfaces(path, keys):
    count, worst, tiles = 0, [], {}
    for key in keys:
        rows = steep_surfaces(raw_tile(path, key))
        if rows:
            tiles[key] = len(rows)
            count += len(rows)
            worst.extend(rows)
    worst.sort(key=lambda r: -r['slope'])
    return dict(limit=STEEP, count=count, tiles=tiles, worst=worst[:WORST])


def terrain_at(h, i, k, x, z):
    u, v = np.clip([x-i*T, z-k*T], 0, T)
    a, b = min(int(u), T-1), min(int(v), T-1)
    fx, fz = u-a, v-b
    return float(h[b, a]*(1-fx)*(1-fz)+h[b, a+1]*fx*(1-fz)+h[b+1, a]*(1-fx)*fz+h[b+1, a+1]*fx*fz)


def prop_findings(tile, footprints=None, tolerance=GROUND_TOLERANCE):
    """Flag props over water, inside a building or off the tile heightfield."""
    h, i, k = heights(tile), tile['i'], tile['k']
    tree = STRtree(footprints) if footprints else None
    result = []
    for prop in tile['props']:
        kind, x, y, z = prop[:4]
        if kind not in PROPS:
            continue
        ground = terrain_at(h, i, k, x, z)
        reasons = []
        if ground < WATER_Y:
            reasons.append('water')
        if tree is not None and len(tree.query(Point(x, z), predicate='within')):
            reasons.append('building')
        if abs(y-ground) > tolerance:
            reasons.append('floating' if y > ground else 'buried')
        if reasons:
            result.append(dict(kind=kind, x=x, z=z, offset=round(y-ground, 2), reasons=reasons))
    return result


def props(path, keys):
    tiles = {k: raw_tile(path, k) for k in keys}
    footprints = [Polygon(shell, holes) for t in tiles.values() for b in t['buildings']
                  for shell, *holes in b['rings']]
    findings = []
    for key, tile in tiles.items():
        findings.extend(dict(row, tile=key) for row in prop_findings(tile, footprints))
    findings.sort(key=lambda r: -abs(r['offset']))
    return dict(checked=sum(1 for t in tiles.values() for p in t['props'] if p[0] in PROPS),
                count=len(findings), worst=findings[:WORST])


def audit(path, keys):
    return dict(steepSurfaces=surfaces(path, keys), propGrounding=props(path, keys))
