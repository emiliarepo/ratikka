"""Ramps where a path or street would climb a cliff.

Every street lies on its own level, so where a path meets another street, the mouth of a tunnel or the edge of
a pit, the ground can jump by metres within one step. This pass spreads such a jump along the way itself, as a
slope that people can walk. A street that crosses keeps its level, and so do tracks and what a bridge covers.
"""
import numpy as np
from scipy.ndimage import grey_closing, grey_opening
from scipy.spatial import cKDTree
import shapely as sh

STEP = .5     # Metres between two samples of a way
JUMP = .8     # This much within a metre is a cliff
SLOPES = .1, .15, .2, .25, .35  # A ramp is as gentle as the room allows, in metres per metre
STREET = .15  # and no steeper than this on a street
ROOM = 26.    # It is no longer than this
REACH = 20.   # and ends this far from the cliff
APART = 6.    # Cliffs closer than this share one
STOREY = 3.   # A way that would move more than this belongs to another level
ROUNDS = 4    # A ramp can make room for another
SMALL = .5    # A climb of this much in a metre does no harm
GAIN = .8     # A ramp must leave no more than this part of the harm on all ways around it
WORSE = 1., .2  # and may not make a climb this high in a metre that was lower by this much before
TENDER = .3   # Ground beside a house moves no more than this
SIDE = .7     # It is this much wider than the way on both sides
SLOT = 4.     # A gap or a ridge across a way that is narrower than this is a fault of the survey
BANK = 2.5    # and then slopes to the ground beside it


def height(h, at):
    """Bilinear heights at (x, z) in lattice units."""
    x, z = np.clip(at[:, 0], 0, h.shape[1]-1.001), np.clip(at[:, 1], 0, h.shape[0]-1.001)
    i, k = x.astype(int), z.astype(int)
    u, v = x-i, z-k
    return (h[k, i]*(1-u)+h[k, i+1]*u)*(1-v)+(h[k+1, i]*(1-u)+h[k+1, i+1]*u)*v


def eased(y, held, slope):
    """A profile no steeper than slope that stays near y, and on it where held. Also tells whether it could."""
    n = np.arange(len(y))*STEP*slope
    torn = np.zeros(len(y), bool)
    up = np.maximum(np.maximum.accumulate(y+n)-n, (np.maximum.accumulate((y-n)[::-1]))[::-1]+n)
    down = np.minimum(np.minimum.accumulate(y-n)+n, (np.minimum.accumulate((y+n)[::-1]))[::-1]-n)
    out = (up+down)/2
    if held.any():
        # The held samples decide first, the rest gives way.
        low = np.where(held, y, np.inf)
        high = np.where(held, y, -np.inf)
        top = np.minimum(np.minimum.accumulate(low-n)+n, (np.minimum.accumulate((low+n)[::-1]))[::-1]-n)
        floor = np.maximum(np.maximum.accumulate(high+n)-n, (np.maximum.accumulate((high-n)[::-1]))[::-1]+n)
        # Between two streets that no such slope connects, split the difference.
        torn = top < floor-.01
        middle = (top+floor)/2
        out = np.where(torn, middle, np.clip(out, floor, top))
        out = np.where(held, y, out)
    return out, not torn.any()


def plain(y):
    """A profile without its narrow gaps and ridges. Its ends stay, since a gap has two sides."""
    n = 2*int(SLOT/STEP/2)+1
    padded = np.pad(y, n, 'edge')
    filled = grey_closing(padded, n)[n:-n]
    cut = grey_opening(padded, n)[n:-n]
    out = np.where(filled-y > JUMP, filled, np.where(y-cut > JUMP, cut, y))
    out[:2], out[-2:] = y[:2], y[-2:]
    return out


def samples(line):
    n = int(line.length/STEP)+1
    return sh.get_coordinates(sh.line_interpolate_point(line, np.arange(n)*STEP))


def harm(climb):
    """How badly ways climb, from the climb of every metre. One high step counts more than two low ones."""
    return float((np.maximum(climb-SMALL, 0)**2).sum())


def lay(out, at, fresh, moved, half, own, held, free):
    """The points of the lattice that a ramp changes, and their heights."""
    wide = half+SIDE+BANK
    (x0, z0), (x1, z1) = np.floor(at[moved].min(axis=0)-wide).astype(int), np.ceil(at[moved].max(axis=0)+wide).astype(int)+1
    x0, z0, x1, z1 = max(x0, 0), max(z0, 0), min(x1, out.shape[1]), min(z1, out.shape[0])
    x, z = (q.ravel() for q in np.meshgrid(np.arange(x0, x1), np.arange(z0, z1)))
    d, i = cKDTree(at).query(np.column_stack((x, z)), distance_upper_bound=wide)
    ok = np.isfinite(d)
    # The samples that stay end the ramp.
    ok[ok] = np.isin(i[ok], moved)
    ok &= free[z, x] & ((held[z, x] == 0) | (held[z, x] == own))
    x, z, t = x[ok], z[ok], np.clip((wide-d[ok])/BANK, 0, 1)
    y = out[z, x]
    return x, z, y+(fresh[i[ok]]-y)*t*t*(3-2*t)


def junctions(h, ways, free):
    """Where a side road ends in a level street, carry the street across its mouth."""
    ends = {}
    streets = [(line, half, own) for line, half, own in ways if own]
    for line, half, own in streets:
        for tip in (line.coords[0], line.coords[-1]):
            ends.setdefault(tip, {})[own] = (line, half)
    out = h.copy()
    support = grey_opening(h, size=2)
    for line, half, own in streets:
        for tip in line.coords[1:-1]:
            if tip not in ends or not ends[tip].keys()-{own}:
                continue
            at = line.project(sh.Point(tip))
            if min(at, line.length-at) < SLOT:
                continue
            # Read the street beyond the footprint of a short ridge.
            axis = sh.get_coordinates(sh.line_interpolate_point(line, at+np.array([-SLOT, SLOT])))
            if (axis < 1).any() or (axis >= np.array(h.shape[::-1])-1).any():
                continue
            a, b = height(h, axis)
            if abs(a-b) > SMALL:
                continue
            # Only the shared mouth, never the whole width of a wide arterial.
            radius = min(half, BANK)
            x, z = np.rint(tip).astype(int)
            r = int(np.ceil(radius))
            j, i = np.mgrid[z-r:z+r+1, x-r:x+r+1]
            inside = np.hypot(i-tip[0], j-tip[1]) <= radius
            j, i = j[inside], i[inside]
            if (j < 0).any() or (i < 0).any() or (j >= h.shape[0]).any() or (i >= h.shape[1]).any():
                continue
            along = sh.line_locate_point(line, sh.points(i, j))
            level = np.interp(along, [at-SLOT, at+SLOT], [a, b])
            rise = h[j, i]-level
            if rise.max(initial=0) > STOREY:
                continue
            # Unless the centre itself is blocked, a broad shoulder can
            # belong to the uphill side street. Leave it in place.
            blocked = height(h, np.asarray([tip]))[0] > (a+b)/2+SMALL
            cut = free[j, i] & (rise > TENDER) & (blocked | (h[j, i]-support[j, i] > TENDER))
            if not cut.any():
                continue
            # A level driveway can look like a ridge across the street.
            # Keep its mouth if even the steepest join would leave a step.
            if blocked:
                branches = [branch.interpolate(SLOT if branch.coords[0] == tip else -SLOT)
                            for branch, _ in ends[tip].values()]
                if (height(h, sh.get_coordinates(branches)) > (a+b)/2+SLOT*SMALL).any():
                    continue
            out[j[cut], i[cut]] = np.minimum(out[j[cut], i[cut]], level[cut])
            if blocked or len(ends[tip]) != 1:
                continue
            # Where the side street climbs from here, join it to the
            # through road across the whole mouth. Leave its far end.
            branch, width = next(iter(ends[tip].values()))
            if branch.length < SLOT:
                continue
            if branch.coords[-1] == tip:
                branch = sh.reverse(branch)
            end = sh.get_coordinates(branch.interpolate(SLOT))
            if (end < 1).any() or (end >= np.array(h.shape[::-1])-1).any():
                continue
            foot, top = (a+b)/2, height(h, end)[0]
            if abs(top-foot) > SLOT*SMALL:
                continue
            r = int(np.ceil(SLOT+width))
            j, i = np.mgrid[max(0,z-r):min(h.shape[0],z+r+1), max(0,x-r):min(h.shape[1],x+r+1)]
            dots = sh.points(i, j)
            along = sh.line_locate_point(branch, dots)
            on = (along > 0) & (along < SLOT) & sh.dwithin(dots, branch, width)
            profile = foot+(top-foot)*along/SLOT
            blend = np.clip((width+SIDE-sh.distance(dots, branch))/SIDE, 0, 1)
            adjust = on & free[j, i] & (np.abs(profile-h[j, i]) < STOREY)
            out[j[adjust], i[adjust]] = (h[j, i]+blend*(profile-h[j, i]))[adjust]
    return out


def ramps(h, ways, held, free, tender=None):
    """Lattice h in metres with ramps for `ways`, rows of (line, half width, number) in lattice units.

    Streets have a number, paths have 0. `held` has the number of the street at each point, which other ways leave
    as it is. `free` is false where nothing may change, and `tender` true beside houses. A ramp that does the ways around it more harm
    than good is left out.
    Returns the new heights and every ramp as (x, z, metres moved, slope, length, row)."""
    out, places = h.copy(), []
    rows, cols = h.shape
    tracks = [samples(line) for line, _, _ in ways]
    pairs = [(at[:-2], at[2:]) for at in tracks if len(at) > 2]
    if not pairs:
        return out, places
    a, b = (np.concatenate(q) for q in zip(*pairs))
    inner = ((np.minimum(a, b) >= 0) & (np.maximum(a, b) <= (cols-1, rows-1))).all(axis=1)
    a, b = a[inner], b[inner]
    everyone = cKDTree((a+b)/2) if len(a) else None

    def trial(at, fresh, moved, half, own):
        """The points that a change of a way moves, their heights and the harm before and after. None if it may not be."""
        x, z, level = lay(out, at, fresh, moved, half, own, held, free)
        if not len(x):
            return None
        q = np.unique(np.concatenate(everyone.query_ball_point(at[moved], half+SIDE+BANK+1)).astype(int))
        old = out[z, x].copy()
        if tender is not None and (tender[z, x] & (np.abs(level-old) > TENDER)).any():
            return None
        was = np.abs(height(out, a[q])-height(out, b[q]))
        out[z, x] = level
        climb = np.abs(height(out, a[q])-height(out, b[q]))
        out[z, x] = old
        if ((climb > WORSE[0]) & (climb > was+WORSE[1])).any():
            return None
        return x, z, level, harm(was), harm(climb)
    for _ in range(ROUNDS):
        count = len(places)
        for number, (at, (_, half, own)) in enumerate(zip(tracks, ways)):
            if len(at) < 4:
                continue
            slopes = [q for q in SLOPES if q <= STREET or not own]
            inside = (at > 1).all(axis=1) & (at[:, 0] < cols-2) & (at[:, 1] < rows-2)
            near = np.rint(np.clip(at, 0, (cols-1, rows-1))).astype(int)
            fixed = held[near[:, 1], near[:, 0]]
            fixed = (fixed != 0) & (fixed != own)
            good = inside & free[near[:, 1], near[:, 0]]
            for part in np.split(np.arange(len(at)), np.flatnonzero(np.diff(good.astype(int)))+1):
                if len(part) < 4 or not good[part[0]]:
                    continue
                y = height(out, at[part])
                fresh = plain(y)
                bad = np.flatnonzero((np.abs(fresh-y) > .03) & ~fixed[part])
                for moved in np.split(bad, np.flatnonzero(np.diff(bad) > 2)+1) if len(bad) else ():
                    tried = trial(at[part], fresh, moved, half, own)
                    if tried and tried[4] < GAIN*tried[3]:
                        x, z, level = tried[:3]
                        out[z, x] = level
                        places.append((*at[part[moved[len(moved)//2]]], float(np.abs(fresh-y)[moved].max()), 0., len(moved)*STEP, number))
                y = height(out, at[part])
                jumps = np.flatnonzero(np.abs(y[2:]-y[:-2]) > JUMP)+1
                # One ramp for each cliff.
                for jump in np.split(jumps, np.flatnonzero(np.diff(jumps) > APART/STEP)+1) if len(jumps) else ():
                    y = height(out, at[part])
                    far = np.abs(np.arange(len(part))[:, None]-jump).min(axis=1)*STEP
                    best = None
                    for slope in slopes:
                        fresh, fits = eased(y, fixed[part] | (far > REACH), slope)
                        moved = np.flatnonzero(np.abs(fresh-y) > .03)
                        rise = float(np.abs(fresh-y).max())
                        if not len(moved) or rise > STOREY or len(moved)*STEP > ROOM and slope != slopes[-1]:
                            continue
                        tried = trial(at[part], fresh, moved, half, own)
                        if not tried:
                            continue
                        x, z, level, before, after = tried
                        if after < GAIN*before and (best is None or after-before < best[0]):
                            best = after-before, x, z, level, rise, slope, len(moved)*STEP
                    if best:
                        _, x, z, level, *size = best
                        out[z, x] = level
                        places.append((*at[part[jump[len(jump)//2]]], *size, number))
        if len(places) == count:
            break
    return out, places


def path_mouths(h, ways, free):
    """Continue a low street under a narrow ridge at the foot of an uphill path."""
    streets = {p for line, _, road in ways if road for p in line.coords}
    out = h.copy()
    if not streets:
        return out
    low = grey_opening(h, size=3)
    tree = sh.STRtree([line for line, _, _ in ways])
    distance = np.arange(0, SLOT+STEP, STEP)
    for line, width, road in ways:
        if road or line.length < SLOT:
            continue
        for tip in (line.coords[0], line.coords[-1]):
            if tip not in streets:
                continue
            path = line if line.coords[0] == tip else sh.reverse(line)
            at = sh.get_coordinates(sh.line_interpolate_point(path, distance))
            if (at < 2).any() or (at >= np.array(h.shape[::-1])-2).any():
                continue
            y = height(h, at)
            if y[-1]-y[0] < JUMP or y[-1]-y[0] > STOREY:
                continue
            x, z = np.rint(at).astype(int).T
            ridge = free[z, x] & (h[z, x]-low[z, x] >= SMALL)
            if not ridge.any():
                continue
            # Keep the street and every protected point. Taper the cut at
            # the sides of the path, leaving the upper landing in place.
            reach = min(line.length, SLOT+BANK)
            landing = sh.get_coordinates(path.interpolate(reach))
            if (landing < 1).any() or (landing >= np.array(h.shape[::-1])-1).any():
                continue
            end = height(h, landing)[0]
            if not JUMP < end-y[0] <= reach*SLOPES[-1]:
                continue
            dx, dz = np.rint(tip).astype(int)
            r = int(np.ceil(reach+width+SIDE))
            j, i = np.mgrid[max(0,dz-r):min(h.shape[0],dz+r+1), max(0,dx-r):min(h.shape[1],dx+r+1)]
            dots = sh.points(i, j)
            along = sh.line_locate_point(path, dots)
            blend = np.clip((width+SIDE-sh.distance(path, dots))/SIDE, 0, 1)
            mask = free[j, i] & (along > 0) & (along < reach) & (blend > 0)
            if not mask.any():
                continue
            cells = j[mask], i[mask]
            along = along[mask]
            # A straight grade must also meet any low points it crosses.
            profile = y[0]+(end-y[0])*along/reach
            for offset, level in zip(distance, y):
                profile = np.minimum(profile, level+SLOPES[-1]*np.abs(along-offset))
            cut = np.maximum(0, h[cells]-profile)*blend[mask]
            if cut.max() > STOREY:
                continue
            # A crossing path must not inherit the step.
            near = tree.query(sh.Point(tip), predicate='dwithin', distance=r+1)
            tracks = [samples(tree.geometries[n]) for n in near]
            a = np.concatenate([q[:-2] for q in tracks])
            b = np.concatenate([q[2:] for q in tracks])
            was = np.abs(height(out, a)-height(out, b))
            before = out[cells]
            out[cells] = np.minimum(before, h[cells]-cut)
            climb = np.abs(height(out, a)-height(out, b))
            if ((climb > WORSE[0]) & (climb > was+WORSE[1])).any():
                out[cells] = before
    return out
