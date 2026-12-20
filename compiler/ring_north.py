"""Measured Helsinki terrain controls for the two branches north of Pasila."""
import base64
import gzip
import json

import numpy as np
from scipy.spatial import cKDTree
import shapely as sh
from shapely.ops import substring

from .geo import T, pack

# Metres from Pasila along each direction's track, N2000 ground below rail.
# 20 m samples in extent/helsinki/raw/terrain.tif. Omit overlying street decks.
PROFILES = {
    'Ilmala': [(200, 24), (300, 24.9), (360, 25.3), (420, 25.4), (480, 25.3),
               (600, 24), (700, 23.1), (760, 23), (880, 23), (1000, 24.1),
               (1080, 24.7), (1140, 24.7)],
    'Käpylä': [(200, 24), (300, 24.2), (400, 23.9), (600, 22.2), (700, 21.5),
               (800, 21), (1000, 20.6), (1300, 20.3), (1400, 20.6), (1600, 22.2),
               (1800, 23.6), (2000, 24.7), (2200, 25.4), (2380, 26), (2500, 26.2),
               (2600, 26.3)],
    'Oulunkylä': [(0, 26.2), (200, 26.5), (320, 26.5), (400, 26.2), (600, 25),
                  (800, 23.8), (1000, 22.6), (1160, 21.7), (1300, 21.5),
                  (1380, 21.4), (1500, 21.1)],
    'Huopalahti': [(0, 24.7), (140, 23.8), (200, 23.3), (400, 21.6), (600, 20),
                   (800, 18.3), (920, 17.4), (1000, 17.1), (1060, 17.1),
                   (1160, 17.6), (1240, 18.2), (1400, 20), (1540, 21.5),
                   (1620, 21.9), (1780, 21.8), (2060, 21.8)]
}
ILMALA_ROOF = 1555932130
PLATFORMS = {
    ('Ilmala', '4'): [479861045], ('Ilmala', '3'): [724036616],
    ('Käpylä', '3'): [26504264], ('Käpylä', '4'): [479891318],
    ('Huopalahti', '4'): [852607670], ('Huopalahti', '3'): [852607669],
    ('Oulunkylä', '4'): [34858637, 34858638, 462401134, 479889311],
    ('Oulunkylä', '3'): [34858640, 462401132, 462401133, 479889310, 479889312],
}
WAYS = {ref for refs in PLATFORMS.values() for ref in refs} | {ILMALA_ROOF}


def extend(route, platforms, railway):
    inbound = route['stops'][0]['name'] != 'Helsinki'
    calls = route['stops'][::-1] if inbound else route['stops']
    pasila, *outer = calls[1:]
    points = np.array(route['points'])
    x, y, z = points.T
    axis = sh.LineString(points[:, ::2])
    s = np.linspace(0, route['length'], len(points))
    d = (s-pasila['s'])*(-1 if inbound else 1)
    north = z < -3480
    if not north.any() or not np.all(d[north] > 0):
        raise ValueError('Missing Pasila boundary')
    controls = np.array(PROFILES[outer[0]['name']])
    for start, stop in zip(outer, outer[1:]):
        offset = abs(start['s']-pasila['s'])
        controls = np.vstack((controls[controls[:, 0] < offset-30],
                              np.array(PROFILES[stop['name']])+[offset, 0]))
    y[north] = np.interp(d[north], np.r_[0, controls[:, 0]], np.r_[23.4, controls[:, 1]])+.36
    # Match the surveyed yard exactly where its physical rails end.
    join = np.argmin(np.abs(z+3480))
    correction = 24.12-y[join]
    if not north[join]:
        correction = 24.12-np.interp(d[join], [0, 200], [23.76, 24.36])
    y[north] += correction*np.clip(1-(d[north]-d[join])/115, 0, 1)
    route['points'] = points.round(3).tolist()
    rails = points[north]
    crossing = axis.intersection(sh.LineString([(-2000,-3480),(800,-3480)]))
    if not isinstance(crossing, sh.Point):
        raise ValueError('Ambiguous rail boundary')
    seam = [[crossing.x, 24.12, -3480]]
    rails = np.vstack((rails, seam) if inbound else (seam, rails))
    railway['lines'].append(dict(points=rails.round(3).tolist()))

    for stop in outer:
        fit_platform(stop, platforms, railway, axis, s, y)
    return rails


def fit_platform(end, platforms, railway, axis, s, y):
    refs = PLATFORMS[end['name'], end['platform']]
    island = sh.union_all([platforms[ref] for ref in refs])
    if island.distance(axis.interpolate(end['s'])) > 4:
        raise ValueError(f'Platform {refs} misses its berth')
    # Limit the fit to the mapped extent. Preserve the opposite edge.
    berth = substring(axis, end['s']-40, end['s']+40).simplify(.015)
    side = end['side']
    edge, back = (berth.offset_curve(side*w) for w in (1.8, 4.2))
    strip = sh.Polygon([*edge.coords, *reversed(back.coords)])
    fitted = island.union(strip).difference(berth.buffer(1.799, cap_style='flat'))
    if not isinstance(fitted, sh.Polygon):
        raise ValueError(f'Platform {refs} split at its fitted edge')
    # Long straight edges still cross vertical curves. Carry deck elevations
    # at short intervals so the triangulated island follows the railheads.
    xz = np.array(fitted.exterior.segmentize(5).coords)
    h = np.interp(sh.line_locate_point(axis, sh.points(xz)), s, y)+.55
    # Ear clipping can connect the ends across a vertical curve. Use short
    # constrained triangles for both the mesh and the walking surface.
    rim = {tuple(p): i for i, p in enumerate(xz[:-1])}
    faces = [[rim[p] for p in sh.orient_polygons(t).exterior.coords[:-1]]
             for t in sh.constrained_delaunay_triangles(sh.Polygon(xz)).geoms]
    railway['islands'].append(dict(ids=[f'w{ref}' for ref in refs], faces=faces, points=np.column_stack(
        (xz[:, 0], h, xz[:, 1])).round(3).tolist()))


def ilmala(platforms, railway):
    """Join the two OSM boarding faces and fit the hipped canopy to its outline."""
    ids = {f'w{PLATFORMS["Ilmala", side][0]}' for side in ('3', '4')}
    islands = railway['islands']
    parts = [i for i in islands if ids.intersection(i['ids'])]
    deck = sh.union_all([sh.Polygon(np.array(i['points'])[:, ::2]) for i in parts])
    if len(parts) != 2 or not isinstance(deck, sh.Polygon):
        raise ValueError('Ilmala must have a single continuous island')
    rim = np.vstack([i['points'] for i in parts])
    # The two holes are the stair openings. Preserve them in both the
    # rendered triangles and the walking surface by retaining the halves.
    for part in parts:
        edge = np.array(part['points'])[:, ::2]
        mid = sh.points((edge[1:]+edge[:-1])*.5)
        part['seams'] = np.flatnonzero(sh.distance(mid, deck.boundary) > .001).tolist()
    roof = np.array(platforms[ILMALA_ROOF].exterior.coords)[:4]
    a, b = roof[:2].mean(axis=0), roof[2:].mean(axis=0)
    width = np.linalg.norm(roof[0]-roof[1])
    if not deck.contains(substring(sh.LineString([a, b]), 2, -2).buffer(.65)) or not 5 < width < 7:
        raise ValueError('Ilmala roof misses its island')
    level = float(np.median(rim[:, 1]))
    parts[0]['canopy'] = dict(id=f'w{ILMALA_ROOF}', name='Ilmala', width=round(width, 3),
                              axis=[[round(x, 3), level, round(z, 3)] for x, z in (a, b)])


def grade(output, branches):
    """Fit the ballast bed in the output copy, including shared tile boundaries."""
    samples = np.vstack(branches)
    tree = cKDTree(samples[:, ::2])
    cells = set()
    for dx in (-8, 8):
        for dz in (-8, 8):
            cells.update(map(tuple, np.floor((samples[:, ::2]+[dx, dz])/T).astype(int)))
    for i, k in sorted(cells):
        path = output/'tiles'/f'{i}_{k}.rc'
        with gzip.open(path) as f:
            tile = json.load(f)
        h = np.frombuffer(base64.b64decode(tile['h']), '<i2').reshape(T+1, T+1)/100
        z, x = np.mgrid[k*T:k*T+T+1, i*T:i*T+T+1]
        distance, idx = tree.query(np.stack((x,z), axis=-1), distance_upper_bound=8)
        target = samples[idx.clip(max=len(samples)-1), 1]-.385
        weight = np.clip((7-distance)/4, 0, 1)*np.clip((-3480-z)/8, 0, 1)
        h += weight*(target-h)
        tile['h'] = base64.b64encode(np.rint(h*100).astype('<i2')).decode()
        pack(path, tile)
