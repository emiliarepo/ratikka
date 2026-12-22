"""Directed graph × ordered HSL samples, with a continuous track walk."""
import heapq
import json
import math
from collections import defaultdict
from itertools import count

import numpy as np
import shapely
from scipy.spatial import cKDTree
from scipy.interpolate import BSpline
from shapely import LineString, Point

from extract import LINES, OUT, PBF, digest, write


def samples(line, spacing):
    s = np.linspace(0, line.length, math.ceil(line.length / spacing) + 1)
    return shapely.get_coordinates(shapely.line_interpolate_point(line, s))


class Graph:
    def __init__(self, ways):
        self.adj = defaultdict(list)
        self.xy = {}
        self.tags = {}
        for w in ways:
            way, tags = w["id"], w["tags"]
            self.tags[way] = tags
            if tags["railway"] == "construction":
                continue
            for i, (a, b) in enumerate(zip(w["nodes"], w["nodes"][1:])):
                p, q = w["xy"][i:i+2]
                self.xy[a], self.xy[b] = p, q
                n = max(1, math.ceil(math.dist(p, q) / 5))
                for j in range(1, n+1):
                    v = b if j == n else (way, i, j)
                    if v != b:
                        self.xy[v] = tuple(x+(y-x)*j/n for x, y in zip(p, q))
                    d = math.dist(self.xy[a], self.xy[v])
                    if tags.get("oneway") != "-1":
                        self.adj[a].append((v, way, d))
                    if tags.get("oneway") not in ("yes", "1", "true"):
                        self.adj[v].append((a, way, d))
                    a = v
        self.nodes = list(self.xy)
        self.tree = cKDTree(list(self.xy.values()))

    def walk(self, shape, radius):
        guide = samples(shape, 5)
        costs = {}
        parents = {}
        queue = []
        serial = count()

        def relax(state, cost, parent, way):
            if cost < costs.get(state, math.inf):
                costs[state] = cost
                parents[state] = parent, way
                heapq.heappush(queue, (cost, next(serial), state))

        for idx in self.tree.query_ball_point(guide[0], radius):
            a = self.nodes[idx]
            relax((0, None, a), 8 * math.dist(guide[0], self.xy[a]), None, None)
        best, end = math.inf, None
        while queue:
            cost, _, state = heapq.heappop(queue)
            if cost >= best:
                break
            if cost != costs[state]:
                continue
            i, prev, a = state
            p = self.xy[a]
            if i == len(guide)-1:
                total = cost + 8 * math.dist(guide[i], p)
                if total < best:
                    best, end = total, state
            else:
                # The guide can advance while stationary on a sparse track.
                delta = math.dist(guide[i+1], p)
                if delta <= radius:
                    relax((i+1, prev, a), cost + 5 + delta, state, None)
            for b, way, d in self.adj[a]:
                if prev == b:
                    continue
                q = self.xy[b]
                turn = 0
                if prev is not None:
                    r = self.xy[prev]
                    scale = math.dist(r, p)*d
                    if scale:
                        cosine = ((p[0]-r[0])*(q[0]-p[0])+(p[1]-r[1])*(q[1]-p[1]))/scale
                        if cosine < 0.6:
                            continue
                        turn = 30*(1-cosine)
                penalty = 2 if self.tags[way].get("service") else 0
                for j in range(i, min(i+2, len(guide))):
                    delta = math.dist(guide[j], q)
                    if delta <= radius:
                        step = 5*(j-i)
                        weight = (d+step)/2
                        value = weight*(1 + delta/5) + .5*abs(d-step) + turn + penalty*d
                        relax((j, a, b), cost+value, state, way)
        if end is None:
            return None
        path = []
        while end:
            parent, way = parents[end]
            if way or parent is None:
                path.append((end[2], way, end[0]))
            end = parent
        return path[::-1]


def smooth(raw):
    # Uniform cubic B-spline, with linear extrapolation at both ends.
    control = samples(raw, 2.5)
    n = len(control)
    coeff = np.vstack((2*control[0]-control[1], control, 2*control[-1]-control[-2]))
    spline = BSpline(np.arange(-3, n+3), coeff, 3)
    t = np.linspace(0, n-1, 3*(n-1)+1)
    original = shapely.get_coordinates(shapely.line_interpolate_point(raw, t*raw.length/(n-1)))
    shift = spline(t)-original
    scale = np.maximum(1, np.linalg.norm(shift, axis=1)/.22)
    return np.round(original + shift/scale[:, None], 3)


def chainage(xy):
    return np.r_[0, np.cumsum(np.linalg.norm(np.diff(xy, axis=0), axis=1))]


def platforms(stops, points, estimates):
    along = chainage(points)
    result = []
    for i, (stop, target) in enumerate(zip(stops, estimates)):
        # Restrict projection to this visit, even on a repeated track.
        lo = max(target-80, (target+estimates[i-1])/2 if i else 0)
        hi = min(target+80, (target+estimates[i+1])/2 if i+1 < len(stops) else along[-1])
        a = max(0, np.searchsorted(along, lo)-1)
        b = np.searchsorted(along, hi)+1
        segment = LineString(points[a:b])
        p = Point(stop["x"], stop["y"])
        result.append(dict(stop, s=round(along[a]+segment.project(p), 3),
                           offset=round(segment.distance(p), 3)))
    return result


def compile_route(graph, record):
    guide = LineString(record["points"])
    path = graph.walk(guide, 22)
    fallback = not path
    if fallback:
        raw = guide
        progress = [0, guide.length]
        distances = progress
    else:
        xy = np.array([graph.xy[a] for a, _, _ in path])
        raw = LineString(xy)
        distances = chainage(xy)
        progress = np.array([i for _, _, i in path])*guide.length/math.ceil(guide.length/5)
    points = smooth(raw)
    length = chainage(points)[-1]
    estimates = np.interp([s["s"] for s in record["stops"]], progress, distances)*length/raw.length
    stops = platforms(record["stops"], points, estimates)
    route = dict(record, points=points.tolist(), stops=stops, length=round(length, 3),
                 fallback=fallback)
    vectors = np.diff(points, axis=0)
    angles = np.unwrap(np.arctan2(vectors[:, 1], vectors[:, 0]))
    ways = []
    for _, way, _ in path or []:
        if way and (not ways or way != ways[-1]):
            ways.append(way)
    report = dict(fallback=fallback, ways=ways,
                  bridges=[w for w in ways if graph.tags[w].get("bridge") == "yes"],
                  service=[w for w in ways if graph.tags[w].get("service")],
                  hsl_hausdorff=round(guide.hausdorff_distance(LineString(points)), 3),
                  smoothing_hausdorff=round(raw.hausdorff_distance(LineString(points)), 3),
                  max_step=round(np.linalg.norm(vectors, axis=1).max(), 3),
                  max_turn_deg=round(np.degrees(np.abs(np.diff(angles))).max(), 3),
                  max_offset=max((s["offset"] for s in stops), default=None),
                  length_delta=round(length-guide.length, 3))
    return route, report, path


def main():
    network = json.loads((OUT/"network.json").read_text())
    if network["sha256"] != digest(PBF):
        raise ValueError("OSM input changed. Run extract.py again.")
    graph = Graph(network["ways"])
    data = json.loads(LINES.read_text())
    reports, paths = {}, {}
    for key, route in data["routes"].items():
        data["routes"][key], reports[key], paths[key] = compile_route(graph, route)
    write("routes.json", data)
    write("walks.json", paths)
    write("diagnostics.json", dict(osm_sha256=network["sha256"], hsl_sha256=digest(LINES),
                                   routes=reports))


if __name__ == "__main__":
    main()
