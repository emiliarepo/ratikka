"""Aggregate clearance checks for the optional daylight pack. No trip IDs or local paths."""
from base64 import b64decode
from collections import Counter
from functools import lru_cache
import gzip
import json

import numpy as np
import shapely as sh

from .metro import DAYLIGHT_OUTPUT, ROOT, TRAIN, validate
from .metro_daylight import chain


@lru_cache(maxsize=32)
def tile(i, k):
    with gzip.open(ROOT/f'web/city/tiles/{i}_{k}.rc') as file:
        data = json.load(file)
    return np.frombuffer(b64decode(data['h']), '<i2').reshape(193, 193)*.01


def terrain(x, z):
    i, u = divmod(x, 192)
    k, v = divmod(z, 192)
    a, b = int(u), int(v)
    nw, ne, sw, se = tile(int(i), int(k))[b:b+2, a:a+2].ravel()
    u, v = u-a, v-b
    if u+v <= 1:
        return nw+u*(ne-nw)+v*(sw-nw)
    return se+(1-u)*(sw-se)+(1-v)*(ne-se)


def survey(data):
    validate(data)
    with gzip.open(ROOT/'web/city/paths.rc') as file:
        spans = {s['way']: s for s in json.load(file)['metrosilta']}
    span = spans['w1069674561']
    east = np.array(spans['w731943690']['rows'])
    rows = np.array(span['rows'])
    normal = rows[:, [3, 2]]*[-1, 1]
    result = {}
    cars = []
    for i, d in enumerate(data['directions']):
        mouth = d['bore'][1-i]
        s, x, y, z = np.array(d['points'])[::1-2*i].T
        s = (s-mouth)*(1-2*i)

        def pose(at):
            return np.column_stack([np.interp(at, s, q) for q in (x, y, z)])

        # Sample the width of the body across the compiled terrain triangles.
        a = np.arange(-600, s[-1], .5)
        p = pose(a)
        tangent = (pose(a+1)-pose(a-1))[:, [0, 2]]
        right = tangent[:, ::-1]*[-1, 1]/np.linalg.norm(tangent, axis=1)[:, None]
        offsets = np.linspace(-TRAIN['width']/2, TRAIN['width']/2, 9)
        grid = p[:, None, [0, 2]]+offsets[None, :, None]*right[:, None, :]
        clearance = p[:, 1, None]-np.array([[terrain(*q) for q in row] for row in grid])
        obstruction = a[np.any((clearance <= 0) & (clearance >= -TRAIN['height']), axis=1)]
        # Reproduce the client bogie chord, sweeping a conservative 22.11 m rectangle.
        centres = a[(a >= -30) & (a < s[-1]-11.1)]
        front, back = [pose(centres+delta)[:, [0, 2]] for delta in (7.85, -7.85)]
        forward = (front-back)/np.linalg.norm(front-back, axis=1)[:, None]
        side = forward[:, ::-1]*[-1, 1]
        cars.append(sh.polygons(np.stack([(front+back)/2 + u*forward + v*side
                            for u, v in [(-11.055, -1.6), (11.055, -1.6),
                                         (11.055, 1.6), (-11.055, 1.6)]], axis=1)))
        deck = sh.Polygon(np.array(data['stations'][-1]['platforms'][i])[:, [0, 2]])
        source = rows[:, :2]+normal*rows[:, 4, None]*(1-2*i)
        distance = chain(source)
        height = rows[:, 6-i]
        grade = np.abs(np.diff(y)/np.diff(s))
        cut = distance[span['landing']]
        continuation = east[:, :2]+east[:, [3, 2]]*[-1, 1]*east[:, 4, None]*(1-2*i)
        whole = np.vstack((source, continuation))
        knots = chain(whole)
        heights = np.r_[height, east[:, 6-i]]
        outside = p[a >= 0]
        intervals = Counter(abs(t['departures'][1]-t['departures'][0]) if i
                            else t['departures'][-1]-t['departures'][-2] for t in d['trips'])
        result['EW'[i]] = dict(
            seconds=dict(intervals), cutLength=cut, cutMeanGrade=(height[span['landing']]-height[0])/cut,
            cutPeakGrade=np.max(np.diff(height[:span['landing']+1])/np.diff(distance[:span['landing']+1])),
            borePeakGrade=grade[s[1:] <= 0].max(), outsidePeakGrade=grade[s[:-1] >= 0].max(),
            planError=sh.distance(sh.points(outside[:, [0, 2]]), sh.LineString(whole)).max(),
            railHeightError=np.abs(outside[:, 1]-np.interp(a[a >= 0], knots, heights)).max(),
            boreRoofMargin=-clearance[a <= -6].max()-TRAIN['height'],
            surfaceRailMargin=clearance[a >= 0].min(),
            portalTerrain=[obstruction.min(), obstruction.max()] if obstruction.size else [],
            bodyDeckGap=sh.distance(cars[-1], deck).min())
    _, gaps = sh.STRtree(cars[0]).query_nearest(cars[1], return_distance=True, all_matches=False)
    result['bodyGap'] = gaps.min()
    return result


if __name__ == '__main__':
    with gzip.open(DAYLIGHT_OUTPUT) as file:
        print(json.dumps(survey(json.load(file)), indent=2))
