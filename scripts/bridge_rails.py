"""Give the mapped guard rails of bridges to their decks, and keep all of them out of the way of trams.

The bake leaves every guard rail on the ground. A rail that belongs to a bridge
would then bar the road or the track below. This runs on a finished stage, when
the decks have their final heights:

    python scripts/bridge_rails.py STAGE

A deck draws its own railing along most of its rim, and there the mapped rail
goes. Elsewhere the rail stands on the deck. A rail that passes below a bridge
stays on the ground. A second run changes nothing.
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

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from compiler.geo import T, pack, parts  # noqa: E402
from compiler.regional_rail import ground  # noqa: E402
from scripts.city_release_v3 import marker  # noqa: E402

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
UNDER, OVER = 1., 3.5  # A rail this far below or above the track does not touch the tram


def lines(shape):
    return [g for g in parts(shape) if g.geom_type == 'LineString' and g.length >= SHORT]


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
    """The room that trams need along their tracks."""

    def __init__(self, paths, height):
        self.height = height
        self.pieces = []  # (track, room beside it, height of the rails)
        stops = {}
        for p in paths.get('platforms', ()):
            stops.setdefault(p['track'], []).append((p['start'], p['end']))
        for key, route in paths.get('routes', {}).items():
            if route.get('vehicle') == 'sm5' or 'points' not in route:
                continue
            p = np.asarray(route['points'], float)[:, :3]
            s = np.r_[0, np.cumsum(np.hypot(*np.diff(p[:, ::2], axis=0).T))]
            at = np.unique(np.r_[np.searchsorted(s, np.arange(0, s[-1], 10.)), len(s)-1])
            for a, b in zip(at, at[1:]):
                stop = any(start < s[b] and end > s[a] for start, end in stops.get(key, ()))
                self.pieces.append((sh.LineString(p[a:b+1, ::2]), DOOR if stop else TRAM, p[a:b+1, 1].mean()))
        self.tree = sh.STRtree([p[0] for p in self.pieces])

    def clear(self, points, heights):
        """Pieces of a rail that leave the trams their room."""
        line = sh.LineString(points)
        blocked = []
        for n in self.tree.query(line, predicate='dwithin', distance=DOOR):
            track, room, level = self.pieces[n]
            strip = track.buffer(room)
            part = strip.intersection(line)
            if part.length < .1:
                continue
            q = sh.get_coordinates(part)[0]
            y = self.height(*q) if heights is None else heights[np.hypot(*(points-q).T).argmin()]
            if -UNDER < y-level < OVER:
                blocked.append(strip)
        if not blocked:
            return [(points, heights)]
        out = []
        for g in lines(line.difference(sh.union_all(blocked))):
            q = sh.get_coordinates(g)
            out.append((q, None if heights is None else np.interp(
                sh.line_locate_point(line, sh.points(q)),
                sh.line_locate_point(line, sh.points(points)), heights)))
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


def rows(barriers, i, k, decks, tree, trams):
    """The rows of one tile. A rail that moved onto a deck can meet its railing there, so go on until nothing changes."""
    for _ in range(5):
        before, barriers = barriers, once(barriers, i, k, decks, tree, trams)
        if barriers == before:
            break
    return barriers


def once(barriers, i, k, decks, tree, trams):
    out = []
    for row in barriers:
        line = sh.LineString(unpacked(row, i, k))
        pieces = [p for piece in settle(line, decks, tree, row[0] == 1) for p in trams.clear(*piece)]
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


def apply(stage, names, keep=()):
    """Write the rails of the named tiles into a stage. Returns the number of tiles changed."""
    stage = Path(stage)
    release = json.loads((stage/'release.json').read_bytes())
    paths = json.loads(gzip.decompress((stage/'city/paths.rc').read_bytes()))
    decks, tree = bridges(paths)
    trams = Trams(paths, ground(stage/'city'))
    changed = 0
    for name in names:
        i, k = map(int, name.split('_'))
        cell = sh.box(i*T, k*T, i*T+T, k*T+T)
        # Rails only change near a deck or a tram, so most tiles need no reading.
        if (i, k) in keep or not (len(tree.query(cell.buffer(BESIDE))) or len(trams.tree.query(cell.buffer(DOOR)))):
            continue
        path = stage/f'city/tiles/{name}.rc'
        tile = json.loads(gzip.decompress(path.read_bytes()))
        old = tile.get('barriers', [])
        new = rows(old, i, k, decks, tree, trams)
        if new == old:
            continue
        tile['barriers'] = new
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
