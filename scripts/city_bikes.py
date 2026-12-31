"""Fit the two CC BY 4.0 station snapshots against a read-only city."""
import argparse
from base64 import b64decode
from collections import Counter
import gzip
import json
import re
from pathlib import Path

import numpy as np
from pyproj import Transformer
import shapely as sh
from scipy.ndimage import map_coordinates, distance_transform_edt, gaussian_filter

from scripts.compact_tiles import unpack_heights

SIZE = 192
PITCH = .75
# Dry walking surfaces. Cycleways, crossings, road setts and platforms are separate materials.
PAVING = {6, 9, 10, 11, 17, 19, 23}
RACKS = Path('src/travel/bike-stations.ts')
# Fences that a tile only repeats for its neighbour, and gates that stand open. See town/streets/fences/record.ts.
OPEN = {0, 11}


def footprint(x, z, angle, docks):
    half = docks*PITCH/2+.18
    c, s = np.cos(angle), np.sin(angle)
    return sh.Polygon([(x+a*c-b*s, z+a*s+b*c) for a, b in [(-half, -1.15), (half, -1.15), (half, 1.15), (-half, 1.15)]])


def fences(tile, i, k):
    """Fences and garden walls: kind, height and tone, then a line in centimetres."""
    for kind, _, _, steps, *_ in tile.get('enclosures', []):
        points = np.cumsum(np.reshape(steps, (-1, 2)), axis=0)*.01+[i*SIZE, k*SIZE]
        if kind not in OPEN and len(points) >= 2:
            yield sh.LineString(points)


def stations(folder, origin):
    project = Transformer.from_crs(4326, 3879, always_xy=True)
    for source in ('hsl', 'vantaa'):
        for feature in json.loads((folder / f'{source}.geojson').read_bytes())['features']:
            p = feature['properties']
            e, n = feature['geometry']['coordinates']
            if source == 'vantaa':
                e, n = project.transform(e, n)
            yield dict(id=source+'-'+p['ID'], name=p['Nimi'], sv=p['Namn'], en=p['Name'],
                       capacity=p['Kapasiteet']), e-origin[0], origin[1]-n


def survey(city, x, z, radius):
    # A patch spans tile seams. Leave absent cells impassable.
    reach = radius+11
    offset = np.arange(-reach, reach, 1/3)+1/6
    xx, zz = np.meshgrid(x+offset, z+offset)
    paving = np.zeros(xx.shape, bool)
    heights = np.zeros(xx.shape)
    keep = []
    axes = []
    for i in range(int((x-reach)//SIZE), int((x+reach)//SIZE)+1):
        for k in range(int((z-reach)//SIZE), int((z+reach)//SIZE)+1):
            file = city/'tiles'/f'{i}_{k}.rc'
            if not file.exists():
                continue
            t = json.loads(gzip.decompress(file.read_bytes()))
            a, b = xx-i*SIZE, zz-k*SIZE
            mask = (a >= 0) & (b >= 0) & (a < SIZE) & (b < SIZE)
            a, b = a[mask], b[mask]
            f = t['factor']
            ground = np.frombuffer(b64decode(t['ground']), 'u1').reshape([SIZE*f+2]*2)
            cells = ground[(b*f).astype(int)+1, (a*f).astype(int)+1]
            paving[mask] = np.isin(cells, list(PAVING))
            heights[mask] = map_coordinates(unpack_heights(t['hPlanes']), [b, a], order=1)*.01
            for _, rings, *_ in t.get('walls', []):
                keep.append(sh.Polygon(rings[0]).buffer(2))
            # Away from traffic circuits only the painted street sections remain.
            for street in t.get('streets', []):
                sections = np.cumsum(np.reshape(street[6], (-1, 4)), axis=0)*.01
                line = sh.LineString(sections[:, :2]+[i*SIZE, k*SIZE])
                if line.distance(sh.Point(x, z)) < reach+9:
                    axes.append(line)
                    keep.append(line.buffer(sections[:, 2:].max()+.25))
            for key, width in [('roads', 2.4), ('paths', 1.05), ('rails', 2.2)]:
                for _, points, *_ in t.get(key, []):
                    if len(points) < 2:
                        continue
                    line = sh.LineString([(p[0], p[2]) for p in points])
                    if line.distance(sh.Point(x, z)) > reach+2:
                        continue
                    keep.append(line.buffer(width))
                    if key != 'rails':
                        axes.append(line)
            for kind, px, _, pz, _, size, *_ in t.get('props', []):
                keep.append(sh.Point(px, pz).buffer(size/2+1 if kind == 'zebra' else .8))
            for px, _, pz, *_ in t.get('plants', []):
                keep.append(sh.Point(px, pz).buffer(.8))
            for _, _, steps, *_ in t.get('barriers', []):
                points = np.cumsum(np.reshape(steps, (-1, 2)), axis=0)*.01+[i*SIZE, k*SIZE]
                if len(points) >= 2:
                    keep.append(sh.LineString(points).buffer(.6))
            keep.extend(line.buffer(.6) for line in fences(t, i, k))
    return xx, zz, paving, heights, axes, keep


def station_access(city):
    paths = json.loads(gzip.decompress((city/'paths.rc').read_bytes()))
    keep = []
    # Helsinki Central's east steps project beyond its packed wall. See asema/wings.ts.
    angle = .052
    def station_point(u, v):
        return -200+u*np.cos(angle)+v*np.sin(angle), -100-u*np.sin(angle)+v*np.cos(angle)
    keep.append(sh.LineString([station_point(8.56+2.91, v) for v in (-28.5, -11.5)]).buffer(2))
    # The client adds the station pavilion and lift after the city is packed.
    # Local plan and axes from town/landmarks/redi/index.ts.
    theta = np.arctan2(.222, .975)
    for footprint in (sh.box(-36, -24, -21, -2), sh.box(-41, -17, -36, -9)):
        rotated = sh.affinity.rotate(footprint, theta, origin=(0, 0), use_radians=True)
        keep.append(sh.affinity.translate(rotated, 1742, -1942).buffer(2))
    # Street hall above the last escalator, from stations/rail/airport-access.ts.
    axis = sh.LineString([(1241.553, -16000.763), (1247.613, -15994.109)])
    keep.append(axis.buffer(7, cap_style='flat').buffer(2))
    for crossing in paths['crossings']:
        keep.append(sh.Polygon(crossing['outline']).buffer(.25))
    for platform in paths['platforms']:
        line = sh.LineString([(p[0], p[2]) for p in platform['points']])
        keep.append(line.buffer(1.35+platform['width']+.25))
    for bridge in paths['bridges']:
        line = sh.LineString([(p[0], p[2]) for p in bridge['points']])
        keep.append(line.buffer(max(bridge['left'], bridge['right'])+.25))
    for path in paths['rata']['access']:
        line = sh.LineString([(a, b) for a, _, b in path['points']])
        keep.append(line.buffer(max(1, path['width']/2)))
    metro = json.loads(gzip.decompress((city/'trunk/metro.rc').read_bytes()))
    routes = [(metro, 5)]
    for path in city.glob('*.json'):
        if path.stem in ('matinkyla', 'kivenlahti', 'mellunmaki', 'vuosaari'):
            # The eastern branch has covered approaches beyond the doors.
            routes.append((json.loads(path.read_bytes()), 10 if path.stem == 'vuosaari' else 5))
    for route, clearance in routes:
        for station in route['stations']:
            for door in station['entrances']:
                keep.append(sh.Point(door['x'], door['z']).buffer(clearance))
    return sh.STRtree(keep)


def fit(city, x, z, capacity, previous, access=None, radius=25):
    xx, zz, paving, heights, axes, keep = survey(city, x, z, radius)
    reach = radius+11
    if not paving.any():
        return None, 'no pavement'
    if access is not None:
        keep.extend(access.geometries.take(access.query(sh.box(x-reach, z-reach, x+reach, z+reach))))
    # Orient the row along the nearest mapped way. Prefer a long row near the source.
    clearance = distance_transform_edt(paving)/3
    rows, cols = np.where((clearance >= 1.25) & (np.hypot(xx-x, zz-z) <= radius-.01))
    if not len(rows):
        return None, 'no clear paved footprint'
    points = sh.points(xx[rows, cols], zz[rows, cols])
    obstacles = sh.STRtree(keep+previous)
    clear = np.ones(len(rows), bool)
    clear[obstacles.query(points, predicate='dwithin', distance=1.15)[0]] = False
    rows, cols = rows[clear], cols[clear]
    if not len(rows):
        return None, 'pavement obstructed'
    u, v = xx[rows, cols], zz[rows, cols]
    if axes:
        if radius > 25:
            # Follow the same street round the corner, never hop to a parallel one.
            axis = min(axes, key=lambda a: a.distance(sh.Point(x, z)))
            near = sh.distance(axis, sh.points(u, v)) <= axis.distance(sh.Point(x, z))+6
            rows, cols, u, v = rows[near], cols[near], u[near], v[near]
            if not len(rows):
                return None, 'no room along the street'
            axes = [axis]
        ways = np.take(axes, sh.STRtree(axes).nearest(sh.points(u, v)))
        s = sh.line_locate_point(ways, sh.points(u, v))
        start = sh.line_interpolate_point(ways, np.maximum(0, s-2))
        end = sh.line_interpolate_point(ways, s+2)
        angle = np.arctan2(sh.get_y(end)-sh.get_y(start), sh.get_x(end)-sh.get_x(start))
    else:
        # On a square the gradient of distance to the paving edge is its normal.
        # Smooth over a metre so a diagonal kerb does not become a staircase.
        gz, gx = np.gradient(gaussian_filter(clearance, 3))
        angle = np.arctan2(gx[rows, cols], -gz[rows, cols])
    best = None
    reason = 'no clear paved footprint'
    cos, sin = np.cos(angle), np.sin(angle)
    ok = np.ones(len(rows), bool)
    # Grow both ends one dock at a time. A failed strip rules out longer rows.
    lengths = {}
    for pair in range(1, min(capacity, 24)//2+1):
        for d in (pair*PITCH-.5, pair*PITCH-.09):
            for side in (-.87, 0, .87):
                for sign in (-1, 1):
                    a = np.rint(cols+3*(sign*d*cos-side*sin)).astype(int)
                    b = np.rint(rows+3*(sign*d*sin+side*cos)).astype(int)
                    ok &= clearance[b, a] >= .67
        if not ok.any():
            break
        if pair >= 2:
            lengths[pair*2] = np.flatnonzero(ok)
    for docks, indices in reversed(lengths.items()):
        half = docks*PITCH/2+.18
        for j in indices[np.argsort(np.hypot(u[indices]-x, v[indices]-z))]:
            score = np.hypot(u[j]-x, v[j]-z)-docks
            if best and score >= best[0]:
                break
            c, sn = np.cos(angle[j]), np.sin(angle[j])
            box = footprint(u[j], v[j], angle[j], docks)
            if len(obstacles.query(box, predicate='intersects')):
                continue
            if not axes:
                # Reserve a two-metre through walk along one full side of the row.
                def passage(side):
                    strip = sh.Polygon([(u[j]+a*c-b*sn, v[j]+a*sn+b*c)
                                        for a, b in [(-half, side*1.15), (half, side*1.15),
                                                     (half, side*3.15), (-half, side*3.15)]])
                    if len(obstacles.query(strip, predicate='intersects')):
                        return False
                    return not sh.contains_xy(strip, xx[~paving], zz[~paving]).any()
                if not passage(1) and not passage(-1):
                    reason = 'no clear two-metre walk'
                    continue
            reason = 'uneven ground'
            cells = int(3*half)+6
            patch = np.s_[rows[j]-cells:rows[j]+cells+1, cols[j]-cells:cols[j]+cells+1]
            h = heights[patch][sh.contains_xy(box, xx[patch], zz[patch])]
            if np.ptp(h) > .16:
                continue
            best = score, dict(x=round(float(u[j]), 2), z=round(float(v[j]), 2),
                               yaw=round(float(-angle[j]), 5), docks=docks), box
            break
    if not best:
        return None, reason
    previous.append(best[2].buffer(1))
    return best[1], None


def docks(rack):
    """Both ends and the middle of each bike."""
    c, s = np.cos(-rack['yaw']), np.sin(-rack['yaw'])
    for i in range(rack['docks']):
        along = (i-(rack['docks']-1)/2)*PITCH
        for across in (0, -.89, .89):
            yield rack['x']+along*c-across*s, rack['z']+along*s+across*c


def ground_at(tiles, x, z):
    i, k = int(x//SIZE), int(z//SIZE)
    tile = tiles.get((i, k))
    if tile is None:
        return None
    f = tile['factor']
    ground = np.frombuffer(b64decode(tile['ground']), 'u1').reshape([SIZE*f+2]*2)
    return int(ground[int((z-k*SIZE)*f)+1, int((x-i*SIZE)*f)+1])


def standing(city, racks):
    """The racks that this map leaves on paving, with no fence through them."""
    kept = []
    for rack in racks:
        box = footprint(rack['x'], rack['z'], -rack['yaw'], rack['docks'])
        west, north, east, south = (int(v//SIZE) for v in box.buffer(1).bounds)
        files = {(i, k): city/'tiles'/f'{i}_{k}.rc' for i in range(west, east+1) for k in range(north, south+1)}
        tiles = {key: json.loads(gzip.decompress(file.read_bytes())) for key, file in files.items() if file.exists()}
        paved = all(ground_at(tiles, x, z) in PAVING for x, z in docks(rack))
        if paved and not any(line.intersects(box) for key, tile in tiles.items() for line in fences(tile, *key)):
            kept.append(rack)
    return kept


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('sources', type=Path)
    parser.add_argument('city', type=Path)
    parser.add_argument('--mend', action='store_true', help='move only the racks that a fence runs through or that lost their paving')
    args = parser.parse_args()
    origin = json.loads((args.city/'city.json').read_bytes())['origin']
    access = station_access(args.city)
    racks, previous, skipped, kept, moved = [], [], {}, {}, set()
    if args.mend:
        rows = re.search(r'\[\n(.*)\n\]', RACKS.read_text(), re.S)[1]
        present = json.loads('['+rows+']')
        kept = {r['id']: r for r in standing(args.city, present)}
        previous = [footprint(r['x'], r['z'], -r['yaw'], r['docks']).buffer(1) for r in kept.values()]
        moved = {r['id'] for r in present}-set(kept)
        print('moved:', *sorted(moved))
    for station, x, z in stations(args.sources, origin):
        if station['id'] in kept:
            racks.append(kept[station['id']])
            continue
        # A station that had no room before stays without a rack.
        if args.mend and station['id'] not in moved:
            continue
        rack, reason = fit(args.city, x, z, station['capacity'], previous, access)
        if not rack:
            rack, reason = fit(args.city, x, z, station['capacity'], previous, access, 40)
        if rack:
            racks.append(station | rack)
        else:
            skipped[station['id']] = (station['name'], reason)
    print(len(racks), 'racks,', len(skipped), 'omitted', Counter(r for _, r in skipped.values()))
    for key, (name, reason) in skipped.items():
        print(key, name, reason)
    rows = ',\n'.join(json.dumps(r, ensure_ascii=False, separators=(',', ':')) for r in racks)
    RACKS.write_text(
        '// Generated by scripts/city_bikes.py from HSL and City of Vantaa, CC BY 4.0. See docs/sources.md.\n'
        'export const bikeStations = [\n'+rows+'\n]\n')


if __name__ == '__main__':
    main()
