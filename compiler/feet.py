"""Walls that end above the ground get a base down to it.

`perustus` closes small gaps early, for houses it knows everything about. This rule runs on the
finished ground and asks one question: does the lower edge of a wall hang in the air? A place where
people walk or trains run below a house stays open.
"""
import numpy as np
import shapely as sh

from .perustus import trace, triangle_height

LOW = 30      # Centimetres above the lowest wall that still belong to the ground floor
GAP = 5       # A smaller gap hides in the grass
STEP = 60     # A gap this small below a path is a doorstep
WALK = 190    # Room to walk below a house
ARCH = 150    # Higher than this, the lower edge of an upper wall is an arch or a bay
WET = 35      # Ground this low is water
BURIED = 8    # The new face ends this far below the ground
INSIDE = 3.   # Metres of a path within a house that make it a passage
ROOM = 1.25   # Metres that stay open on each side of a path that meets a wall
PIECE = 2.    # A shorter piece of wall beside a path stays open too


def hanging(tri):
    """Lower edges of the walls, as (edges in plan, heights of their ends). `tri` holds whole centimetres."""
    n = np.cross(tri[:, 1]-tri[:, 0], tri[:, 2]-tri[:, 0]).astype(float)
    upright = np.abs(n[:, 1]) <= .08*np.linalg.norm(n, axis=1)
    below, above = {}, set()
    for face in tri[upright & (np.abs(n).sum(axis=1) > 0)].tolist():
        for i in range(3):
            a, b, c = face[i], face[(i+1) % 3], face[(i+2) % 3]
            if a[0] == b[0] and a[2] == b[2]:
                continue
            key = tuple(sorted((tuple(a), tuple(b))))
            if c[1] > max(a[1], b[1]):
                # The face below runs along the shared edge the other way, so both look outward.
                below[key] = b, a
            else:
                # The wall goes on below or beside this edge, as at the diagonal of a wall with a sloping top.
                above.add(key)
    rows = [v for key, v in below.items() if key not in above]
    if not rows:
        return np.empty((0, 2, 2), int), np.empty((0, 2), int)
    rows = np.array(rows)
    return rows[:, :, [0, 2]], rows[:, :, 1]


def elevation(h, points):
    """Drawn height in centimetres at points in lattice units, NaN outside."""
    i, k = np.floor(points).astype(int).T
    out = np.full(len(points), np.nan)
    ok = (i >= 0) & (k >= 0) & (i+1 < h.shape[1]) & (k+1 < h.shape[0])
    i, k = i[ok], k[ok]
    u, v = points[ok].T-[i, k]
    out[ok] = triangle_height(*(h[k+b, i+a].astype(float) for b in (0, 1) for a in (0, 1)), u, v)
    return out


def faces(edges, ends, bottom):
    """Two triangles from each edge down to its own level bottom."""
    top = np.insert(edges, 1, ends, axis=2)
    low = np.insert(edges, 1, bottom[:, None], axis=2)
    corners = np.stack((top[:, 0], top[:, 1], low[:, 1], low[:, 0]), axis=1)
    return corners[:, [[0, 1, 2], [0, 2, 3]]].reshape(-1, 3, 3)


def beside(edges, ends, paths):
    """The parts of walls that stand clear of the paths that meet them."""
    pieces, heights = [], []
    for wall, y, line in zip(edges, ends, sh.linestrings(edges*.01)):
        for part in sh.get_parts(line.difference(paths)):
            if part.length >= PIECE:
                ab = sh.get_coordinates(part)[[0, -1]]
                t = sh.line_locate_point(line, sh.points(ab), normalized=True)
                pieces.append(np.where(np.isin(t, (0, 1))[:, None], wall[np.rint(t).astype(int)], np.rint(ab*100)))
                heights.append(np.rint(y[0]+t*(y[1]-y[0])))
    return np.array(pieces, int).reshape(-1, 2, 2), np.array(heights, int).reshape(-1, 2)


def lowest(h, origin, edges):
    """The lowest ground along each edge."""
    points, owner = trace(edges*.01-origin)
    ground, low = elevation(h, points), np.full(len(edges), np.inf)
    np.minimum.at(low, owner, np.where(np.isfinite(ground), ground, -np.inf))
    return low


def build(tri, h, origin, footprint, ways=(), floor=0):
    """New faces for one house, or None.

    `h` is the ground in centimetres, `origin` the place of its first point, `footprint` the house and `ways`
    the paths and tracks near it, all in the metres of `tri`. `floor` is the recorded height of the ground floor
    in centimetres: part of a house can go deeper."""
    edges, ends = hanging(tri)
    if not len(edges):
        return None
    base = ends.min(axis=1)
    low = lowest(h, origin, edges)
    gap = base-low
    bottom = tri[:, :, 1].min()
    # A roof or a house that hangs well above its own ground floor has no walls to bring down.
    upper = base > (floor if floor and bottom > floor+ARCH else max(bottom, floor))+LOW
    take = (gap > GAP) & (low > WET) & ~(upper & (gap > ARCH))
    # An edge steeper than any ramp is the side of a wall whose neighbour has other corners.
    take &= np.abs(ends[:, 0]-ends[:, 1]) <= np.linalg.norm(edges[:, 0]-edges[:, 1], axis=1)
    if not take.any():
        return None
    ways = [w for w in ways if w.dwithin(footprint, 1)]
    if ways:
        through = any(w.intersection(footprint).length > INSIDE for w in ways)
        take &= ~(through & (gap > WALK))
        paths = sh.union_all(ways)
        met = take & (gap > STEP) & sh.dwithin(sh.linestrings(edges*.01), paths, .3)
        # One path to a door leaves an opening of its own width, not a whole wall in the air.
        parts, heights = beside(edges[met], ends[met], paths.buffer(ROOM))
        ground = lowest(h, origin, parts) if len(parts) else np.empty(0)
        dry = (heights.min(axis=1) > ground+GAP) & (ground > WET)
        edges, ends = np.concatenate((edges, parts)), np.concatenate((ends, heights))
        low, take = np.concatenate((low, ground)), np.concatenate((take & ~met, dry))
    if not take.any():
        return None
    return faces(edges[take], ends[take], np.floor(low[take]).astype(int)-BURIED)
