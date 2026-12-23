"""Give the mapped guard rails of bridges to their decks.

The bake leaves every guard rail on the ground. A rail that belongs to a bridge
would then bar the road or the track below. This runs on a finished stage, when
the decks have their final heights:

    python scripts/bridge_rails.py STAGE

A deck draws its own railing along most of its rim, and there the mapped rail
goes. Elsewhere the rail stands on the deck. A rail that passes below a bridge
stays on the ground.
"""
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

from compiler.geo import T, pack  # noqa: E402
from scripts.city_release_v3 import marker  # noqa: E402

BESIDE = 3.  # The map draws a guard rail up to this far outside the deck
ON = .6  # And a noise wall this far. Others follow the street beside the bridge
WITHIN = 1.5  # A rail this close to the railing of the deck is the same one
ALONG = .9  # Cosine between a rail and the bridge that carries it
STEP = 2.
SHORT = .5


class Deck:
    def __init__(self, row):
        self.shape = sh.Polygon(row['outline']).buffer(0)
        self.axis = row['axis']
        spans = [(a, b) for rim in (row['rim'], *row.get('flanks', ())) for a, b in zip(rim, rim[1:])
                 if (a[0], a[2]) != (b[0], b[2])]
        self.a, self.b = (np.array([s[n][:3] for s in spans], float) for n in (0, 1))
        self.railing = sh.union_all([sh.LineString((a[:3:2], b[:3:2])) for a, b in spans if a[3]])

    def carries(self, middle, way):
        x, z, u, w, length = self.axis[:5]
        s = (middle-(x, z))@(u, w)
        return (s > 0) & (s < length) & (abs(way@(u, w)) > ALONG*np.hypot(*way.T))

    def railed(self, points):
        """Whether the deck has its own railing where a rail runs."""
        p = sh.points(points)
        return sh.distance(self.railing, p) < np.where(sh.intersects(self.shape, p), WITHIN, BESIDE+WITHIN)

    def height(self, points):
        """Height of the nearest place on the rim, which is what the game draws."""
        a, d = self.a[:, ::2], (self.b-self.a)[:, ::2]
        t = np.clip((((points[:, None]-a)*d).sum(2))/(d*d).sum(1), 0, 1)
        n = np.hypot(*np.moveaxis(a+t[..., None]*d-points[:, None], 2, 0)).argmin(1)
        return self.a[n, 1]+t[np.arange(len(n)), n]*(self.b-self.a)[n, 1]

    def onto(self, points):
        """Points beside the deck move to its edge."""
        inner = self.shape.buffer(-.15)
        p = sh.points(points)
        return points if inner.is_empty else sh.get_coordinates(sh.get_point(sh.shortest_line(inner, p), 0))


def settle(line, decks, tree, noise=False):
    """Pieces of a rail or noise wall as (points, heights). The heights are None on the ground.

    None if no deck carries any of it."""
    reach = ON if noise else BESIDE
    near = [decks[n] for n in tree.query(line, predicate='dwithin', distance=reach)]
    if not near:
        return None
    p = sh.get_coordinates(line.segmentize(STEP))
    middle, way = (p[1:]+p[:-1])/2, np.diff(p, axis=0)
    apart = np.stack([np.where(d.carries(middle, way), sh.distance(d.shape, sh.points(middle)), np.inf) for d in near])
    owner = np.where(apart.min(0) < reach, apart.argmin(0), -1)
    if owner.max() < 0:
        return None
    out = []
    cuts = [0, *np.flatnonzero(np.diff(owner))+1, len(owner)]
    for a, b in zip(cuts, cuts[1:]):
        if owner[a] < 0:
            out.append((sh.get_coordinates(sh.LineString(p[a:b+1]).simplify(.01)), None))
            continue
        deck = near[owner[a]]
        bare = np.r_[False, noise | ~deck.railed(middle[a:b]), False]
        for c, d in np.flatnonzero(np.diff(bare)).reshape(-1, 2)+a:
            q = deck.onto(p[c:d+1])
            out.append((q, deck.height(q)))
    return [(q, y) for q, y in out if sh.LineString(q).length >= SHORT]


def rows(barriers, i, k, decks, tree):
    out = []
    for row in barriers:
        line = sh.LineString(np.cumsum(np.reshape(row[2], (-1, 2)), 0)/100+(i*T, k*T))
        pieces = settle(line, decks, tree, row[0] == 1)
        if pieces is None:
            out.append(row[:3])
            continue
        for q, y in pieces:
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
    decks, tree = bridges(json.loads(gzip.decompress((stage/'city/paths.rc').read_bytes())))
    changed = 0
    for name in names:
        i, k = map(int, name.split('_'))
        # Rails only change near a deck, so most tiles need no reading.
        if (i, k) in keep or not len(tree.query(sh.box(i*T, k*T, i*T+T, k*T+T).buffer(BESIDE))):
            continue
        path = stage/f'city/tiles/{name}.rc'
        tile = json.loads(gzip.decompress(path.read_bytes()))
        new = rows(tile.get('barriers', ()), i, k, decks, tree)
        if new == list(tile.get('barriers', ())):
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
