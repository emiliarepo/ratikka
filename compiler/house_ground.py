"""Ground under houses.

Nobody can measure the ground under a house. The survey fills the gap from what it saw, sometimes a ramp or a
deck that stood there before the house. Such a mound shows where people can look or walk into the ground floor.
Inside such a house the ground may stand no higher than a sheet that is stretched between the ground on all
sides of it. Closed houses hide theirs and keep it.
"""
import json
from pathlib import Path

import numpy as np
from rasterio.features import rasterize
from rasterio.transform import Affine
from scipy import sparse
from scipy.ndimage import binary_dilation, distance_transform_edt, find_objects, label
from scipy.sparse.linalg import spsolve
import shapely as sh

from .layout import PATH_WIDTH, ROAD_WIDTH

ARCADES = Path(__file__).with_name('overrides')/'arcades.json'
SHORT = 1.  # A way that only touches a corner is no passage
LEAST = .5  # Smaller mounds stay as they are
SPARE = .1  # Metres above the sheet that stay
RIM = 3     # Metres around houses that take part


def sheet(h, inside):
    """Heights at the points `inside`, each the mean of its four neighbours. The rest of `h` stays fixed."""
    spot = np.full(h.shape, -1)
    r, c = np.nonzero(inside)
    spot[r, c] = np.arange(len(r))
    known, count = np.zeros(len(r)), np.zeros(len(r))
    rows, cols = [], []
    for dr, dc in ((0, 1), (0, -1), (1, 0), (-1, 0)):
        a, b = r+dr, c+dc
        ok = (a >= 0) & (b >= 0) & (a < h.shape[0]) & (b < h.shape[1])
        n = np.flatnonzero(ok)
        count[n] += 1
        other = spot[a[n], b[n]]
        fixed = other < 0
        known[n[fixed]] += h[a[n[fixed]], b[n[fixed]]]
        rows.append(n[~fixed])
        cols.append(other[~fixed])
    rows, cols = np.concatenate(rows), np.concatenate(cols)
    m = sparse.diags(count)-sparse.coo_matrix((np.ones(len(rows)), (rows, cols)), (len(r), len(r)))
    return spsolve(m.tocsc(), known)


def flatten(h, houses, entered):
    """Take the mounds in the `entered` part of `houses`, two masks over `h`, out of the ground.

    Returns how many groups of houses changed."""
    # The survey smears what stands inside across the wall.
    inside = binary_dilation(houses)
    entered = binary_dilation(entered) & inside
    if not inside.any() or inside.all():
        return 0
    near = distance_transform_edt(inside, return_distances=False, return_indices=True)
    mound = entered & (h-h[tuple(near)] > LEAST)
    if not mound.any():
        return 0
    groups, _ = label(inside)
    changed, boxes = 0, find_objects(groups)
    for n in np.unique(groups[mound]):
        rows, cols = (slice(max(0, s.start-1), s.stop+1) for s in boxes[n-1])
        part, mine = h[rows, cols], groups[rows, cols] == n
        if mine.all():
            continue
        top = sheet(part.astype(float), mine)
        old, here = part[mine], entered[rows, cols][mine]
        if (old-top)[here].max() > LEAST:
            part[mine] = np.where(here, np.minimum(old, top+SPARE), old)
            changed += 1
    return changed


def passage(f):
    """A way through a house at street level."""
    kind = (f.get('highway') or '').removesuffix('_link')
    return ((kind in PATH_WIDTH or kind in ROAD_WIDTH) and f.get('area') != 'yes' and
            (f.get('tunnel') == 'building_passage' or f.get('covered') not in (None, 'no')) and
            f.get('tunnel') in (None, 'no', 'building_passage') and f.get('layer', '0') == '0' and
            f.get('level', '0') == '0' and all(f.get(tag) in (None, 'no') for tag in ('bridge', 'indoor')))


def open_houses(city):
    """Names of houses that people can walk or look into: without collision walls, or with a passage."""
    names = {name for row in json.loads(ARCADES.read_bytes()).values() for name in row}
    for way in filter(passage, city.ways):
        names.update(f.id for f in city.buildings.near(way.g) if f.g.intersection(way.g).length > SHORT)
    return names


def apply(city):
    """Lay the ground under every open house, with the houses that stand wall to wall with it."""
    land = city.land
    shapes = np.array([f.g.buffer(RIM/2, join_style='mitre') for f in city.buildings], dtype=object)
    if not len(shapes):
        return 0
    # A group is solved whole, whatever block of the map it lies in.
    pairs = sh.STRtree(shapes).query(shapes, predicate='intersects')
    _, group = sparse.csgraph.connected_components(
        sparse.coo_matrix((np.ones(pairs.shape[1]), pairs), (len(shapes), len(shapes))), directed=False)
    names = open_houses(city)
    known = np.array([f.id in names for f in city.buildings])
    order = np.argsort(group, kind='stable')
    changed = 0
    for members in np.split(order, np.flatnonzero(np.diff(group[order]))+1):
        if not known[members].any():
            continue
        x0, z0, x1, z1 = sh.total_bounds(shapes[members])
        left, top = max(int(x0)-RIM-land.x0, 0), max(int(z0)-RIM-land.z0, 0)
        part = land.h[top:int(z1)+RIM+1-land.z0, left:int(x1)+RIM+1-land.x0]
        if min(part.shape) < 3 or np.ptp(part) <= LEAST:
            continue
        mask, entered = (rasterize([(city.buildings.features[n].g, 1) for n in some], out_shape=part.shape,
                                   transform=Affine.translation(left+land.x0-.5, top+land.z0-.5), all_touched=True) > 0
                         for some in (members, members[known[members]]))
        wet = land.water[top:top+part.shape[0], left:left+part.shape[1]]
        changed += flatten(part, mask & ~wet, entered & ~wet)
    city.counts['houses_on_mounds'] = changed
    return changed
