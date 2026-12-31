"""Put the mapped fences and garden walls of the region into the tiles of a finished stage.

It needs no new bake and moves no ground, so it can run on any finished stage, and again on its own result:

    python scripts/fences.py STAGE TILE...      # or --all

A tile gets `enclosures`, rows of [kind, height in cm, tone, line in cm]. The game draws them and stops people at the same
lines. See src/town/streets/fences/. The shape comes from the tags of a fence where it has any, and otherwise from what
stands beside it. A mapped fence opens at gates, ways and doors. What would stand on a road, a track, a platform or a
stair, or twice in one place, is left out, and so is what nobody can be sure of. The report says how much and why.
"""
from collections import Counter, defaultdict
from concurrent.futures import ProcessPoolExecutor
import gzip
import hashlib
import json
from multiprocessing import get_context
import os
from pathlib import Path
import re
import sys

import numpy as np
from rasterio.features import shapes
from scipy.ndimage import binary_dilation, distance_transform_edt, map_coordinates
import shapely as sh
from shapely.ops import substring

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from compiler.geo import GEODATA, T, parts  # noqa: E402
from compiler.layout import (ASPHALT_CYCLE, ASPHALT_WALK, BALLAST, CAST_ROAD, CROSSING, CYCLE, PAVE, ROAD, ROADSETTS, SETT, STOP, TRAM, WATER, metres)
from compiler.layout import STONE as STONE_GROUND  # noqa: E402
from compiler.sources.osm import fences as source_fences  # noqa: E402
from scripts.bridge_rails import unpacked  # noqa: E402
from scripts.city_release_v3 import marker  # noqa: E402
from scripts.compact_tiles import heights  # noqa: E402
from scripts.retaining_walls import Ways, packed, read  # noqa: E402

FIELD = 'enclosures'
# The kinds of a row. Append only, and as in src/town/streets/fences/record.ts.
UNSEEN, PANEL, IRON, BARS, MESH, WOOD, RAILS, RENDER, STONE, BRICK, CONCRETE, PORTAL = range(12)
MASONRY = {RENDER, STONE, BRICK, CONCRETE}
HEIGHT = {PANEL: 1.25, IRON: 1.3, BARS: 1.2, MESH: 1.2, WOOD: 1.1, RAILS: 1.1, RENDER: 1.4, STONE: 1., BRICK: 1.4, CONCRETE: 1.2, PORTAL: 2.3}
TALL, CAGE = 2., 3.  # Round works and railway land, and round a pitch
LOW, HIGH = .35, 4.
TYPES = {'wood': WOOD, 'picket': WOOD, 'paling': WOOD, 'wooden': WOOD, 'wood_panel': WOOD, 'split_rail': RAILS, 'post_and_rail': RAILS, 'pole': RAILS, 'knee_rail': RAILS,
         'railing': BARS, 'metal': BARS, 'metal_bars': BARS, 'bars': BARS, 'steel': BARS, 'wrought_iron': IRON, 'iron': IRON, 'slatted': BARS,
         'chain_link': MESH, 'wire': MESH, 'wire_mesh': MESH, 'mesh': MESH, 'welded_mesh': MESH, 'barbed_wire': MESH, 'metal_mesh': MESH,
         'stone': STONE, 'dry_stone': STONE, 'rock': STONE, 'gabion': STONE, 'granite': STONE, 'brick': BRICK, 'concrete': CONCRETE, 'plaster': RENDER}
KNEE = .5
# Not a thing that stands all year and stops somebody, or drawn already.
NEVER = {'rope', 'chain', 'temporary', 'hedge', 'net', 'electric', 'handrail', 'guard', 'glass', 'plastic', 'silt', 'snow', 'jersey_barrier', 'noise_barrier', 'fabric', 'bollard', 'roof'}

DRIVEN = [ASPHALT_CYCLE, BALLAST, CAST_ROAD, CROSSING, CYCLE, ROAD, ROADSETTS, STOP, TRAM, WATER]
CARRIAGE = [ASPHALT_CYCLE, CAST_ROAD, CROSSING, CYCLE, ROAD, ROADSETTS, STOP, TRAM]
WALKED = [ASPHALT_WALK, PAVE, SETT, STONE_GROUND]
EDGE = .55      # A fence may stand on the rim of a road, so look this far to both sides
TRACK = 2.3     # From the middle of a railway track
TRAMS = 2.2     # and of a tram track, for all that a tram swings out in a bend
ON_BRIDGE, IN_TUNNEL = 2, 8  # Flags of a road in traffic.rc
CARS = 1.6      # and of a road that cars of the game drive
WIDE = 2.6      # and at most from the middle of any mapped way
UNKNOWN = 500.  # metres to the nearest mapped way, beyond which the map of ways has an end rather than a gap
PLATFORM = .4
DECK = 1.2      # Round a bridge, where people step off it
STAIR = .3      # Beside a stair
DOOR = 1.4      # In front of the door of a house
GATE = 1.4
SAME = 1.       # Two lines this close to each other are one fence
NOISE, SHIELD = 1, 2.5  # A wall this close to a noise wall is the same wall, mapped once more
RUN = 2.        # where they run together for so long
HOUSE = .35     # A fence along a house wall this close is the wall
PLACE = 3.      # A place made by hand has fences of its own
DEAD_END = 4.   # A way that ends this far before a fence leads to a gate in it
WALKER = .9     # Half the opening for the people of the game
STEEP, LEDGE = 1.2, 1.2  # Climb in a metre along a fence, and the step across it
SAG, BAY = .2, 1.3  # A bay of a fence is straight, so the ground may not bend more under half of one
KERB = 1.8      # The room for people between the end of a fence and a carriageway
STUB = 1.2
SCRAP, ALONE = 6., 3.5  # Less fence than this goes, if no other fence and no house stands so close to it
MOSTLY = .3     # A fence goes too when less than this share of it is left
STEP = .5
BODY = .32      # As in src/town/buildings/walls.ts
YARD = 12.      # Nobody needs a way into less, in square metres
NEAR = 22.      # A house this close decides the shape of a fence
OLD = 1932
SEAM = .6       # Somebody beside the edge of a tile meets the fence of the next one
SMALL = {'small', 'timber'}
STANDARD = set('version i k factor ground blocked walls buildings plants props paths roads rails edges hPlanes h streets crosswalks shift retaining barriers lamps steps splitGround '
               'quays kerbRuns cycleDashes'.split()) | {FIELD}
LEARNED = {'school', 'kindergarten', 'childcare', 'library', 'community_centre', 'theatre', 'college', 'university', 'museum', 'gallery', 'hospital', 'embassy'}
WORKS = {'industrial', 'railway', 'military', 'depot', 'quarry', 'landfill', 'harbour', 'substation', 'plant', 'prison', 'greenhouse_horticulture'}
FIELDS = {'farmland', 'farmyard', 'meadow', 'animal_keeping', 'horse_riding', 'animal_boarding'}
SOLEMN = {'cemetery', 'grave_yard', 'place_of_worship', 'religious', 'manor', 'castle'}


def local(points):
    return (np.asarray(points, float)-(25497000, 6673000))*(1, -1)


def lines(shape, least=0.):
    return [g for g in parts(shape) if g.geom_type == 'LineString' and g.length > least]


def tall(tag):
    """The height of a fence from its tag, or None."""
    found = re.match(r'\s*(\d+(?:[.,]\d+)?)\s*(cm|m)?\s*$', tag or '')
    if not found:
        return None
    return float(found[1].replace(',', '.'))/(100 if found[2] == 'cm' else 1)


def wanted(tags):
    """Why a mapped fence stays out, or None."""
    if tags.get('barrier') not in source_fences.LINES:
        return 'no fence'
    kinds = {part for k in ('fence_type', 'wall', 'material') for part in re.split(r'[;,]\s*', tags.get(k, ''))}
    if kinds & NEVER or tags.get('temporary', 'no') != 'no':
        return 'light or temporary'
    if (tags.get('layer', '0') != '0' or tags.get('level', '0') != '0' or tags.get('location') in ('underground', 'roof', 'rooftop', 'indoor') or
            any(tags.get(k, 'no') != 'no' for k in ('bridge', 'tunnel', 'indoor', 'covered'))):
        return 'on another level'
    height = tall(tags.get('height'))
    return 'too low' if height is not None and height < LOW else None


class Finder:
    """The nearest of many shapes to a line."""

    def __init__(self, shapes):
        self.shapes = list(shapes)
        self.tree = sh.STRtree(self.shapes)

    def near(self, shape, reach):
        return [self.shapes[n] for n in np.sort(self.tree.query(shape, predicate='dwithin', distance=reach))]


def doubled(line, others, reach=SAME, run=RUN):
    """The parts of a line that run beside another one. Where the two only meet, both stay whole."""
    return sh.union_all([sh.buffer(g, .01) for g in lines(line.intersection(sh.union_all(others).buffer(reach)), run)]) if others else sh.Polygon()


class Open:
    """Where people and cars go, for the whole region, from the map alone."""

    def __init__(self, stage, rows, features):
        city = Path(stage)/'city'
        paths = read(city/'paths.rc')
        self.ways = Ways.mapped(Path(features))
        self.gates = Finder([sh.Point(local(p)[0]).buffer(max(GATE, min(6., tall(t.get('maxwidth') or t.get('width')) or 0))/2)
                             for _, t, p in rows if len(p) == 1 and t.get('barrier') in source_fences.GATES])
        doors = [sh.Point(local(p)[0]) for _, t, p in rows if len(p) == 1 and 'entrance' in t]
        for house in json.loads((city/'fronts.json').read_bytes()).values():
            for front in house:
                a, b = np.reshape(front['wall'], (2, 2))
                doors += [sh.Point(a+(b-a)/np.hypot(*(b-a))*door['x']) for door in front.get('doors', ()) if (b != a).any()]
        self.doors = Finder([p.buffer(DOOR) for p in doors])
        stations = [sh.Point(x, z).buffer(r) for x, z, r in json.loads((Path(stage)/'before/doors.json').read_bytes())]
        self.stations = Finder(stations)
        self.platforms = Finder([*self.platform_shapes(Path(features)), *(
            sh.LineString([(p[0], p[2]) for p in q['points']]).buffer(1.35+q['width']+PLATFORM) for q in paths['platforms'])])
        rails = [sh.LineString([(p[0], p[2]) for p in line['points']]) for line in paths.get('rata', {}).get('lines', ())]
        trams = [sh.LineString([(p[0], p[2]) for p in r['points']]) for r in paths.get('routes', {}).values() if 'points' in r]
        # Long tracks in short pieces, so that a search finds few of them.
        self.railway = Finder([g for line in rails for g in cut(line)])
        self.tracks = Finder([g.buffer(TRACK) for g in self.railway.shapes]+[g.buffer(TRAMS) for line in trams for g in cut(line)])
        self.roads = Finder([g.buffer(CARS) for line in driven_roads(read(city/'traffic.rc')) for g in cut(line)])
        self.decks = Finder([sh.Polygon(d['outline']).buffer(DECK) for d in paths['crossings'] if len(d.get('outline') or ()) > 2])
        self.stairs = Finder([self.ways.tree.geometries[n].buffer(self.ways.half[n]+STAIR, cap_style='flat') for n in np.flatnonzero(self.ways.stairs)])
        self.loops = Finder([sh.LineString([p[:2] for p in loop['points']]) for loop in read(city/'walkers.rc')['loops'] if len(loop['points']) > 1])
        self.ends = self.dead_ends()

    @staticmethod
    def platform_shapes(features):
        with features.open() as rows:
            for row in rows:
                if '"platform"' not in row or row[2] != 'w':
                    continue
                _, tags, points = json.loads(row)
                if tags.get('railway') != 'platform' and tags.get('public_transport') != 'platform' and tags.get('highway') != 'platform':
                    continue
                p = local(points)
                closed = len(p) > 3 and (p[0] == p[-1]).all()
                yield sh.Polygon(p).buffer(PLATFORM) if closed else sh.LineString(p).buffer(1.5)

    def dead_ends(self):
        """The last metres of the ways that end somewhere, drawn out to a fence that may stand there."""
        used = Counter(tuple(p) for line in self.ways.tree.geometries for p in np.round(sh.get_coordinates(line), 2))
        out = []
        for line, half in zip(self.ways.tree.geometries, self.ways.half):
            p = np.round(sh.get_coordinates(line), 2)
            for a, b in ((p[0], p[1]), (p[-1], p[-2])):
                if used[tuple(a)] == 1 and (a != b).any():
                    out.append(sh.LineString([a, a+(a-b)/np.hypot(*(a-b))*DEAD_END]).buffer(min(half, 2.)+.3, cap_style='flat'))
        return Finder(out)

    def cuts(self, line):
        """(reason, shape) of all that a fence must leave open."""
        p = sh.get_coordinates(line)
        wall = np.column_stack((p, np.zeros((len(p), 2))))
        beside = []
        for n in self.ways.tree.query(line, predicate='dwithin', distance=WIDE):
            room = min(WIDE, max(WALKER, self.ways.half[n]))
            if (way := self.ways.tree.geometries[n]).dwithin(line, room):
                beside.append(way.intersection(line.buffer(5)).buffer(room))
        yield 'way', sh.union_all([*self.ways.through(wall), *self.ways.openings(wall), *self.ends.near(line, 0), *beside])
        walkers = [q.buffer(WALKER) for loop in self.loops.near(line, 0) for q in sh.get_parts(sh.centroid(sh.get_parts(loop.intersection(line))))]
        yield 'walkers', sh.union_all(walkers) if walkers else sh.Polygon()
        for name, finder in (('gate', self.gates), ('door', self.doors), ('station', self.stations), ('platform', self.platforms), ('track', self.tracks), ('road', self.roads),
                             ('stair', self.stairs), ('bridge', self.decks)):
            found = finder.near(line, 0)
            if found:
                yield name, sh.union_all(found)


def driven_roads(traffic):
    """The middle of every road on the ground that cars of the game drive. See packedWays in src/life/traffic/flow/map.ts."""
    for _, flags, _, _, _, _, *steps in (*traffic['ways'], *traffic.get('access', ())):
        if not flags & (ON_BRIDGE | IN_TUNNEL):
            yield sh.LineString(np.cumsum(np.reshape(steps, (-1, 2)), axis=0)/10)


def cut(line, length=60.):
    n = max(1, int(np.ceil(line.length/length)))
    return [substring(line, line.length*i/n, line.length*(i+1)/n) for i in range(n)]


def own_points(tile, x, z):
    """Where the places made by hand have something in this tile, and the ways that they stand for."""
    points, ways = [], set()

    def walk(value):
        if isinstance(value, dict):
            for v in value.values():
                walk(v)
        elif isinstance(value, list):
            for a, b in ((0, 1), (0, 2)):
                for n in range(len(value)-b):
                    p, q = value[n+a], value[n+b]
                    if type(p) in (int, float) and type(q) in (int, float) and x <= p <= x+T and z <= q <= z+T:
                        points.append((p, q))
            for v in value:
                walk(v)
        elif isinstance(value, str):
            ways.update(re.findall(r'\bw\d+', value))
    for key in tile.keys()-STANDARD:
        walk(tile[key])
    return points, ways


def sticks_out(p, walked, kerb, toward, ends):
    """Where the end of a fence crosses the pavement to the carriageway. `ends` says which of its two ends stand free."""
    way = np.gradient(p, axis=0)
    way /= np.maximum(np.hypot(*way.T), 1e-6)[:, None]
    out = walked & (kerb < KERB) & (np.abs((toward*way).sum(1)) > .6)
    runs = np.flatnonzero(np.diff(np.r_[False, out, False])).reshape(-1, 2)
    for a, b in runs:
        # A fence that turns at the pavement and goes on along it stays whole.
        if not (a == 0 and ends[0] or b == len(p) and ends[1]):
            out[a:b] = False
    return out


def look(job):
    """What the ground, the houses and the walls of one tile leave of the fences in it."""
    path, i, k, found = job
    tile = read(path)
    x0, z0 = i*T, k*T
    box = sh.box(x0, z0, x0+T, z0+T)
    f = tile['factor']
    ground = np.frombuffer(b64(tile['ground']), 'u1').reshape(T*f+2, T*f+2)
    h = heights(tile)/100
    kerb, at = distance_transform_edt(~np.isin(ground, CARRIAGE), return_indices=True)
    houses = {name: sh.make_valid(sh.Polygon(rings[0])) for name, rings, *_ in tile.get('walls', []) if name[0] == 'b' and name != 'boulder'}
    bodies = [sh.make_valid(sh.Polygon(rings[0])) for name, rings, *_ in tile.get('walls', []) if name[0] != 'b' and len(rings[0]) > 2]
    made = [sh.LinearRing(rings[0]) for name, rings, *_ in tile.get('walls', []) if not re.match(r'b|rw|nw', name) and len(rings[0]) > 2]
    retaining = [(sh.LineString(np.reshape(row[1], (-1, 4))[:, :2]), len(row) > 2 and bool(row[2])) for row in tile.get('retaining', []) if len(row[1]) > 7]
    guards = [sh.LineString(unpacked(row, i, k)) for row in tile.get('barriers', []) if row[0] != NOISE]
    noise = [sh.LineString(unpacked(row, i, k)) for row in tile.get('barriers', []) if row[0] == NOISE]
    guards += [sh.LineString([(row[2][0], row[2][2]), (row[3][0], row[3][2])]) for row in tile.get('quays', []) if row[4]]
    points, ways = own_points(tile, x0, z0)
    place = sh.MultiPoint(points).buffer(PLACE) if points else None

    def cell(p):
        q = np.clip(((p-(x0, z0))*f).astype(int), 0, T*f-1)+1
        return q[:, 1], q[:, 0]

    def ident(p):
        return ground[cell(p)]

    def level(p):
        q = np.clip(p-(x0, z0), 0, T)
        return map_coordinates(h, q.T[::-1], order=1)
    out, gone, wet = [], Counter(), False
    others = sh.STRtree([sh.LineString(points) for *_, points in found])
    for n_own, (n, name, masonry, points) in enumerate(found):
        whole = sh.LineString(points)
        if name in ways:
            gone['made by hand'] += whole.length
            continue
        rest = whole
        same = [*guards, *made, *(g for g, railed in retaining if railed or masonry)]
        near = [q for q in houses.values() if q.dwithin(whole, HOUSE)]
        for why, shape in (('made by hand', place), ('drawn already', doubled(whole, [g for g in same if g.dwithin(whole, SAME)])),
                           ('drawn already', doubled(whole, [g for g in noise if g.dwithin(whole, SHIELD)], SHIELD)),
                           ('house', sh.union_all([*near, doubled(whole, near, HOUSE, 1.5)]) if near else None)):
            if shape is not None and not shape.is_empty:
                before, rest = rest.length, rest.difference(shape)
                gone[why] += before-rest.length
        for line in lines(rest, .05):
            s = np.linspace(0, line.length, max(2, int(np.ceil(line.length/STEP))+1))
            p = sh.get_coordinates(sh.line_interpolate_point(line, s))
            way = np.gradient(p, axis=0)
            side = np.column_stack((-way[:, 1], way[:, 0]))/np.maximum(np.hypot(*way.T), 1e-6)[:, None]*EDGE
            kinds = np.array([ident(q) for q in (p, p+side, p-side)])
            y, left, right = level(p), level(p+side), level(p-side)
            wet |= bool((kinds == WATER).any())
            water = binary_dilation(kinds[0] == WATER)
            driven = np.isin(kinds, DRIVEN).all(0) & ~water
            climb = np.abs(np.gradient(y, s)) > STEEP if len(s) > 1 else np.zeros(len(s), bool)
            bend = y-(np.interp(s-BAY, s, y)+np.interp(s+BAY, s, y))/2
            slope = (climb | (np.abs(left-right) > LEDGE) | (np.abs(bend) > SAG) & (s > BAY) & (s < line.length-BAY)) & ~driven & ~water
            c = cell(p)
            toward = np.column_stack((at[1][c]-c[1], at[0][c]-c[0])).astype(float)
            toward /= np.maximum(np.hypot(*toward.T), 1e-6)[:, None]
            ends = [bool((np.abs(q-(x0, z0)) > .02).all() and (np.abs(q-(x0+T, z0+T)) > .02).all()) and
                    not any(o != n_own for o in others.query(sh.Point(q), predicate='dwithin', distance=.3)) for q in (p[0], p[-1])]
            across = sticks_out(p, np.isin(kinds[0], WALKED), kerb[c]/f, toward, ends) & ~driven & ~water
            step = line.length/(len(s)-1)
            for why, mask in (('water', water), ('road or yard of asphalt', driven), ('slope', slope), ('across a pavement', across & ~slope)):
                gone[why] += float(mask.sum())*step
            bad = water | driven | slope | across
            for a, b in np.flatnonzero(np.diff(np.r_[False, ~bad, False])).reshape(-1, 2):
                if b-a > 1:
                    out.append((n, np.round(sh.get_coordinates(substring(line, s[a], s[b-1])), 2)))
    sea = []
    if wet:
        for shape, value in shapes((ground[1:-1, 1:-1] == WATER).astype('u1'), connectivity=8):
            if value:
                sea.append(sh.make_valid(sh.Polygon(np.array(shape['coordinates'][0])/f+(x0, z0)).simplify(.4)))
    town = []
    for b in tile.get('buildings', []):
        if b['id'] in houses:
            town.append((b['id'], b.get('kind'), b.get('year')))
    bodies += [g.intersection(box) for g in sea]
    return (i, k), out, dict(gone), {name: sh.to_wkb(g) for name, g in houses.items()}, [sh.to_wkb(g) for g in bodies], town


def b64(text):
    from base64 import b64decode
    return b64decode(text)


class Setting:
    """What stands beside a fence."""

    def __init__(self, rows, houses, town):
        self.places, self.names = [], []
        for _, tags, points in rows:
            found = {tags.get(k) for k, names in source_fences.PLACES.items() if tags.get(k) in names}
            if not found or tags.get('barrier') in source_fences.LINES and not found-{'parking'}:
                continue
            p = local(points)
            if len(p) == 1:
                if not found & (LEARNED | {'place_of_worship'}):
                    continue
                shape = sh.Point(p[0]).buffer(15)
            else:
                shape = sh.make_valid(sh.Polygon(p)) if len(p) > 3 else sh.LineString(p)
            self.places.append(shape)
            self.names.append(found)
        self.tree = sh.STRtree(self.places)
        self.ids = [n for n in houses if houses[n].area > 45]
        self.houses, self.town = sh.STRtree([houses[n] for n in self.ids]), town

    def around(self, line):
        """How much of a fence each kind of place or house has beside it, 0 to 1."""
        spots = sh.line_interpolate_point(line, np.linspace(0, line.length, max(3, int(line.length/6))))
        share = Counter()
        at, hit = self.tree.query(spots, predicate='dwithin', distance=2.5)
        for spot in range(len(spots)):
            for name in set().union(*(self.names[n] for n in hit[at == spot])) if (at == spot).any() else ():
                share[name] += 1/len(spots)
        rim, shape = self.tree.query(spots, predicate='dwithin', distance=4.)
        on = {s for s, n in zip(rim, shape) if 'pitch' in self.names[n] and self.places[n].boundary.dwithin(spots[s], 4.)}
        share['rim of a pitch'] = len(on)/len(spots)
        at, hit = self.houses.query_nearest(spots, max_distance=NEAR, all_matches=False)
        for n in hit:
            kind, year = self.town.get(self.ids[n], (None, None))
            share['small' if kind in SMALL else 'old' if year and year <= OLD else 'house'] += 1/len(spots)
        return share


def shape_of(tags, share):
    """The kind and the height of a fence."""
    kinds = [part for k in ('fence_type', 'wall', 'material') for part in re.split(r'[;,]\s*', tags.get(k, ''))]
    kind = next((TYPES[part] for part in kinds if part in TYPES), None)
    masonry = tags['barrier'] == 'wall'
    height = tall(tags.get('height'))

    def much(names, least=.5):
        return sum(share[n] for n in names) >= least
    works, old = much(WORKS), share['old'] >= .4
    if masonry and kind not in MASONRY:
        kind = None
    if kind == BARS and old:
        kind = IRON
    known = kind is not None
    if kind is None and masonry:
        kind = CONCRETE if works else STONE if much(SOLEMN | FIELDS) or share['small'] >= .5 else RENDER
    elif kind is None:
        kind = (MESH if share['rim of a pitch'] >= .5 or works else PANEL if old and much(LEARNED, .3) else IRON if old or much(SOLEMN) else
                RAILS if much(FIELDS) else MESH if much(LEARNED | {'playground', 'dog_park', 'sports_centre', 'stadium'}) else WOOD if share['small'] >= .4 else MESH)
    if height is None:
        height = HEIGHT[kind]
        if kind == MESH:
            height = CAGE if share['rim of a pitch'] >= .5 else TALL if works else height
        elif 'knee_rail' in kinds:
            height = KNEE
    return kind, min(HIGH, height), known


def solid(line, kind):
    return line.buffer(BODY+(.15 if kind in MASONRY else 0))


def yards(pieces, others, open_ways, report):
    """Openings into every yard that the fences would close. `pieces` are (line, kind), `others` what stands there anyway.

    The ground falls into parts, with the fences between them. The shortest set of new gates joins all parts to the
    outside, each where a way or a door is nearest. Returns the gates, and the pieces that shut a yard where no gate helps."""
    bodies = [solid(line, kind) for line, kind in pieces]+[g.buffer(BODY) for g in others]
    if not pieces:
        return [], set()
    tree, owner = sh.STRtree(bodies), list(range(len(bodies)))

    def root(n):
        while owner[n] != n:
            owner[n] = owner[owner[n]]
            n = owner[n]
        return n
    for a, b in zip(*tree.query(bodies, predicate='intersects')):
        owner[root(a)] = root(b)
    groups = defaultdict(list)
    for n in range(len(bodies)):
        groups[root(n)].append(n)
    gates, shut = [], set()
    for members in groups.values():
        mine = [n for n in members if n < len(pieces)]
        if not mine:
            continue
        whole = sh.union_all([bodies[n] for n in members])
        rooms = [sh.Polygon(r) for g in parts(whole) if g.geom_type == 'Polygon' for r in g.interiors]
        if not rooms:
            continue
        find, outside, inside = sh.STRtree(rooms), len(rooms), np.array([r.area for r in rooms])
        sides = []
        for n in mine:
            line = pieces[n][0]
            if line.length < GATE+.4:
                continue
            s = np.arange(GATE/2+.2, line.length-GATE/2-.19, 1.) if line.length > GATE+1.4 else np.array([line.length/2])
            p = sh.get_coordinates(sh.line_interpolate_point(line, s))
            q = sh.get_coordinates(sh.line_interpolate_point(line, s+.1))
            u = (q-p)/np.maximum(np.hypot(*(q-p).T), 1e-6)[:, None]
            reach = BODY+(.15 if pieces[n][1] in MASONRY else 0)+.15
            both = []
            for sign in (1, -1):
                spots = sh.points(p+np.column_stack((-u[:, 1], u[:, 0]))*reach*sign)
                room = np.full(len(s), outside)
                at, hit = find.query(spots, predicate='within')
                room[at] = hit
                room[sh.intersects(whole, spots)] = -1
                both.append(room)
            for m in np.flatnonzero((both[0] != both[1]) & (both[0] >= 0) & (both[1] >= 0)):
                spot = sh.Point(p[m])
                cost = open_ways.ways.tree.query_nearest(spot, return_distance=True, all_matches=False)[1]
                door = open_ways.doors.tree.query_nearest(spot, return_distance=True, all_matches=False)[1]
                rail = len(open_ways.railway.tree.query(spot, predicate='dwithin', distance=8.))
                sides.append((min(float(cost[0]) if len(cost) else 99., float(door[0]) if len(door) else 99.)+(200 if rail else 0),
                              round(p[m][0], 2), round(p[m][1], 2), n, s[m], both[0][m], both[1][m]))
        joined = list(range(len(rooms)+1))

        def part(n):
            while joined[n] != n:
                n = joined[n]
            return n
        for cost, _, _, n, s, a, b in sorted(sides):
            small = min(inside[r] for r in (a, b) if r != outside)
            if part(a) == part(b) or small < YARD:
                continue
            joined[part(a)] = part(b)
            gates.append((n, s))
        for r in range(len(rooms)):
            if inside[r] >= YARD and part(r) != part(outside):
                near = {n for n in mine if pieces[n][0].dwithin(rooms[r], BODY+.2)}
                shut |= near
                report['yards cleared of a fence' if near else 'yards closed by houses'] += 1
    return gates, shut


def left_over(pieces, owners, whole, houses):
    """The pieces that make no fence any more: a few metres on their own, and the rest of a fence that is mostly gone."""
    group, tree = list(range(len(pieces))), sh.STRtree(pieces)

    def root(n):
        while group[n] != n:
            group[n] = group[group[n]]
            n = group[n]
        return n
    for a, b in zip(*tree.query(pieces, predicate='dwithin', distance=ALONE)):
        group[root(a)] = root(b)
    together, stands, left = Counter(), set(), Counter()
    for n, g in enumerate(pieces):
        together[root(n)] += g.length
        left[owners[n]] += g.length
    for n in tree.query(houses, predicate='dwithin', distance=.6)[1] if houses else ():
        stands.add(root(n))
    return {n for n in range(len(pieces)) if together[root(n)] < SCRAP and root(n) not in stands or left[owners[n]] < MOSTLY*whole[owners[n]].length}


def encode(line, i, k):
    c = np.rint((sh.get_coordinates(line)-(i*T, k*T))*100).astype(int)
    c = c[np.r_[True, (np.diff(c, axis=0) != 0).any(1)]]
    if len(c) < 2:
        return None
    c[1:] -= c[:-1].copy()
    return c.ravel().tolist()


def rows_of(pieces):
    """The rows of every tile. A tile also knows the first steps of the fences beyond its edge, without drawing them."""
    out = defaultdict(list)
    for line, kind, height, tone in pieces:
        line = line.simplify(.03)
        x0, z0, x1, z1 = line.buffer(SEAM).bounds
        for i in range(int(x0//T), int(x1//T)+1):
            for k in range(int(z0//T), int(z1//T)+1):
                box = sh.box(i*T, k*T, i*T+T, k*T+T)
                inside = line.intersection(box)
                for g in lines(sh.line_merge(inside) if inside.geom_type == 'MultiLineString' else inside, .1):
                    if (row := encode(g, i, k)):
                        out[i, k].append([kind, round(height*100), tone, row])
                if kind == PORTAL:
                    continue
                for g in lines(line.intersection(box.buffer(SEAM, join_style='mitre')).difference(box), .05):
                    if (row := encode(g, i, k)):
                        out[i, k].append([UNSEEN, round(height*100), 0, row])
    return {key: sorted(rows, key=json.dumps) for key, rows in out.items()}


def plan(stage, names, folder, jobs=2):
    """The rows of the named tiles, and a report of what stands and what stays out."""
    stage, report = Path(stage), Counter()
    rows = source_fences.read(folder)
    cells = {tuple(map(int, c.split('_'))) for c in json.loads((stage/'city/city.json').read_bytes())['cells']}
    names = {tuple(map(int, n.split('_'))) for n in names}
    wide = {(i+a, k+b) for i, k in names for a in (-1, 0, 1) for b in (-1, 0, 1)} & cells
    area = sh.union_all([sh.box(i*T, k*T, i*T+T, k*T+T) for i, k in wide])
    sh.prepare(area)
    openings = Open(stage, rows, Path(folder)/'features.jsonl')
    fences, kept = [], []
    # A wall goes before a fence in the same place, and otherwise the older one.
    for name, tags, points in sorted(rows, key=lambda r: (r[1].get('barrier') != 'wall', int(r[0][1:]))):
        if tags.get('barrier') not in source_fences.LINES or len(points) < 2:
            continue
        line = sh.LineString(local(points)).intersection(area) if not area.contains(whole := sh.LineString(local(points))) else whole
        if line.is_empty or line.length < STUB:
            continue
        report['mapped'] += line.length
        if (why := wanted(tags)):
            report['out: '+why] += line.length
            continue
        fences.append((name, tags, line))
    alone = sum(not len(openings.ways.tree.query(line, predicate='dwithin', distance=UNKNOWN)) for *_, line in fences)
    if alone > 10+len(fences)/50:
        raise SystemExit(f'{alone} of {len(fences)} fences have no mapped way near them. features.jsonl does not reach as far as fences.jsonl.')
    tree = sh.STRtree([line for *_, line in fences])
    jobs_of, gaps = defaultdict(list), {}
    for n, (name, tags, line) in enumerate(fences):
        rest = line
        earlier = [fences[m][2] for m in tree.query(line, predicate='dwithin', distance=SAME/2) if m < n]
        cuts = [('mapped twice', doubled(line, earlier, SAME/2))]
        for g in lines(line):
            cuts += openings.cuts(g)
        for why, shape in cuts:
            if not shape.is_empty:
                before, rest = rest.length, rest.difference(shape)
                report['out: '+why] += before-rest.length
        for g in lines(rest, .05):
            x0, z0, x1, z1 = g.bounds
            for i in range(int(x0//T), int(x1//T)+1):
                for k in range(int(z0//T), int(z1//T)+1):
                    if (i, k) in wide:
                        for q in lines(g.intersection(sh.box(i*T, k*T, i*T+T, k*T+T)), .05):
                            jobs_of[i, k].append((n, name, tags['barrier'] == 'wall', np.round(sh.get_coordinates(q), 2)))
    houses, bodies, town, left = {}, [], {}, defaultdict(list)
    # The houses beside a tile without a fence count too, but no more than its neighbours.
    todo = [(stage/f'city/tiles/{i}_{k}.rc', i, k, jobs_of.get((i, k), [])) for i, k in sorted(wide)
            if any((i+a, k+b) in jobs_of for a in (-1, 0, 1) for b in (-1, 0, 1))]
    with ProcessPoolExecutor(jobs, mp_context=get_context('spawn')) as pool:
        for _, found, gone, own, other, people in pool.map(look, todo, chunksize=8):
            for n, p in found:
                left[n].append(sh.LineString(p))
            for why, length in gone.items():
                report['out: '+why] += length
            houses.update({name: sh.from_wkb(g) for name, g in own.items()})
            bodies += [sh.from_wkb(g) for g in other]
            town.update({name: (kind, year) for name, kind, year in people})
    setting, pieces, about = Setting(rows, houses, town), [], []
    for n, found in sorted(left.items()):
        name, tags, _ = fences[n]
        merged = lines(sh.line_merge(sh.union_all(found)), STUB)
        report['out: stub'] += sum(g.length for g in found)-sum(g.length for g in merged)
        if not merged:
            continue
        kind, height, known = shape_of(tags, setting.around(sh.MultiLineString(merged)))
        for g in merged:
            pieces.append((g, kind))
            about.append((n, height, int(name[1:]) % 97))
        report[f'shape from {"tags" if known else "the setting"}'] += sum(g.length for g in merged)
    gates = defaultdict(list)
    found, shut = yards(pieces, [*houses.values(), *bodies], openings, report)
    for n, s in found:
        gates[n].append(s)
    report['yards opened'] = len(found)
    done, owners, ends = [], [], defaultdict(list)
    for m, ((line, kind), (n, height, tone)) in enumerate(zip(pieces, about)):
        if m in shut:
            report['out: shuts a yard'] += line.length
            continue
        rest = line
        for s in gates[m]:
            rest = rest.difference(line.interpolate(s).buffer(GATE/2))
        for g in lines(rest):
            if g.length < STUB:
                report['out: stub'] += g.length
                continue
            done.append((g, kind, height, tone))
            owners.append(n)
            report['kind '+NAMES[kind]] += g.length
            report['drawn'] += g.length
            if kind == PANEL:
                ends[n].append(g)
    scraps = left_over([g for g, *_ in done], owners, [line for *_, line in fences], list(houses.values()))
    for m in scraps:
        report['out: scrap'] += done[m][0].length
        report['drawn'] -= done[m][0].length
        report['kind '+NAMES[done[m][1]]] -= done[m][0].length
    done = [row for m, row in enumerate(done) if m not in scraps]
    for n, found in ends.items():
        found = [g for g in found if any(g is row[0] for row in done)]
        done += [(g, PORTAL, HEIGHT[PORTAL], 0) for g in portals(fences[n][2], found)]
    result = rows_of(done)
    return {key: result.get(key, []) for key in names & cells}, report


NAMES = ['unseen', 'panel', 'iron', 'bars', 'mesh', 'wood', 'rails', 'render', 'stone', 'brick', 'concrete', 'portal']


def portals(line, pieces):
    """The gate of an old school or museum: two tall posts with a beam, where its fence opens for people only."""
    out = []
    for g in lines(line):
        s = sorted(tuple(sorted(g.project(sh.Point(p.coords[e])) for e in (0, -1))) for p in pieces if p.dwithin(g, .02))
        for (_, a), (b, _) in zip(s, s[1:]):
            if 1. < b-a < 3.2 and sh.LineString([g.interpolate(a), g.interpolate(b)]).length > .98*(b-a):
                out.append(substring(g, a, b))
    return out


def put(job):
    path, rows = job
    data = gzip.decompress(path.read_bytes())
    if not rows and f'"{FIELD}"'.encode() not in data:
        return None
    tile = json.loads(data)
    if tile.get(FIELD, []) == rows:
        return None
    tile.pop(FIELD, None)
    if rows:
        tile[FIELD] = rows
    # A trial shares its files with the stage, so never write into one.
    part, raw = path.with_suffix('.part'), packed(tile)
    part.write_bytes(raw)
    os.replace(part, path)
    return f'tiles/{path.name}', hashlib.sha256(raw).hexdigest()


def apply(stage, names, jobs=2, folder=GEODATA/'osm'):
    """Write the fences of the named tiles into a stage. Returns the tiles changed and the report."""
    stage = Path(stage)
    rows, report = plan(stage, names, folder, jobs)
    release = json.loads((stage/'release.json').read_bytes())
    todo = [(stage/f'city/tiles/{i}_{k}.rc', found) for (i, k), found in sorted(rows.items())]
    with ProcessPoolExecutor(jobs, mp_context=get_context('spawn')) as pool:
        changed = dict(filter(None, pool.map(put, todo, chunksize=16)))
    release['files'].update(changed)
    part = stage/'release.part'
    part.write_bytes(marker(release['files']))
    os.replace(part, stage/'release.json')
    return len(changed), report


def told(report):
    return '\n'.join(f'  {name}: {n/1000:.1f} km' if name in ('mapped', 'drawn') or name.startswith(('out', 'kind', 'shape')) else f'  {name}: {n:.0f}'
                     for name, n in sorted(report.items()))


def main():
    stage, names = Path(sys.argv[1]), sys.argv[2:]
    if names == ['--all']:
        names = json.loads((stage/'city/city.json').read_bytes())['cells']
    changed, report = apply(stage, names)
    print(changed, 'tiles with other fences\n'+told(report))


if __name__ == '__main__':
    main()
