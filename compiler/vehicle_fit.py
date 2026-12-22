"""Project physical vehicles onto packed rail and platform samples."""
import numpy as np
import shapely as sh

# src/vehicles/saloon/layout.ts and src/vehicles/valmet/spec.ts. Positive along = towards cab.
X54 = (8.8, 5.15, 6.1, 5.15, 8.8)
VALMET = (6.4, 6.4, 6.4)
DOORS = {
    X54: (((2.056, .452), (-2.747, .762)), (), ((.754, .765),), (),
          ((2.747, .762), (-2.056, .452))),
    VALMET: (((3.39, .79), (-2.88, .79)), ((0, .76),), ((2.88, .79), (-3.54, .79))),
}


def sample(route, s):
    points = np.asarray(route['points'])
    t = np.asarray(s) * ((len(points)-1)/route['length'])
    if np.min(t) < 0 or np.max(t) > len(points)-1:
        raise ValueError('Insufficient running rail')
    i = np.minimum(t.astype(int), len(points)-2)
    return points[i] + (points[i+1]-points[i]) * (t-i)[..., None]


def sections(route, stations, lengths):
    at = np.asarray(stations) + sum(lengths)/2
    nose = sample(route, at)
    for i, length in enumerate(lengths):
        step = length
        for _ in range(3):
            tail = sample(route, at-step)
            step = step + length - np.linalg.norm(nose-tail, axis=1)
        u = (nose-tail)/np.linalg.norm(nose-tail, axis=1)[:, None]
        forward = u[:, [0, 2]]
        right = forward[:, ::-1]*[-1, 1]
        right /= np.linalg.norm(right, axis=1)[:, None]
        center = ((nose+tail)/2)[:, [0, 2]]
        if lengths == VALMET:
            center += (1-i)*1.83*forward
        yield center, forward, right
        at -= step
        nose = tail


def profile(lengths, i):
    """Plan outline, including the cab returns and truck overhangs."""
    last = len(lengths)-1
    half = lengths[i]/2
    width = 1.15 if lengths == VALMET else 1.21
    if i not in (0, last):
        return [(-half, width), (half, width)]
    sign = 1 if i == 0 else -1
    if lengths == VALMET:
        return [(-sign*3.2, width), (4.18 if i == 0 else -4.33, width),
                (sign*4.861, width-(.355 if i == 0 else .326))]
    # src/vehicles/artic/cab.ts at maximum width and minimum rake.
    edge = [(-sign*half, width), (sign*(half-1.84), width)]
    for t in np.linspace(1, 0, 9):
        edge.append((sign*(half-.221-1.619*t*(.12+.88*t)), 1.062+.145*t*(2-t)))
    return edge + [(sign*half, 0)]


def band(p):
    pts = np.asarray(p['points'])
    right = pts[:, [4, 3]]*[-1, 1]*p['side']
    near = pts[:, [0, 2]] + right*1.35
    far = near + right*p['width']
    return sh.Polygon(np.vstack([near, far[::-1]])), sh.LineString(near)


def edge_station(point, points, length):
    """Project onto the packed centreline segments used by Levels.at."""
    a = points[:-1, [0, 2]]
    delta = points[1:, [0, 2]]-a
    t = np.sum((point-a)*delta, axis=1)/np.sum(delta*delta, axis=1)
    i = np.argmin(np.abs(t-np.clip(t, 0, 1)))
    return (i+t[i])*length/len(delta)


def walk_lane(platform, polygon, walls):
    # A continuous player-radius strip between the tactile band and stop post.
    pts = np.asarray(platform['points'])
    path = sh.LineString(pts[:, [0, 2]] + pts[:, [4, 3]]*[-2., 2.])
    strip = path.buffer(.32, cap_style='flat')
    if not polygon.buffer(.01).covers(strip) or len(walls.query(strip, predicate='intersects')):
        return False
    if platform['width'] < 2:
        lateral = 1.35+platform['width']-.33
        if lateral-2.0 <= .32+.047:
            return False
    return True


def boarding(route, stop, platform, lengths, clear=24.97):
    if stop['side'] != 1 or platform['side'] != 1:
        raise ValueError('Expected right-hand boarding')
    polygon, edge = band(platform)
    length = platform['end']-platform['start']
    pts = np.asarray(platform['points'])
    ramp = np.clip((length-clear)/2, .6, 2.3)
    at = np.linspace(0, length, len(pts))
    heights = np.interp([ramp, length-ramp], at, pts[:, 1])
    slopes = (heights-pts[[0, -1], 1]+.285)/ramp
    margins, gaps, walks = [], [], []
    for i, (center, u, v) in enumerate(sections(route, [stop['s']], lengths)):
        for along, half in DOORS[lengths][i]:
            door = center[0] + along*u[0]
            for sign in (-1, 1):
                point = sh.Point(door + sign*half*u[0] + (1.15 if lengths == VALMET else 1.21)*v[0])
                gaps.append(point.distance(edge))
                station = edge_station(np.array(point.coords[0]), pts, length)
                margins.append(min(station, length-station))
            walks.append(polygon.covers(sh.Point(door + 2.0*v[0]).buffer(.32)))
    margin = min(margins)
    return dict(code=stop['code'], endM=round(float(margin), 3),
                flatM=round(float(margin-ramp), 3), rampM=round(float(ramp), 3),
                maxRampGrade=round(float(max(slopes)), 3),
                gapM=round(max(gaps), 3), landings=sum(walks))


def sweep(route, lengths, tree, ids):
    stations = np.unique(np.r_[np.arange(route['first'], route['last'], .5),
                               [t['s'] for t in route['stops']]])
    hits = {}
    for i, (center, u, v) in enumerate(sections(route, stations, lengths)):
        side = profile(lengths, i)
        ring = side + [(s, -w) for s, w in reversed(side)]
        shapes = sh.polygons(np.stack([center+s*u+w*v for s, w in ring], axis=1))
        rows, cols = tree.query(shapes, predicate='intersects')
        for row, col in zip(rows, cols):
            ident = ids[col]
            area = sh.intersection(shapes[row], tree.geometries[col]).area
            if ident not in hits or area > hits[ident]['area']:
                hits[ident] = dict(s=float(stations[row]), section=i, area=area)
    return hits


def long_routes(paths):
    """Enable long cars only when both duty directions clear the compiled islands."""
    routes = paths['routes']
    platforms = {p['code']: p for p in paths['platforms']}
    tree = sh.STRtree([band(p)[0] for p in platforms.values()])
    ids = list(platforms)

    def clear(key, return_key):
        route = routes.get(key)
        turn = paths['turns'].get(key)
        if not route or not turn or turn.get('reverse') is not False or turn.get('to') != return_key:
            return False
        if len(route['stops']) < 2:
            return False
        route = dict(route, points=np.asarray(route['points']))
        for stop in route['stops']:
            platform = platforms.get(stop['code'])
            if not platform or platform['side'] != 1 or stop['side'] != 1:
                return False
            fit = boarding(route, stop, platform, X54, platform.get('flatLength', 24.97))
            if fit['flatM'] <= 0 or fit['gapM'] >= .41 or fit['landings'] != 5:
                return False
        return not sweep(route, X54, tree, ids)

    for line in ('4', '5'):
        a, b = line+'-0', line+'-1'
        ready = clear(a, b) and clear(b, a)
        for key in (a, b):
            if key in routes:
                if ready:
                    routes[key]['longTram'] = True
                else:
                    routes[key].pop('longTram', None)
