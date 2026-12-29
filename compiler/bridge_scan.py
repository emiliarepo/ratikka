"""N2000 heights on bridge decks, separate from the ground under them."""
from dataclasses import dataclass
from functools import cache
import json
from pathlib import Path

import numpy as np
from scipy.spatial import cKDTree
import shapely as sh


@cache
def survey():
    folder = Path(__file__).with_name('overrides')/'bridge_scan'
    points = [p for sheet in sorted(folder.glob('*.json')) for p in json.loads(sheet.read_bytes())['points']]
    return Scan(np.asarray(points).reshape(-1, 3))


class Scan:
    def __init__(self, points):
        self.points = points
        self.index = cKDTree(points[:, :2])

    def inside(self, area):
        """One representative deck return per surveyed cell inside the footprint."""
        box = area.bounds
        centre = [(box[0]+box[2])/2, (box[1]+box[3])/2]
        nearby = self.index.query_ball_point(centre, np.hypot(box[2]-box[0], box[3]-box[1])/2)
        if not nearby:
            return self.points[:0]
        points = self.points[nearby]
        return points[sh.contains_xy(area, points[:, 0], points[:, 1])]

    def slabs(self, span):
        """Median error over a whole slab, including the apron beyond its last centre-line point."""
        points = self.inside(span.area)
        along = span.line.project(sh.points(points[:, :2]))
        error = points[:, 2]-np.interp(along, span.at, span.original)
        for a, b in zip(span.at, span.at[1:]):
            inside = (along >= a) & (along <= b) & (abs(error) < 4.5)
            if inside.sum() >= 4:
                x = np.median(along[inside])
                yield x, np.interp(x, span.at, span.original)+np.median(error[inside])

    def sections(self, span):
        """One observed height per eight metres, split at every bend or change of grade."""
        points = self.inside(span.area)
        if len(points) < 4:
            return
        along = span.line.project(sh.points(points[:, :2]))
        # In a stack the upper road hides the lower one from above. A storey
        # of disagreement is more likely to be the other road than this one.
        match = abs(points[:, 2]-np.interp(along, span.at, span.original)) < 4.5
        if match.sum() < 4:
            return
        x, y = along[match], points[match, 2]
        for a, b in zip(span.at, span.at[1:]):
            inside = (x >= a) & (x <= b)
            if inside.sum() < 3:
                continue
            distance, height = x[inside], y[inside]
            groups = (distance-a)//8
            for group in np.unique(groups):
                take = groups == group
                if take.sum() < 2:
                    continue
                median = np.median(height[take])
                if np.median(abs(height[take]-median)) <= .45:
                    yield float(np.median(distance[take])), float(median)


# Fifteen metres of approach can follow a measured bank. The terrain pass
# lengthens its blend only where the measured rise needs the extra room.
APPROACH = 15.


@dataclass
class Span:
    line: sh.LineString
    area: sh.Polygon
    at: np.ndarray
    original: np.ndarray
    limit: float
    banks: list
    clearance: list
    fixed: bool = False
    shared: bool = False
    rise: float = 0.

    def weights(self, distance):
        right = min(max(self.at.searchsorted(distance), 1), len(self.at)-1)
        t = (distance-self.at[right-1])/(self.at[right]-self.at[right-1])
        return ((right-1, 1-t), (right, t))


def measured_crest(span, sections):
    """A continuous survey of a long straight slab can show a curve in elevation."""
    if len(span.at) != 2 or len(sections) < 6:
        return False
    distance, height = np.array(sections).T
    length = span.at[-1]
    # Require evidence at both banks and across the gap. A cluster of
    # returns over another road is no reason to bend the whole deck.
    if max(np.diff(np.r_[0., distance, length])) > 24.:
        return False
    t = distance/length
    a, b, c = np.polyfit(t, height, 2)
    return -a/4 > .5 and max(abs((a*t+b)*t+c-height)) <= .24


class Fit:
    """Linear constraints on the same joint heights that the compiler packs."""

    def __init__(self):
        self.bounds, self.cost, self.entries, self.rhs = [], [], [], []

    def variable(self, low, high, cost=0.):
        self.bounds.append((low, high))
        self.cost.append(cost)
        return len(self.cost)-1

    def upper(self, terms, height):
        self.entries.extend((len(self.rhs), i, w) for i, w in terms)
        self.rhs.append(height)

    def within(self, terms, height, margin, weight=0.):
        """Bound the error, or charge per metre beyond the margin when given a weight."""
        slack = [(self.variable(0., None, weight), -1.)] if weight else []
        self.upper([*terms, *slack], margin+height)
        self.upper([(i, -w) for i, w in terms]+slack, margin-height)

    def solve(self):
        from scipy.optimize import linprog
        from scipy.sparse import coo_matrix
        rows, cols, values = zip(*self.entries)
        matrix = coo_matrix((values, (rows, cols)), shape=(len(self.rhs), len(self.cost)))
        result = linprog(self.cost, matrix, self.rhs, bounds=self.bounds, method='highs-ds')
        if not result.success:
            raise ValueError(f'Bridge heights: {result.message}')
        return result.x


def seams(spans):
    """Where two decks might touch, including the 0.8 m overlap added at each bank."""
    tree = sh.STRtree([s.area for s in spans])
    for i, a in enumerate(spans):
        for j in sorted(tree.query(a.area, predicate='dwithin', distance=1.7)):
            if j <= i:
                continue
            b = spans[j]
            edge = a.area.boundary.intersection(b.area.buffer(.9))
            for piece in sh.get_parts(edge):
                if piece.length < .1:
                    continue
                # A long edge can cross several joints. Test it at the survey spacing.
                for t in np.linspace(0, 1, max(3, int(piece.length/2)+1)):
                    p = piece.interpolate(t, normalized=True)
                    yield i, j, p, p, .05
            overlap = a.area.intersection(b.area)
            p = sh.shortest_line(a.area, b.area).centroid if overlap.is_empty else overlap.centroid
            yield i, j, p, p, .05
    # Clipping the outlines of a fork can leave its centre lines meeting outside both polygons.
    ends = [sh.Point(s.line.coords[i]) for s in spans for i in (0, -1)]
    for k, l in zip(*sh.STRtree(ends).query(ends, predicate='dwithin', distance=.15)):
        if k//2 < l//2:
            yield k//2, l//2, ends[k], ends[l], .015


def fit(spans, scan):
    """Fit the survey, shared edges, approaches and clearance together. The original is always feasible."""
    for s in spans:
        s.rise = 0.
    observations = {n: rows for n, s in enumerate(spans) if not s.fixed and (rows := list(scan.sections(s)))}
    if not observations:
        return [s.original for s in spans]
    model = Fit()
    starts = []
    for n, s in enumerate(spans):
        sampled = [y for _, y in observations.get(n, ())]
        starts.append(len(model.cost))
        for i, h in enumerate(s.original):
            bank = (i == 0 and s.banks[0]) or (i == len(s.at)-1 and s.banks[1])
            # The centre-line ramp reaches only one approach. A deck shared by
            # several ways must still meet the other kerbs and cycle paths.
            reach = s.limit*APPROACH if bank else 4.5
            if s.fixed or (bank and s.shared):
                reach = 0.
            low, high = h-reach, h+reach
            # A flat observed deck gives no reason for a knot to overshoot it.
            if len(sampled) >= 2 and max(sampled)-min(sampled) < .05:
                low = max(low, min(h, min(sampled)))
                high = min(high, max(h, max(sampled)))
            model.variable(low, high)

    crests = {}
    for n, sections in observations.items():
        s = spans[n]
        if measured_crest(s, sections):
            # The derivative of 4t(1-t) is greatest at the banks.
            r = crests[n] = model.variable(0., None)
            a, b = starts[n], starts[n]+1
            climb = max(abs(s.original[1]-s.original[0]), s.at[-1]*s.limit)
            for i, j in ((a, b), (b, a)):
                model.upper([(i, 1.), (j, -1.), (r, 4.)], climb)

    def row(n, x):
        terms = [(starts[n]+i, w) for i, w in spans[n].weights(x)]
        if n in crests:
            t = x/spans[n].at[-1]
            terms.append((crests[n], 4*t*(1-t)))
        return terms

    for n, s in enumerate(spans):
        for i, h in enumerate(s.original):
            j = starts[n]+i
            # A surveyed section outweighs the old bank estimate. Keep unobserved joints near their old grade.
            model.within([(j, 1)], h, 0., .03 if i in (0, len(s.at)-1) else .01)
            if i:
                climb = max(abs(h-s.original[i-1]), (s.at[i]-s.at[i-1])*s.limit)
                model.within([(j, 1), (j-1, -1)], 0., climb)
        if n in observations:
            # Reserve 8 cm of the half-metre tolerance for crossfall and packing.
            # Keep sound slabs fixed within their old error. At a shared joint a
            # deficient slab must still yield to track clearance and grade limits.
            for x, target in scan.slabs(s):
                old = abs(np.interp(x, s.at, s.original)-target)
                model.within(row(n, x), target, min(old, .42), 0. if old <= .42 else 4.)
            for i in range(1, len(s.at)-1):
                # Prevent a sawtooth crest when the observations fall halfway between joints.
                t = (s.at[i]-s.at[i-1])/(s.at[i+1]-s.at[i-1])
                j = starts[n]+i
                model.within([(j, 1.), (j-1, t-1.), (j+1, -t)], 0., 0., .07)
        for x, y in s.clearance:
            floor = min(y, np.interp(x, s.at, s.original))
            terms = row(n, x)
            model.upper([(j, -w) for j, w in terms], -floor)
            # If room is already short, protect both neighbouring joints.
            # A crest at the centre must not lower a shoulder over the track.
            for j, w in terms[:2]:
                if w and floor < y:
                    model.upper([(j, -1.)], -min(s.original[j-starts[n]], floor))
        for x, y in observations.get(n, ()):
            # Give an error beyond one crossfall more weight than a few centimetres of camber.
            model.within(row(n, x), y, .24, 1.)
            model.within(row(n, x), y, 0., .13)

    for i, j, p, q, tolerance in seams(spans):
        a, b = spans[i], spans[j]
        x, z = a.line.project(p), b.line.project(q)
        gap = abs(np.interp(x, a.at, a.original)-np.interp(z, b.at, b.original))
        if gap > .75:
            continue
        terms = row(i, x)+[(k, -w) for k, w in row(j, z)]
        model.within(terms, 0., max(tolerance, gap))
        if i in observations or j in observations:
            model.within(terms, 0., .015, .07)
    solution = model.solve()
    for n, index in crests.items():
        spans[n].rise = float(solution[index])
    result = []
    for start, s in zip(starts, spans):
        heights = solution[start:start+len(s.at)]
        result.append(s.original if max(abs(heights-s.original)) < .0005 else heights)
    return result
