"""Small offline terrain and street mesh around the local M1 running lines."""
from hashlib import file_digest

import numpy as np
import osmium as osm
from pyproj import Transformer
import rasterio
from scipy.spatial import cKDTree
from shapely import LineString, Point, Polygon, box, intersects_xy

from compiler.metro import require
from compiler.sources.metro_ground import HASHES

SHEET = 'nls/2m/L4133F.tif'
STEP = 5
WEST, NORTH, EAST, SOUTH = 7040, -5250, 11350, -3650


def terrain(sources, data):
    path = sources/SHEET
    with path.open('rb') as f:
        require(file_digest(f, 'sha256').hexdigest() == HASHES[SHEET], SHEET)
    x, z = np.meshgrid(np.arange(WEST, EAST+1, STEP), np.arange(NORTH, SOUTH+1, STEP))
    project = Transformer.from_crs(3879, 3067, always_xy=True)
    with rasterio.open(path) as sheet:
        e, n = project.transform(x+25497000, 6673000-z)
        col, row = (~sheet.transform) @ (e, n)
        require(col.min() >= 0 and row.min() >= 0 and col.max() < sheet.width and row.max() < sheet.height,
                'eastern terrain bounds')
        y = sheet.read(1)[row.astype(int), col.astype(int)].astype(float)
        require(np.isfinite(y).all() and y.min() > -5, 'eastern terrain hole')

    # The DTM covers the track bed on open runs, but samples the road above
    # a cut-and-cover tunnel. Keep it out of the loading gauge at each mouth.
    for direction in data['directions']:
        points = np.array(direction['points'])
        distance, idx = cKDTree(points[:, [1, 3]]).query(np.stack((x, z), axis=-1))
        rail = points[idx, 2]
        close = distance < 11
        covered = (x < 8740) & (y > rail+6.5)
        y[close & ~covered] = np.minimum(y, rail-.56)[close & ~covered]
    for station in data['stations'][1:]:
        a, b, c, d = np.array(station['platform'])[:, [0, 2]]
        start, end = (a+d)/2, (b+c)/2
        axis = (end-start)/np.linalg.norm(end-start)
        for side, anchor in [(-1, start), (1, end)]:
            if station['fi'] == 'Puotila':
                opening = LineString([anchor-axis*side*12, anchor+axis*side*42]).buffer(13)
                inside = intersects_xy(opening, x, z)
                y[inside] = -2.6
    # A triangle between a tunnel roof and an excavated mouth would span
    # the whole bore even if none of its vertices touched the train.
    holes = np.zeros((len(z)-1, len(z[0])-1), dtype=bool)
    corners = np.lib.stride_tricks.sliding_window_view(y, (2, 2))
    low, high = corners.min(axis=(2, 3)), corners.max(axis=(2, 3))
    for direction in data['directions']:
        points = np.array(direction['points'])
        distance, idx = cKDTree(points[:, [1, 3]]).query(np.stack((x[:-1, :-1], z[:-1, :-1]), axis=-1)+STEP/2)
        rail = points[idx, 2]
        holes |= (distance < 9) & (low < rail+5) & (high > rail-.2)
    return dict(x=WEST, z=NORTH, step=STEP, heights=y.round(2).tolist(),
                holes=np.flatnonzero(holes).tolist())


def neighbourhood(sources, data):
    ground = terrain(sources, data)
    heights = np.array(ground['heights'])

    def level(x, z):
        return heights[round((z-NORTH)/STEP), round((x-WEST)/STEP)]

    boundary = box(WEST, NORTH, EAST, SOUTH)
    project = Transformer.from_crs(4326, 3879, always_xy=True)
    stations = [Polygon(np.array(s['platform'])[:, [0, 2]]).buffer(34) for s in data['stations']]
    corridor = LineString(np.array(data['directions'][0]['points'])[:, [1, 3]])
    features = []
    ways = osm.FileProcessor(sources/'osm/Helsinki.osm.pbf').with_locations()
    ways = ways.with_filter(osm.filter.EntityFilter(osm.osm.WAY)).with_filter(osm.filter.KeyFilter('building', 'highway'))
    for way in ways:
        if not way.nodes or not way.nodes[0].location.valid():
            continue
        first = way.nodes[0]
        if not (25 < first.lon < 25.2 and 60.18 < first.lat < 60.24):
            continue
        e, n = project.transform(first.lon, first.lat)
        point = Point(e-25497000, 6673000-n)
        if not boundary.contains(point) or corridor.distance(point) > 225:
            continue
        building = 'building' in way.tags
        if not building and way.tags.get('highway') not in (
                'residential', 'tertiary', 'primary', 'secondary', 'trunk', 'service', 'cycleway', 'footway'):
            continue
        if way.tags.get('tunnel') == 'yes' or way.tags.get('indoor') == 'yes':
            continue
        points = []
        for node in way.nodes:
            if not node.location.valid():
                break
            east, north = project.transform(node.lon, node.lat)
            points.append((east-25497000, 6673000-north))
        if len(points) < 2 or not boundary.contains(LineString(points)):
            continue
        if building:
            if len(points) < 4 or points[0] != points[-1]:
                continue
            poly = Polygon(points)
            if poly.area < 30 or not poly.is_valid or any(poly.intersects(s) for s in stations):
                continue
            levels = way.tags.get('building:levels', '2')
            height = 3.2*int(levels) if levels.isdigit() else 6.4
            coords = list(poly.simplify(.4).exterior.coords)
            base = min(level(x, z) for x, z in coords)
            features.append(dict(id=way.id, height=height, points=[[round(x, 2), base, round(z, 2)] for x, z in coords]))
        else:
            width = 2 if way.tags['highway'] in ('footway', 'cycleway') else 6
            line = LineString(points).segmentize(4)
            road = [[round(x, 2), level(x, z)+.12, round(z, 2)] for x, z in line.coords]
            if any(line.intersects(s) for s in stations) and line.distance(corridor) < 11:
                continue
            if way.tags.get('bridge') == 'yes':
                for p in road:
                    p[1] = max(p[1], road[0][1], road[-1][1])
            features.append(dict(id=way.id, width=width, points=road))
    return dict(ground=ground, features=features)
