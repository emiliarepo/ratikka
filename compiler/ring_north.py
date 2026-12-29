"""Measured Helsinki terrain controls for the two branches north of Pasila."""
import gzip
import json

import numpy as np
from scipy.spatial import cKDTree
import shapely as sh
from shapely.ops import substring

from scripts.compact_tiles import heights, put_heights
from .anchors import clear_walls
from .geo import T, pack
from .rail_tunnels import FACE, keep_cover
from .ring_access import carve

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
    'Lentoasema': [(0, 33.4), (440, 32.2), (760, 31.1), (960, 29.8), (1120, 27.1),
                   (1400, 21.7), (2020, 10.1), (2380, 7.5), (2800, 7.1), (4700, 7.1)],
    'Aviapolis': [(0, 47.55), (240, 47.55), (420, 44.25), (700, 38.85), (900, 36.7),
                  (1250, 35), (1560, 33.85), (1850, 33.65), (2300, 33.95), (2700, 34.4),
                  (2870, 33.75), (3110, 30.55), (5450, -14.6), (5520, -15.25),
                  (5600, -14.75), (6700, 5.85), (6800, 6.35), (7100, 6.35)],
    'Kivistö': [(0, 39.75), (120, 39.55), (200, 40.1), (400, 43.8), (820, 51.95),
                (940, 54.25), (1040, 55), (1360, 56), (1460, 55.95), (1560, 55.3),
                (1800, 50.7), (1960, 48.4), (2050, 47.55), (2515, 47.55), (2600, 45.95)],
    'Vehkala': [(0, 35.9), (120, 36.2), (240, 37.1), (500, 40.1), (680, 40.15),
                (940, 39.95), (1100, 39.75), (1220, 39.55)],
    'Leinelä': [(0, 25.4), (120, 25.8), (240, 25.6), (600, 24.2), (940, 22.95),
                (1020, 23.1), (1100, 24), (1370, 29.25), (1650, 33.65),
                (1840, 34.3), (2120, 33.7), (2400, 33.2), (2600, 33.65),
                (2800, 33.4), (2940, 33)],
    'Vantaankoski': [(0, 38.55), (160, 38.65), (240, 38.25), (380, 36.5), (460, 36),
                     (660, 35.5), (840, 35.7), (940, 35.9), (1060, 36.3)],
    'Hiekkaharju': [(0, 19.2), (240, 19.6), (480, 20.1), (600, 21.1), (800, 22.55),
                    (1000, 24), (1200, 25.4), (1320, 25.8)],
    'Martinlaakso': [(0, 37.3), (120, 37.1), (240, 36.2), (320, 35.8), (400, 36.1),
                     (600, 38.2), (740, 38.6), (940, 38.55)],
    'Tikkurila': [(0, 18.2), (220, 18), (780, 18), (1400, 18.1), (1600, 18.2),
                  (1830, 19), (1900, 19.2), (2060, 19.3)],
    'Louhela': [(0, 34), (140, 34.3), (240, 34), (420, 32.9), (480, 33), (560, 33.65),
                (700, 36.1), (800, 37.3), (940, 37.35), (1100, 37.1)],
    'Puistola': [(0, 20.8), (180, 20.6), (420, 19.8), (600, 19.3), (920, 18.5),
                 (1280, 17.95), (1400, 18), (1580, 18.2), (1740, 18.1)],
    'Myyrmäki': [(0, 23), (125, 23), (200, 22.35), (320, 22.1), (400, 22.35),
                 (500, 23.55), (600, 25.45), (800, 29.35), (960, 32.35), (1040, 33.05),
                 (1120, 33.3), (1420, 33.95), (1550, 34.2)],
    'Tapanila': [(0, 17.4), (200, 17.15), (560, 16.8), (700, 16.9), (1000, 18.4),
                 (1400, 20.35), (1520, 20.85), (1660, 20.8)],
    'Malminkartano': [(0, 23.65), (100, 23.55), (660, 21.85), (740, 21.8), (860, 22.05),
                      (1000, 22.2), (1200, 22.7), (1330, 23), (1575, 23)],
    'Malmi': [(0, 14.95), (200, 16.25), (400, 17.7), (560, 18.7), (640, 18.9),
              (800, 18.6), (1000, 18.1), (1320, 17.4), (1450, 17.3)],
    'Kannelmäki': [(0, 27.9), (200, 27.9), (420, 27.6), (600, 26.75), (800, 25),
                   (900, 24.2), (1000, 24), (1240, 23.65), (1320, 23.6)],
    'Pukinmäki': [(0, 21.4), (120, 21), (200, 21), (400, 20), (600, 18.65), (800, 17.35),
                  (1000, 15.7), (1200, 14), (1350, 13.05), (1550, 12.9), (1800, 13.5),
                  (2000, 14.15), (2080, 14.45), (2200, 14.95), (2300, 15.7)],
    'Pohjois-Haaga': [(0, 21.8), (230, 21.8), (340, 21), (420, 19.9), (610, 16.3),
                       (680, 15.4), (720, 15.5), (800, 16.8), (1000, 19.9), (1220, 22.6),
                       (1330, 24.3), (1500, 27.3), (1600, 27.9), (1800, 27.9)],
    'Huopalahti': [(0, 24.7), (140, 23.8), (200, 23.3), (400, 21.6), (600, 20),
                   (800, 18.3), (920, 17.4), (1000, 17.1), (1060, 17.1),
                   (1160, 17.6), (1240, 18.2), (1400, 20), (1540, 21.5),
                   (1620, 21.9), (1780, 21.8), (2060, 21.8)]
}
REACH = 7  # The ballast bed fades out this far from the track
ILMALA_ROOF = 1555932130
PLATFORMS = {
    ('Ilmala', '4'): [479861045], ('Ilmala', '3'): [724036616],
    ('Käpylä', '3'): [26504264, 643438394], ('Käpylä', '4'): [479891318],
    ('Lentoasema', '1'): [461307443, 479879332, 479879334, 479879336, 479879338],
    ('Lentoasema', '2'): [388159322, 479879333, 479879335, 479879337, 479879339],
    ('Aviapolis', '1'): [462109862, 479877733, 479877735, 479877737, 479877744],
    ('Aviapolis', '2'): [388159323, 479877734, 479877736, 479877738, 479877740],
    ('Kivistö', '1'): [320317137, 479876516, 479876518, 479876520, 479876522, 479876524, 479876527],
    ('Kivistö', '2'): [462050776, 479876517, 479876519, 479876521, 479876523, 479876525, 479876526],
    ('Vehkala', '1'): [462393193, 462393194, 462393195, 479873189, 479873191],
    ('Vehkala', '2'): [311774580, 311774581, 311774583, 479873188, 479873190],
    ('Leinelä', '1'): [462399265, 479880933, 479880935, 715286947],
    ('Leinelä', '2'): [322325718, 479880932, 479880934, 715286949],
    ('Vantaankoski', '1'): [479872576, 462391383, 479872577, 479872572, 479872570],
    ('Vantaankoski', '2'): [89890674, 479872575, 479872574, 479872573, 479872571],
    ('Hiekkaharju', '3'): [462493915], ('Hiekkaharju', '4'): [30744222],
    ('Martinlaakso', '1'): [462307756, 479870593, 479870595],
    ('Martinlaakso', '2'): [479870594, 92483966, 479870596],
    ('Tikkurila', '5'): [479885611, 91325244, 479885613, 479885615, 479885617, 479885619, 479885621],
    ('Tikkurila', '6'): [479885609, 479885608, 479885607, 43118352, 479885606],
    # The southern stairs go down through the other two pieces of Louhela, w462176362 and w92504454.
    ('Louhela', '1'): [462175908], ('Louhela', '2'): [383310868],
    ('Puistola', '3'): [166810743], ('Puistola', '4'): [462170320],
    ('Myyrmäki', '1'): [92714796, 479869505, 479869506, 479869507, 479869508, 479869509],
    ('Myyrmäki', '2'): [92714792, 479869503, 479869504],
    ('Tapanila', '3'): [167646258, 479887517], ('Tapanila', '4'): [462148768, 479887518],
    ('Malminkartano', '1'): [30727334], ('Malminkartano', '2'): [30727336],
    ('Malmi', '3'): [479888077, 479888075, 462327253, 479888080, 479888082],
    ('Malmi', '4'): [479888078, 383484943, 479888076, 479888081, 479888079],
    ('Kannelmäki', '1'): [22889182, 479868251, 479868252, 479868253],
    ('Kannelmäki', '2'): [22889185, 479868247, 479868248, 479868249, 479868250],
    ('Pukinmäki', '3'): [25701834, 479888651, 465425218],
    ('Pukinmäki', '4'): [465425217, 479888652, 25701833],
    ('Pohjois-Haaga', '1'): [479867388, 88221987, 479867389],
    ('Pohjois-Haaga', '2'): [479867390, 88221984, 479867391],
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
        profile = PROFILES[stop['name']]
        if start['name'] == 'Aviapolis':
            profile = [(0, 6.35), (160, 6.35), (1250, 7.1), (1640, 7.1)]
        if start['name'] == 'Kivistö':
            # GTFS projects the two stops 65 m apart along the same island.
            # Anchor the western approach at the physical end of the roof.
            correction = 62 if route['line'] == 'I' else 0
            profile = [(0, 47.55)] + [(s-correction, h) for s, h in profile[1:]]
        controls = np.vstack((controls[controls[:, 0] < offset-30],
                              np.array(profile)+[offset, 0]))
    y[north] = np.interp(d[north], np.r_[0, controls[:, 0]], np.r_[23.4, controls[:, 1]])+.36
    # Match the surveyed yard exactly where its physical rails end.
    join = np.argmin(np.abs(z+3480))
    correction = 24.12-y[join]
    if not north[join]:
        correction = 24.12-np.interp(d[join], [0, 200], [23.76, 24.36])
    y[north] += correction*np.clip(1-(d[north]-d[join])/115, 0, 1)
    route['points'] = points.round(3).tolist()
    airport = calls[-1]['name'] == 'Lentoasema'
    if airport:
        north &= d < abs(calls[-1]['s']-pasila['s'])-.25
    rails = points[north]
    if airport:
        # Both clipped meshes need the same final vertex at the join.
        joint = [[round(np.interp(calls[-1]['s'], s, col), 2) for col in points.T]]
        rails = np.vstack((joint, rails) if inbound else (rails, joint))
    crossing = axis.intersection(sh.LineString([(-2000,-3480),(800,-3480)]))
    if not isinstance(crossing, sh.Point):
        raise ValueError('Ambiguous rail boundary')
    seam = [[crossing.x, 24.12, -3480]]
    rails = np.vstack((rails, seam) if inbound else (seam, rails))
    railway['lines'].append(dict(points=rails.round(3).tolist()))

    built = [sh.Polygon(np.array(span['points'])[:, ::2]).buffer(.5) for span in railway['spans'] if span.get('id')]
    for a, b in route['bridges']:
        # Separate concrete deck for each track. Empty axes suppress the
        # yard parapets between parallel railway spans.
        section = substring(axis, a, b).simplify(.05)
        middle = section.interpolate(.5, normalized=True)
        # The yard brings its own bridges.
        if middle.y > -3480 or any(deck.contains(middle) for deck in built):
            continue
        rim = np.array(section.buffer(2.16, cap_style='flat').exterior.coords)
        h = np.interp(sh.line_locate_point(axis, sh.points(rim)), s, y)-.4
        railway['spans'].append(dict(points=np.column_stack((rim[:, 0], h, rim[:, 1])).round(3).tolist(),
                                     axes=[], road=0, thickness=1.05, viaduct=True))
    for stop in outer:
        if inbound and stop['name'] == 'Lentoasema':
            continue
        fit_platform(stop, platforms, railway, axis, s, y)
    return rails


def fit_platform(end, platforms, railway, axis, s, y):
    refs = PLATFORMS[end['name'], end['platform']]
    island = sh.union_all([platforms[ref] for ref in refs])
    if end['name'] == 'Myyrmäki':
        # The tagged boarding strips end before the canopy columns.
        # Complete their rear apron up to the two pavilion façades.
        roof = platforms[333912004 if end['platform'] == '1' else 333912002]
        island = island.union(roof.difference(axis.buffer(1.8)))
    reach = 6 if end['name'] == 'Pukinmäki' else 4.2
    if island.distance(axis.interpolate(end['s'])) > reach:
        raise ValueError(f'Platform {refs} misses its berth')
    # Doors open along the whole platform. Keep to its mapped extent and preserve the opposite edge.
    ends = [axis.project(sh.Point(p)) for p in island.exterior.coords]
    berth = substring(axis, min(*ends, end['s']-40), max(*ends, end['s']+40)).simplify(.015)
    side = end['side']
    edge, back = (berth.offset_curve(side*w) for w in (1.8, reach))
    strip = sh.Polygon([*edge.coords, *reversed(back.coords)])
    fitted = island.union(strip).difference(berth.buffer(1.799, cap_style='flat'))
    # The cut can leave slivers on the far side of the track.
    fitted, *rest = sorted(sh.get_parts(sh.set_precision(fitted, .001)), key=lambda g: -g.area)
    if sum(g.area for g in rest) > 5:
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


def rock_station(tracks, railway):
    ends = []
    for line, way in [('P', 124549115), ('I', 124549114)]:
        track = tracks[line]
        segments = track['segments']
        i, = [i for i, seg in enumerate(segments) if seg['way'] == way and seg['tunnel'] == 'yes']
        pair = np.array([track['points'][seg['start']] for seg in segments[i:i+2]])
        ends.append(pair[np.argsort(-pair[:, 1])])
    a, b = np.mean(ends, axis=0)
    if not 230 < np.linalg.norm(b-a) < 234:
        raise ValueError('Check Malminkartano portals')
    railway['rockStation'] = [[round(x, 3), 23.36, round(z, 3)] for x, z in (a, b)]


def kivisto(tracks, paths):
    """Pair the two mapped bores at equal fractions, in the P direction."""
    covers = []
    for west, east in [(136413799, 136413801), (166666966, 166666967)]:
        rails = []
        for line, way, key in [('P', west, 'P-0'), ('I', east, 'I-1')]:
            track = tracks[line]
            segments = track['segments']
            ((a, b),) = [(a, b) for a, b in zip(segments, segments[1:])
                    if a['way'] == way and a['tunnel'] == 'yes']
            bore = sh.LineString(track['points'][a['start']:b['start']+1])
            t = np.linspace(0, 1, 25 if west == 136413799 else 81)
            sample = sh.line_interpolate_point(bore, t if line == 'P' else 1-t, normalized=True)
            points = np.array(paths['routes'][key]['points'])
            axis = sh.LineString(points[:, ::2])
            d = sh.line_locate_point(axis, sample, normalized=True)
            height = np.interp(d, np.linspace(0, 1, len(points)), points[:, 1])
            x, z = sh.get_coordinates(sample).T
            rails.append(np.column_stack((x, height, z)))
        covers.append(np.mean(rails, axis=0).round(3).tolist())
    paths['rata']['kivisto'] = covers


def lower_tracks(paths, branches):
    """Ground that belongs to tram tracks passing below the railway.

    The bed is raised to the rails, so an underpass without a mapped railway
    bridge would fill with earth."""
    samples = np.vstack(branches)
    tree = cKDTree(samples[:, ::2])
    out = []
    for route in paths['routes'].values():
        xyz = np.array([p[:3] for p in route['points']])
        distance, idx = tree.query(xyz[:, ::2], distance_upper_bound=12)
        under = np.isfinite(distance)
        under[under] = samples[idx[under], 1]-xyz[under, 1] > 3
        edges = np.flatnonzero(np.diff(np.r_[False, under, False]))
        out += [sh.LineString(xyz[a:b, ::2]).buffer(7.5) for a, b in edges.reshape(-1, 2) if b-a > 1]
    for deck in paths.get('crossings', ()):
        if deck.get('lining') and any(sh.dwithin(g, sh.Point(deck['axis'][:2]), 80) for g in out):
            left, right = (np.array(side)[:, ::2] for side in deck['lining'])
            out.append(sh.Polygon(np.vstack((left, right[::-1]))).buffer(4))
    return out


def grade(output, branches, access, spans, preserved=(), tunnels=(), bores=()):
    """Fit the ballast bed in the output copy, including shared tile boundaries.

    The track shapes the ground only where the map puts it on the ground. `bores` are the
    axes of the tracks under earth, and the ground over them keeps its own level.
    The cut still runs through each mouth."""
    samples = np.vstack(branches)
    tree = cKDTree(samples[:, ::2])
    viaducts = [sh.Polygon(np.array(span['points'])[:, ::2]).buffer(5) for span in spans if span.get('viaduct')]
    # extend reuses existing spans instead of adding a viaduct. Keep the street below
    # those spans too, but still cut away high ground at their approaches.
    existing = [sh.Polygon(np.array(span['points'])[:, ::2]).buffer(5) for span in spans if span.get('id')]
    cells = set()
    for dx in (-8, 8):
        for dz in (-8, 8):
            cells.update(map(tuple, np.floor((samples[:, ::2]+[dx, dz])/T).astype(int)))
    viaducts.extend(preserved)
    viaducts.extend(substring(line, FACE, line.length-FACE).buffer(REACH, cap_style='flat')
                    for line in bores if line.length > 2*FACE)
    for link in access:
        for x, _, z in link['points']:
            cells.update((int((x+dx)//T), int((z+dz)//T)) for dx in (-6, 6) for dz in (-6, 6))
    for i, k in sorted(cells):
        path = output/'tiles'/f'{i}_{k}.rc'
        with gzip.open(path) as f:
            tile = json.load(f)
        h = heights(tile)/100
        z, x = np.mgrid[k*T:k*T+T+1, i*T:i*T+T+1]
        distance, idx = tree.query(np.stack((x,z), axis=-1), distance_upper_bound=8)
        target = samples[idx.clip(max=len(samples)-1), 1]-.385
        weight = np.clip((REACH-distance)/4, 0, 1)*np.clip((-3480-z)/8, 0, 1)
        tile_box = sh.box(x.min(), z.min(), x.max(), z.max())
        for deck in existing:
            if deck.intersects(tile_box):
                weight[sh.contains_xy(deck, x, z) & (h < target)] = 0
        for deck in viaducts:
            if deck.intersects(tile_box):
                weight[sh.contains_xy(deck, x, z)] = 0
        keep_cover(tunnels, x, z, h, weight)
        h += weight*(target-h)
        carve(access, x, z, h)
        put_heights(tile, np.rint(h*100).astype('<i2'))
        clear_walls(i, k, h, tile.get('plants'))
        pack(path, tile)
