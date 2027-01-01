"""Finish the paving between carriageways and clear the station entrances of the railway client."""
from base64 import b64decode
from collections import Counter
import hashlib
import json
from pathlib import Path
import subprocess

import numpy as np
import shapely as sh
from scipy.ndimage import binary_dilation, binary_opening

from compiler.edges import repaint
from compiler.geo import ROOT, T
from compiler.layout import ASPHALT_WALK, GRASS, GROUND, PAVE, SETT, SHRUB, STONE
from scripts.compact_tiles import heights, put_heights
from scripts.city_release_v3 import marker
from scripts.retaining_walls import packed, read, write
from scripts.track_trees import CROWNS, UNDERGROWTH, drawn


def outline(cut):
    p = cut['p']
    a, b = cut['s']
    c, d = cut['r']
    return sh.Polygon([(p['x']+p['tx']*s-p['tz']*r, p['z']+p['tz']*s+p['tx']*r)
                       for s, r in ((a, c), (b, c), (b, d), (a, d))])


class Openings:
    def __init__(self, cuts):
        self.shapes = sh.STRtree([outline(c) for c in cuts])
        self.bottom = np.array([c.get('above', -np.inf) for c in cuts])
        self.top = np.array([c.get('below', np.inf) for c in cuts])

    def overlaps(self, x, y, z, radius, height):
        hits = self.shapes.query(sh.Point(x, z), predicate='dwithin', distance=radius)
        return np.any((self.bottom[hits] <= y+height) & (self.top[hits] >= y))

    def beds(self, tile, ground):
        """Ultra also grows a hedge from the shrub raster, even without a single plant record."""
        z, x = np.nonzero(ground == SHRUB)
        u, v = (x-.5)/tile['factor'], (z-.5)/tile['factor']
        points = sh.points(tile['i']*T+u, tile['k']*T+v)
        # One hedge grid step for the hanging shoots, one for the skirt between shoots.
        rows, hits = self.shapes.query(points, predicate='dwithin', distance=2/3)
        if not len(rows):
            return 0
        h = heights(tile)
        # Both copies of a border sample must use the shared grid line. A tile
        # only knows the slope on its side of that line.
        def corners(axis):
            at = axis[rows]
            # The hedge skirt samples the slope one grid step beyond its last shoot.
            indices = np.floor(at-1/3), np.floor(at), np.floor(at)+1, np.ceil(at+1/3)
            return [np.where(at < .5, 0, np.where(at > T-.5, T, i)).astype(int) for i in indices]

        # The skirt follows the low corner even when its centre stands above the ceiling.
        samples = [h[b, a] for b in corners(v) for a in corners(u)]
        low = np.minimum.reduce(samples)*.01
        high = np.maximum.reduce(samples)*.01
        take = np.unique(rows[(low <= self.top[hits]) & (high+1.3 >= self.bottom[hits])])
        ground[z[take], x[take]] = GRASS
        # A tuft of grass on the lip can hang through the ceiling too.
        lip = rows[(low <= self.top[hits]) & (high > self.top[hits]) & (high+1.3 >= self.bottom[hits])]
        ground[z[lip], x[lip]] = GROUND
        return len(take)

    def clear(self, tile):
        """Keep the bank, surveyed trees and plants on intact roofs. A crown can reach past its root."""
        changes = Counter()
        kept = []
        for plant in tile['plants']:
            x, y, z, height, kind, seed = plant[:6]
            if kind in UNDERGROWTH:
                wide, tall = drawn(kind, height, seed)
                if self.overlaps(x, y, z, wide*CROWNS[kind].max(), tall):
                    changes[kind] += 1
                    continue
            kept.append(plant)
        tile['plants'] = kept
        posts = []
        for prop in tile['props']:
            if prop[0] == 'light' and self.overlaps(*prop[1:4], .1, 0):
                changes['light'] += 1
            else:
                posts.append(prop)
        tile['props'] = posts
        return changes


def landing(tile, ground, stair):
    """Continue an exposed stair foot onto the paving, leaving other levels alone."""
    (ax, _, az), (x, y, z) = stair['points']
    u, v = x-tile['i']*T, z-tile['k']*T
    # Leave shared height samples and their slopes to the regional ground pass.
    if min(u, v, T-u, T-v) < 5:
        return False
    f = tile['factor']
    material = ground[1+int(v*f), 1+int(u*f)]
    if material not in (PAVE, SETT, STONE, ASPHALT_WALK):
        return False
    h = heights(tile).astype(float)*.01
    i, j = int(u), int(v)
    a, b = u-i, v-j
    (p, q), (r, t) = h[j:j+2, i:i+2]
    base = p+(q-p)*a+(r-p)*b if a+b <= 1 else t+(r-t)*(1-a)+(q-t)*(1-b)
    gap = y-base
    # Between one and three risers. A larger gap may be a path under the stairs.
    if not .16 < gap < .48:
        return False
    dz, dx = np.ogrid[-v:T+1-v, -u:T+1-u]
    # Spread the rise across four metres with no step at the edge.
    weight = np.clip((5-np.hypot(dx, dz))/4, 0, 1)
    put_heights(tile, np.rint(100*(h+weight*gap)).astype('<i2'))
    tx, tz = np.array([x-ax, z-az])/np.hypot(x-ax, z-az)
    axis = (np.arange(len(ground))-.5)/f
    dx, dz = axis-u, axis[:, None]-v
    apron = (np.abs(dx*tx+dz*tz) <= 1) & (np.abs(dz*tx-dx*tz) <= stair['width']/2)
    ground[apron & np.isin(ground, (GROUND, GRASS, SHRUB))] = material
    return True


def split_roads(decks):
    """The narrow seam between adjacent road decks. Ignore the ends of consecutive slabs."""
    roads = [d for d in decks if d.get('source') == 'road']
    shapes = sh.STRtree([sh.Polygon(d['outline']).buffer(0) for d in roads])
    seams = []
    for i, shape in enumerate(shapes.geometries):
        a = roads[i]['axis']
        for j in shapes.query(shape, predicate='dwithin', distance=1):
            if j <= i:
                continue
            b = roads[j]['axis']
            if a[2]*b[2]+a[3]*b[3] > -.95 or abs(a[5]-b[5]) > 1:
                continue
            seam = shape.buffer(1).intersection(shapes.geometries[j].buffer(1))
            if not seam.is_empty:
                seams.append(seam)
    return sh.STRtree(seams)


def join_paving(tile, ground, seams):
    """Give single-sample paving between bridge halves a continuous edge on bare ground."""
    if tile['factor'] < 2:
        return 0
    paved = ground == PAVE
    thin = paved & ~binary_opening(paved, np.ones((2, 2), bool))
    z, x = np.nonzero(thin)
    points = sh.points(tile['i']*T+(x-.5)/tile['factor'], tile['k']*T+(z-.5)/tile['factor'])
    rows = seams.query(points, predicate='intersects')[0]
    if not len(rows):
        return 0
    seed = np.zeros_like(paved)
    seed[z[rows], x[rows]] = True
    fill = binary_dilation(seed, np.ones((3, 3), bool)) & (ground == GROUND)
    # Never introduce another sliver or change a shared tile edge.
    fill &= binary_opening(paved | fill, np.ones((2, 2), bool))
    fill[:2] = fill[-2:] = False
    fill[:, :2] = fill[:, -2:] = False
    ground[fill] = PAVE
    return int(fill.sum())


def apply(stage, plan=None):
    city = Path(stage)/'city'
    if plan is None:
        plan = json.loads(subprocess.check_output(['node', ROOT/'scripts/station_openings.mjs', city/'paths.rc']))
    openings = Openings(plan['cuts'])
    seams = split_roads(read(city/'paths.rc')['crossings'])
    release = Path(stage)/'release.json'
    files = json.loads(release.read_bytes())['files']
    counts = Counter()
    for key in json.loads((city/'city.json').read_bytes())['cells']:
        i, k = map(int, key.split('_'))
        bounds = sh.box(i*T, k*T, (i+1)*T, (k+1)*T)
        station = openings.shapes.query(bounds, predicate='dwithin', distance=4).size
        bridge = seams.query(bounds).size
        if not station and not bridge:
            continue
        name = f'tiles/{key}.rc'
        tile = read(city/name)
        changes = openings.clear(tile) if station else Counter()
        ground = np.frombuffer(b64decode(tile['ground']), 'u1').reshape(T*tile['factor']+2, -1).copy()
        if bridge and (joined := join_paving(tile, ground, seams)):
            changes['paving cells'] = joined
        if station and (removed := openings.beds(tile, ground)):
            changes['shrub cells'] = removed
        for stair in plan['stairs']:
            if landing(tile, ground, stair):
                changes['landings'] += 1
        if changes['shrub cells'] or changes['landings'] or changes['paving cells']:
            repaint(tile, ground)
        if changes:
            counts.update(changes)
            counts['tiles'] += 1
            data = packed(tile)
            write(city/name, data)
            files[name] = hashlib.sha256(data).hexdigest()
    write(release, marker(files))
    return counts
