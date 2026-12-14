"""Line 15 vertical alignment and grade-separated OSM crossings."""
import json

import numpy as np
import rasterio
import shapely as sh
from scipy.ndimage import gaussian_filter1d, median_filter

from .geo import CACHE, ORIGIN, read, xz


def _merge(rows):
    result = []
    for kind in ('bridge', 'tunnel', 'underpass', 'lower'):
        group = []
        for a, b, way in sorted(rows.get(kind, [])):
            if group and a <= group[-1]['end'] + 1:
                group[-1]['end'] = max(group[-1]['end'], b)
                group[-1]['ways'].append(way)
            else:
                group.append(dict(kind=kind, start=a, end=b, ways=[way]))
        result.extend(group)
    return sorted(result, key=lambda row: row['start'])


def crossings(profile, cache=CACHE):
    rows = {k: {} for k in profile.routes}
    for way in read(cache/'rails/network.json')['ways']:
        tags = way['tags']
        kind = next((k for k in ('bridge', 'tunnel') if tags.get(k) == 'yes'), None)
        if not kind:
            continue
        coords = xz(way['xy'])
        for key, route in profile.routes.items():
            distance, _ = route.tree.query(coords)
            if distance.max() < 1:
                a, b = sorted(route.line.project(sh.Point(c)) for c in coords[[0, -1]])
                rows[key].setdefault(kind, []).append((a, b, f"w{way['id']}"))

    for route in profile.routes.values():
        sh.prepare(route.line)
    with (cache/'extent/osm/features.jsonl').open() as stream:
        for line in stream:
            if not line.startswith('["w') or ('"bridge"' not in line and '"tunnel"' not in line):
                continue
            ref, tags, coords = json.loads(line)
            road = tags.get('highway')
            if not road and tags.get('railway') not in ('rail', 'subway'):
                continue
            if tags.get('bridge') == 'yes':
                kind = 'underpass'
            elif road and tags.get('tunnel') == 'yes':
                kind = 'lower'
            else:
                continue
            linework = sh.LineString(xz(coords))
            for key, route in profile.routes.items():
                if not route.line.crosses(linework):
                    continue
                # Allow for half a carriageway plus skew at the crossing.
                margin = 9 if road in ('trunk', 'trunk_link') else 6
                overlap = route.line.intersection(linework.buffer(margin))
                for part in sh.get_parts(overlap):
                    if part.geom_type != 'LineString' or not part.intersects(linework):
                        continue
                    a, b = sorted(route.line.project(sh.Point(c)) for c in (part.coords[0], part.coords[-1]))
                    if any(lo <= (a+b)/2 <= hi for lo, hi, _ in rows[key].get('tunnel', [])):
                        continue
                    rows[key].setdefault(kind, []).append((a, b, ref))
    return {k: _merge(group) for k, group in rows.items()}


def terrain(profile, cache=CACHE):
    result = {}
    with rasterio.open(cache/'extent/helsinki/raw/terrain.tif') as src:
        if src.crs.to_epsg() != 3879 or src.res != (1, 1):
            raise ValueError('Expected 1 m EPSG:3879 terrain')
        for key, route in profile.routes.items():
            en = ORIGIN + route.xy * (1, -1)
            y, x = rasterio.transform.rowcol(src.transform, *en.T)
            # Read only occupied raster blocks along the corridor.
            values = np.empty(len(x))
            by, bx = src.block_shapes[0]
            for i, j in np.unique(np.column_stack((y//by, x//bx)), axis=0):
                window = src.block_window(1, int(i), int(j))
                mask = (y//by == i) & (x//bx == j)
                values[mask] = src.read(1, window=window)[y[mask] % by, x[mask] % bx]
            if not np.isfinite(values).all():
                raise ValueError(f'Missing terrain along {key}')
            result[key] = values
    return result


def _bounded(target, limits):
    """Average the greatest minorant and least majorant with bounded slope."""
    distance = np.r_[0., np.cumsum(limits)]

    def upper(y):
        left = np.maximum.accumulate(y + distance) - distance
        right = np.maximum.accumulate((y - distance)[::-1])[::-1] + distance
        return np.maximum(left, right)

    return (upper(target) - upper(-target)) / 2


def fit(profile, cache=CACHE):
    inventory = crossings(profile, cache)
    ground = terrain(profile, cache)
    a, b = profile.routes['15-1'], profile.routes['15-0']
    # Smooth the station offset, preserving the extra distance around outer bends.
    _, indices = a.tree.query(b.xy)
    reverse = gaussian_filter1d(a.station[indices] + b.station, 10) - b.station
    if np.any(np.diff(reverse) >= 0):
        raise ValueError('Ambiguous line 15 track pairing')
    axis = a.station
    targets = []
    limit = np.full(len(axis), .052)
    for route, s in ((a, axis), (b, reverse)):
        valid = np.ones(len(s), dtype=bool)
        for row in inventory[route.key]:
            pad = {'tunnel': 16, 'bridge': 16, 'lower': 4, 'underpass': 3}[row['kind']]
            valid &= (route.station < row['start']-pad) | (route.station > row['end']+pad)
        for stop in route.stops:
            edge = profile.platforms.get(stop['code'], {})
            center = np.interp(stop['s'] + edge.get('midOffset', 0), route.station, s)
            limit[abs(axis-center) < edge.get('length', 44)/2 + 19] = .012
        samples = median_filter(ground[route.key], 11)[valid]
        order = np.argsort(s[valid])
        targets.append(np.interp(axis, s[valid][order], samples[order]))
    target = gaussian_filter1d(np.mean(targets, axis=0), 6)
    h = _bounded(target, limit[:-1]*np.diff(axis))
    a.h = gaussian_filter1d(h, 11, mode='nearest')
    b.h = np.interp(reverse, axis, a.h)
    return inventory
