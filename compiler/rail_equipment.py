"""Scenic railway fittings. Distances and clearances are in local metres."""
import gzip
import json
from pathlib import Path

import numpy as np
import osmium
import shapely as sh

from compiler.sources.hsl.convert import PROJECT
from .geo import xz


def survey(pbf):
    obstacles, signals = [], []

    class Survey(osmium.SimpleHandler):
        def node(self, node):
            if node.tags.get('railway') == 'signal':
                signals.append((f'n{node.id}', xz(PROJECT.transform(node.lon, node.lat)),
                                node.tags.get('railway:signal:position')))

        def way(self, way):
            tags = way.tags
            platform = tags.get('railway') == 'platform' or tags.get('public_transport') == 'platform'
            tunnel = tags.get('railway') == 'rail' and tags.get('tunnel') not in (None, 'no')
            bridge = tags.get('bridge') not in (None, 'no') or tags.get('man_made') == 'bridge'
            if not (platform or tunnel or bridge) or len(way.nodes) < 2:
                return
            coords = xz([PROJECT.transform(n.lon, n.lat) for n in way.nodes])
            shape = sh.Polygon(coords) if way.is_closed() and len(coords) >= 4 else sh.LineString(coords)
            obstacles.append(shape.buffer(2 if platform else 7))

    Survey().apply_file(pbf, locations=True)
    return obstacles, signals


def build_equipment(pbf: Path, city: Path, lines: list):
    obstacles, signals = survey(pbf)
    with gzip.open(city / 'paths.rc') as stream:
        rata = json.load(stream)['rata']
    for row in [*rata['islands'], *rata['spans']]:
        obstacles.append(sh.Polygon(np.asarray(row['points'])[:, ::2]).buffer(2))
    for row in rata['portals']:
        obstacles.append(sh.LineString([(x, row['z']) for x in row['posts']]).buffer(24))
    rows = layout(lines, obstacles, signals)
    refoot(rows['gantries'])
    return rows


def refoot(gantries):
    """Move the feet that would stand in a station's stairs or ramp. Returns how many moved."""
    feet = json.loads((Path(__file__).parent/'overrides/mast_feet.json').read_text())['feet']
    moved = [(row, foot['right']) for row in gantries for foot in feet
             if np.hypot(row[0]-foot['at'][0], row[2]-foot['at'][1]) < .5]
    for row, right in moved:
        row[6] = right
    return len(moved)


def layout(lines, obstacles, signals):
    blocked = sh.STRtree(obstacles)
    # Index individual segments so a long loop can cross a gantry more than once.
    ends, owners, starts, lengths, powered = [], [], [], [], []
    for i, line in enumerate(lines):
        points = np.asarray(line['points'], dtype=float)
        length = 0.
        powered.append(line.get('electrified', not line.get('depot')))
        for a, b in zip(points, points[1:]):
            size = np.linalg.norm((b-a)[::2])
            if size < .001:
                continue
            ends.append([a, b])
            owners.append(i)
            starts.append(length)
            length += size
        lengths.append(length)
    result = dict(gantries=[], wires=[], signals=[])
    if not ends:
        return result
    ends = np.asarray(ends)
    segments = sh.linestrings(ends[:, :, ::2])
    tracks = sh.STRtree(segments)
    sizes = sh.length(segments)
    starts = np.asarray(starts)
    supports = [[] for _ in lines]
    posts = {}

    def remember(point):
        key = (point.x//2, point.y//2)
        posts.setdefault(key, []).append((point.x, point.y))

    def clear(shape):
        return not len(blocked.query(shape, predicate='intersects'))

    def room(point):
        x, z = point.x, point.y
        nearby = (p for dx in (-1, 0, 1) for dz in (-1, 0, 1)
                  for p in posts.get((x//2+dx, z//2+dz), ()))
        return (clear(point) and not len(tracks.query(point, predicate='dwithin', distance=2.55))
                and all((x-a)**2+(z-b)**2 > 4 for a, b in nearby))

    def pose(j, distance):
        a, b = ends[j]
        return a+(b-a)*distance/sizes[j], (b-a)[::2]/sizes[j]

    def authored(x, z):
        return -3060 < z < -400 and -1100 < x < 100

    # Start on the longest tracks. One truss serves adjacent parallel tracks.
    for j in sorted(range(len(ends)), key=lambda j: -lengths[owners[j]]):
        i = owners[j]
        if not powered[i]:
            continue
        for s in np.arange(24 + 48*np.ceil((starts[j]-24)/48), starts[j]+sizes[j], 48):
            if any(abs(s-t) < 32 for t, _ in supports[i]):
                continue
            (x, y, z), (tx, tz) = pose(j, s-starts[j])
            if authored(x, z):
                continue
            origin, normal = np.array([x, z]), np.array([-tz, tx])
            axis = sh.LineString([origin-40*normal, origin+40*normal])
            hits = []
            for k in sorted(tracks.query(axis, predicate='intersects')):
                cross = axis.intersection(segments[k])
                if cross.geom_type != 'Point':
                    continue
                d = segments[k].project(cross)
                point, tangent = pose(k, d)
                if abs(point[1]-y) < 1 and abs(tangent @ [tx, tz]) > .96:
                    hits.append(((point[::2]-origin) @ normal, owners[k], starts[k]+d, point))
            hits.sort(key=lambda hit: hit[0])
            group = [hit for hit in hits if abs(hit[0]) < .01]
            if not group:
                continue
            for sign in (-1, 1):
                edge = 0
                for hit in (hits if sign > 0 else reversed(hits)):
                    r = sign*hit[0]
                    if r < .01:
                        continue
                    if r-edge > 7:
                        break
                    edge = r
                    group.append(hit)
            left, right = min(h[0] for h in group)-3.4, max(h[0] for h in group)+3.4
            feet = [sh.Point(origin+r*normal) for r in (left, right)]
            if right-left > 42 or not clear(sh.LineString(feet)) or not all(map(room, feet)):
                continue
            drops = []
            for r, owner, station, point in group:
                if not powered[owner] or any(abs(station-t) < 30 for t, _ in supports[owner]):
                    continue
                supports[owner].append((station, point))
                drops.extend([r, point[1]-y])
            if drops:
                for foot in feet:
                    remember(foot)
                result['gantries'].append(np.round([x, y, z, *normal, left, right, *drops], 3).tolist())

    for line, anchors in zip(lines, supports):
        if len(anchors) < 2:
            continue
        points = np.asarray(line['points'])
        stations = np.r_[0, np.cumsum(np.linalg.norm(np.diff(points[:, ::2], axis=0), axis=1))]
        anchors.sort(key=lambda pair: pair[0])
        for (a, _), (b, _) in zip(anchors, anchors[1:]):
            if b-a > 72:
                continue
            samples = np.linspace(a, b, 7)
            span = np.column_stack([np.interp(samples, stations, col) for col in points.T])
            if clear(sh.LineString(span[:, ::2])):
                result['wires'].append(span.round(3).ravel().tolist())

    for ref, pos, side in signals:
        location = sh.Point(pos)
        k = tracks.nearest(location)
        if authored(*pos) or segments[k].distance(location) > 1.5:
            continue
        point, (tx, tz) = pose(k, segments[k].project(location))
        for sign in ([-1] if side == 'left' else [1] if side == 'right' else [1, -1]):
            foot = sh.Point(point[::2]+sign*3*np.array([-tz, tx]))
            if room(foot):
                remember(foot)
                result['signals'].append(dict(id=ref, pose=np.round(
                    [foot.x, point[1], foot.y, tx, tz], 4).tolist()))
                break
    return result
