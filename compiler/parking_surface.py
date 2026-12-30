"""Join a surveyed parking place to its carriageway without changing heights."""
from base64 import b64decode
from math import cos, floor, sin

import numpy as np
import shapely as sh

from .edges import _runs, _unpack, encode, repaint
from .geo import T
from .layout import ROAD, ROADSETTS

SURFACES = {'Asfalttibetoni': ROAD, 'Betonikivi': ROADSETTS, 'Nupukivi': ROADSETTS, 'Noppakivi': ROADSETTS}
OUTSIDE = 1.22  # Half the 2.25 m mirror span, plus space for the bevel and rounding.


def join(street, p, heading, length, roads, paving):
    """Find contiguous paving to the road at both bumpers and the middle."""
    along = np.array([cos(heading), sin(heading)])
    across = np.array([-along[1], along[0]])

    def sample(r, t):
        q = p+r*along+t*across
        block = street.block(q)
        if block is None:
            return None
        y, slope, material, blocked = block.at(*q)
        if not blocked and slope <= .13:
            return y, material
        return None

    for distance in np.arange(1., 2.51, .25):
        for sign in (-1, 1):
            if not all((a := sample(r, sign*distance)) and a[1] in roads for r in (-2, 0, 2)):
                continue
            # A different level, cycle track or unpaved gap breaks the connection.
            for r in np.linspace(-length/2, length/2, 13):
                row = [sample(r, sign*t) for t in np.arange(-1., distance+.01, .25)]
                if not all(a and a[1] in paving for a in row):
                    break
                if any(abs(a[0]-b[0]) > .05 for a, b in zip(row, row[1:])):
                    break
            else:
                out = -sign*across
                ends = [-sign*along*r for r in (-length/2, length/2)]
                lip = sh.LineString([p+end+OUTSIDE*out for end in ends])
                return sh.Polygon([*lip.coords, *(p+end-distance*out for end in reversed(ends))]), lip
    return None


def finish(street, places, roads, paving):
    """Continue through neighbouring spaces. Turn back only on clear pavement."""
    tiles = {}

    def on_road(q):
        block = street.block(q)
        return block is not None and block.at(*q)[2] in roads

    group, directions = [], []
    for shape, lip, material in places:
        a, b, _, d = np.array(shape.exterior.coords[:4])
        out = (a-d)/np.linalg.norm(a-d)
        # A bay entirely within asphalt needs its surface but no raised
        # edge in the traffic lane. Check behind both mirrors and the middle.
        if all(on_road(p+depth*out) for p in (a, (a+b)/2, b) for depth in (.4, 1.2)):
            distribute(tiles, shape, sh.LineString(), material, (False, False))
            continue
        group.append((shape, lip, material))
        directions.append((b-a)/lip.length)
    ends = sh.STRtree([sh.Point(q) for _, lip, _ in group for q in lip.coords])
    for index, (shape, lip, material) in enumerate(group):
        corners = np.array(shape.exterior.coords[:4])
        a, b, c, d = corners
        along, out = (b-a)/lip.length, (a-d)/np.linalg.norm(a-d)
        taper = [True, True]
        for i, sign in ((0, -1), (1, 1)):
            q = corners[i]
            # Meet the neighbouring place halfway, including rounding of its centre.
            hits = ends.query(sh.Point(q), predicate='dwithin', distance=.85)
            # Adjacent records may describe the same row. Only meet the
            # opposite end of an aligned bay on the same side of the road.
            nearby = [ends.geometries[j] for j in hits if j%2 != i and j//2 != index
                      and along@directions[j//2] > .98]
            if nearby:
                taper[i] = False
                move = (np.array(nearby[0].coords[0])-q)/2
                corners[i] += move
                corners[3-i] += move
                continue
            # A return must stop before it reaches the moving lane. If the
            # footway doesn't wrap around the bay, lower the end instead.
            depth = 0.
            for t in np.arange(.1, np.linalg.norm(a-d)+.05, .1):
                probe = q-t*out+sign*.25*along
                block = street.block(probe)
                if block is None:
                    break
                _, slope, kind, blocked = block.at(*probe)
                if blocked or slope > .13 or kind not in paving or kind in roads:
                    break
                depth = t
            if depth >= .8:
                taper[i] = False
                end = q-depth*out
                # Runs record the front edge. Carry the return across
                # the full 20 cm top of the long stone to close the corner.
                back = q+.20*out
                distribute(tiles, None, sh.LineString([end, back] if not i else [back, end]), material,
                           (not i, bool(i)))
        # The face is continuous where adjacent stalls meet.
        lip = sh.LineString(corners[:2])
        distribute(tiles, sh.Polygon(corners), lip, material, taper)
    return tiles


def distribute(tiles, shape, lip, material, taper):
    """Include the one-sample texture border, even across a tile without cars."""
    x, z, right, bottom = (lip if shape is None else shape).bounds
    for i in range(floor((x-1)/T), floor((right+1)/T)+1):
        for k in range(floor((z-1)/T), floor((bottom+1)/T)+1):
            tiles.setdefault(f'{i}_{k}', []).append((shape, lip, material, taper))


def surface(tile, strips, paving):
    factor = tile['factor']
    n = T*factor+2
    ground = np.frombuffer(b64decode(tile['ground']), 'u1').reshape(n, n).copy()
    x, z = tile['i']*T, tile['k']*T
    box = sh.box(x, z, x+T, z+T)
    runs = []
    before = ground.copy()
    for shape, lip, material, taper in strips:
        if shape is not None:
            a, b, c, d = np.rint((np.array(shape.bounds)-[x, z, x, z])*factor).astype(int)
            j, i = np.mgrid[max(0,b-1):min(n,d+3), max(0,a-1):min(n,c+3)]
            mask = sh.contains_xy(shape, x+(i-.5)/factor, z+(j-.5)/factor) & np.isin(ground[j, i], paving)
            ground[j[mask], i[mask]] = material
        line = lip.intersection(box)
        if line.length < .05 or line.bounds[0] >= x+T or line.bounds[1] >= z+T:
            continue
        path = sh.get_coordinates(line.segmentize(1.4))
        coords = np.rint((path-[x, z])*100).astype(int)
        heights = np.full(len(coords), 11)
        for lower, end in zip(taper, lip.coords):
            if lower:
                heights = np.minimum(heights, np.rint(11*np.linalg.norm(path-end, axis=1)).astype(int))
        points = np.column_stack((coords, np.maximum(1, heights)))
        runs.append(np.diff(points, axis=0, prepend=np.zeros((1, 3), int)).ravel().tolist())
    if runs:
        tile['kerbRuns'] = runs
    if np.array_equal(before, ground):
        return
    repaint(tile, ground)
    if 'edges' not in tile:
        return
    # Snap the new material cuts to the surveyed strip instead of the
    # half-way point between the two raster samples.
    h, v, ao, bevel = _unpack(ground, np.frombuffer(b64decode(tile['edges']), 'u1'))
    fill = sh.union_all([shape for shape, *_ in strips if shape is not None])
    sh.prepare(fill)
    changed = before != ground
    for cuts, dx, dz in ((h, 1, 0), (v, 0, 1)):
        j, i = np.nonzero((cuts > 0) & (changed | np.roll(changed, (-dz, -dx), axis=(0, 1))))
        u, w = x+(i-.5)/factor, z+(j-.5)/factor
        inside = sh.contains_xy(fill, u, w)
        lo, hi = np.zeros(len(i)), np.ones(len(i))
        for _ in range(6):
            mid = (lo+hi)/2
            same = sh.contains_xy(fill, u+mid*dx/factor, w+mid*dz/factor) == inside
            lo[same], hi[~same] = mid[same], mid[~same]
        crosses = sh.contains_xy(fill, u+dx/factor, w+dz/factor) != inside
        cuts[j[crosses], i[crosses]] = 1+np.floor(33*lo[crosses]).astype('u1')
    tile['edges'] = encode(np.concatenate([h[:, :-1][ground[:, :-1] != ground[:, 1:]],
                                           v[:-1][ground[:-1] != ground[1:]], _runs(ao), _runs(bevel)]))
