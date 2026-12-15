"""Horizontal X54 audit. Run python -m qa.jokeri_platforms."""
import numpy as np
import shapely as sh

from compiler.geo import CACHE, read, xz
from compiler.jokeri import load
from compiler.jokeri_platforms import fit, platform_pose, settings


def sections(rail, stations, direction):
    """Route.sections, vectorised across car centres (src/core/route.ts)."""
    def pose(s):
        return rail.pose(s)[:, :3]

    at = stations + direction*17
    nose = pose(at)
    for length in (8.8, 5.15, 6.1, 5.15, 8.8):
        step = length
        for _ in range(3):
            tail = pose(at-direction*step)
            step += length - np.linalg.norm(nose-tail, axis=1)
        yield nose[:, [0, 2]], tail[:, [0, 2]]
        at -= direction*step
        nose = tail


def normal(u):
    return u[:, ::-1]*[-1, 1]


def measure(rail, stop, a, b, face, island, e, direction):
    side_sign = direction*stop['side']
    centres = np.r_[stop['s'], np.arange(max(17, a-18), min(rail.line.length-17, b+18), .1)]
    body = np.inf
    doors = []
    for i, (front, rear) in enumerate(sections(rail, centres, direction)):
        delta = front-rear
        side = normal(delta)/np.linalg.norm(delta, axis=1)[:, None]
        w = side*1.255
        boxes = sh.polygons(np.stack([front+w, rear+w, rear-w, front-w], axis=1))
        body = min(body, sh.distance(boxes, island).min())
        if i in (0, 4):
            openings = [(2.344, .904), (7.147, 1.524)]
        elif i == 2:
            openings = [(3.05-side_sign*.754, 1.53)]
        else:
            continue
        for centre, width in openings:
            for z in (centre-width/2, centre+width/2):
                point = (rear[0]+delta[0]*z/8.8 if i == 4 else
                         front[0]-delta[0]*z/(6.1 if i == 2 else 8.8))
                doors.append(point+side[0]*side_sign*1.21)
    # Both jambs and the full sill, including any bends between jambs.
    jambs = np.asarray(doors).reshape(5, 2, 2)
    points = sh.points(np.linspace(jambs[:, 0], jambs[:, 1], 17).reshape(-1, 2))
    gaps = sh.distance(points, face)
    along = sh.line_locate_point(face, points)
    flat = min(along.min()-face.project(sh.Point(e[2])),
               face.project(sh.Point(e[-3]))-along.max())
    return body, flat, gaps.min(), gaps.max()


def audit(profile):
    lines = [sh.LineString(xz(w['xy'])) for w in read(CACHE/'rails/network.json')['ways']]
    lines.extend(profile.crossovers.values())
    lines.extend(r.line for r in profile.routes.values())
    tree = sh.STRtree(lines)
    results = {}
    for rail in profile.routes.values():
        if not hasattr(rail, 'h'):
            rail.h = np.zeros_like(rail.station)
            rail.finish()
        for stop in rail.stops:
            d = settings(rail, stop)
            mid = stop['s']+d['midOffset']
            a, b = mid-d['length']/2, mid+d['length']/2
            seq = np.linspace(a, b, int((b-a)/1.6)+2)
            q = platform_pose(rail, stop, seq).round(4)
            n = normal(q[:, 3:])*stop['side']
            e = q[:, [0, 2]] + n*1.35
            face = sh.LineString(e)
            island = sh.Polygon(np.vstack([e, (e+n*d['width'])[::-1]]))
            track = island.distance(lines[tree.nearest(island)])
            runs = [measure(rail, stop, a, b, face, island, e, direction)
                    for direction in (1, -1)]
            body, flat, near, _ = np.min(runs, axis=0)
            far = max(run[3] for run in runs)
            results[stop['code']] = dict(body=body, track=track, flat=flat,
                                         near=near, far=far)
    return results


if __name__ == '__main__':
    rows = audit(fit(load()))
    for code, row in rows.items():
        print(code, *(f'{key}={value:.4f}' for key, value in row.items()))
