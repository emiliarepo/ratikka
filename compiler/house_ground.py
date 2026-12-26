"""Ground under houses.

Nobody can measure the ground under a house. The survey fills the gap from what it saw, sometimes a ramp or a
deck that stood there before the house. Closed houses hide such a mound. Where people can walk in, it has to go:
`level` lays the ground of an open house, and `passages` that of the mapped ways through all the others. Both only
lower the ground, and both run when the streets around have their heights.
"""
import numpy as np
from rasterio.features import rasterize
from rasterio.transform import Affine
from scipy import sparse
from scipy.ndimage import binary_dilation, label
from scipy.sparse.linalg import spsolve
import shapely as sh

from .layout import PATH_WIDTH, ROAD_WIDTH, width

LEAST = .5  # Smaller mounds stay as they are
SPARE = .1  # Metres above the level around that stay
SHORT = 1.  # A way that only touches a corner is no passage
OUT = 1.5   # The survey smears a mound this far across a wall, and a passage is cleared this far beside the way


def sheet(h, inside):
    """Heights at the points `inside`, each the mean of its four neighbours. The rest of `h` stays fixed."""
    spot = np.full(h.shape, -1)
    r, c = np.nonzero(inside)
    spot[r, c] = np.arange(len(r))
    known, count = np.zeros(len(r)), np.zeros(len(r))
    rows, cols = [], []
    for dr, dc in ((0, 1), (0, -1), (1, 0), (-1, 0)):
        a, b = r+dr, c+dc
        n = np.flatnonzero((a >= 0) & (b >= 0) & (a < h.shape[0]) & (b < h.shape[1]))
        count[n] += 1
        other = spot[a[n], b[n]]
        fixed = other < 0
        known[n[fixed]] += h[a[n[fixed]], b[n[fixed]]]
        rows.append(n[~fixed])
        cols.append(other[~fixed])
    rows, cols = np.concatenate(rows), np.concatenate(cols)
    m = sparse.diags(count)-sparse.coo_matrix((np.ones(len(rows)), (rows, cols)), (len(r), len(r)))
    return spsolve(m.tocsc(), known)


def level(land, houses):
    """Bring the ground inside `houses` down to a sheet stretched between the ground on all sides of them.

    Houses that stand wall to wall are one. Returns how many of them had a mound."""
    x0, z0, x1, z1 = sh.total_bounds(houses)
    left, top = max(int(x0)-4-land.x0, 0), max(int(z0)-4-land.z0, 0)
    window = np.s_[top:max(int(z1)+5-land.z0, 0), left:max(int(x1)+5-land.x0, 0)]
    h = land.h[window]
    if min(h.shape) < 3:
        return 0
    inside = rasterize([(g, 1) for g in houses], out_shape=h.shape, all_touched=True,
                       transform=Affine.translation(left+land.x0-.5, top+land.z0-.5)) > 0
    inside = binary_dilation(inside) & ~land.water[window]
    groups, count = label(inside)
    if not count or inside.all():
        return 0
    flat = np.zeros(h.shape)
    flat[inside] = sheet(h.astype(float), inside)
    changed = 0
    for n in range(1, count+1):
        mine = groups == n
        if (h-flat)[mine].max() > LEAST:
            land.put(window, np.where(mine, np.minimum(h, flat+SPARE), h))
            changed += 1
    return changed


def passage(f):
    """A way through a house at street level."""
    kind = (f.get('highway') or '').removesuffix('_link')
    return ((kind in PATH_WIDTH or kind in ROAD_WIDTH) and f.get('area') != 'yes' and
            f.g.geom_type == 'LineString' and not f.g.is_ring and
            (f.get('tunnel') == 'building_passage' or f.get('covered') not in (None, 'no')) and
            f.get('tunnel') in (None, 'no', 'building_passage') and f.get('layer', '0') == '0' and
            f.get('level', '0') == '0' and all(f.get(tag) in (None, 'no') for tag in ('bridge', 'indoor')))


def passages(city):
    """Take mounds out of mapped passages. Between its two ends a passage rises no higher than a straight slope.

    A way that ends inside a house stays: nobody knows its level there. Tracks, platforms and authored places
    keep their ground. Returns how many passages had a mound."""
    from .height_owners import PLATFORM
    land, changed = city.land, 0
    ways = [f for f in city.ways if passage(f)]
    if not ways:
        return 0
    halves = np.array([width(f, f.get('highway'))/2 for f in ways])
    tree = sh.STRtree([f.g for f in ways])
    whole = sh.line_merge(sh.union_all([f.g for f in ways]))
    for line in sh.get_parts(whole):
        houses = [f.g for f in city.buildings.near(line)]
        if line.is_ring or not houses or line.intersection(house := sh.union_all(houses)).length <= SHORT:
            continue
        p = sh.get_coordinates(line)
        ends = []
        for a, b in ((p[0], p[1]), (p[-1], p[-2])):
            ends.append(a+(a-b)/np.hypot(*(a-b))*OUT)
        # At both ends the way must come out in the open.
        if sh.intersects_xy(house, np.array(ends)).any() or city.buildings.touches(sh.MultiPoint(ends)):
            continue
        area = line.buffer(halves[tree.query(line, predicate='covers')].max(initial=1.)+OUT, cap_style='flat')
        x0, z0, x1, z1 = area.bounds
        x, z = np.meshgrid(np.arange(int(x0), int(x1)+2), np.arange(int(z0), int(z1)+2))
        inside = sh.contains_xy(area, x, z)
        r, c = z[inside]-land.z0, x[inside]-land.x0
        if not len(r) or min(r.min(), c.min()) < 0 or r.max() >= land.h.shape[0] or c.max() >= land.h.shape[1]:
            continue
        a, b = land.height(ends)
        spots = sh.points(x[inside], z[inside])
        share = sh.line_locate_point(line, spots)/line.length
        top, old = a+(b-a)*share, land.h[r, c]
        free = ~land.water[r, c]
        if land.heights:
            free &= land.heights.owners(r, c) < PLATFORM
        # Beside the way the ground may only slope across it.
        if (old-top)[free & sh.dwithin(line, spots, .8)].max(initial=0) > LEAST:
            land.put((r, c), np.where(free, np.minimum(old, top+SPARE), old))
            changed += 1
    city.counts['passages_with_mounds'] = changed
    return changed
