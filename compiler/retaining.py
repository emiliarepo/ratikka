"""Retaining walls where paved ground steps from one level to another.

The height grid can only step between two of its points, so a wall that runs askew
to the grid shows metre teeth and streaks. This traces the step as one smooth line.
The two rows of points that carry it move sideways onto the line, at most a metre,
and the client draws one wall with a straight top in front of the face. A step in
soil or rock is a bank or a cliff and stays as it was measured.

A wall that the map knows stands on its mapped line, also in grass. The ground beside
it decides how high it is, and whether there is a wall at all.
"""
import numpy as np
from scipy.ndimage import (binary_closing, binary_dilation, binary_opening, distance_transform_edt, gaussian_filter, gaussian_filter1d,
                           grey_closing, grey_opening, label, map_coordinates, maximum, maximum_filter, minimum_filter)
from scipy.spatial import cKDTree

from .layout import (ASPHALT_CYCLE, ASPHALT_WALK, CAST_ROAD, CONCRETE, CROSSING, CURB, CYCLE, GRASS, PAVE, ROAD, ROADSETTS,
                     ROCK, SETT, STONE, STOP, TRAM)

PAVED = (ASPHALT_CYCLE, ASPHALT_WALK, CAST_ROAD, CONCRETE, CROSSING, CURB, CYCLE, PAVE, ROAD, ROADSETTS, SETT, STONE,
         STOP, TRAM)
WET = -1.6    # Height of water
FIN = 1.2     # Height of a fin beside a cutting that no ground would keep
PIER = 4.     # Only a ridge a storey high can be mistaken for ground supporting a bridge
STEP = .5     # Metres between neighbours that make an edge
TALL = 1.2    # A lower smear is a ramp or a kerb
ROCKY = 10.   # and a higher one is a rock cutting
TURF = 3.3    # In grass and soil a wall drops all its height within this many metres
SHARE = .7    # of the drop within two metres
FAR = 1.0     # Furthest move
FOLD = .4     # Twice the area that a triangle of one level may turn over
GAP = .04     # Half the width of the finished face
SOFT = 1.3    # Smoothing of the line, in metres
SHORT = 4.    # A shorter piece is no wall
MOUND = 20.   # Nor is a shorter ring
SPECK = 3     # Points in a speck of ground that is no ground
STRIP = 1.6   # A ledge no wider than this between a house and a drop is part of the house
INNER = 2.5   # Metres inside a house where its ground can show through a wall
LEVEL = 3.    # Smoothing of the top along the wall, in metres
LIP = .12     # Top above the ground it holds
ASIDE = 1.5   # Metres between a mapped wall and its step in the survey
FACE = 2.      # Half the width of a face as the survey smears it
MINE = 3.     # A mapped wall explains every step this close to it
SKIRT = 6.    # The survey smears the foot and the top of a face no further than this
RIDGE = .05   # A smaller lip shows to nobody
WHOLE = .8    # A point this far up a face belongs to the ground above it
SUNK = .4     # Foot below the ground in front
HALO = 16     # Lattice points around a tile that can change something in it
# Every cell has its north-east to south-west diagonal, as the client draws it.
TRIANGLES = (((0, 0), (0, 1), (1, 0)), ((1, 1), (1, 0), (0, 1)))


def edges(h, free):
    """Points at the top and at the foot of a step."""
    top, foot = np.zeros(h.shape, bool), np.zeros(h.shape, bool)
    drop = maximum_filter(h, 5)-minimum_filter(h, 5)
    for a, b in ((np.s_[:, :-1], np.s_[:, 1:]), (np.s_[:-1], np.s_[1:]), (np.s_[:-1, 1:], np.s_[1:, :-1])):
        for lo, hi in ((a, b), (b, a)):
            step = h[hi]-h[lo]
            # A bank spreads its drop over several cells and stays as it is.
            tall = (step > STEP) & (step > SHARE*np.minimum(drop[lo], drop[hi])) & free[lo] & free[hi]
            top[hi] |= tall
            foot[lo] |= tall
    return top, foot


def sharpen(h, paved, free, soft):
    """Stand a wall upright that the survey smeared over a few metres.

    Only a narrow face with a level stretch on both sides is a wall. A bank goes on rising, and grass can lie on a
    steep one with a path at its foot."""
    lo, hi = minimum_filter(h, 7), maximum_filter(h, 7)
    rise = hi-lo
    slope = np.hypot(*np.gradient(h))
    # Loose soil lies no steeper than about 35 degrees.
    sheer = maximum_filter(slope, 5)
    spots = (rise > TALL) & (rise < ROCKY) & (slope > .3) & (sheer > .8) & paved & free
    spots &= ~soft | (rise < TURF*sheer)
    if not spots.any():
        return h
    more = np.maximum(maximum_filter(h, 11)-hi, lo-minimum_filter(h, 11))
    t = (h-lo)/np.maximum(rise, .1)
    out = h.copy()
    face = spots & (more < .3*rise)
    for level_ground, mine in ((t > .75, face & (t >= .5)), (t < .25, face & (t < .5))):
        level_ground &= free & (slope < .6) & (rise > TALL)
        weight = gaussian_filter(level_ground.astype(float), 1.4, truncate=3)
        level = gaussian_filter(np.where(level_ground, h, 0.), 1.4, truncate=3)/np.maximum(weight, 1e-9)
        mine &= weight > .01
        out[mine] = level[mine]
    return out


def turned(dx, dz, top, foot):
    """Points of triangles that a move has turned over."""
    n, m = dx.shape
    z, x = np.mgrid[:n, :m]
    x, z = x+dx, z+dz
    bad = np.zeros(dx.shape, bool)
    for corners in TRIANGLES:
        cut = [np.s_[r:n-1+r, c:m-1+c] for r, c in corners]
        p, q, r = cut
        area = (x[q]-x[p])*(z[r]-z[p])-(x[r]-x[p])*(z[q]-z[p])
        level = np.logical_and.reduce([top[c] for c in cut]) | np.logical_and.reduce([foot[c] for c in cut])
        for c in cut:
            bad[c] |= area < np.where(level, -FOLD, -FOLD/2)
    return bad


def chains(field, live):
    """Smooth lines where the field changes sign inside the live cells, higher ground on the left of the way they run."""
    n, m = field.shape
    follow = {}
    for corners in TRIANGLES:
        v = np.stack([field[r:n-1+r, c:m-1+c] for r, c in corners])
        up = v > 0
        for z, x in np.argwhere(live & (up.any(axis=0) & ~up.all(axis=0))):
            ends = {}
            for a in range(3):
                b = (a+1) % 3
                if up[a, z, x] == up[b, z, x]:
                    continue
                p, q = sorted(((z+corners[a][0], x+corners[a][1]), (z+corners[b][0], x+corners[b][1])))
                t = field[p]/(field[p]-field[q])
                # Going round the triangle, the line enters where the field rises and leaves where it falls.
                ends[bool(up[b, z, x])] = (p, q), (p[1]+(q[1]-p[1])*t, p[0]+(q[0]-p[0])*t)
            follow[ends[True][0]] = ends[False][0], ends[True][1], ends[False][1]
    heads = set(follow)-{k for k, *_ in follow.values()}
    while follow:
        key = min(heads) if heads else min(follow)
        heads.discard(key)
        line = [follow[key][1]]
        while key in follow:
            key, _, end = follow.pop(key)
            line.append(end)
        yield np.array(line, float)


def resample(line, step=.5):
    s = np.r_[0, np.cumsum(np.hypot(*np.diff(line, axis=0).T))]
    t = np.linspace(0, s[-1], max(2, int(np.ceil(s[-1]/step))+1))
    return np.column_stack([np.interp(t, s, q) for q in line.T])


def straighten(rows, tolerance):
    """Fewest points that keep the line within the tolerance, plan and heights together."""
    keep, stack = {0, len(rows)-1}, [(0, len(rows)-1)]
    while stack:
        a, b = stack.pop()
        if b-a < 2:
            continue
        d = rows[b, :2]-rows[a, :2]
        t = np.clip((rows[a:b+1, :2]-rows[a, :2])@d/max(d@d, 1e-9), 0, 1)
        off = np.abs(rows[a:b+1]-rows[a]-t[:, None]*(rows[b]-rows[a])).max(axis=1)
        k = int(off.argmax())
        if off[k] > tolerance:
            keep.add(a+k)
            stack += [(a, a+k), (a+k, b)]
    return rows[sorted(keep)]


def within(rows, size, extra=1):
    """Pieces of a wall inside a tile, keeping adjacent samples for the joint."""
    inside = ((rows[:, :2] >= HALO) & (rows[:, :2] <= HALO+size)).all(axis=1)
    for _ in range(extra):
        inside = np.convolve(inside, np.ones(3), 'same') > 0
    cuts = np.flatnonzero(np.diff(np.r_[0, inside, 0]))
    for a, b in cuts.reshape(-1, 2):
        if b-a > 2:
            yield rows[a:b]


def trim(h, near, paint, below=None):
    """Take away the fins that a cutting left standing: high ground too narrow to stand by itself.

    `near` marks the points that may change. A paved ridge that runs on is the bank of a path, and stays."""
    if below is not None and below.any():
        # A deck two lanes wide can leave a wider ridge than a cutting. Only take it
        # down where the drop is a full railway clearance and no way uses the bank.
        z, x = np.mgrid[-4:5, -4:5]
        level = grey_opening(h, footprint=x*x+z*z <= 4.5**2)
        bank = near & below & (h-level > FIN)
        cut = binary_dilation(bank & (h-level > 6), iterations=2, mask=bank)
        h = np.where(cut, level, h)
    z, x = np.mgrid[-3:4, -3:4]
    level = grey_opening(h, footprint=x*x+z*z <= 12.5)
    fin = near & (h-level > FIN)
    if not fin.any():
        return h
    z, x = np.mgrid[-6:7, -6:7]
    ridge = np.max([grey_opening(h, footprint=np.abs(x*np.sin(a)-z*np.cos(a)) <= .5)
                    for a in np.linspace(0, np.pi, 8, endpoint=False)], axis=0)
    paved = np.isin(paint, PAVED)
    if below is not None:
        # A stripe of paving under a bridge is no evidence for a high bank where no way runs.
        bank = below & fin & paved
        paved &= ~binary_dilation(bank & (h-level > PIER), iterations=2, mask=bank)
    level = np.where(paved, np.maximum(level, ridge), level)
    # The foot of a fin goes with it.
    fin = near & (maximum_filter(fin.astype('u1'), 5) > 0) & (h > level)
    return np.where(fin, level, h)


def rail_verge(h, ways, below):
    """Continue the lower street into a shallow dip under a railway span.

    A deeper drop can carry another way. Leave it and the high ground at
    the abutments alone. Only spread from the first step off the way.
    """
    top = maximum_filter(np.where(ways & below, h, -np.inf), 3)
    free = below & ~ways & ~maximum_filter(h <= WET, 3)
    edge = free & (top-h > FIN) & (top-h < 2.5)
    if not edge.any():
        return h
    # Fall 60 cm per metre, for at most three rows of ground.
    bank = np.where(edge, top-.6, -np.inf)
    for _ in range(2):
        bank = np.where(free, np.maximum(bank, maximum_filter(bank, 3)-.6), -np.inf)
    return np.where(bank-h <= 1.5, np.maximum(h, bank), h)


def cut_teeth(before, h):
    """Lower single points that lost their last square of support when the bank was cut.

    A real crest in the survey stays, as does a corner with two rows of ground behind it.
    """
    level = grey_opening(h, size=2)
    high = (h-level > FIN) & ~maximum_filter(h <= WET, 3)
    if not high.any():
        return h
    supported = before-grey_opening(before, size=2) <= STEP
    return np.where(high & supported, level, h)


def flatten_specks(h, paint):
    """Take away single high points in paved ground, where the survey caught a sign, a pillar or a van."""
    # Even half a step stands out on a footway when all eight neighbours lie below it.
    # A kerb or the crest of a ramp has another point at its own height.
    walk = np.isin(paint, (PAVE, STONE, SETT, CONCRETE, ASPHALT_WALK, ASPHALT_CYCLE))
    beside = maximum_filter(h, footprint=[[1, 1, 1], [1, 0, 1], [1, 1, 1]])
    h = np.where(walk & (h-beside > STEP/2) & (beside > WET), beside, h)
    paved = maximum_filter(np.isin(paint, PAVED).astype('u1'), 3) > 0
    level = grey_opening(h, size=(3, 3))
    high = h-level > STEP
    spots, count = label(high, np.ones((3, 3)))
    if not count:
        return h
    index = np.arange(1, count+1)
    small = np.bincount(spots.ravel(), minlength=count+1)[1:] <= SPECK
    tall = maximum(h-level, spots, index) > FIN*.6
    # Every neighbour lies lower, so it is no corner of a terrace.
    ring = maximum_filter(np.where(high, -np.inf, h), 3)
    alone = maximum(ring-h, spots, index) < -STEP
    gone = np.r_[False, small & tall & alone][spots] & paved
    return np.where(gone, level, h)


def pull_teeth(before, h, paint, low, high):
    """Join single points to the ground beside them, where a wall or a cut left a row of teeth or pits.

    Ground is at least two points wide each way, so a tooth is a point in no square of four at its height. An edge, a
    corner and a bank keep theirs. A tooth that stood there before goes only beside paving, and never from rock.
    `low` and `high` mark the points that may go down and up."""
    paved = (maximum_filter(np.isin(paint, PAVED).astype('u1'), 5) > 0) & ~maximum_filter(paint == ROCK, 5)
    wet = maximum_filter(h <= WET, 3)
    for side, free in ((1, low), (-1, high)):
        # Upside down, a pit is a tooth.
        level = grey_opening(h*side, size=(2, 2))
        over = h*side-level
        old = before*side-grey_opening(before*side, size=(2, 2))
        gone = free & ~wet & ((over > old+STEP) | paved & (over > FIN))
        h = np.where(gone, level*side, h)
    return h


def clear_houses(h, floor):
    """Lower the ground that stands inside the walls of a house, and pokes out of them as teeth.

    `floor` is the lowest floor of the house at each point, and infinite outside. Where a street runs along
    the wall one level down, the ground behind the wall follows the street, and so does a narrow ledge before it."""
    outside = np.isinf(floor) & (h > WET)
    if outside.all() or not outside.any():
        return h
    h = h.copy()
    out = distance_transform_edt(outside)
    low = minimum_filter(np.where(outside, h, np.inf), 3)
    wide = np.where(outside & (out > STRIP), h, -np.inf)
    ledge = outside & (out <= STRIP) & (h-low > 2*STEP) & (maximum_filter(wide, 3) < h-STEP)
    h[ledge] = low[ledge]
    d, (z, x) = distance_transform_edt(~outside, return_indices=True)
    level = h[z, x]
    hidden = ~outside & (d <= INNER) & (h > WET) & (h-floor > .3) & (h-level > STEP)
    return np.where(hidden, level, h)


def held(h, line, free, returns=None):
    """Stretches of a mapped line that hold up the ground on one side, as rows of (x, z, foot, top).

    The survey decides. A bank that goes on rising behind the line and falling before it counts as a bank."""
    line = resample(np.asarray(line, float))
    if len(line) < 5:
        return
    for way in (line, line[::-1]):
        ahead = np.gradient(way, axis=0)
        up = np.column_stack((ahead[:, 1], -ahead[:, 0]))/np.maximum(np.hypot(*ahead.T), 1e-9)[:, None]

        def at(grid, out, order=1):
            x, z = (way+up*out).T
            return map_coordinates(grid, [z, x], order=order, mode='nearest')
        # Looks further than it may go. A higher step out there is the edge of something else, such as a quay.
        aside = np.arange(-2*ASIDE, 2*ASIDE+.1, .5)
        level = np.array([at(h, out) for out in np.arange(-2*ASIDE-2*FACE, 2*ASIDE+2*FACE+.1, .5)])
        first, face = int(2*FACE/.5), int(FACE/.5)
        # The step of the survey runs beside the line, and of equals the nearest counts.
        spots = first+np.arange(len(aside))
        gain = gaussian_filter1d(level[spots+2]-level[spots-2], LEVEL/.5, axis=1, mode='nearest')
        spot = spots[np.argmax(gain*(1-.1*np.abs(aside))[:, None], axis=0)]
        along = np.arange(len(way))
        beside = np.abs(aside[spot-first]) <= ASIDE
        top, foot = level[spot+face, along], level[spot-face, along]
        slope = np.maximum(0, level[spot+2*face, along]-top)+np.maximum(0, foot-level[spot-2*face, along])
        top, foot, slope = (gaussian_filter1d(v, LEVEL/2/.5, mode='nearest') for v in (top, foot, slope))
        # The slope counts against a wall, but the wall still reaches the ground it holds.
        on = beside & (top-foot-slope >= STEP) & (top-foot < ROCKY)
        for out in (-1, 0, 1):
            on &= at(free.astype('u1'), out, 0) > 0
            on &= at(h, out, 0) > WET
        on = binary_opening(binary_closing(np.pad(on, 9, 'edge'), np.ones(5)), np.ones(5))[9:-9]
        runs = np.flatnonzero(np.diff(np.r_[0, on, 0])).reshape(-1, 2)
        minimum = max(SHORT, min(len(way)/2, 2*SHORT/.5))
        held_runs = [(a, b) for a, b in runs if b-a >= minimum]
        for start, end in held_runs:
            yield np.column_stack((way, foot, top))[start:end]
        if returns is None or held_runs or not len(runs):
            continue
        # A compact wall may turn back on itself. The survey smooths the drop
        # through the corner, so look for the same two shelves further out.
        start, end = max(runs, key=lambda span: span[1]-span[0])
        if (end-start)*3 < len(way):
            continue
        # Do not infer the bank at the water's edge or beyond the survey.
        low, high = np.floor(way.min(0)-SKIRT).astype(int), np.ceil(way.max(0)+SKIRT).astype(int)
        if np.any(low < 0) or np.any(high >= h.shape[::-1]):
            continue
        box = h[low[1]:high[1]+1, low[0]:high[0]+1]
        if not (box > WET).all():
            continue
        open_ = np.logical_and.reduce([at(free, out, 0) for out in (-1, 0, 1)])
        rise = at(h, SKIRT)-at(h, -SKIRT)
        # A sharp return looks into the other arm for a few samples.
        agrees = (rise >= STEP) & (rise < ROCKY) & (at(h, FACE) >= at(h, -FACE))
        joins = binary_closing(np.pad(agrees, 3, 'edge'), np.ones(int(LEVEL/.5)))[3:-3]
        live = (joins | on) & open_
        if not live[start:end].all():
            continue
        while start and live[start-1]:
            start -= 1
        while end < len(way) and live[end]:
            end += 1
        if end-start < len(way)*2/3:
            continue
        supported = on & agrees
        if not supported.any():
            continue
        hi = np.median(at(h, SKIRT)[supported])
        lo = np.median(at(h, -SKIRT)[supported])
        if not STEP < hi-lo < ROCKY:
            continue
        if np.ptp(at(h, -SKIRT)[supported]) > STEP or np.ptp(at(h, SKIRT)[supported]) > STEP*2:
            continue
        if np.any((at(h, 0)[start:end] < lo-STEP) | (at(h, 0)[start:end] > hi+STEP)):
            continue
        recovered = np.column_stack((way[start:end], np.full(end-start, lo), np.full(end-start, hi)))
        returns.append(recovered)
        yield recovered


def apart(line, lines, reach, length):
    """The stretches of a line that keep away from other lines."""
    if not lines:
        return [line]
    alone = cKDTree(np.concatenate(lines)[:, :2]).query(line[:, :2])[0] > reach
    cuts = np.flatnonzero(np.diff(np.r_[0, alone, 0])).reshape(-1, 2)
    return [line[a:b] for a, b in cuts if (b-a-1)*.5 >= length]


def beyond(line, known):
    """The stretches of a guessed line that no known wall explains, joined to the ends of the walls they go on from."""
    if not known:
        return [line] if (len(line)-1)*.5 >= SHORT else []
    points = np.concatenate(known)[:, :2]
    last = np.zeros(len(points), bool)
    stops = np.cumsum([len(w) for w in known])
    last[stops-1] = last[np.r_[0, stops[:-1]]] = True
    away, at = cKDTree(points).query(line[:, :2])
    alone = (away > MINE) | last[at] & (away > .5)
    out = []
    for a, b in np.flatnonzero(np.diff(np.r_[0, alone, 0])).reshape(-1, 2):
        ends = [at[n] if last[at[n]] and away[n] < MINE else None for n in (a, b-1)]
        piece = np.vstack([*([points[ends[0]]] if ends[0] is not None else []), line[a:b, :2],
                           *([points[ends[1]]] if ends[1] is not None else [])])
        joined = 2-ends.count(None)
        if len(piece) > 2 and np.hypot(*np.diff(piece, axis=0).T).sum() >= SHORT/2**joined:
            out.append(resample(piece))
    return out


def build(h, paint, free, mapped=(), room=None, returns=None):
    """Walls and ground for a lattice in metres with its paint. `mapped` has the lines of known walls.

    `room` is where they can stand, if that is more than where a guessed one can, `free`.

    Returns the walls as rows of (x, z, foot, top) in lattice units, the moves east and south of every point, and the
    heights."""
    paving = np.isin(paint, PAVED).astype('u1')
    paved = maximum_filter(paving, 5) > 0
    survey = np.asarray(h, float)
    h = sharpen(survey, paved, free, minimum_filter(paving, 3) == 0)
    top, foot = edges(h, free)
    dx, dz = np.zeros(h.shape), np.zeros(h.shape)
    known = []
    for line in mapped:
        for wall in held(survey, line, free if room is None else room, returns):
            # Both faces of a thick wall are on the map. One of them holds the ground.
            known += apart(wall, known, 1, SHORT/2)
    if not top.any() and not known:
        return [], dx, dz, survey
    lo, hi = minimum_filter(h, 9), maximum_filter(h, 9)
    # A step on a slope: judge the side against its own neighbourhood.
    side = np.where(top & ~foot, 1., np.where(foot & ~top, -1., np.clip((2*h-hi-lo)/np.maximum(hi-lo, .1), -1, 1)))
    weight = (maximum_filter((top | foot).astype('u1'), 5) > 0).astype(float)
    field = gaussian_filter(side*weight, SOFT, truncate=3)/np.maximum(gaussian_filter(weight, SOFT, truncate=3), 1e-6)
    steep = np.hypot(*np.gradient(field))
    if known:
        rows = Lines([w[:, :2] for w in known])
        z, x = rows.around(h.shape, MINE)
        p = np.column_stack((x, z)).astype(float)
        spot, normal, _, d = rows.nearest(p)
        mine = d < MINE
        field[z[mine], x[mine]] = ((p-spot)*normal).sum(axis=1)[mine]/MINE
    # A face several cells wide is a bank with its own shape.
    bank = maximum_filter((top & foot).astype('u1'), 3) > 0
    row = (top ^ foot) & ~bank & (steep > .12) & paved & free
    n, m = h.shape
    has = [np.logical_or.reduce([v[r:n-1+r, c:m-1+c] for r in (0, 1) for c in (0, 1)]) for v in (row & top, row & foot)]
    walls = [np.column_stack((w[:, :2], w[:, 2]-SUNK, w[:, 3]+LIP)) for w in known]
    spots, levels = [w[:, :2] for w in known], [w[:, 2:] for w in known]
    for line in (part for line in chains(field, has[0] & has[1]) for part in beyond(resample(line), known)):
        length = (len(line)-1)*.5
        if length < MOUND and np.hypot(*(line[0]-line[-1])) < 2:
            continue
        for q in (0, 1):
            line[1:-1, q] = gaussian_filter1d(line[:, q], 1.5, mode='nearest')[1:-1]
        found = beside(h, line, foot & ~top, top & ~foot)
        if found is None or not STEP <= np.median(found[1]-found[0]) < ROCKY:
            continue
        level = gaussian_filter1d(found[1], LEVEL/.5, mode='nearest')
        # Straight, and never lower than the ground it holds.
        level += np.maximum(0, gaussian_filter1d(np.maximum(0, found[1]-level), 1.5))
        walls.append(np.column_stack((line, found[0]-SUNK, level+LIP)))
        spots.append(line)
        levels.append(found.T)
    if not walls:
        return [], dx, dz, survey
    line = Lines(spots)
    # Ground that turned out to need no wall keeps its survey.
    far = np.ones(h.shape, bool)
    z, x = line.around(h.shape, 4)
    far[z, x] = line.nearest(np.column_stack((x, z)).astype(float))[3] > 4
    h = np.where(far, survey, h)
    h, upper, lower = settle(survey, h, field, free, line, np.concatenate(levels))
    z, x = np.nonzero(upper | lower)
    p = np.column_stack((x, z)).astype(float)
    spot, normal, _, _ = line.nearest(p)
    move = spot+normal*np.where(upper[z, x], GAP, -GAP)[:, None]-p
    move *= np.minimum(1, FAR/np.maximum(np.hypot(*move.T), 1e-6))[:, None]
    dx[z, x], dz[z, x] = move.T
    # Small folds stay hidden inside the wall.
    for _ in range(12):
        bad = turned(dx, dz, upper, lower) & ((dx != 0) | (dz != 0))
        if not bad.any():
            break
        dx[bad] *= .7
        dz[bad] *= .7
    else:
        dx[bad] = dz[bad] = 0
    return walls, dx, dz, h


def beside(h, line, *rows):
    """Level of each row of points along a line, or None where a row is missing altogether."""
    n, m = h.shape
    at, s, out = np.rint(line).astype(int), np.arange(len(line)), []
    for points in rows:
        total, value = np.zeros(len(line)), np.zeros(len(line))
        for a in range(-2, 3):
            for b in range(-2, 3):
                z, x = np.clip(at[:, 1]+a, 0, n-1), np.clip(at[:, 0]+b, 0, m-1)
                w = np.exp(-((x-line[:, 0])**2+(z-line[:, 1])**2)/.8)*points[z, x]*(a*a+b*b <= 5)
                total += w
                value += w*h[z, x]
        good = total > 1e-3
        if not good.any():
            return None
        out.append(np.interp(s, s[good], value[good]/total[good]))
    return np.stack(out)


class Lines:
    """Nearest place on a set of wall lines."""
    def __init__(self, lines):
        self.a = np.concatenate([q[:-1] for q in lines])
        self.along = np.concatenate([np.diff(q, axis=0) for q in lines])
        self.index = np.concatenate([np.arange(len(q)-1)+n for q, n in zip(
            lines, np.cumsum([0]+[len(q) for q in lines]))])
        self.first = np.concatenate([np.arange(len(q)-1) == 0 for q in lines])
        self.last = np.concatenate([np.arange(len(q)-1) == len(q)-2 for q in lines])
        self.tree = cKDTree(self.a+self.along/2)

    def around(self, shape, reach):
        """Lattice points that can lie within reach of a line, as (z, x)."""
        near = np.zeros(shape, bool)
        x, z = np.clip(np.rint(self.a+self.along/2).astype(int), 0, np.array(shape[::-1])-1).T
        near[z, x] = True
        return np.nonzero(maximum_filter(near, 2*int(np.ceil(reach))+5))

    def nearest(self, p):
        """Place, unit normal to the higher side, sample number, and distance: infinite past the end of a line."""
        count = min(4, len(self.a))
        near = self.tree.query(p, k=count)[1].reshape(len(p), count)
        a, u = self.a[near], self.along[near]
        t = ((p[:, None]-a)*u).sum(axis=2)/(u**2).sum(axis=2)
        spot = a+np.clip(t, 0, 1)[..., None]*u
        d = np.hypot(*np.moveaxis(spot-p[:, None], 2, 0))
        rows, pick = np.arange(len(p)), d.argmin(axis=1)
        k, t, u = near[rows, pick], t[rows, pick], u[rows, pick]
        past = self.first[k] & (t < -.2) | self.last[k] & (t > 1.2)
        normal = np.column_stack((u[:, 1], -u[:, 0]))/np.hypot(*u.T)[:, None]
        return spot[rows, pick], normal, self.index[k]+(t > .5), np.where(past, np.inf, d[rows, pick])


def follow(survey, h, field, free, line, levels):
    """Take the rest of a smeared face with the points beside the wall that were given the level of their side.

    Ground that fell away from the wall in the survey may not stand above the foot of the wall now, nor ground that
    rose behind it lie below the top. Otherwise the outer part of the smear stays behind as a row of teeth."""
    moved = np.abs(h-survey) > RIDGE
    if not moved.any():
        return h
    behind = np.zeros(h.shape)
    z, x = line.around(h.shape, SKIRT)
    p = np.column_stack((x, z)).astype(float)
    spot, normal, k, d = line.nearest(p)
    # The field is as good as nothing out here, so the line tells the sides apart.
    side = np.sign(np.where(d < 1.5, field[z, x], ((p-spot)*normal).sum(axis=1)))
    # Ground beyond the other level of the wall is no smear of this face.
    foot, top = levels[k].T
    share = (survey[z, x]-foot)/np.maximum(top-foot, .1)
    behind[z, x] = np.where((d < SKIRT) & (np.where(side > 0, 1-share, share) < WHOLE), side, 0)
    for side in (1, -1):
        # Upside down, the top of a wall is the foot of one.
        mine, was, now = (behind == -side) & free, survey*side, h*side
        live = moved & mine & (now < was)
        for _ in range(2*int(SKIRT)):
            low = now.copy()
            for a, b in ((np.s_[:, :-1], np.s_[:, 1:]), (np.s_[:-1], np.s_[1:]), (np.s_[:-1, 1:], np.s_[1:, :-1])):
                for near, out in ((a, b), (b, a)):
                    on = live[near] & mine[out] & (was[near] >= was[out]) & (now[out] > now[near]+RIDGE)
                    low[out] = np.where(on, np.minimum(low[out], now[near]), low[out])
            live = low < now
            if not live.any():
                break
            now = low
        h = now*side
    return h


def settle(survey, h, field, free, line, levels):
    """Give every point beside a wall the level of its own side.

    Returns the heights and the two rows of points next to the line."""
    z, x = np.nonzero(free & (maximum_filter((np.abs(field) < .97).astype('u1'), 3) > 0))
    _, _, n, d = line.nearest(np.column_stack((x, z)).astype(float))
    z, x, n, d = z[d < 2.2], x[d < 2.2], n[d < 2.2], d[d < 2.2]
    up, (foot, top) = field[z, x] > 0, levels[n].T
    middle = (foot+top)/2
    wrong = np.where(up, h[z, x] < top-.25*(top-foot), h[z, x] > foot+.25*(top-foot)) & (top-foot > STEP/2)
    # Two metres out, only a point on the far side of the middle belongs to the smear.
    wrong &= (d < 1.5) | (up != (h[z, x] > middle))
    h = h.copy()
    h[z[wrong], x[wrong]] = np.where(up, top, foot)[wrong]
    h = follow(survey, h, field, free, line, levels)
    near, above = np.zeros(h.shape, bool), np.zeros(h.shape, bool)
    near[z, x] = d < 1.5
    above[z, x] = up
    upper, lower = near & above, near & ~above
    cross = np.zeros((2, *h.shape), bool)
    for a, b in ((np.s_[:, :-1], np.s_[:, 1:]), (np.s_[:-1], np.s_[1:]), (np.s_[:-1, 1:], np.s_[1:, :-1])):
        for p, q in ((a, b), (b, a)):
            over = upper[p] & lower[q]
            cross[0][p] |= over
            cross[1][q] |= over
    return h, cross[0], cross[1]


def bank_cover(tile, heights, ways, walls, limit):
    """Grass on steep paving outside mapped ways and walls. Heights include two metres around the tile for its guard texels."""
    from base64 import b64decode
    import shapely as sh
    from .geo import T

    a, b = heights[:-1, :-1], heights[:-1, 1:]
    c, d = heights[1:, :-1], heights[1:, 1:]
    # Mean gradient of the two triangles of each metre square.
    slope = np.hypot(b-a+d-c, c-a+d-b) / 2
    steep = slope > limit
    steep &= np.minimum(np.minimum(a, b), np.minimum(c, d)) > WET
    # A single row can be the face of a step or the end of a wall.
    steep = binary_opening(steep, np.ones((2, 2), bool))
    if not steep.any():
        return None
    f = tile['factor']
    n = T*f+2
    old = np.frombuffer(b64decode(tile['ground']), 'u1').reshape(n, n)
    # Smooth over half a metre and follow the contour at texel centres.
    # Cap isolated steps so they cannot spread into the pavement.
    slope[~steep] = np.minimum(slope[~steep], limit)
    slope = gaussian_filter(slope, .5, radius=1)
    at = (np.arange(n)-.5)/f + 1.5
    near = maximum_filter(steep, 3)
    cells = at.round().astype(int)
    paving = np.isin(old, (PAVE, STONE, SETT, CONCRETE, ASPHALT_WALK, ASPHALT_CYCLE))
    z, x = np.nonzero(near[np.ix_(cells, cells)] & paving)
    grade = map_coordinates(slope, [at[z], at[x]], order=1)
    keep = grade > limit
    z, x = z[keep], x[keep]
    if not len(x):
        return None
    bank = np.zeros_like(old, bool)
    bank[z, x] = True
    points = sh.points(tile['i']*T+(x-.5)/f, tile['k']*T+(z-.5)/f)
    # A mapped path may be the ramp up the bank. Keep its full width.
    p, line = ways.tree.query(points, predicate='dwithin', distance=ways.widest)
    on = sh.distance(points[p], ways.tree.geometries[line]) <= ways.half[line]
    bank[z[p[on]], x[p[on]]] = False
    wall = ways.walls.query(points, predicate='dwithin', distance=ASIDE)[0]
    # A mapped wall can be absent from the mesh. On an exposed slope twice as steep as a ramp,
    # keep the stone only where a drawn face actually covers it.
    wall = wall[grade[keep][wall] <= 2*limit]
    bank[z[wall], x[wall]] = False
    if walls:
        faces = sh.STRtree([sh.LineString(np.reshape(w[1], (-1, 4))[:, :2]) for w in walls])
        face = faces.query(points, predicate='dwithin', distance=ASIDE)[0]
        bank[z[face], x[face]] = False
    for stair in tile.get('steps') or ():
        axis = stair['axis']
        flight = sh.LineString([axis[:2], axis[2:4]])
        on = sh.dwithin(points, flight, axis[4]/2)
        bank[z[on], x[on]] = False
    # Count the actual grass left between ways. A patch at the boundary
    # can continue in the next tile, beyond the one-texel guard.
    patches, _ = label(bank, np.ones((3, 3), bool))
    large = np.bincount(patches.ravel()) >= 12*f*f
    large[patches[[0, 1, -2, -1], :]] = True
    large[patches[:, [0, 1, -2, -1]]] = True
    large[0] = False
    if large.any():
        return np.where(large[patches], np.uint8(GRASS), old)


def ledges(h, paint, free):
    """Continuous drops with the ground above on the left.

    Require paving at the top unless the caller checks for a lower way
    under a bridge instead. Only snap an existing step. Use the same halo
    on both sides of a tile boundary.
    """
    top, foot = edges(h, free)
    paved = True if paint is None else maximum_filter(np.isin(paint, PAVED), 3)
    upper = top & ~foot & paved & (h-minimum_filter(h, 3) > 1)
    if upper.sum() < SHORT:
        return
    lower = foot & ~top & maximum_filter(upper, 3)
    field = gaussian_filter(upper.astype(float)-lower, 1, truncate=3)
    near = maximum_filter(upper, 3) & maximum_filter(lower, 3) & free
    live = near[1:, 1:] & near[1:, :-1] & near[:-1, 1:] & near[:-1, :-1]
    for points in chains(field, live):
        length = np.hypot(*np.diff(points, axis=0).T).sum()
        if length < 2*SHORT or np.linalg.norm(points[-1]-points[0]) < .8*length:
            continue
        line = gaussian_filter1d(points, 1.5, axis=0, mode='nearest', truncate=3)
        levels = beside(h, line, lower, upper)
        if levels is None:
            continue
        low, high = levels
        if not 1 < np.median(high-low) < ROCKY or (high-low).min() < STEP:
            continue
        yield np.column_stack((line, low-SUNK, high+LIP))


def whole_drop(wall, h, paint):
    """Cover at least 70% of a connected step, away from islands between traffic lanes."""
    points = wall[:, :2]
    tangent = np.gradient(points, axis=0)
    normal = tangent[:, ::-1]*[1, -1]/np.maximum(np.linalg.norm(tangent, axis=1)[:, None], 1e-6)
    x, z = np.rint([points+normal, points-normal]).astype(int).T
    x, z = np.clip(x, 0, h.shape[1]-1), np.clip(z, 0, h.shape[0]-1)
    traffic = np.isin(paint[z, x], (ROAD, ROADSETTS, CAST_ROAD, TRAM, STOP))
    if traffic.all(axis=1).mean() >= .5 or np.median(wall[:, 3]-wall[:, 2])-SUNK-LIP <= 1:
        return False

    # Measure before any doors, ways or patches of grass cut the bank into fragments.
    # Close breaks of up to two samples in the crest, counting only surveyed points.
    top, foot = edges(h, np.ones_like(h, bool))
    crest = top & ~foot & (h-minimum_filter(h, 3) > 1)
    connected = np.ones((3, 3), bool)
    ids, _ = label(crest | binary_closing(crest, connected), connected)
    z, x = np.nonzero(crest)
    if not len(z):
        return False
    peaks = np.column_stack((x, z))
    near, index = cKDTree(peaks).query(points)
    hits = ids[z[index], x[index]][near < 1.5]
    if not len(hits):
        return False
    bank = peaks[ids[z, x] == np.bincount(hits).argmax()]
    return (cKDTree(points).query(bank)[0] < 1.5).mean() >= .7


def distinct_points(walls):
    """Packing a line to centimetres can leave two identical points at a bend."""
    rows = [w[np.r_[True, np.any(np.diff(w[:, :2], axis=0), axis=1)]] for w in walls]
    return [w for w in rows if len(w) > 1]


def tuck_corners(walls, h, dx, dz, paved, fixed, *, slide=None, margin=2):
    """Keep the steep triangles between two paved levels inside the masonry.

    Use the actual shifted corners and the same diagonal as the walking surface.
    Only the two rows that share a steep triangle need to move sideways. The
    back of a stair and the foot of a wall may be less than a metre apart.
    """
    rows = distinct_points(walls)
    if not rows:
        return
    lines = Lines([w[:, :2] for w in rows])
    z, x = lines.around(h.shape, 3)
    # Even with no margin the shared edge belongs to the seam pass.
    inside = (z > margin) & (x > margin) & (x < h.shape[1]-1-margin) & (z < h.shape[0]-1-margin)
    use = inside & maximum_filter(paved, 3)[z, x]
    z, x = z[use], x[use]
    if not len(x):
        return
    grid = np.column_stack((x, z))
    p = grid+np.column_stack((dx[z, x], dz[z, x]))
    spot, normal, at, distance = lines.nearest(p)
    foot, top = np.concatenate(rows)[at, 2:].T
    y = h[z, x]
    side = np.where(y > (foot+top)/2, 1, -1)
    offset = ((p-spot)*normal).sum(axis=1)*side
    # Past an end the normal no longer points at the nearest piece of wall.
    near = (distance < 2.1) & (top-foot > 1) & (offset >= -.12) & (abs(distance-abs(offset)) < GAP)

    # A single high or low point on a level shelf. Take support only on its
    # own side. A majority at one height is not enough where a ramp starts.
    tree = cKDTree(p)
    # The grid diagonal runs from north-east to south-west.
    neighbours = np.array([[-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0]])
    for n in np.flatnonzero(near & paved[z, x] & ~fixed[z, x]):
        q = np.asarray(tree.query_ball_point(p[n], 2.6))
        d = np.linalg.norm(p[q]-p[n], axis=1)
        same = near[q] & (side[q] == side[n]) & (d > .35) & (d < 2.6) & (abs(y[q]-y[n]) < .9)
        shelf = y[q[same]]
        if len(shelf) < 5:
            continue
        mid = np.median(shelf)
        spread = abs(shelf-mid)
        if .12 < abs(y[n]-mid) < .75 and np.median(spread) <= .09 and spread.max() < .24:
            # A shelf ending at a ramp must not make a new metre-high edge.
            around = h[z[n]+neighbours[:, 0], x[n]+neighbours[:, 1]]
            if not ((abs(around-y[n]) <= 1) & (abs(around-mid) > 1)).any():
                h[z[n], x[n]] = mid

    height, width = h.shape
    cuts = [[np.s_[r:height-1+r, c:width-1+c] for r, c in tri] for tri in TRIANGLES]
    steep = np.zeros_like(paved)
    for tri in cuts:
        spans = np.ptp([h[c] for c in tri], axis=0) > 1
        for c in tri:
            steep[c] |= spans
    # The wall extends 30 cm each way. Aim inside it, leaving room for
    # rounding and bends, and leave points already well inside alone.
    take = near & steep[z, x] & (offset > .21) & (distance < 1.65)
    if not take.any():
        return
    delta = np.clip(spot+normal*(side*.12)[:, None]-grid, -FAR, FAR).round(2)
    free = ~fixed[z, x]
    if slide is not None:
        # Only the low side can draw back under a bridge or away from a railway.
        # Backing off a move below can only shorten it.
        free |= (side < 0) & (np.linalg.norm(grid+delta-p, axis=1) <= slide[z, x])
    take &= free
    if not take.any():
        return
    old = dx.copy(), dz.copy()
    dx[z[take], x[take]], dz[z[take], x[take]] = delta[take].T

    def areas(east, south):
        b, a = np.indices(h.shape)
        a, b = a+east, b+south
        return [(a[q]-a[p])*(b[r]-b[p])-(a[r]-a[p])*(b[q]-b[p]) for p, q, r in cuts]

    # Back off in whole centimetres until no neighbouring face turns over.
    # An existing thin face may stay as it is, but may not get thinner.
    limits = [np.minimum(a, .015) for a in areas(*old)]
    while True:
        bad = np.zeros_like(paved)
        for tri, area, limit in zip(cuts, areas(dx, dz), limits):
            for c in tri:
                bad[c] |= area < limit-1e-8
        if not bad.any():
            break
        for v, before in zip((dx, dz), old):
            v[bad] = before[bad]+np.trunc((v[bad]-before[bad])*70)/100


def align_face(wall, h, dx, dz, *, mapped=False):
    """Bring the terrain triangles to the coping without changing path heights."""
    line = Lines([wall[:, :2]])
    z, x = line.around(h.shape, 1)
    p = np.column_stack((x, z))
    spot, normal, at, distance = line.nearest(p)
    side = h[z, x] > wall[at, 2:].mean(axis=1)
    # A diagonal triangle reaches farther than a metre. Its low corner must also
    # stand behind the face, even when the nearest higher point lies across the diagonal.
    # A preserved path can put the upper vertex at the front of the 30 cm
    # half-wall. Its lower neighbour may be another grid diagonal beyond it.
    reach = np.sqrt(2)+.3 if mapped else 1.55
    close = (distance < FAR) | ((distance < reach) & ~side & (maximum_filter(h, 3)[z, x]-h[z, x] > STEP))
    delta = np.clip(spot+normal*np.where(side, GAP, -GAP)[:, None]-p, -FAR, FAR)
    if mapped:
        # A clipped move across a diagonal may fall short. Spend what is left
        # on the other axis to tuck the corner just behind the masonry.
        short = ((spot-p-delta)*normal).sum(axis=1)-(.3-GAP)
        spare = np.sign(normal)*FAR-delta
        fraction = np.clip(short/np.maximum((spare*normal).sum(axis=1), 1e-9), 0, 1)
        delta += spare*fraction[:, None]
    z, x = z[close], x[close]
    dx[z, x], dz[z, x] = delta[close].T
    empty = np.zeros_like(h, bool)
    for _ in range(6):
        bad = turned(dx, dz, empty, empty)[z, x]
        if not bad.any():
            break
        dx[z[bad], x[bad]] *= .7
        dz[z[bad], x[bad]] *= .7


def face(wall, h, dx, dz):
    """Bring the terrain triangles to the coping and taper both ends into the bank."""
    align_face(wall, h, dx, dz)
    # A perpendicular return here would run into the lane above. Bring the foot
    # to the underside of the coping over the last metre, before cutting into tiles.
    along = np.r_[0., np.cumsum(np.linalg.norm(np.diff(wall[:, :2], axis=0), axis=1))]
    depth = np.minimum(1., np.minimum(along, along[-1]-along))
    rows = wall.copy()
    rows[:, 2] += (1-depth)*(wall[:, 3]-.15-wall[:, 2])
    return rows
