"""Give the mapped guard rails of bridges to their decks, and keep all of them out of the way of trams and trains.

The bake leaves every guard rail on the ground. A rail that belongs to a bridge
would then bar the road or the track below. This runs on a finished stage, when
the decks have their final heights:

    python scripts/bridge_rails.py STAGE

A deck draws its own railing along most of its rim, and there the mapped rail
goes. Elsewhere the rail stands on the deck. A rail that passes below a bridge
stays on the ground.

A rail or a noise wall on the ground opens where a mapped street, path or stair
goes through it. What is left of a noise wall gets an outline that stops people.
A second run changes nothing.
"""
from functools import lru_cache
import gzip
import hashlib
import json
import os
from pathlib import Path
import sys

import numpy as np
import shapely as sh
import shapely.ops

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from compiler.geo import GEODATA, T, pack, parts  # noqa: E402
from compiler.layout import PATH_WIDTH, ROAD_WIDTH, width  # noqa: E402
from compiler.regional_rail import ground  # noqa: E402
from scripts.city_release_v3 import marker  # noqa: E402
from scripts.retaining_walls import Ways, parted  # noqa: E402

BESIDE = 3.  # The map draws a guard rail up to this far outside the deck
ON = .6  # And a noise wall this far. Others follow the street beside the bridge
WITHIN = 1.5  # A rail this close to the railing of the deck is the same one
ALONG = .9  # Cosine between a rail and the bridge that carries it
DRIFT = .5  # One that crosses more of the width of a deck than this passes below it
LEVEL = 1.  # Decks side by side closer in height than this share a railing
STEP = 2.
SHORT = .5
STUB = 3.  # On a deck a shorter piece only fills an opening in the railing
TRAM = 1.6  # From the middle of a tram track to a rail
DOOR = 2.7  # At a stop, so that people can get out
TRAIN = 6.  # From the middle of a railway track to a rail that crosses it, which belongs to a road above
BETWEEN = 15.  # Half the distance between two such tracks across which no piece of the rail stays
INTO = 6.  # A rail this far inside the mouth of a tunnel can still stand in the way
OUTSIDE = 4.  # The level of the way is read this far in front of the mouth
FLOOR = 1.  # Ground less than this above that level is the floor of the way, not the street over it
THICK = .1  # Half a noise wall
NOISE = 'nw'  # Outlines of noise walls start with this
UNDER, OVER = 1., 3.5  # A rail this far below or above the track does not touch the tram


def lines(shape):
    return [g for g in parts(shape) if g.geom_type == 'LineString' and g.length >= SHORT]


def longer(line, reach):
    """The line with both ends drawn out. A rail is cut at the edge of a tile, and the track can lie just past it."""
    p = sh.get_coordinates(sh.remove_repeated_points(line))
    a, b = p[0]-p[1], p[-1]-p[-2]
    return sh.LineString([p[0]+a/np.hypot(*a)*reach, *p, p[-1]+b/np.hypot(*b)*reach])


class Deck:
    def __init__(self, row):
        self.shape = sh.Polygon(row['outline']).buffer(0)
        self.axis = row['axis']
        spans = [(a, b) for rim in (row['rim'], *row.get('flanks', ())) for a, b in zip(rim, rim[1:])
                 if (a[0], a[2]) != (b[0], b[2])]
        self.a, self.b = (np.array([s[n][:3] for s in spans], float) for n in (0, 1))
        self.railing = sh.union_all([sh.LineString((a[:3:2], b[:3:2])) for a, b in spans if a[3]])

    @lru_cache
    def zone(self, reach):
        """Where a rail along the bridge is the bridge's own. Not past its ends."""
        x, z, u, w, length = self.axis[:5]
        middle = sh.LineString([(x, z), (x+u*length, z+w*length)])
        return self.shape.buffer(reach).intersection(middle.buffer(60, cap_style='flat'))

    @lru_cache
    def railed(self):
        """Where the deck's own railing replaces a mapped one."""
        return self.railing.buffer(WITHIN).union(self.railing.buffer(BESIDE+WITHIN).difference(self.shape))

    def along(self, line):
        """Whether a rail runs along the bridge, not below it at a slant."""
        (x, z), (u, w, length) = np.subtract(line.coords[-1], line.coords[0]), self.axis[2:5]
        return abs(x*u+z*w) > ALONG*np.hypot(x, z) and abs(x*w-z*u) < DRIFT*self.shape.area/length

    def height(self, points):
        """Height of the nearest place on the rim, which is what the game draws."""
        a, d = self.a[:, ::2], (self.b-self.a)[:, ::2]
        t = np.clip((((points[:, None]-a)*d).sum(2))/(d*d).sum(1), 0, 1)
        n = np.hypot(*np.moveaxis(a+t[..., None]*d-points[:, None], 2, 0)).argmin(1)
        return self.a[n, 1]+t[np.arange(len(n)), n]*(self.b-self.a)[n, 1]

    def carry(self, line):
        """A line on the deck with its heights. Points beside the deck move to its edge."""
        inner, points = self.shape.buffer(-.15), sh.get_coordinates(line.segmentize(STEP))
        if not inner.is_empty:
            points = sh.get_coordinates(sh.get_point(sh.shortest_line(inner, sh.points(points)), 0))
        return points, self.height(points)


class Trams:
    """The room that trams and trains need along their tracks."""

    def __init__(self, paths, height):
        self.height = height
        self.pieces = []  # (track, room beside it, height of the rails, whether trains run there)
        stops = {}
        for p in paths.get('platforms', ()):
            stops.setdefault(p['track'], []).append((p['start'], p['end']))
        for key, route in paths.get('routes', {}).items():
            if 'points' in route:
                self.add(route['points'], stops.get(key, ()), route.get('vehicle') == 'sm5')
        # Freight, sidings and the depot.
        for line in paths.get('rata', {}).get('lines', ()):
            self.add(line['points'], (), True)
        self.tree = sh.STRtree([p[0] for p in self.pieces])

    def add(self, points, stops, train):
        p = np.asarray(points, float)[:, :3]
        s = np.r_[0, np.cumsum(np.hypot(*np.diff(p[:, ::2], axis=0).T))]
        at = np.unique(np.r_[np.searchsorted(s, np.arange(0, s[-1], 10.)), len(s)-1])
        for a, b in zip(at, at[1:]):
            stop = any(start < s[b] and end > s[a] for start, end in stops)
            room = TRAIN if train else DOOR if stop else TRAM
            self.pieces.append((sh.LineString(p[a:b+1, ::2]), room, p[a:b+1, 1].mean(), train))

    def clear(self, points, heights):
        """Pieces of a rail that leave the trams their room."""
        line = sh.LineString(points)
        blocked, railway, onward = [], [], longer(line, TRAIN)
        for n in self.tree.query(line, predicate='dwithin', distance=TRAIN):
            track, room, level, train = self.pieces[n]
            # Along a railway a rail belongs to the road beside it and stays.
            if train and not track.intersects(onward):
                continue
            strip = track.buffer(room)
            part = strip.intersection(line)
            if part.length < .1:
                continue
            q = sh.get_coordinates(part)[0]
            y = self.height(*q) if heights is None else heights[np.hypot(*(points-q).T).argmin()]
            if -UNDER < y-level < OVER:
                (railway if train else blocked).append(strip)
        if railway:
            blocked.append(sh.union_all(railway).buffer(BETWEEN).buffer(-BETWEEN))
        if not blocked:
            return [(points, heights)]
        out = []
        for g in lines(line.difference(sh.union_all(blocked))):
            q = sh.get_coordinates(g)
            out.append((q, None if heights is None else np.interp(
                sh.line_locate_point(line, sh.points(q)),
                sh.line_locate_point(line, sh.points(points)), heights)))
        return out


def mouths(source):
    """The first metres of every mapped tunnel for people or cars where an open way leads in, with half its width."""
    tunnels, ends = [], set()
    with Path(source).open() as rows:
        for row in rows:
            if row[2] != 'w' or '"highway"' not in row:
                continue
            _, tags, points = json.loads(row)
            kind = tags.get('highway', '').removesuffix('_link')
            if len(points) < 2 or kind not in PATH_WIDTH and kind not in ROAD_WIDTH or tags.get('indoor', 'no') != 'no':
                continue
            if tags.get('tunnel', 'no') in ('no', 'building_passage'):
                ends.update(map(tuple, (points[0], points[-1])))
            else:
                tunnels.append((points, width(tags, kind)/2))
    out = []
    for points, half in tunnels:
        for way in (points, points[::-1]):
            if tuple(way[0]) in ends:
                line = sh.LineString((np.asarray(way)-(25497000, 6673000))*(1, -1))
                out.append((sh.ops.substring(line, 0, INTO), half))
    return out


class Openings:
    """Where people and cars go through what stands on the ground."""

    def __init__(self, ways=None, tunnels=(), height=None):
        self.ways, self.height = ways or Ways(), height
        self.tunnels = [Ways([line], [half]) for line, half in tunnels]
        self.tree = sh.STRtree([line for line, _ in tunnels])

    def floor(self, line, p):
        """Whether the ground at a place is the floor of the tunnel that starts there."""
        a, b = np.array(line.coords[:2])
        front = a-(b-a)/np.hypot(*(b-a))*OUTSIDE
        return self.height(p.x, p.y)-self.height(*front) < FLOOR

    def pieces(self, points):
        """What is left of a rail or a noise wall."""
        wall, line = np.column_stack((points, np.zeros((len(points), 2)))), sh.LineString(points)
        gaps = self.ways.through(wall)
        for n in self.tree.query(line, predicate='intersects'):
            mouth = self.tree.geometries[n]
            if self.floor(mouth, mouth.intersection(line).centroid):
                gaps += self.tunnels[n].through(wall)
        return [p[:, :2] for p in parted(wall, gaps)] if gaps else [points]


def outlines(barriers, i, k):
    """The bodies of the noise walls on the ground, as rows for the outlines that stop people."""
    out = []
    for row in barriers:
        if row[0] == 1 and len(row) < 4:
            body = sh.LineString(unpacked(row, i, k)).buffer(THICK, cap_style='flat', join_style='mitre')
            out += [[f'{NOISE}{i}_{k}_{len(out)+n}', [np.round(r.coords[:-1], 2).tolist() for r in (g.exterior, *g.interiors)]]
                    for n, g in enumerate(parts(body))]
    return out


def settle(line, decks, tree, noise=False):
    """Pieces of a rail or noise wall as (points, heights). The heights are None on the ground."""
    reach = ON if noise else BESIDE
    near = sorted(tree.query(line, predicate='dwithin', distance=reach), key=lambda n: decks[n].shape.distance(line))
    rest, out = [line], []
    # What stands on a deck belongs there, whatever other deck is near.
    for wide in (0, reach):
        for deck in (decks[n] for n in near):
            zone, left = deck.zone(wide), []
            for piece in rest:
                own = [g for g in lines(piece.intersection(zone)) if deck.along(g)]
                if not own:
                    left.append(piece)
                    continue
                left += lines(piece.difference(sh.union_all([g.buffer(.01) for g in own])))
                out += [deck.carry(g) for part in own for g in ([part] if noise else lines(bare(part, deck, near, decks)))]
            rest = left
    return [(sh.get_coordinates(g), None) for g in rest]+out


def bare(line, deck, near, decks):
    """What is left of a rail where neither its deck nor one beside it has a railing."""
    line = line.difference(deck.railed())
    for other in (decks[n] for n in near):
        if other is not deck and line.length:
            spot = sh.get_coordinates(sh.line_interpolate_point(line if line.geom_type == 'LineString' else line.geoms[0], [0]))
            if abs(other.height(spot)-deck.height(spot))[0] < LEVEL:
                line = line.difference(other.railing.buffer(WITHIN))
    return line


def same(row, pieces, i, k):
    """Whether a row already is what the rules make of it."""
    if len(pieces) != 1 or (len(row) > 3) != (pieces[0][1] is not None):
        return False
    old, (points, heights) = unpacked(row, i, k), pieces[0]
    if sh.hausdorff_distance(sh.LineString(old), sh.LineString(points)) > .05:
        return False
    s = [sh.line_locate_point(sh.LineString(old), sh.points(p)) for p in (points, old)]
    return heights is None or np.abs(np.interp(*s, np.array(row[3])/100)-heights).max() < .05


def unpacked(row, i, k):
    return np.cumsum(np.reshape(row[2], (-1, 2)), 0)/100+(i*T, k*T)


def rows(barriers, i, k, decks, tree, trams, openings=None):
    """The rows of one tile. A rail that moved onto a deck can meet its railing there, so go on until nothing changes."""
    openings = openings or Openings()
    for _ in range(5):
        before, barriers = barriers, once(barriers, i, k, decks, tree, trams, openings)
        if barriers == before:
            break
    return barriers


def once(barriers, i, k, decks, tree, trams, openings):
    out = []
    for row in barriers:
        line = sh.LineString(unpacked(row, i, k))
        pieces = [p for piece in settle(line, decks, tree, row[0] == 1) for p in trams.clear(*piece)]
        pieces = [p for q, y in pieces for p in ([(q, y)] if y is not None else ((o, None) for o in openings.pieces(q)))]
        if same(row, pieces, i, k):
            out.append(row)
            continue
        for q, y in pieces:
            if sh.LineString(q).length < (SHORT if y is None else STUB):
                continue
            c = np.rint((q-(i*T, k*T))*100).astype(int)
            c[1:] -= c[:-1].copy()
            out.append([*row[:2], c.ravel().tolist(), *([] if y is None else [np.rint(y*100).astype(int).tolist()])])
    return out


def bridges(paths):
    decks = [Deck(d) for d in paths['crossings'] if d.get('axis') and d.get('rim')]
    return decks, sh.STRtree([d.shape for d in decks])


def apply(stage, names, keep=(), source=GEODATA/'osm/features.jsonl'):
    """Write the rails of the named tiles into a stage. Returns the number of tiles changed."""
    stage = Path(stage)
    release = json.loads((stage/'release.json').read_bytes())
    paths = json.loads(gzip.decompress((stage/'city/paths.rc').read_bytes()))
    decks, tree = bridges(paths)
    height = ground(stage/'city')
    trams, openings = Trams(paths, height), Openings(Ways.mapped(Path(source)), mouths(source), height)
    changed = 0
    for name in names:
        i, k = map(int, name.split('_'))
        if (i, k) in keep:
            continue
        path = stage/f'city/tiles/{name}.rc'
        data = gzip.decompress(path.read_bytes())
        # Most tiles have no rail, and reading them whole takes ten times longer.
        if b'"barriers"' not in data:
            continue
        tile = json.loads(data)
        old, walls = tile.get('barriers', []), tile.get('walls', [])
        new = rows(old, i, k, decks, tree, trams, openings)
        solid = [w for w in walls if not w[0].startswith(NOISE)]+outlines(new, i, k)
        if new == old and solid == walls:
            continue
        tile['barriers'], tile['walls'] = new, solid
        # A trial shares its files with the stage, so never write into one.
        part = path.with_suffix('.part')
        pack(part, tile)
        os.replace(part, path)
        release['files'][f'tiles/{name}.rc'] = hashlib.sha256(path.read_bytes()).hexdigest()
        changed += 1
    part = stage/'release.part'
    part.write_bytes(marker(release['files']))
    os.replace(part, stage/'release.json')
    return changed


def main():
    stage = Path(sys.argv[1])
    print(apply(stage, json.loads((stage/'city/city.json').read_bytes())['cells']), 'tiles with other guard rails')


if __name__ == '__main__':
    main()
