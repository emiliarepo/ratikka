"""Terrain, surface and prop sanity checks over packed city tiles."""
import gzip
import json
from base64 import b64decode

import numpy as np
from shapely import Point, Polygon, STRtree

from qa.packed_lanes import height_bytes
from compiler.geo import T
from compiler.layout import (GROUND, GRASS, PAVE, STONE, SETT, CURB, ROAD, ROADSETTS,
                             CAST_ROAD, CYCLE, ASPHALT_WALK, ASPHALT_CYCLE, TRAM,
                             DECKING, CONCRETE, CROSSING)
from compiler.paving import blocks_plant
from compiler.space import alone

WALKABLE = (PAVE, STONE, SETT, ROAD, CYCLE)
SLIVER_BARE = (GROUND, GRASS)
SLIVER_HARD = (ROAD, ROADSETTS, CAST_ROAD, PAVE, STONE, SETT, CURB,
               CYCLE, ASPHALT_WALK, ASPHALT_CYCLE, TRAM, CONCRETE, CROSSING)
# Authored decks and crossings carry their own geometry and may be steep.
EXEMPT = (DECKING, CONCRETE, CROSSING)
STEEP = .45
PROPS = ('light', 'bin', 'seat', 'rack', 'parked_car')
WATER_Y = .3
GROUND_TOLERANCE = .6
WORST = 5
MIN_HEIGHT = 1.
FLOAT_LIMIT = .8
SEAM_LIMIT = .05


def raw_tile(path, key):
    with gzip.open(path/'tiles'/(key+'.rc')) as src:
        return json.load(src)


def heights(tile):
    return np.frombuffer(height_bytes(tile), '<i2').reshape(T+1, T+1)*.01


def slope(h):
    dz, dx = np.gradient(h)
    return np.hypot(dx, dz)


def steep_mask(tile, limit=STEEP):
    h, factor = heights(tile), tile['factor']
    dim = T*factor+2
    ground = np.frombuffer(b64decode(tile['ground']), np.uint8).reshape(dim, dim)[1:-1, 1:-1]
    cells = np.minimum(np.rint((np.arange(T*factor)+.5)/factor).astype(int), T)
    steep = slope(h)[np.ix_(cells, cells)]
    return ground, steep, np.isin(ground, WALKABLE) & (steep > limit)


def steep_surfaces(tile, limit=STEEP, most=None):
    """Return walkable ground cells whose terrain slope exceeds the limit, or only the `most` steepest of them."""
    ground, steep, mask = steep_mask(tile, limit)
    factor, (rows, cols) = tile['factor'], np.nonzero(mask)
    if most is not None:
        # Equal slopes keep the order of the grid, as in a full list that is sorted.
        first = np.argsort(-np.round(steep[rows, cols].astype(float), 3), kind='stable')[:most]
        rows, cols = rows[first], cols[first]
    return [dict(material=int(ground[r, c]), slope=round(float(steep[r, c]), 3),
                 x=round(tile['i']*T+(c+.5)/factor, 1), z=round(tile['k']*T+(r+.5)/factor, 1)) for r, c in zip(rows, cols)]


def orphan_speck_findings(tile):
    """Return single CURB/CYCLE cells that belong to no line."""
    factor = tile['factor']
    dim = T*factor+2
    g = np.frombuffer(b64decode(tile['ground']), np.uint8).reshape(dim, dim)
    c = g[1:-1, 1:-1]
    isolated = alone(g)
    rows = []
    for r, col in zip(*np.nonzero(isolated)):
        rows.append(dict(material=int(c[r, col]),
                         x=round(tile['i']*T+(col+.5)/factor, 1), z=round(tile['k']*T+(r+.5)/factor, 1)))
    return rows


def merged(rows):
    """One list of the steepest from those of each tile, given in the order of the tiles."""
    return sorted(rows, key=lambda r: -r['slope'])[:WORST]


def terrain_at(h, i, k, x, z):
    u, v = np.clip([x-i*T, z-k*T], 0, T)
    a, b = min(int(u), T-1), min(int(v), T-1)
    fx, fz = u-a, v-b
    return float(h[b, a]*(1-fx)*(1-fz)+h[b, a+1]*fx*(1-fz)+h[b+1, a]*(1-fx)*fz+h[b+1, a+1]*fx*fz)


def prop_findings(tile, footprints=None, tolerance=GROUND_TOLERANCE):
    """Flag props over water, inside a building or off the tile heightfield."""
    h, i, k = heights(tile), tile['i'], tile['k']
    tree = footprints if isinstance(footprints, STRtree) else STRtree(footprints) if footprints else None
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


def building_findings(tile):
    """Flag buildings with degenerate heights, floating bases or wet footprints.

    Rooftop/podium upper sections whose footprint overlaps a lower building in the
    same tile reaching `b['base'] - FLOAT_LIMIT` are treated as podium-supported.
    """
    h, i, k = heights(tile), tile['i'], tile['k']
    buildings = tile['buildings']
    polys = []
    for b in buildings:
        rings = b.get('rings') or ()
        polys.append([Polygon(shell, holes) for shell, *holes in rings])
    result = []
    for idx, b in enumerate(buildings):
        reasons = []
        if b['top'] <= b['base']+MIN_HEIGHT:
            reasons.append('degenerate')
        ring = [terrain_at(h, i, k, x, z) for shell, *_ in b['rings'] for x, z in shell]
        top = max(ring, default=None)
        if top is not None and not b.get('landmark'):
            if b['base'] > top+FLOAT_LIMIT:
                # Check if another building's roof supports this upper section (e.g. Tripla/REDI towers).
                supported_by_podium = False
                for j, other in enumerate(buildings):
                    if j == idx or other['top'] < b['base'] - FLOAT_LIMIT:
                        continue
                    if any(p.intersects(q) for p in polys[idx] for q in polys[j]):
                        supported_by_podium = True
                        break
                if not supported_by_podium:
                    reasons.append('floating')
            if top < WATER_Y-.05:
                reasons.append('underwater')
        if reasons:
            offset = round(b['base']-top, 2) if top is not None else 0.
            result.append(dict(id=b.get('id'), offset=offset, reasons=reasons))
    return result


def plant_findings(tile):
    """Flag plants in water, on carriageway or tram cells, or inside a building."""
    h, i, k, factor = heights(tile), tile['i'], tile['k'], tile['factor']
    dim = T*factor+2
    ground = np.frombuffer(b64decode(tile['ground']), np.uint8).reshape(dim, dim)[1:-1, 1:-1]
    blocked = np.unpackbits(np.frombuffer(b64decode(tile['blocked']), np.uint8),
                            bitorder='little')[:(T+1)**2].reshape(T+1, T+1) if 'blocked' in tile else None
    result = []
    for plant in tile['plants']:
        x, _, z, *_ = plant
        u, v = x-i*T, z-k*T
        reasons = []
        if terrain_at(h, i, k, x, z) < WATER_Y-.05:
            reasons.append('water')
        c, r = (int(np.clip(a*factor, 0, T*factor-1)) for a in (u, v))
        if blocks_plant(ground[r, c], plant, streets=None):
            reasons.append('paved')
        if blocked is not None and blocked[int(np.clip(round(v), 0, T)), int(np.clip(round(u), 0, T))]:
            reasons.append('building')
        if reasons:
            result.append(dict(x=x, z=z, reasons=reasons))
    return result


def seam_findings(city, keys, limit=SEAM_LIMIT):
    """Compare boundary heights of neighbouring tiles; city maps keys to raw tiles or is a path."""
    tiles = {key: raw_tile(city, key) for key in keys} if not isinstance(city, dict) else city
    grid = {(t['i'], t['k']): heights(t) for t in tiles.values()}
    result = []
    for (i, k), h in grid.items():
        for di, dk, mine, theirs in ((1, 0, h[:, T], lambda n: n[:, 0]), (0, 1, h[T], lambda n: n[0])):
            if (i+di, k+dk) in grid:
                gap = np.abs(mine-theirs(grid[i+di, k+dk]))
                if gap.max() > limit:
                    result.append(dict(a=(i, k), b=(i+di, k+dk), gap=round(float(gap.max()), 3)))
    return result


def sliver_findings(tile):
    """Count 1-texel bare/grass seam slivers trapped between paved surfaces."""
    factor = tile['factor']
    dim = T*factor+2
    ground = np.frombuffer(b64decode(tile['ground']), np.uint8).reshape(dim, dim)
    c = ground[1:-1, 1:-1]
    bare = np.isin(c, SLIVER_BARE)
    hn = np.isin(ground[:-2, 1:-1], SLIVER_HARD)
    hs = np.isin(ground[2:, 1:-1], SLIVER_HARD)
    hw = np.isin(ground[1:-1, :-2], SLIVER_HARD)
    he = np.isin(ground[1:-1, 2:], SLIVER_HARD)
    trapped = bare & ((hn & hs) | (hw & he) | ((hn.astype(np.uint8) + hs + hw + he) >= 3))
    return int(trapped.sum())


def summary(rows):
    rows = sorted(rows, key=lambda r: -abs(r.get('offset', r.get('gap', r.get('count', 0)))))
    return dict(count=len(rows), worst=rows[:WORST])


def part(path, keys, near):
    """What `audit` needs from a few tiles. Houses reach over the edge of their tile, so `near` has the tiles around too."""
    tiles = {key: raw_tile(path, key) for key in near}
    # Heights and houses are all that the tiles around are for.
    footprints = STRtree([Polygon(shell, holes) for t in tiles.values() for b in t['buildings'] for shell, *holes in b['rings']])
    out = dict(steep={}, worst=[], props=[], checked=0, built=[], plants=[], slivers=[], seams=[])
    for key in keys:
        t = tiles[key]
        # Each border counts once, with the tile west or north of it.
        i, k = t['i'], t['k']
        for other in (f'{i+1}_{k}', f'{i}_{k+1}'):
            if other in tiles:
                out['seams'] += [r for r in seam_findings({key: t, other: tiles[other]}, None) if tuple(r['a']) == (i, k)]
        if count := int(steep_mask(t)[2].sum()):
            out['steep'][key] = count
            out['worst'] += steep_surfaces(t, most=WORST)
        out['props'] += [dict(r, tile=key) for r in prop_findings(t, footprints)]
        out['checked'] += sum(p[0] in PROPS for p in t['props'])
        out['built'] += [dict(r, tile=key) for r in building_findings(t)]
        out['plants'] += [dict(r, tile=key) for r in plant_findings(t)]
        if n := sliver_findings(t):
            out['slivers'].append(dict(tile=key, count=n))
    return out


def around(keys, known):
    """These tiles and those that touch them."""
    cells = [tuple(map(int, k.split('_'))) for k in keys]
    return [k for k in dict.fromkeys(f'{i+a}_{j+b}' for i, j in cells for a in (0, -1, 1) for b in (0, -1, 1)) if k in known]


def audit(path, keys, pool=map):
    """`pool` is map, or that of an executor. Blocks of tiles keep the memory small."""
    keys, known = list(keys), set(keys)
    parts = [keys[n:n+100] for n in range(0, len(keys), 100)]
    done = list(pool(part, [path]*len(parts), parts, [around(p, known) for p in parts]))
    every = {name: [r for d in done for r in d[name]] for name in ('worst', 'props', 'built', 'plants', 'slivers', 'seams')}
    steep = {k: n for d in done for k, n in d['steep'].items()}
    every['props'].sort(key=lambda r: -abs(r['offset']))
    every['slivers'].sort(key=lambda r: -r['count'])
    return dict(steepSurfaces=dict(limit=STEEP, count=sum(steep.values()), tiles=steep, worst=merged(every['worst'])),
                propGrounding=dict(checked=sum(d['checked'] for d in done), count=len(every['props']), worst=every['props'][:WORST]),
                buildings=summary(every['built']), plants=summary(every['plants']),
                seams=summary(every['seams']),
                slivers=dict(count=sum(r['count'] for r in every['slivers']), tiles=len(every['slivers']), worst=every['slivers'][:WORST]))
