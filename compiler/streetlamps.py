"""Merge Helsinki's lamp register into packed tiles and hang lamps between facades.

Runs after the tiles, tracks and overhead supports are final, so every wire is
checked against the packed walls, trees and contact line. Poles join the props
as ordinary lights. Lamps on span wires and wall brackets go in the tile's
`lamps` rows: [id, mount, x, y, z, anchor...], with y at the top of the lantern.
"""
import argparse
from base64 import b64decode
from collections import Counter, OrderedDict
import gzip
import json
from math import atan2, ceil, floor, hypot, pi

import numpy as np
from scipy.spatial import cKDTree
import shapely as sh

from .geo import CACHE, OUT, T, Layer, compact, osm, pack, parts, points_at, read, registry, write, xz
from .layout import (ASPHALT_CYCLE, CAST_ROAD, CYCLE, FLOWERS, GRASS, ROAD, ROADSETTS, ROAD_WIDTH, SHRUB,
                     SOIL, STOP, TRAM, WOOD, main_surface)

SOURCE = CACHE/'lamps/lamps.json'
MOUNTS = {'Valaisinpylväs': 'pole', 'Valaisintolppa': 'pole', 'Yhteiskäyttöpylväs': 'pole',
          'Valaisin, yhteiskäyttöpylväs': 'pole', 'Elektroskandia, Victor 7401b': 'pole',
          'Valaisin, riippuva': 'span', 'Valaisin, seinäkiinnitys': 'wall',
          'Ei tiedossa': 'unknown', 'Muu valaisin': 'unknown'}
CARRIAGEWAY = (ROAD, ROADSETTS, CAST_ROAD, CYCLE, ASPHALT_CYCLE, STOP, TRAM)
PLANTED = (GRASS, WOOD, SHRUB, FLOWERS, SOIL)
STREETS = (*(k for k in ROAD_WIDTH if k not in ('service', 'motorway')), 'pedestrian')
ESTIMATE = 'estimated-hanging:'
SAME = 8.             # Metres between two surveys of one lamp.
UNLIT = 22.           # An estimated lamp needs this much dark street around it.
PITCH = 26.
HEIGHTS = np.arange(8., 11.01, .5)  # City of Helsinki lighting guide: 7 to 11 m.
RISE = .5             # Anchors sit above the lantern, so the wire sags to it.
PARAPET = .6          # Wall that must continue above the anchor.
REACH = 45.
RAIL_CLEARANCE = 7.1  # Contact 5.5 m, messenger 6.05 m, tram span wires 6.4 m.
HEADING = np.arange(0, 2*pi, pi/36)
COMPASS = np.column_stack((np.cos(HEADING), np.sin(HEADING)))


def section(tri, y):
    """Cut triangles by a level plane into plan segments."""
    tri = tri[(tri[:, :, 1].min(axis=1) <= y) & (tri[:, :, 1].max(axis=1) > y)]
    ends = np.roll(tri, -1, axis=1)
    a, b = tri[:, :, 1]-y, ends[:, :, 1]-y
    cut = (a > 0) != (b > 0)
    t = a[cut]/(a[cut]-b[cut])
    points = tri[cut]+(ends[cut]-tri[cut])*t[:, None]
    return points[:, [0, 2]].reshape(-1, 2, 2)


def first_hits(origin, directions, segments):
    """Distance to the nearest wall along each ray, and how squarely it is met."""
    if not len(segments):
        return np.full(len(directions), np.inf), np.zeros(len(directions))
    offset = segments[:, 0]-origin
    edge = segments[:, 1]-segments[:, 0]
    size = np.maximum(np.linalg.norm(edge, axis=1), 1e-9)
    cross = directions[:, :1]*edge[:, 1]-directions[:, 1:]*edge[:, 0]
    with np.errstate(divide='ignore', invalid='ignore'):
        distance = (offset[:, 0]*edge[:, 1]-offset[:, 1]*edge[:, 0])/cross
        along = (offset[:, 0]*directions[:, 1:]-offset[:, 1]*directions[:, :1])/cross
    distance[~((distance > .02) & (along >= -1e-6) & (along <= 1+1e-6))] = np.inf
    best = distance.argmin(axis=1)
    rows = np.arange(len(directions))
    return distance[rows, best], abs(cross[rows, best])/size[best]


def sampled(a, b, step=.4):
    a, b = np.asarray(a, dtype=float), np.asarray(b, dtype=float)
    return a+(b-a)*np.linspace(0, 1, max(2, ceil(np.linalg.norm(b-a)/step)+1))[:, None]


def overhead(paths):
    """Sample the drawn tram span wires and list the mast positions."""
    routes = paths['routes']
    tracks = {key: np.asarray(r['points']) for key, r in routes.items()}
    wires, masts = [], []

    def pose(key, s):
        points = tracks[key]
        u = np.clip(s/routes[key]['length'], 0, 1)*(len(points)-1)
        i = min(int(u), len(points)-2)
        p = points[i, :3]+(points[i+1, :3]-points[i, :3])*(u-i)
        d = points[i+1, [0, 2]]-points[i, [0, 2]]
        return p, d/max(np.linalg.norm(d), 1e-9)

    rows = [([(key, r[field]) for field, key in (('s', '12-0'), ('reverse', '12-1'))
              if r.get(field) is not None], r['bases']) for r in paths.get('contact', ())]
    rows += [(r['contacts'], r['bases']) for r in paths.get('contactNetwork', {}).get('rows', ())]
    for contacts, bases in rows:
        poses = [pose(*c) for c in contacts]
        y = max(p[1] for p, _ in poses)+6.38
        rails = [np.array([p[0], y, p[2]]) for p, _ in poses]
        masts.extend(bases)
        level = [np.array([b[0], y, b[2]]) for b in bases]
        if len(bases) == 2:
            wires.append(sampled(*level))
            wires.extend(sampled(b+[0, .96, 0], (level[0]+level[1])/2) for b in level)
        elif bases:
            wires.extend(sampled(level[0]+[0, dy, 0], r) for r in rails for dy in (0, .94))
        else:
            p, (tx, tz) = poses[0]
            wires.extend(sampled(rails[0], p+[-tz*side, 8.05, tx*side]) for side in (-24, 24))
    return (np.concatenate(wires) if wires else np.empty((0, 3)),
            np.array(masts, dtype=float).reshape(-1, 3))


class Block:
    """The parts of one packed tile that lamps have to respect."""
    def __init__(self, tile):
        self.key = tile['i'], tile['k']
        if 'h' in tile:
            h = np.frombuffer(b64decode(tile['h']), '<i2').reshape(T+1, T+1)
        else:
            from scripts.compact_tiles import unpack_heights
            h = unpack_heights(tile['hPlanes'])
        self.h = h*.01
        self.factor = tile['factor']
        self.ground = np.frombuffer(b64decode(tile['ground']), 'u1').reshape(T*self.factor+2, -1)
        self.blocked = np.unpackbits(np.frombuffer(b64decode(tile['blocked']), 'u1'), bitorder='little',
                                     count=(T+1)**2).reshape(T+1, T+1)
        centre = np.array([(self.key[0]+.5)*T, 0, (self.key[1]+.5)*T])
        shells = [np.frombuffer(b64decode(b['tri']), '<i4' if b.get('wide') else '<i2').reshape(-1, 3, 3)
                  for b in tile['buildings']]
        self.tri = np.concatenate(shells)*.01+centre if shells else np.empty((0, 3, 3))
        self.trees = np.array([[p[0], p[2], p[1]+p[3]] for p in tile['plants'] if p[3] > 4]).reshape(-1, 3)
        self.rails = np.array([p[:3] for _, line in tile['rails'] for p in line]).reshape(-1, 3)
        self.walls = [sh.Polygon(rings[0], rings[1:]) for _, rings in tile.get('walls', ())]
        self.lights = [p for p in tile['props'] if p[0] == 'light']
        self.other = np.array([[p[1], p[3]] for p in tile['props']
                               if p[0] not in ('light', 'zebra')]).reshape(-1, 2)

    def at(self, x, z):
        a, b = x-self.key[0]*T, z-self.key[1]*T
        i, j = min(int(a), T-1), min(int(b), T-1)
        u, v = a-i, b-j
        (p, q), (r, t) = self.h[j:j+2, i:i+2]
        y = p+(q-p)*u+(r-p)*v if u+v <= 1 else t+(r-t)*(1-u)+(q-t)*(1-v)
        slope = hypot(q-p+t-r, r-p+t-q)/2
        material = int(self.ground[1+int(b*self.factor), 1+int(a*self.factor)])
        return float(y), slope, material, bool(self.blocked[round(b), round(a)])


class Around:
    """Joined geometry of a tile and its eight neighbours."""
    def __init__(self, blocks):
        for name in ('tri', 'trees', 'rails', 'other'):
            setattr(self, name, np.concatenate([getattr(b, name) for b in blocks]))
        self.low, self.high = self.tri[:, :, [0, 2]].min(axis=1), self.tri[:, :, [0, 2]].max(axis=1)
        self.walls = sh.STRtree([w for b in blocks for w in b.walls])

    def shell(self, p, reach):
        return self.tri[(self.low < p+reach).all(axis=1) & (self.high > p-reach).all(axis=1)]


class City:
    def __init__(self, root, cells, paths):
        self.root, self.cells = root, set(cells)
        self.blocks, self.joined = OrderedDict(), OrderedDict()
        wires, self.masts = overhead(paths)
        self.wires = cKDTree(wires) if len(wires) else None
        self.mast = cKDTree(self.masts[:, [0, 2]]) if len(self.masts) else None
        # Tiles hold only sidings and branches. The scheduled tracks are in the paths.
        self.tracks = np.concatenate([np.empty((0, 3)), *(np.asarray(r['points'])[:, :3]
                                                         for r in paths['routes'].values())])
        self.track = cKDTree(self.tracks[:, [0, 2]]) if len(self.tracks) else None
        self.decks = sh.STRtree([sh.Polygon(d['outline']).buffer(1) for d in paths.get('crossings', ())]
                                + [sh.LineString([(p[0], p[2]) for p in b['points']]).buffer(12)
                                   for b in paths.get('bridges', ())])
        self.platforms = sh.STRtree([sh.LineString([(p[0], p[2]) for p in d['points']]).buffer(4)
                                     for d in paths.get('platforms', ())])

    def block(self, key):
        """Tiles stay cached while neighbouring lamps still need them."""
        if key not in self.blocks:
            name = f'{key[0]}_{key[1]}'
            self.blocks[key] = Block(read_tile(self.root, name)) if name in self.cells else None
            if len(self.blocks) > 48:
                self.blocks.popitem(last=False)
        self.blocks.move_to_end(key)
        return self.blocks[key]

    def around(self, key):
        if key not in self.joined:
            i, k = key
            near = [self.block((i+a, k+b)) for b in (-1, 0, 1) for a in (-1, 0, 1)]
            self.joined[key] = Around([b for b in near if b])
            if len(self.joined) > 6:
                self.joined.popitem(last=False)
        self.joined.move_to_end(key)
        return self.joined[key]

    def rails(self, near, p, reach):
        """Rail points of both kinds around a position."""
        mapped = self.tracks[self.track.query_ball_point(p, reach)] if self.track else np.empty((0, 3))
        return np.concatenate([mapped, near.rails[((near.rails[:, [0, 2]]-p)**2).sum(axis=1) < reach**2]])

    def covered(self, p):
        return bool(self.decks.query(sh.Point(p), predicate='intersects').size)

    def clear(self, near, lamp, anchors):
        """Keep the wire off tram wires, masts and trunks, and the lantern out of tree crowns."""
        wire = np.concatenate([sampled(lamp, a) for a in anchors])
        lantern = lamp-[0, .4, 0]
        points = np.vstack((wire, lantern))
        plan = points[:, [0, 2]]
        if self.wires is not None and self.wires.query(points)[0].min() < .6:
            return False
        if self.mast is not None and self.mast.query(plan)[0].min() < 1:
            return False
        rails = self.rails(near, lamp[[0, 2]], REACH)
        if len(rails):
            distance, j = cKDTree(rails[:, [0, 2]]).query(plan)
            if np.any((distance < 2.5) & (points[:, 1]-rails[j, 1] < RAIL_CLEARANCE)):
                return False
        trees = near.trees[(abs(near.trees[:, :2]-lamp[[0, 2]]) < REACH).all(axis=1)]
        trees = trees[trees[:, 2] > lantern[1]-1]
        if len(trees):
            crowns = cKDTree(trees[:, :2])
            if crowns.query(plan)[0].min() < .8 or crowns.query(lamp[[0, 2]])[0] < 2.5:
                return False
        return True

    def hang(self, x, z, limit=REACH, across=None):
        """Return the lamp and two anchors of the shortest clear span, or None.

        Without `across` any straight span over the lamp will do. An estimated
        lamp passes the direction across its street and must meet both walls squarely.
        """
        key = floor(x/T), floor(z/T)
        block = self.block(key)
        if not block:
            return None
        ground, _, _, blocked = block.at(x, z)
        p = np.array([x, z])
        if blocked or ground < .35 or self.covered(p):
            return None
        near = self.around(key)
        shell = near.shell(p, limit)
        rays = COMPASS if across is None else np.array([across, -np.asarray(across)])
        half, square = len(rays)//2, .5 if across is None else .9
        for height in HEIGHTS:
            y = ground+height
            reach, facing = first_hits(p, rays, section(shell, y+RISE))
            good = np.isfinite(reach) & (facing > square) & (reach > 1.5)
            # The same wall has to stand at the lantern and above the anchor.
            for level in (y, y+RISE+PARAPET):
                if good.any():
                    good[good] = abs(first_hits(p, rays[good], section(shell, level))[0]-reach[good]) < .4
            pairs = good[:half] & good[half:]
            spans = np.where(pairs, reach[:half]+reach[half:], np.inf)
            if not spans.min() <= limit:
                if across is not None:
                    return None
                continue
            lamp = np.array([x, y, z])
            for i in np.argsort(spans, kind='stable'):
                if spans[i] > min(limit, spans.min()*1.3):
                    break
                anchors = [np.array([x+rays[j, 0]*reach[j], y+RISE, z+rays[j, 1]*reach[j]]) for j in (i, i+half)]
                if self.clear(near, lamp, anchors):
                    return lamp, anchors
        return None

    def bracket(self, x, z):
        """Mount a lamp on the nearest wall, 5.5 m above the ground."""
        key = floor(x/T), floor(z/T)
        block = self.block(key)
        if not block:
            return None
        ground = block.at(x, z)[0]
        near, p = self.around(key), np.array([x, z])
        y = ground+5.5
        shell = near.shell(p, 4)
        reach, facing = first_hits(p, COMPASS, section(shell, y))
        good = np.isfinite(reach) & (facing > .97)
        good[good] = abs(first_hits(p, COMPASS[good], section(shell, y+PARAPET))[0]-reach[good]) < .3
        reach[~good] = np.inf
        i = int(reach.argmin())
        if ground < .35 or not reach[i] < 3 or self.covered(p):
            return None
        wall = p+COMPASS[i]*reach[i]
        lamp = wall-COMPASS[i]*min(max(reach[i], .6), 1.4)
        lamp = np.array([lamp[0], y, lamp[1]])
        anchors = [np.array([wall[0], y+.15, wall[1]])]
        return (lamp, anchors) if self.clear(near, lamp, anchors) else None

    def pole(self, x, z):
        """Stand a registered pole on clear pavement, moving it at most a metre off a carriageway."""
        key = floor(x/T), floor(z/T)
        block = self.block(key)
        if not block:
            return None
        near = self.around(key)
        for reach in (0, .35, .7, 1.05):
            for heading in COMPASS[::9] if reach else COMPASS[:1]:
                p = np.array([x, z])+heading*reach
                if (floor(p[0]/T), floor(p[1]/T)) != key:
                    continue
                y, slope, material, blocked = block.at(*p)
                if material in CARRIAGEWAY or blocked or y < .35 or slope > .45 or self.covered(p):
                    continue
                spot = sh.Point(p)
                if (near.walls.query(spot, predicate='dwithin', distance=.55).size or
                        self.platforms.query(spot, predicate='intersects').size or
                        self.mast is not None and self.mast.query(p)[0] < 1 or
                        closer(near.trees[:, :2], p, .85) or closer(near.other, p, .5) or
                        len(self.rails(near, p, 2.4))):
                    continue
                return p, y
        return None


def closer(points, p, distance):
    return len(points) and ((points-p)**2).sum(axis=1).min() < distance**2


def read_tile(root, name):
    with gzip.open(root/'tiles'/f'{name}.rc') as stream:
        return json.load(stream)


class Spots:
    """Positions already lit, with incremental radius queries."""
    def __init__(self):
        self.grid = {}

    def add(self, x, z):
        self.grid.setdefault((floor(x/25), floor(z/25)), []).append((x, z))

    def within(self, x, z, distance):
        i, k = floor(x/25), floor(z/25)
        return any(hypot(x-u, z-v) < distance for a in (-1, 0, 1) for b in (-1, 0, 1)
                   for u, v in self.grid.get((i+a, k+b), ()))


def merge(city, lights, register, nodes, report):
    """Place registered lamps. OSM poles already in the city keep their position and ID."""
    poles, rows, replaced = {}, [], set()
    lit = Spots()
    known = cKDTree([(p[1], p[3]) for p in lights]) if lights else None
    surveyed = np.array([r[2:] for r in register]).reshape(-1, 2)
    census = cKDTree(surveyed) if len(surveyed) else None
    todo = [(f'ylre:{ident}', mount, x, z) for ident, mount, x, z in register]
    present = {p[6] for p in lights}
    for f in nodes:
        # OSM lamps rejected as poles include many that hang over the carriageway.
        p = f.g.x, f.g.y
        if f.id not in present and (census is None or census.query(p)[0] > SAME):
            todo.append((f.id, 'osm', *p))
    # Neighbouring lamps follow each other, so few tiles are open at once.
    todo.sort(key=lambda r: (floor(r[2]/T/4), floor(r[3]/T), floor(r[2]/T), r[0]))
    for ident, mount, x, z in todo:
        block = city.block((floor(x/T), floor(z/T)))
        if not block:
            report[mount+' outside the baked tiles'] += 1
            continue
        over_road = block.at(x, z)[2] in CARRIAGEWAY
        if mount == 'osm' and not over_road:
            continue
        if lit.within(x, z, 3):
            report[mount+' repeated'] += 1
            continue
        found = None
        if mount == 'span' or mount in ('unknown', 'osm') and over_road:
            found = city.hang(x, z)
            kind = 'span'
        elif mount == 'wall':
            found = city.bracket(x, z)
            kind = 'wall'
        if found:
            rows.append((ident, kind, *found))
            lit.add(x, z)
            report[f'{mount} as {kind}'] += 1
            if known and mount != 'osm':
                distance, j = known.query((x, z))
                if distance < SAME and census.query((lights[j][1], lights[j][3]))[0] >= distance-1e-6:
                    replaced.add(lights[j][6])
            continue
        if known and known.query((x, z))[0] < SAME:
            report[mount+' already mapped'] += 1
            continue
        spot = city.pole(x, z) if mount in ('pole', 'unknown') else None
        if spot:
            poles[ident] = spot
            lit.add(*spot[0])
        report[f'{mount} as pole' if spot else f'{mount} without a clear mount'] += 1
    for p in lights:
        if p[6] not in replaced:
            lit.add(p[1], p[3])
    report['OSM pole now hanging'] = len(replaced)
    return poles, rows, replaced, lit


def estimate(city, ways, streets, lit, report):
    """Hang lamps along dark streets whose facades face each other closely on both sides."""
    rows = []
    # Squares and park paths keep only surveyed lamps.
    paved = Layer(f for f in streets if f.get('paatyyppi') in ('Ajorata', 'Kevyt liikenne') and
                  f.get('alatyyppi') not in ('Aukiot', 'Puistokäytävät', 'Polku'))
    chosen = [f for f in ways if f.get('highway', '').removesuffix('_link') in STREETS and
              f.get('area') != 'yes' and f.get('indoor', 'no') == 'no' and f.get('covered', 'no') == 'no' and
              main_surface(f) and f.g.length > 10]
    # OSM splits a street at every crossing and lane change. Join it by name first.
    streets = {}
    for f in chosen:
        streets.setdefault((f.get('name', f.id), f.get('highway')), []).append(f)
    lines = [(line, group) for group in streets.values()
             for line in parts(sh.line_merge(sh.MultiLineString([f.g for f in group])))]
    lines.sort(key=lambda r: (floor(r[0].centroid.x/T/4), floor(r[0].centroid.y/T), r[0].coords[0]))
    for line, group in lines:
        options = [facade_span(city, line, s, paved, lit) for s in np.arange(2.5, line.length, 5.)]
        for start, end in runs(options):
            length = (end-start)*5
            if length < 20:
                continue
            count = max(1, round(length/PITCH))
            for n in range(count):
                middle = start+int((n+.5)*length/count/5)
                # A tree or mast can rule out the middle of the pitch.
                for j in (middle, middle-1, middle+1, middle-2, middle+2):
                    if not start <= j < end:
                        continue
                    (x, z), across = options[j]
                    found = None if lit.within(x, z, UNLIT*.8) else city.hang(x, z, 32, across)
                    if found:
                        break
                if found:
                    owner = min(group, key=lambda f: (f.g.distance(sh.Point(x, z)), f.id))
                    ident = f'{ESTIMATE}{owner.id}:{round(owner.g.project(sh.Point(x, z)))}'
                    rows.append((ident, 'span', *found))
                    lit.add(x, z)
                    report['estimated span'] += 1
    return rows


def runs(options):
    """Index ranges of consecutive usable stations."""
    usable = np.array([False, *(o is not None for o in options), False]).astype(int)
    step = np.diff(usable)
    return zip(np.flatnonzero(step == 1).tolist(), np.flatnonzero(step == -1).tolist())


def facade_span(city, line, s, paved, lit):
    """Centre of the street between two walls at least nine metres high, if it is dark."""
    a, p, b = points_at(line, [s-1, s, s+1])
    if lit.within(*p, UNLIT) or not paved.touches(sh.Point(p), .5):
        return None
    key = floor(p[0]/T), floor(p[1]/T)
    block = city.block(key)
    if not block:
        return None
    ground, _, _, blocked = block.at(*p)
    if blocked or ground < .35:
        return None
    d = (b-a)/max(np.linalg.norm(b-a), 1e-9)
    across = np.array([-d[1], d[0]])
    walls = section(city.around(key).shell(p, 32), ground+HEIGHTS[0]+RISE+PARAPET)
    (left, right), facing = first_hits(p, np.array([across, -across]), walls)
    if not 8 <= left+right <= 32 or facing.min() < .9:
        return None
    # A one-way track or lane may run off centre. Dual carriageways stay below 32 m.
    x, z = p+across*np.clip((left-right)/2, -5, 5)
    if (floor(x/T), floor(z/T)) != key or block.at(x, z)[2] in PLANTED or block.at(x, z)[3]:
        return None
    return (x, z), across


def pole_yaw(route, x, z):
    """Turn a pole's arm over the street, as place_furniture does."""
    s = route.g.project(sh.Point(x, z))
    (ax, az), (bx, bz) = points_at(route.g, [s-1.6, s+1.6])
    dx, dz = bx-ax, bz-az
    return atan2(dz, dx)+(pi if (x-ax)*-dz+(z-az)*dx > 0 else 0)


def install(paths, cells, root, ways, streets, nodes, source=SOURCE):
    """Rewrite the affected tiles in place and return what was placed or left out."""
    report = Counter()
    register = []
    for ident, material, e, n in read(source)['lamps']:
        mount = MOUNTS.get(material)
        if mount:
            register.append((ident, mount, *map(float, xz([e, n]))))
        else:
            report['skipped '+material] += 1
    area = sh.box(*np.min([r[2:] for r in register], axis=0)-T, *np.max([r[2:] for r in register], axis=0)+T)
    x0, z0, x1, z1 = area.bounds
    inside = [key for key in cells
              if x0 <= (int(key.split('_')[0])+.5)*T <= x1 and z0 <= (int(key.split('_')[1])+.5)*T <= z1]
    lights = []
    for key in inside:
        lights.extend(p for p in read_tile(root, key)['props'] if p[0] == 'light' and
                      not p[6].startswith(('offroute-light:', 'ylre:')))
    # Lit masts and bridge lamps stay where the bridge compiler put them.
    lamps = [f for f in nodes.near(area) if f.get('highway') == 'street_lamp' and
             f.get('indoor', 'no') == 'no' and main_surface(f)]
    city = City(root, cells, paths)
    poles, rows, replaced, lit = merge(city, lights, register, lamps, report)
    rows += estimate(city, ways, streets, lit, report)
    roads = Layer(f for f in ways.near(area) if f.get('highway') in ROAD_WIDTH and main_surface(f))
    report['placed'] = len(poles)+len(rows)
    props, hung = {}, {}
    for ident, ((x, z), y) in poles.items():
        yaw = pole_yaw(roads.nearest(sh.Point(x, z)), x, z)
        props.setdefault(f'{floor(x/T)}_{floor(z/T)}', []).append(
            ['light', round(x, 2), round(y, 2), round(z, 2), round(yaw, 3), 1., ident])
    for ident, kind, lamp, anchors in rows:
        hung.setdefault(f'{floor(lamp[0]/T)}_{floor(lamp[2]/T)}', []).append(
            [ident, kind, *(round(float(v), 2) for v in lamp),
             *([round(float(v), 2) for v in a] for a in anchors)])
    placed = Spots()
    for x, z in [*((p[0][0], p[0][1]) for p in poles.values()), *((r[2][0], r[2][2]) for r in rows)]:
        placed.add(x, z)
    for key in inside:
        tile = read_tile(root, key)
        before = len(tile['props'])

        def keep(p):
            if p[0] != 'light':
                return True
            if p[6].startswith('offroute-light:'):
                return not placed.within(p[1], p[3], 24)
            return p[6] not in replaced and not p[6].startswith('ylre:')
        kept = [p for p in tile['props'] if keep(p)]
        report['estimated pole replaced'] += sum(p[6].startswith('offroute-light:') for p in tile['props']) - \
            sum(p[6].startswith('offroute-light:') for p in kept)
        if len(kept) == before and key not in props and key not in hung and 'lamps' not in tile:
            continue
        tile['props'] = kept+sorted(props.get(key, []), key=lambda p: p[6])
        tile.pop('lamps', None)
        if key in hung:
            tile['lamps'] = sorted(hung[key])
        pack(root/'tiles'/f'{key}.rc', tile)
        report['tiles'] += 1
    return dict(sorted(report.items()))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.parse_args()
    meta = read(OUT/'city.json')
    with gzip.open(OUT/'paths.rc') as stream:
        network = json.load(stream)
    mapped, points = osm()
    result = install(network, meta['cells'], OUT, mapped, registry('streets'), points)
    meta['counts']['streetLamps'] = result['placed']
    write(OUT/'city.json', compact(meta))
    for name, count in result.items():
        print(f'{count:7} {name}')
