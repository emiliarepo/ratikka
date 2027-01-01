"""Merge Helsinki's lamp register into packed tiles and hang lamps between facades.

Runs after the tiles, tracks and overhead supports are final, so every wire is
checked against the packed walls, trees and contact line. Poles join the props
as ordinary lights. Lamps on span wires and wall brackets go in the tile's
`lamps` rows: [id, mount, x, y, z, anchor...], with y at the top of the lantern.
Main streets too wide for a wire get estimated lamps on tram masts and kerbs,
and a street with houses on one side only gets a row of poles.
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
from .layout import (ASPHALT_CYCLE, CAST_ROAD, CYCLE, FLOWERS, GRASS, PATH_WIDTH, ROAD, ROADSETTS, ROAD_WIDTH, SHRUB,
                     SOIL, STOP, TRAM, WOOD, main_surface)
from .spread import spread

SOURCE = CACHE/'lamps/lamps.json'
MOUNTS = {'Valaisinpylväs': 'pole', 'Valaisintolppa': 'pole', 'Yhteiskäyttöpylväs': 'pole',
          'Valaisin, yhteiskäyttöpylväs': 'pole', 'Elektroskandia, Victor 7401b': 'pole',
          'Valaisin, riippuva': 'span', 'Valaisin, seinäkiinnitys': 'wall',
          'Led-valaisin': 'unknown', 'Ei tiedossa': 'unknown', 'Muu valaisin': 'unknown'}
CARRIAGEWAY = (ROAD, ROADSETTS, CAST_ROAD, CYCLE, ASPHALT_CYCLE, STOP, TRAM)
PLANTED = (GRASS, WOOD, SHRUB, FLOWERS, SOIL)
STREETS = (*(k for k in ROAD_WIDTH if k not in ('service', 'motorway')), 'pedestrian')
ESTIMATE = 'estimated-hanging:'
MAST = 'estimated-mast:'
KERB = 'estimated-pole:'
ROW = 'estimated-row:'
PLACED = ('ylre:', KERB, ROW)   # Poles that this step puts there and takes away again.
MAIN = ('primary', 'secondary', 'tertiary')
ENCLOSED = 1/3        # Share of the horizon closed by buildings around a dense main street.
AVENUE_LIT = 24.      # A lamp on either side of a main street serves this far along it.
AVENUE_PITCH = 28.
HOUSES = 24.          # A street belongs to houses this near to its middle.
FRONT = 2.            # Room that a row of poles leaves before a wall, where a door may be.
GATE = 9.             # It keeps clear of a gateway this far in front of it, and
GATE_SIDE = 2.        # this far to either side.
PARK_SIZE = .62       # A 5 m pole beside a path.
KERB_SIZE = 1.15      # A 9 m pole, where an ordinary street has 8 m.
MAST_RISE = 1.2       # Lantern above the tram mast, clear of its stay wires.
MAST_ARM = 1.7
SAME = 8.             # Metres between two surveys of one lamp.
ASIDE = 3.            # A registered post without a free place where it was surveyed moves this far at most.
BEHIND = .3           # It then stands so far behind the kerb, and
WALKING = .6          # so far from the line that people walk along.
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
    """Sample the drawn wires, masts and shelter roofs that a lamp must clear."""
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
              if r.get(field) is not None], r) for r in paths.get('contact', ())]
    rows += [(r['contacts'], r) for r in paths.get('contactNetwork', {}).get('rows', ())]
    for contacts, row in rows:
        bases = row['bases']
        poses = [pose(*c) for c in contacts]
        y = max(p[1] for p, _ in poses)+6.38
        rails = [np.array([p[0], y, p[2]]) for p, _ in poses]
        masts.extend([*b, y+1.08, bool(row.get('median'))] for b in bases)
        level = [np.array([b[0], y, b[2]]) for b in bases]
        if len(bases) == 2:
            wires.append(sampled(*level))
            wires.extend(sampled(b+[0, .96, 0], (level[0]+level[1])/2) for b in level)
        elif bases:
            wires.extend(sampled(level[0]+[0, dy, 0], r) for r in rails for dy in (0, .94))
        else:
            p, (tx, tz) = poses[0]
            wires.extend(sampled(rails[0], p+[-tz*side, 8.05, tx*side]) for side in (-24, 24))
    # Match the stop origin and roof dimensions in town/stops and town/track.
    roofs = []
    for stop in paths.get('platforms', ()):
        width = stop['width']
        if width < 2.85:
            continue
        p, along = pose(stop['track'], stop['s'])
        across = np.array([-along[1], along[0]])*stop['side']
        island = stop.get('code') in ('H0872', 'H0873')
        half = 6.6 if island else 4.28
        back = width-.15
        front = max(1.53, back-(2.85 if island else 1.94))
        roof = sh.Polygon([p[[0, 2]]+across*(1.35+d)+along*t for d, t in
                           ((front, -half), (back, -half), (back, half), (front, half))])
        roofs.append(roof.buffer(.35))  # Overhang and room for the post.
    return (np.concatenate(wires) if wires else np.empty((0, 3)),
            np.array(masts, dtype=float).reshape(-1, 5), sh.STRtree(roofs))


class Block:
    """The parts of one packed tile that lamps have to respect."""
    def __init__(self, tile):
        self.key = tile['i'], tile['k']
        from scripts.compact_tiles import heights
        self.h = heights(tile)*.01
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
        self.props = tile['props']
        self.lanes = [sh.LineString([(p[0], p[2]) for p in line]) for _, line in tile.get('roads', ())]
        self.other = np.array([[p[1], p[3]] for p in tile['props']
                               if p[0] not in ('light', 'zebra')]).reshape(-1, 2)
        self.zebras = [sh.LineString([(x-np.sin(yaw)*t, z+np.cos(yaw)*t) for t in (-size/2-2, size/2+2)])
                       for kind, x, _, z, yaw, size, *_ in tile['props'] if kind == 'zebra']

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
        self.zebras = sh.STRtree([z for b in blocks for z in b.zebras])

    def shell(self, p, reach):
        return self.tri[(self.low < p+reach).all(axis=1) & (self.high > p-reach).all(axis=1)]


class City:
    def __init__(self, root, cells, paths):
        self.root, self.cells = root, set(cells)
        self.blocks, self.joined = OrderedDict(), OrderedDict()
        wires, self.masts, self.roofs = overhead(paths)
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

    def pole(self, x, z, walk=None):
        """Stand a pole on clear pavement. Allow extra room to get past a shelter roof.

        Our carriageway or a low wall can cover the place of a real post. With the lines that people
        `walk` along it moves on to the nearest pavement that is free.
        """
        key = floor(x/T), floor(z/T)
        if not self.block(key):
            return None
        near = self.around(key)
        roof = self.roofs.query(sh.Point(x, z), predicate='intersects').size
        farther = np.arange(1.4, 7.1 if roof else ASIDE, .35) if roof or walk is not None else ()
        for reach in (0, .35, .7, 1.05, *farther):
            aside = reach > 1.05 and not roof
            for heading in COMPASS[::3 if aside else 9] if reach else COMPASS[:1]:
                # Check the packed position. A centimetre can cross a kerb.
                p = np.round(np.array([x, z])+heading*reach, 2)
                block = self.block((floor(p[0]/T), floor(p[1]/T)))
                if not block:
                    continue
                y, slope, material, blocked = block.at(*p)
                if material in CARRIAGEWAY or blocked or y < .35 or slope > .45 or self.covered(p):
                    continue
                spot = sh.Point(p)
                if (near.walls.query(spot, predicate='dwithin', distance=.55).size or
                        self.platforms.query(spot, predicate='intersects').size or
                        self.roofs.query(spot, predicate='intersects').size or
                        self.mast is not None and self.mast.query(p)[0] < 1 or
                        closer(near.trees[:, :2], p, .85) or closer(near.other, p, .5) or
                        len(self.rails(near, p, 2.4))):
                    continue
                if aside and (walk.touches(spot, WALKING) or
                              any(block.at(*(p+way*BEHIND))[2] in CARRIAGEWAY for way in COMPASS[::9])):
                    continue
                return p, y
        return None

    def in_the_way(self, p, y):
        """Whether a pole at p stands close before a wall, or before a gateway: a wall that starts only above."""
        shell = self.around((floor(p[0]/T), floor(p[1]/T))).shell(p, GATE+GATE_SIDE)
        low, high = section(shell, y+1.5), section(shell, y+7)
        if len(low) and sh.MultiLineString(list(low)).distance(sh.Point(p)) < FRONT:
            return True
        if not len(high):
            return False
        above, square = first_hits(p, COMPASS, high)
        for way in COMPASS[(above < GATE) & (square > .99)]:
            for aside in np.linspace(-GATE_SIDE, GATE_SIDE, 5):
                q = p+np.array([-way[1], way[0]])*aside
                if first_hits(q, way[None], low)[0][0] > first_hits(q, way[None], high)[0][0]+2:
                    return True
        return False

    def enclosed(self, p):
        """Whether buildings at least 8 m high close off enough of the horizon for a city street."""
        key = floor(p[0]/T), floor(p[1]/T)
        block = self.block(key)
        if not block:
            return False
        walls = section(self.around(key).shell(p, 90), block.at(*p)[0]+8)
        return (first_hits(p, COMPASS[::2], walls)[0] < 90).mean() >= ENCLOSED

    def mast_lamp(self, mast):
        """Raise a lamp above a tram mast on an arm over the wider part of the carriageway."""
        x, _, z, top = mast[:4]
        key = floor(x/T), floor(z/T)
        block, p = self.block(key), np.array([x, z])
        if not block or self.covered(p):
            return None
        near, y = self.around(key), top+MAST_RISE
        shell = section(near.shell(p, 6), y-.4)
        best = None
        for heading in COMPASS[::6]:
            road = 0
            for reach in np.arange(2., 13., 1.):
                q = p+heading*reach
                other = self.block((floor(q[0]/T), floor(q[1]/T)))
                road += bool(other and other.at(*q)[2] in (*CARRIAGEWAY[:3], ASPHALT_CYCLE))
            head = p+heading*MAST_ARM
            lantern = np.array([head[0], y-.4, head[1]])
            if (best and road <= best[0] or road < 3 or first_hits(p, heading[None], shell)[0][0] < MAST_ARM+1 or
                    self.wires.query(lantern)[0] < .6 or
                    np.sort(np.linalg.norm(self.masts[:, [0, 2]]-head, axis=1))[0] < 1 or
                    closer(near.trees[near.trees[:, 2] > y-1.4][:, :2], head, 2.5)):
                continue
            best = road, (np.array([head[0], y, head[1]]), [np.array([x, top-.1, z])])
        return best and best[1]

    def kerb(self, p, across):
        """First clear footway or median beyond the carriageway, away from crossings."""
        for reach in np.arange(2., 16., .5):
            q = p+across*reach
            block = self.block((floor(q[0]/T), floor(q[1]/T)))
            if not block:
                return None
            if block.at(*q)[2] in CARRIAGEWAY:
                continue
            # Stand clear of doors and mirrors, half a metre behind the kerb.
            q = q+across*.5
            spot = self.pole(*q)
            if spot and not self.around((floor(q[0]/T), floor(q[1]/T))).zebras.query(
                    sh.Point(spot[0]), predicate='dwithin', distance=2.6).size:
                return spot
            return None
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


def merge(city, lights, register, nodes, walk, report):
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
        spot = city.pole(x, z, walk) if mount in ('pole', 'unknown') else None
        if spot:
            poles[ident] = spot
            lit.add(*spot[0])
        report[f'{mount} as pole' if spot else f'{mount} without a clear mount'] += 1
    for p in lights:
        if p[6] not in replaced:
            lit.add(p[1], p[3])
    report['OSM pole now hanging'] = len(replaced)
    return poles, rows, replaced, lit


def named(ways, streets, kinds):
    """The surveyed streets, and every street of these kinds from end to end with its ways."""
    # Squares and park paths keep only surveyed lamps.
    paved = Layer(f for f in streets if f.get('paatyyppi') in ('Ajorata', 'Kevyt liikenne') and
                  f.get('alatyyppi') not in ('Aukiot', 'Puistokäytävät', 'Polku'))
    chosen = [f for f in ways if f.get('highway', '').removesuffix('_link') in kinds and
              f.get('area') != 'yes' and f.get('indoor', 'no') == 'no' and f.get('covered', 'no') == 'no' and
              main_surface(f) and f.g.length > 10]
    # OSM splits a street at every crossing and lane change. Join it by name first.
    streets = {}
    for f in chosen:
        streets.setdefault((f.get('name', f.id), f.get('highway')), []).append(f)
    lines = [(line, group) for group in streets.values()
             for line in parts(sh.line_merge(sh.MultiLineString([f.g for f in group])))]
    lines.sort(key=lambda r: (floor(r[0].centroid.x/T/4), floor(r[0].centroid.y/T), r[0].coords[0]))
    return paved, lines


def estimate(city, ways, streets, lit, report):
    """Hang lamps along dark streets whose facades face each other closely on both sides."""
    rows = []
    paved, lines = named(ways, streets, STREETS)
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


def avenues(city, ways, streets, lit, report):
    """Light dark main streets between tall buildings from tram masts, then from poles at the kerb."""
    paved = Layer(f for f in streets if f.get('paatyyppi') == 'Ajorata')
    chosen = [f for f in ways if f.get('highway') in MAIN and f.get('tunnel', 'no') == 'no' and
              f.get('covered', 'no') == 'no' and f.get('indoor', 'no') == 'no' and main_surface(f) and f.g.length > 10]
    chosen.sort(key=lambda f: (floor(f.g.centroid.x/T/4), floor(f.g.centroid.y/T), f.id))
    dark = []
    for way in chosen:
        dense = {}
        for s in np.arange(2.5, way.g.length, 5.):
            a, p, b = points_at(way.g, [s-1, s, s+1])
            if lit.within(*p, AVENUE_LIT) or not paved.touches(sh.Point(p), .5) or city.covered(p):
                continue
            part = int(s//25)
            if part not in dense:
                dense[part] = city.enclosed(p)
            if dense[part]:
                d = (b-a)/max(np.linalg.norm(b-a), 1e-9)
                dark.append((way, s, p, np.array([-d[1], d[0]])))
    rows, poles, used = [], {}, set()
    for _, _, p, _ in dark:
        if city.mast is None:
            break
        for j in city.mast.query_ball_point(p, 15):
            mast = city.masts[j]
            if j in used or mast[4] or lit.within(mast[0], mast[2], AVENUE_PITCH*.7):
                continue
            used.add(j)
            found = city.mast_lamp(mast)
            if found:
                rows.append((f'{MAST}{round(mast[0]*10)}:{round(mast[2]*10)}', 'mast', *found))
                lit.add(mast[0], mast[2])
                report['estimated on a tram mast'] += 1
    for way, s, p, across in dark:
        # Two-way streets get both kerbs in turn. A carriageway of a pair gets its nearer one.
        if lit.within(*p, AVENUE_PITCH*.75):
            continue
        sides = (1, -1) if int(s//AVENUE_PITCH) % 2 else (-1, 1)
        for side in sides:
            spot = city.kerb(p, across*side)
            if spot and not lit.within(*spot[0], AVENUE_PITCH*.6):
                poles[f'{KERB}{way.id}:{round(s)}'] = spot
                lit.add(*spot[0])
                report['estimated kerb pole'] += 1
                break
    return rows, poles


def parks(city, register, walk, lit, report):
    """Stand registered park lamps on clear ground. Paths without a registered lamp stay dark."""
    poles = {}
    register = sorted(register, key=lambda r: (floor(r[2]/T/4), floor(r[3]/T), floor(r[2]/T), r[0]))
    for ident, mount, x, z in register:
        if mount not in ('pole', 'unknown') or not city.block((floor(x/T), floor(z/T))):
            report['park lamp outside the baked tiles or on a wire'] += 1
        elif lit.within(x, z, SAME):
            report['park lamp already mapped'] += 1
        elif spot := city.pole(x, z, walk):
            poles[f'ylre:{ident}'] = spot
            lit.add(*spot[0])
            report['park lamp as pole'] += 1
        else:
            report['park lamp without a clear mount'] += 1
    return poles


def rows_of_poles(city, ways, streets, lit, report, green=()):
    """Light dark side streets with tall houses on one side, as beside a park, from one row of poles at the kerb.

    `green` holds the lamps of the parks, which light no street but make a pole right beside them needless."""
    beside = Spots()
    for x, z in green:
        beside.add(x, z)
    poles = {}
    paved, lines = named(ways, streets, [k for k in STREETS if k not in MAIN and k != 'pedestrian'])
    for line, group in lines:
        options = [half_open(city, line, s, paved, lit) for s in np.arange(2.5, line.length, 5.)]
        for start, end in runs(options):
            length = (end-start)*5
            if length < 20:
                continue
            count = max(1, round(length/AVENUE_PITCH))
            sides = []
            for side in (1, -1):
                spots = []
                for n in range(count):
                    middle = start+int((n+.5)*length/count/5)
                    # A door, a crossing or a tree can rule out the middle of the pitch.
                    for j in (middle, middle-1, middle+1, middle-2, middle+2):
                        spot = city.kerb(options[j][0], options[j][1]*side) if start <= j < end else None
                        if spot and not city.in_the_way(*spot):
                            spots.append((options[j][0], spot))
                            break
                sides.append((len(spots), min(np.median([o[2][0 if side > 0 else 1] for o in options[start:end]]), HOUSES), spots))
            # A street has its lamps in one row. It is on the side with more places, or else away from the houses.
            for p, spot in max(sides, key=lambda row: row[:2])[2]:
                if lit.within(*spot[0], AVENUE_PITCH*.6) or beside.within(*spot[0], AVENUE_PITCH*.6):
                    continue
                owner = min(group, key=lambda f: (f.g.distance(sh.Point(p)), f.id))
                poles[f'{ROW}{owner.id}:{round(owner.g.project(sh.Point(p)))}'] = spot
                lit.add(*spot[0])
                report['estimated row of poles'] += 1
    return poles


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


def half_open(city, line, s, paved, lit):
    """A dark place of a street with a wall at least nine metres high beside it, the way across, and how far the walls are."""
    a, p, b = points_at(line, [s-1, s, s+1])
    if lit.within(*p, UNLIT) or not paved.touches(sh.Point(p), .5) or city.covered(p):
        return None
    key = floor(p[0]/T), floor(p[1]/T)
    block = city.block(key)
    if not block or block.at(*p)[0] < .35:
        return None
    d = (b-a)/max(np.linalg.norm(b-a), 1e-9)
    across = np.array([-d[1], d[0]])
    walls = section(city.around(key).shell(p, HOUSES), block.at(*p)[0]+HEIGHTS[0]+RISE+PARAPET)
    room = first_hits(p, np.array([across, -across]), walls)[0]
    return (p, across, room) if room.min() <= HOUSES else None


ROW_CLEARANCE = {**dict.fromkeys(PATH_WIDTH, WALKING), 'service': ROAD_WIDTH['service']/2,
                 'cycleway': PATH_WIDTH['cycleway']/2}


def row_obstructions(ways):
    """Keep the walking line and the full width of cycle and service lanes clear of guessed posts."""
    # A square's outline is already an edge, not the line people follow.
    return Layer(f for f in ways if f.get('highway') in ROW_CLEARANCE and main_surface(f)
                 and f.get('area') != 'yes' and f.get('indoor', 'no') == 'no')


def row_edge(city, near, spot):
    """Use the nearest free edge of the crossing way, or skip this guessed post."""
    p, _ = spot

    def conflicts(q):
        point = sh.Point(q)
        return [way for way in near.near(point, max(ROW_CLEARANCE.values()))
                if way.g.distance(point) <= ROW_CLEARANCE[way.get('highway')]]

    hits = conflicts(p)
    if not hits:
        return spot
    candidates = []
    for way in hits:
        s = way.g.project(sh.Point(p))
        a, middle, b = points_at(way.g, [s-.5, s, s+.5])
        dx, dz = b-a
        if hypot(dx, dz) < .01:
            continue
        step = np.array([-dz, dx])/hypot(dx, dz)*(ROW_CLEARANCE[way.get('highway')]+.2)
        candidates.extend((middle+step, middle-step))
    for q in sorted(candidates, key=lambda q: np.linalg.norm(q-p)):
        moved = city.pole(*q)
        if not moved or conflicts(moved[0]) or city.in_the_way(*moved):
            continue
        x, z = moved[0]
        if not city.around((floor(x/T), floor(z/T))).zebras.query(sh.Point(x, z), predicate='dwithin', distance=2.6).size:
            return moved
    return None


def pole_yaw(route, x, z):
    """Turn a pole's arm over the street, as place_furniture does."""
    s = route.g.project(sh.Point(x, z))
    (ax, az), (bx, bz) = points_at(route.g, [s-1.6, s+1.6])
    dx, dz = bx-ax, bz-az
    return atan2(dz, dx)+(pi if (x-ax)*-dz+(z-az)*dx > 0 else 0)


def install(paths, cells, root, ways, streets, nodes, source=SOURCE, workers=1):
    """Rewrite the affected tiles in place and return what was placed or left out."""
    report = Counter()
    layers = read(source)
    register, green = [], []
    for name, rows in (('lamps', register), ('parks', green)):
        for ident, material, e, n in layers.get(name, ()):
            mount = MOUNTS.get(material)
            if mount:
                rows.append((ident, mount, *map(float, xz([e, n]))))
            else:
                report['skipped '+material] += 1
    spots = [r[2:] for r in (*register, *green)]
    area = sh.box(*np.min(spots, axis=0)-T, *np.max(spots, axis=0)+T)
    x0, z0, x1, z1 = area.bounds
    inside = [key for key in cells
              if x0 <= (int(key.split('_')[0])+.5)*T <= x1 and z0 <= (int(key.split('_')[1])+.5)*T <= z1]
    standing = [p for found in spread(lambda key: [p for p in read_tile(root, key)['props'] if p[0] == 'light'],
                                      inside, workers, chunk=16) for p in found]
    lights = [p for p in standing if not p[6].startswith(('offroute-light:', *PLACED))]
    # Lit masts and bridge lamps stay where the bridge compiler put them.
    lamps = [f for f in nodes.near(area) if f.get('highway') == 'street_lamp' and
             f.get('indoor', 'no') == 'no' and main_surface(f)]
    city = City(root, cells, paths)
    walk = Layer(f for f in ways.near(area) if f.get('highway') in PATH_WIDTH and main_surface(f))
    poles, rows, replaced, lit = merge(city, lights, register, lamps, walk, report)
    rows += estimate(city, ways, streets, lit, report)
    placed = Spots()
    for x, z in [*((p[0][0], p[0][1]) for p in poles.values()), *((r[2][0], r[2][2]) for r in rows)]:
        placed.add(x, z)
    # The estimated poles that stay already light their streets.
    for p in standing:
        if p[6].startswith('offroute-light:') and not placed.within(p[1], p[3], 24):
            lit.add(p[1], p[3])
    masts, kerbs = avenues(city, ways, streets, lit, report)
    rows += masts
    poles.update(kerbs)
    poles.update(rows_of_poles(city, ways, streets, lit, report, [r[2:] for r in green]))
    # Last, so that a lamp on a park path never stands in for a street lamp.
    paths_lit = parks(city, green, walk, lit, report)
    poles.update(paths_lit)
    roads = Layer(f for f in ways.near(area) if f.get('highway') in ROAD_WIDTH and main_surface(f))
    # Adjust only guessed rows, after spacing the lamps, so one crossing cannot move a whole street.
    near = row_obstructions(ways.near(area))
    for key in list(poles):
        if key.startswith(ROW):
            edge = row_edge(city, near, poles[key])
            if edge is None:
                del poles[key]
                report['estimated row of poles'] -= 1
            else:
                poles[key] = edge
    report['placed'] = len(poles)+len(rows)
    props, hung = {}, {}
    for ident, ((x, z), y) in poles.items():
        yaw = pole_yaw(roads.nearest(sh.Point(x, z)), x, z)
        props.setdefault(f'{floor(x/T)}_{floor(z/T)}', []).append(
            ['light', round(x, 2), round(y, 2), round(z, 2), round(yaw, 3),
             KERB_SIZE if ident.startswith(KERB) else PARK_SIZE if ident in paths_lit else 1., ident])
    for ident, kind, lamp, anchors in rows:
        hung.setdefault(f'{floor(lamp[0]/T)}_{floor(lamp[2]/T)}', []).append(
            [ident, kind, *(round(float(v), 2) for v in lamp),
             *([round(float(v), 2) for v in a] for a in anchors)])

    def rewrite(key):
        tile, count = read_tile(root, key), Counter()
        before = len(tile['props'])

        def keep(p):
            if p[0] != 'light':
                return True
            if p[6].startswith('offroute-light:'):
                return not placed.within(p[1], p[3], 24)
            return p[6] not in replaced and not p[6].startswith(PLACED)
        kept = [p for p in tile['props'] if keep(p)]
        count['estimated pole replaced'] = sum(p[6].startswith('offroute-light:') for p in tile['props']) - \
            sum(p[6].startswith('offroute-light:') for p in kept)
        if len(kept) == before and key not in props and key not in hung and 'lamps' not in tile:
            return count
        tile['props'] = kept+sorted(props.get(key, []), key=lambda p: p[6])
        tile.pop('lamps', None)
        if key in hung:
            tile['lamps'] = sorted(hung[key])
        pack(root/'tiles'/f'{key}.rc', tile)
        count['tiles'] = 1
        return count
    for count in spread(rewrite, inside, workers, chunk=16):
        report.update(count)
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
