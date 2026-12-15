"""Audit both exits of every line 15 call against local OSM pedestrian ways."""
import argparse
import gzip
import hashlib
import json
import math
from pathlib import Path
import subprocess

import shapely as sh
from shapely.ops import substring


def use(tags):
    if (tags.get('access', 'yes') not in ('yes', 'public', 'permissive', 'designated')
            or tags.get('foot', 'yes') not in ('yes', 'designated', 'permissive')
            or any(tags.get(k, '0') != '0' for k in ('layer', 'level'))
            or any(tags.get(k, 'no') != 'no' for k in ('tunnel', 'bridge', 'indoor', 'construction'))
            or tags.get('area') == 'yes'):
        return None
    kind = tags.get('highway')
    if kind == 'cycleway' and tags.get('foot') in ('designated', 'yes'):
        return {'no': 'shared', 'yes': 'separated'}.get(tags.get('segregated'), 'unknown')
    if kind in ('footway', 'pedestrian') or kind == 'path' and tags.get('foot') in ('designated', 'yes'):
        return 'foot'


def ways(source):
    for line in source.open():
        if line.startswith('["w') and '"highway"' in line:
            key, tags, coords = json.loads(line)
            if role := use(tags):
                yield key, role, sh.LineString([(x-25497000, 6673000-y) for x, y in coords])


def ramps(platform, stop):
    d = platform['side']*1.83
    points = [[x-tz*d, y, z+tx*d] for x, y, z, tx, tz, *_ in platform['points']]
    for path in (points, points[::-1]):
        toe, other = path[:2]
        def gap(p):
            return math.dist(p[::2], toe[::2])
        start = min(([p['x'], p['y'], p['z']] for p in stop['landings']), key=gap)
        end = [a+(a-b)/gap(other) for a, b in zip(toe, other)]
        yield [start, *reversed([p for p in path if gap(p) < gap(start)]), end]


def links(g, origin, shared):
    """Keep the separated approach explicit up to a shared OSM vertex."""
    start = g.project(origin)
    for vertex in g.coords:
        for key, path in shared.get(vertex, []):
            junction = sh.Point(vertex)
            end = g.project(junction)
            if abs(end-start) > 40:
                continue
            at = path.project(junction)
            inside = at+3 if path.length-at >= 3 else at-3
            if inside < 0:
                continue
            yield key, [*substring(g, start, end).coords, *list(substring(path, at, inside).coords)[1:]]


def jobs(paths, report, source):
    candidates = list(ways(source))
    shared = {}
    for key, role, g in candidates:
        if role == 'shared':
            for vertex in g.coords:
                shared.setdefault(vertex, []).append((key, g))
    index = sh.STRtree([g for _, _, g in candidates])
    for route in report:
        for stop in route['stops']:
            platforms = [p for p in paths['platforms'] if p.get('code') == stop['berth']]
            platform = min(platforms, key=lambda p: p['track'] != route['key'])
            for end, ramp in enumerate(ramps(platform, stop)):
                origin = sh.Point(ramp[-1][::2])
                near = []
                routes = []
                for i in index.query(origin, predicate='dwithin', distance=65):
                    key, role, g = candidates[i]
                    q = g.interpolate(g.project(origin))
                    near.append((origin.distance(q), key, role, [(q.x, q.y)], None))
                    if role == 'separated' and origin.distance(q) <= 2:
                        for target, coords in links(g, origin, shared):
                            routes.append((sh.LineString([origin.coords[0], *coords]).length,
                                           target, 'shared', coords, key))
                counts = {}
                for distance, key, role, coords, via in sorted(near)+sorted(routes)[:2]:
                    if not via and counts.get(role, 0) >= 4:
                        continue
                    counts[role] = counts.get(role, 0)+1
                    points = ramp+[[x, ramp[-1][1], z] for x, z in coords]
                    yield dict(key=route['key'], code=stop['code'], end=end, way=key, role=role,
                               points=points, via=via, distance=distance)


def wall_check(paths):
    walls = [(span['way'], sh.LineString([a[::2], b[::2]]), low, max(a[1], b[1]))
             for span in paths['crossings'] if 'lining' in span for a, b, low in span['walls']]
    wall_index = sh.STRtree([w[1] for w in walls])

    def hits(trace):
        if not trace:
            return set()
        line = sh.LineString([p[::2] for p in trace])
        result = set()
        for i in wall_index.query(line, predicate='dwithin', distance=.32):
            key, wall, low, high = walls[i]
            for a, b in zip(trace, trace[1:]):
                if low > max(a[1], b[1])+1.8 or high < min(a[1], b[1]):
                    continue
                if wall.distance(sh.LineString([a[::2], b[::2]])) <= .32:
                    result.add(key)
                    break
        return result

    return hits


def review(row):
    if not row['reached']:
        return 'blocked'
    if row['walls']:
        return 'wall'
    if row['via'] or row['role'] in ('unknown', 'separated'):
        return 'check lane'
    allowed = {'platform', 'pavement', 'asphalt pavement', 'granite', 'setts', 'crossing'}
    if row['role'] == 'shared':
        allowed.add('asphalt cycleway')
    if any(t['finish'] == 'platform' or not set(t['kinds']) <= allowed for t in row['trials']):
        return 'check surfaces'
    return 'candidate'


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('geometry', type=Path)
    parser.add_argument('--city', type=Path, default=Path('web/city'))
    parser.add_argument('--source', type=Path, default=Path('.local/sources/extent/osm/features.jsonl'))
    args = parser.parse_args()
    packed = args.city/'paths.rc'
    report = json.loads(args.geometry.read_text())
    paths = json.loads(gzip.decompress(packed.read_bytes()))
    if {r['key'] for r in report} != {'15-0', '15-1'} or any(len(r['stops']) != 34 for r in report):
        raise ValueError('Expected both complete line 15 directions')
    rows = list(jobs(paths, report, args.source))
    result = subprocess.run(['node', 'qa/jokeri_walk.mjs', args.city], check=True, stdout=subprocess.PIPE,
                            input=json.dumps([r['points'] for r in rows]).encode())
    hits = wall_check(paths)
    for row, trials in zip(rows, json.loads(result.stdout), strict=True):
        row['walls'] = sorted(set().union(*(hits(t.pop('trace', [])) for t in trials)))
        row['trials'] = trials
        row['reached'] = all('end' in t for t in trials)
        row['review'] = review(row)
    missing = [[r['key'], s['code'], end] for r in report for s in r['stops'] for end in range(2)
               if not any((a['key'], a['code'], a['end']) == (r['key'], s['code'], end) for a in rows)]
    print(json.dumps(dict(paths=hashlib.sha256(packed.read_bytes()).hexdigest(),
                          source=hashlib.sha256(args.source.read_bytes()).hexdigest(),
                          missing=missing, rows=rows)))


if __name__ == '__main__':
    main()
