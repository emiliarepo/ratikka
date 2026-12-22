"""Fit the height of connected railway tracks so that trains can run on them.

The ground under a track is a noisy record of its height: the elevation model
rounds off banks and drops to the street wherever the track crosses a bridge.
Each formation gets the smoothest profile that still follows the ground, bends
gently and stays inside the grade a railway of its kind has.
"""
import numpy as np
from scipy.sparse import coo_matrix, diags, vstack
from scipy.sparse.linalg import splu

# Steepest grade and the shortest wave in metres that the ground may leave in
# the rails. The coast line and the main line are built to 12.5 per mille.
MAIN = .0125, 260
YARD = .035, 110
# The elevation model rounds off a bank for some metres before a bridge.
BANK = 12


def fit(lines, fixed=None):
    """Return the points of every line with fitted heights.

    lines hold x, height, z in points, depot for yard track, and bridge or tunnel
    where the ground is not the track's own. fixed(xz, ground) gives heights that must
    stay, or NaN. Ends that share a position share a height."""
    points = np.vstack([line['points'] for line in lines])
    size = [len(line['points']) for line in lines]
    start = np.r_[0, np.cumsum(size)]
    owner = np.repeat(np.arange(len(lines)), size)
    xz, first, ids = np.unique(points[:, ::2].round(3), axis=0, return_index=True, return_inverse=True)
    ids = ids.ravel()
    n = len(xz)
    measured = points[first, 1].copy()

    inner = np.ones(len(points)-1, bool)
    inner[start[1:-1]-1] = False
    a, b, line = ids[:-1][inner], ids[1:][inner], owner[:-1][inner]
    length = np.maximum(.05, np.linalg.norm(xz[b]-xz[a], axis=1))
    yard = np.array([bool(line.get('depot')) for line in lines])
    limit = np.where(yard[line], YARD[0], MAIN[0])

    held = np.full(n, np.nan) if fixed is None else np.asarray(fixed(xz, measured), float)
    trust = clear(lines, points, ids, n)
    share = np.bincount(np.r_[a, b], np.r_[length, length]/2, n)
    known = np.isfinite(held)
    measured[known] = held[known]

    bend = bends(lines, ids, start, xz, a, b, length, line)
    wave = np.where(yard[bend[3]], YARD[1], MAIN[1])/(2*np.pi)
    smooth = rows(bend, wave**2, n)
    stiff = smooth.T@smooth
    slope = coo_matrix((np.r_[-1/length, 1/length], (np.tile(np.arange(len(a)), 2), np.r_[a, b])),
                       shape=(len(a), n)).tocsr()
    y, over, push = measured.copy(), np.zeros(len(a)), np.zeros(len(a), bool)
    for _ in range(40):
        weight = share*trust*np.minimum(1, .25/np.maximum(.01, abs(y-measured)))+1e-6
        weight[known] = 1e7
        grip = np.where(push, 3e6*length, 0)
        system = diags(weight)+stiff+slope.T@diags(grip)@slope
        fresh = splu(system.tocsc()).solve(weight*measured+slope.T@(grip*over))
        grade = slope@fresh
        push |= abs(grade) > limit
        over = np.sign(grade)*limit
        moved = abs(fresh-y).max()
        y = fresh
        if moved < .002 and not np.any(abs(grade) > limit*1.02):
            break
    out = points.copy()
    out[:, 1] = y[ids]
    return np.split(out, start[1:-1])


def clear(lines, points, ids, n):
    """How far the ground at each node can be trusted, from 0 on a bridge or in a tunnel to 1."""
    from scipy.spatial import cKDTree
    from shapely import LineString
    ends = [np.array(LineString(line['points'][:, ::2]).segmentize(3).coords)
            for line in lines if line.get('bridge') or line.get('tunnel')]
    trust = np.ones(n)
    if ends:
        near = cKDTree(np.vstack(ends)).query(points[:, ::2], distance_upper_bound=BANK)[0]
        trust[ids[near < BANK]] = 0
    return trust


def bends(lines, ids, start, xz, a, b, length, line):
    """Every pair of segments a train runs over in turn: three nodes, line and two lengths."""
    same = np.flatnonzero((b[:-1] == a[1:]) & (line[:-1] == line[1:]))
    found = [(a[i], b[i], b[i+1], line[i], length[i], length[i+1]) for i in same]
    tips = {}
    for j in range(len(lines)):
        p = ids[start[j]:start[j+1]]
        for node, other in ((p[0], p[1]), (p[-1], p[-2])):
            v = xz[other]-xz[node]
            tips.setdefault(node, []).append((other, v, np.linalg.norm(v), j))
    through = {}
    for i in same:
        through.setdefault(b[i], []).append(i)
    for node, arms in tips.items():
        # A branch can leave in the middle of a track that is not split there.
        for i in through.get(node, ()):
            for other in (a[i], b[i+1]):
                v = xz[other]-xz[node]
                arms = [*arms, (other, v, np.linalg.norm(v), None)]
        for i, (p, u, lu, j) in enumerate(arms):
            for q, v, lv, k in arms[i+1:]:
                if (j is not None or k is not None) and min(lu, lv) > .05 and u@v < -.94*lu*lv:
                    found.append((p, node, q, j if j is not None else k, lu, lv))
    if not found:
        return [np.empty(0, int)]*4+[np.empty(0)]*2
    p, q, r, j, lu, lv = zip(*found)
    return [np.array(v, int) for v in (p, q, r, j)]+[np.maximum(.05, lu), np.maximum(.05, lv)]


def rows(bend, weight, n):
    p, q, r, _, u, v = bend
    scale = weight/np.sqrt((u+v)/2)
    i = np.arange(len(p))
    return coo_matrix((np.r_[scale/u, -scale*(1/u+1/v), scale/v],
                       (np.tile(i, 3), np.r_[p, q, r])), shape=(len(p), n)).tocsr()
