"""Join the two Sörnäinen bores to the packed Junatie and REDI railheads."""
import gzip
import json

import numpy as np
from scipy import sparse
from scipy.ndimage import gaussian_filter1d
from scipy.interpolate import CubicSpline
from scipy.sparse.linalg import spsolve
from shapely import LineString, Point

from .sornainen import BASIS, ORIGIN, world


def chain(xz):
    return np.r_[0., np.linalg.norm(np.diff(xz, axis=0), axis=1).cumsum()]


def scenery(path, index):
    with gzip.open(path) as file:
        spans = {span['way']: span for span in json.load(file)['metrosilta']}

    def axis(key):
        rows = np.array(spans[key]['rows'])
        normal = rows[:, [3, 2]]*[-1, 1]
        xz = rows[:, :2]+normal*rows[:, 4, None]*(1-2*index)
        return xz, rows[:, 6-index]

    west, rise = axis('w1069674561')
    east, fall = axis('w731943690')
    v = (-12.1, -15.95)[index]
    if not np.allclose([west[-1], east[0]], world([[-78, v], [207, v]]), atol=.00001, rtol=0):
        raise ValueError('Check REDI seams')
    # Stop at the centre of the 128 m slab. Continue onto the eastern viaduct.
    u = np.arange(-76, 207, 2)
    xz = np.vstack((west, world(np.column_stack((u, np.full_like(u, v, dtype=float)))), east))
    y = np.r_[rise, np.full(len(u), 12.2), fall]
    s = chain(xz)
    end = s[len(west)-1]+65+352  # 350 m tail plus one sample for rounding
    samples = np.linspace(0, end, round(end/2)+1)
    line = CubicSpline(s, xz)(samples)
    # Round the small heading step at the slab joint without moving the mouth.
    padded = np.pad(line, ((8, 8), (0, 0)), mode="reflect", reflect_type="odd")
    return gaussian_filter1d(padded, 2, axis=0)[8:-8], np.interp(samples, s, y)


def climb(start, end, length, slope):
    # Constant ruling grade between two 24 m linear grade transitions.
    ramp = 24
    grade = (end-start-slope*ramp/2)/(length-ramp)

    def height(s):
        return (start + grade*(s**2-np.maximum(s-ramp, 0)**2)/(2*ramp)
                + (slope-grade)*np.maximum(s-length+ramp, 0)**2/(2*ramp))
    return height


def extend(direction, raw, path):
    index = direction['id']
    sign = 1-2*index
    outside, heights = scenery(path, index)
    pts = np.array(direction['points'])[::sign]
    stops = direction['stops'][::sign]
    stop = stops[-1]['s']
    keep = pts[(pts[:, 0]-stop)*sign <= 62]
    start = keep[-1, [1, 3]]
    raw = raw.reverse() if index else raw
    offset = raw.project(Point(start))
    count = round((raw.length-offset)/2)
    sample = np.linspace(offset, raw.length, count+1)
    target = np.array([raw.interpolate(d).coords[0] for d in sample])
    # Clamp both tangents to the adjacent rail. Fit only the missing bend.
    target[0] = start
    target[1] = 2*start-keep[-2, [1, 3]]
    target[-1] = outside[0]
    target[-2] = 2*outside[0]-outside[1]
    weight = np.ones(count+1)
    weight[[0, 1, -2, -1]] = 1e10
    bends = sparse.diags([1, -2, 1], [0, 1, 2], shape=(count-1, count+1), dtype=float)
    bore = spsolve((sparse.diags(weight)+16**4*(bends.T @ bends)).tocsc(), weight[:, None]*target)
    s = chain(bore)
    slope = (heights[1]-heights[0])/np.linalg.norm(outside[1]-outside[0])
    profile = climb(keep[-1, 2], heights[0], s[-1], slope)
    xz = np.vstack((keep[:, [1, 3]], bore[1:-1], outside))
    y = np.r_[keep[:, 2], profile(s[1:-1]), heights]
    points = np.column_stack((chain(xz[::sign]), xz[::sign, 0], y[::sign], xz[::sign, 1])).round(5)
    mouth = points[::sign][-len(outside), 0]
    return points, mouth


def connect(direction, track, ways, call, path):
    index = direction['id']
    underground = [w for w in track['ways'] if w not in track['surface']]
    raw = ways[underground[0 if index else -1]]
    points, mouth = extend(direction, raw, path)
    end = points[-1, 0]
    axis = LineString(points[:, [1, 3]])
    mapped = LineString([p for w in track['ways'] for p in ways[w].coords])
    if max(mapped.distance(Point(p)) for p in axis.coords) >= 3:
        raise ValueError('Check daylight track displacement')
    shift = round(end-direction['points'][-1][0], 5) if index else 0
    for stop in direction['stops']:
        stop['s'] = round(stop['s']+shift, 3)
    berth = axis.project(Point(world([-13, (-12.1, -15.95)[index]])))
    direction['stops'].insert(0 if index else len(direction['stops']),
                              dict(call, s=round(berth, 3), side='right'))
    limits = direction['limits']
    if index:
        limits = [(0., 80), (mouth, 70)]+[(round(s+shift, 3), v) for s, v in limits[1:]]
    else:
        limits = [*limits, (mouth, 80)]
    sections = [[0., mouth], [mouth, end]]
    direction.update(points=points.tolist(), limits=limits, bore=sections[index], surface=sections[1-index])


def station(spec, tags, xy, ways, surface, edge, level):
    decks, landings = [], []
    for i, (north, south) in enumerate([(-12.1+edge, -5.47), (-22.55, -15.95-edge)]):
        corners = world([[-75, south], [50, south], [50, north], [-75, north]])
        outline = ways[spec['platforms'][i]]
        door = spec['doors'][i]
        if (outline.distance(Point(xy[door])) > .01 or tags[door].get('level') != '2'
                or any(outline.distance(Point(p)) > 1.5 for p in corners)):
            raise ValueError('Check Kalasatama deck')
        decks.append([[round(x, 5), level, round(z, 5)] for x, z in corners])
        u = ((xy[door]-ORIGIN) @ BASIS.T)[0]
        x, z = world([u, (north+south)/2])
        landings.append([round(x, 3), level, round(z, 3)])
    entries = []
    for node, footway in spec['access']:
        # The station core blocks u <= -21. Use the public end of the short path.
        point = max(ways[footway].coords, key=lambda p: (p-ORIGIN) @ BASIS[0])
        entry = surface(node, point, tags[node])
        if (tags[node]['level'] != '0' or ways[footway].distance(Point(xy[node])) > .01
                or ([entry['x'], entry['z']]-ORIGIN) @ BASIS[0] <= -20):
            raise ValueError('Check Kalasatama street door')
        entries.append(dict(entry, landing=landings[0], landings=landings))
    return dict(id=spec['id'], fi=spec['fi'], sv=spec['sv'], entrances=entries,
                platform=decks[0], platforms=decks)
