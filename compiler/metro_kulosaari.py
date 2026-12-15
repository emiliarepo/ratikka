"""Follow the eastern viaduct, shared underpass and Kulosaari island."""
import gzip
import json

import numpy as np
from scipy import sparse
from scipy.interpolate import CubicHermiteSpline
from scipy.ndimage import gaussian_filter1d
from scipy.sparse.linalg import spsolve
from shapely import LineString, Point

from .metro_daylight import chain

LEVEL = 14.45


def berth(ways, station):
    # The emergency stair enclosure divides the island. Berth west of it.
    outlines = [ways[w] for w in station['platforms']]
    foot = np.array(ways[station['access'][0][1]].coords[-1])
    delta = np.mean([p.centroid.coords[0] for p in outlines], axis=0)-foot
    tangent = delta/np.linalg.norm(delta)
    right = tangent[::-1]*[-1, 1]
    return foot+47*tangent, tangent, right


def island(spec, ways, tags, xy, surface, edge):
    centre, tangent, right = berth(ways, spec)
    corners = [centre+u*tangent+v*(5-edge)*right for u, v in [(-46, 1), (46, 1), (46, -1), (-46, -1)]]
    node, path = spec['access'][0]
    if (tags[path]['level'] != '1' or tags[node]['ref'] != 'A'
            or any(ways[w].distance(Point(p)) > .8 for w, pair in zip(spec['platforms'], [corners[:2], corners[2:]])
                   for p in pair)):
        raise ValueError('Check Kulosaari island')
    entry = surface(node, xy[node], tags[node])
    x, z = centre-41*tangent
    entry['landing'] = [round(x, 3), LEVEL, round(z, 3)]
    return dict(id=spec['id'], fi=spec['fi'], sv=spec['sv'], entrances=[entry],
                platform=[[round(x, 5), LEVEL, round(z, 5)] for x, z in corners])


def approach(points, rows, sign):
    axis = rows[:, :2]+sign*rows[:, [3, 2]]*[-1, 1]*rows[:, 4, None]
    s = chain(axis)
    offset = LineString(axis).project(Point(points[-1, [1, 3]]))
    sample = np.linspace(offset, s[-1], round((s[-1]-offset)/2)+1)
    xz = np.column_stack([np.interp(sample, s, q) for q in axis.T])
    xz[0] = points[-1, [1, 3]]
    padded = np.pad(xz, ((8, 8), (0, 0)), mode='reflect', reflect_type='odd')
    return gaussian_filter1d(padded, 2, axis=0)[8:-8], np.interp(sample, s, rows[:, 5])


def extension(raw, start, centre, tangent):
    stop = raw.project(Point(centre))
    s = np.linspace(0, stop+353, round((stop+353)/2)+1)
    target = np.array([raw.interpolate(d).coords[0] for d in s])
    straight = abs(s-stop) < 60
    target[straight] = centre+(s[straight]-stop)[:, None]*tangent
    target[0] = start[-1]
    target[1] = 2*start[-1]-start[-2]
    weight = np.ones(len(s))
    weight[straight] = weight[:2] = 1e10
    bends = sparse.diags([1, -2, 1], [0, 1, 2], shape=(len(s)-2, len(s)), dtype=float)
    return spsolve((sparse.diags(weight)+14**4*(bends.T @ bends)).tocsc(), weight[:, None]*target)


def connect(direction, extra, ways, call, path, floor):
    i = direction['id']
    sign = 1-2*i
    source = extra['ways'][i][::sign]
    with gzip.open(path) as file:
        rows = np.array(next(span['rows'] for span in json.load(file)['metrosilta'] if span['way'] == 'w731943690'))
    old = np.array(direction['points'])[::sign]
    approach_xz, approach_y = approach(old, rows, sign)
    raw = LineString([p for w in source[1:] for p in list(ways[w].coords)[::sign]])
    mid, tangent, right = berth(ways, extra['station'])
    centre = mid+sign*5*right
    line = extension(raw, approach_xz, centre, tangent)
    if max(raw.distance(Point(p)) for p in line) > 1:
        raise ValueError('Check Kulosaari displacement')
    distance = chain(line)
    # Estimated N2000 railheads above the packed 1 m terrain. Keep the
    # underpass and berth level and descend over the last road span.
    profile = CubicHermiteSpline(
        [0, 48, 150, 300, 410, 580, 735, 970, 1080, 1120, 1220],
        [3.97, 3.97, 5.2, 7.12, 7.52, 11.25, LEVEL-floor, LEVEL-floor, 11.85, 11.1, 8.6],
        [0, 0, .011, .004, .011, .021, 0, 0, -.021, -.021, -.023])
    xz = np.vstack([old[:-1, [1, 3]], approach_xz[:-1], line])
    y = np.r_[old[:-1, 2], approach_y[:-1], profile(distance)]
    points = np.column_stack([chain(xz[::sign]), xz[::sign, 0], y[::sign], xz[::sign, 1]]).round(5)
    ordered = points[::sign]
    mouth = ordered[-len(line), 0]
    axis = LineString(points[:, [1, 3]])
    stop = axis.project(Point(centre))
    if i:
        shift = ordered[len(old)-1, 0]
        for c in direction['stops']:
            c['s'] = round(c['s']+shift, 3)
        direction['limits'] = [(0., 80)]+[(round(s+shift, 5), v) for s, v in direction['limits'][1:]]
        direction['bore'] = [direction['limits'][1][0], points[-1, 0]]
    else:
        # Recomputing chainage from rounded coordinates can move the mouth by micrometres.
        portal = np.argmin(abs(old[:, 0]-direction['bore'][1]))
        direction['bore'][1] = points[portal, 0]
        direction['limits'][-1] = (points[portal, 0], 80)
    direction['stops'].insert(0 if i else len(direction['stops']), dict(call, s=round(stop, 3)))
    direction['surface'] = sorted([direction['bore'][1-i], mouth])
    direction['points'] = points.tolist()
    direction['underpass'] = sorted([mouth, ordered[-len(line)+round(ways[source[1]].length/2), 0]])
    direction['bridge'] = sorted(round(axis.project(p), 3) for p in ways[source[3]].boundary.geoms)


def check_sections(direction, s):
    i = direction['id']
    tunnel = direction['underpass']
    bridge = direction['bridge']
    tail = s[0 if i else -1]
    if not (len(tunnel) == len(bridge) == 2 and all(a in s for a in tunnel)
            and 0 <= bridge[0] < bridge[1] <= s[-1]
            and direction['surface'][0] < direction['surface'][1]
            and 1560 < np.ptp(direction['surface']) < 1570
            and 42 < tunnel[1]-tunnel[0] < 54 and 24 < bridge[1]-bridge[0] < 26
            and 60 < abs(bridge[1-i]-tail) < 70):
        raise ValueError('Check Kulosaari boundaries')
