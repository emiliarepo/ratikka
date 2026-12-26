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

    def profile(self, line, area, at, original, limit, banks, clearance):
        """Read a cross section at each joint. Leave the existing span alone without a reliable deck."""
        points = self.inside(area)
        if len(points) < 4:
            return original
        distance = line.project(sh.points(points[:, :2]))
        # The upper deck of an interchange can hide a lower one from above.
        match = np.abs(points[:, 2]-np.interp(distance, at, original)) < 4.5
        distance, heights = distance[match], points[match, 2]
        if len(distance) < 4 or np.ptp(distance) < .45*line.length:
            return original
        result = original.copy()
        for i, pos in enumerate(at):
            near = abs(distance-pos) <= 6
            if near.sum() < 3:
                continue
            sample = heights[near]
            median = np.median(sample)
            if np.median(abs(sample-median)) < .4:
                result[i] = median
        if np.array_equal(result, original):
            return original
        return constrained(at, original, result, limit, banks, clearance)


def constrained(at, original, result, limit, banks, clearance):
    # settle() blends an eight-metre bank, with five metres free to climb outside
    # the join. A junction in the air can follow the survey all the way.
    for end, bank in zip((0, -1), banks):
        if bank:
            reach = limit*(5+np.abs(at-at[end]))
            result = np.clip(result, original[end]-reach, original[end]+reach)
    # Keep the room below the slab. Never reduce clearance at an already tight crossing.
    for pos, minimum in clearance:
        before = np.interp(pos, at, original)
        after = np.interp(pos, at, result)
        if after < min(before, minimum):
            right = min(max(np.searchsorted(at, pos), 1), len(at)-1)
            # Restore just the fraction of the former crest needed for clearance.
            fraction = (min(before, minimum)-after)/(before-after)
            targets = result+fraction*(original-result)
            for i in (right-1, right):
                result = np.maximum(result, targets[i]-limit*np.abs(at-at[i]))
    # Lower isolated high samples to a grade the street can climb from both sides.
    for indices in (range(1, len(at)), range(len(at)-2, -1, -1)):
        for i in indices:
            j = i-indices.step
            result[i] = min(result[i], result[j]+limit*abs(at[i]-at[j]))
    # A grade correction can consume the margin below an adjacent joint.
    for pos, minimum in clearance:
        if np.interp(pos, at, result) < min(np.interp(pos, at, original), minimum)-1e-6:
            return original
    return result


@dataclass
class Span:
    line: sh.LineString
    area: sh.Polygon
    at: np.ndarray
    original: np.ndarray
    heights: np.ndarray
    limit: float
    banks: list
    clearance: list
    fixed: bool = False

    def weights(self, point):
        pos = self.line.project(point)
        i = max(0, min(len(self.at)-2, np.searchsorted(self.at, pos)-1))
        t = (pos-self.at[i])/(self.at[i+1]-self.at[i])
        weights = np.zeros(len(self.at))
        weights[i:i+2] = 1-t, t
        return weights

    def bound(self):
        if not self.fixed:
            self.heights = constrained(self.at, self.original, self.heights.copy(), self.limit, self.banks, self.clearance)


def join(spans):
    """Two slabs on the same level share a walking surface along their common edge."""
    changed = {i for i, s in enumerate(spans) if not np.array_equal(s.heights, s.original)}
    if not changed:
        return
    tree = sh.STRtree([s.area for s in spans])
    # Give a measured point five times the precision of the bank estimate.
    # Correction is proportional to variance. A rail seat is fixed.
    mobility = [0 if span.fixed else 1 if n in changed else 5**2 for n, span in enumerate(spans)]
    pairs = {tuple(sorted((i, j))) for i in changed
             for j in tree.query(spans[i].area, predicate='dwithin', distance=.12) if i != j}
    ties = []
    for i, j in sorted(pairs):
        a, b = spans[i], spans[j]
        edge = a.area.boundary.intersection(b.area.buffer(.12))
        for piece in sh.get_parts(edge):
            if piece.length < .1:
                continue
            for point in (piece.interpolate(t, normalized=True) for t in (0., .5, 1.)):
                u, v = a.weights(point), b.weights(point)
                if abs(a.original@u-b.original@v) > .75:
                    continue
                ties.append((a, u, mobility[i], b, v, mobility[j]))
    # Project onto each seam, then respect the approach gradients and the space
    # below. A short ramp with no returns can follow the street it leads to.
    active = sorted({i for pair in pairs for i in pair})
    for _ in range(24):
        worst = 0.
        for a, u, wa, b, v, wb in ties:
            delta = a.heights@u-b.heights@v
            worst = max(worst, abs(delta))
            if abs(delta) < .06:
                continue
            step = delta/(wa*(u@u)+wb*(v@v))
            if not a.fixed:
                a.heights = a.heights-step*wa*u
            if not b.fixed:
                b.heights = b.heights+step*wb*v
        if worst < .06:
            break
        for i in active:
            spans[i].bound()

    # At a fork the centre lines can meet outside their clipped outlines.
    # Join the actual street ends too, within the same approach and clearance limits.
    ends = [(span, end) for span in spans for end in (0, -1)]
    points = [sh.Point(s.line.coords[end]) for s, end in ends]
    nearby = sh.STRtree(points)
    junctions = []
    for i, (a, u) in enumerate(ends):
        for j in nearby.query(points[i], predicate='dwithin', distance=.15):
            b, v = ends[j]
            if j <= i or a is b or (a.fixed and b.fixed):
                continue
            if a.heights[u] == a.original[u] and b.heights[v] == b.original[v]:
                continue
            if abs(a.original[u]-b.original[v]) <= .75:
                junctions.append((a, u, b, v))
    for a, _, b, _ in junctions:
        if a.heights is a.original:
            a.heights = a.original.copy()
        if b.heights is b.original:
            b.heights = b.original.copy()
    for _ in range(16):
        if not any(abs(a.heights[u]-b.heights[v]) > .01 for a, u, b, v in junctions):
            break
        for a, u, b, v in junctions:
            y = (a.heights[u]+b.heights[v])/2
            if not a.fixed:
                a.heights[u] = y
                a.bound()
            if not b.fixed:
                b.heights[v] = y
                b.bound()
