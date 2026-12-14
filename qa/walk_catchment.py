"""Report local pavement reach from a point on packed base terrain; not a route planner."""
import argparse
from collections import Counter, deque
import json
import math
from pathlib import Path

from qa.packed_lanes import City

WALKABLE = frozenset(('asphalt pavement', 'pavement', 'crossing', 'decking',
                      'quay', 'platform', 'granite', 'setts', 'concrete', 'gravel'))
MAX_NEIGHBOUR_RISE = .35
LEVEL_TOLERANCE = .6


def nearest_vertex(x, z):
    return math.floor(x + .5), math.floor(z + .5)


def mesh(city, centre, radius):
    cx, cz = centre
    cells = {}
    counts = Counter()
    for z in range(cz-radius, cz+radius+1):
        for x in range(cx-radius, cx+radius+1):
            hit = city.at(x, z)
            if hit is None:
                counts['outside-coverage'] += 1
            else:
                material, height, blocked = hit
                if blocked:
                    counts['blocked'] += 1
                elif material not in WALKABLE:
                    counts['non-walkable-material'] += 1
                else:
                    counts['candidate'] += 1
                    cells[x,z] = height
    return cells, counts


def flood(cells, start):
    if start not in cells:
        return set()
    seen = {start}
    active = deque([start])
    while active:
        a = active.popleft()
        x, z = a
        for b in ((x+1, z), (x-1, z), (x, z+1), (x, z-1)):
            if (b in cells and b not in seen
                    and abs(cells[a] - cells[b]) <= MAX_NEIGHBOUR_RISE + 1e-8):
                active.append(b)
                seen.add(b)
    return seen


def classify(city, point, cells, centre, radius):
    x, y, z = point
    v = nearest_vertex(x, z)
    if max(abs(u-q) for u, q in zip(v, centre)) > radius:
        return v, 'outside-window'
    hit = city.at(*v)
    if hit is None:
        return v, 'outside-coverage'
    if abs(hit[1] - y) > LEVEL_TOLERANCE:
        return v, 'other-level'
    if hit[2]:
        return v, 'blocked'
    if v not in cells:
        return v, 'non-walkable-material'
    return v, 'candidate'


def audit(city, start, radius, targets=()):
    if not 1 <= radius <= 100:
        raise ValueError('Radius must be 1–100 m')
    cx, cz = centre = nearest_vertex(start[0], start[2])
    cells, counts = mesh(city, centre, radius)
    origin, state = classify(city, start, cells, centre, radius)
    reached = flood(cells, origin) if state == 'candidate' else set()
    rows = []
    for name, point in targets:
        pos, target_state = classify(city, point, cells, centre, radius)
        if target_state == 'candidate':
            target_state = ('start-unresolved' if state != 'candidate' else
                            'reached-in-window' if pos in reached else 'not-reached-in-window')
        rows.append(dict(name=name, xyz=point, sampledVertex=pos, result=target_state))
    if reached:
        furthest = round(max(math.hypot(x-cx, z-cz) for x, z in reached), 2)
    else:
        furthest = None
    return dict(manifestSHA256=city.manifest_hash, boundsXZ=[cx-radius, cz-radius,
                 cx+radius, cz+radius], startXYZ=start, sampledStart=origin, startStatus=state,
                 coverage=dict(counts), reachedVertices=len(reached), furthestReachM=furthest,
                 reachesWindowEdge=any(max(abs(x-cx), abs(z-cz))==radius for x,z in reached),
                 targets=rows)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('city', type=Path)
    parser.add_argument('--start', required=True, type=float, nargs=3, metavar=('X', 'Y', 'Z'))
    parser.add_argument('--target', action='append', nargs=4,
                        metavar=('NAME', 'X', 'Y', 'Z'), default=[])
    parser.add_argument('--radius', type=int, default=40, metavar='METRES')
    args = parser.parse_args()
    try:
        targets = [(name, tuple(map(float, xs))) for name, *xs in args.target]
        for point in (args.start, *(p for _, p in targets)):
            if not all(map(math.isfinite, point)):
                raise ValueError('Coordinates must be finite')
        city = City(lambda name: (args.city / name).read_bytes())
        report = audit(city, args.start, args.radius, targets)
    except ValueError as exc:
        parser.error(str(exc))
    print(json.dumps(report, indent=2, allow_nan=False))


if __name__ == '__main__':
    main()
