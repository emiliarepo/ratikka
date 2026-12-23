"""Take away ground that stands on a railway platform.

The survey can be older than a platform, so an earlier bank lies on it. Under a
road bridge the survey also leaves earth between the piers. This pass only
lowers ground, on the platform and just beside it. The higher ground behind
stays, and scripts/retaining_walls.py gives the step a wall. Bushes and trees
of the old bank go from the paving too.
"""
from base64 import b64decode, b64encode
from functools import lru_cache
import gzip
import json

import numpy as np
from scipy.spatial import cKDTree
import shapely as sh

from scripts.compact_tiles import planes, unpack_heights
from .geo import T, pack
from .regional_ground import reseat
from .regional_rail import paving

DEEP = .3     # Grass this far under the paving cannot reach through it
FLUSH = .02
BESIDE = 1.5  # The next lattice point outside. Higher, its slope would still poke through the edge
OPEN = 2.9    # Ground this far above the rails is the roof of a tunnel
REACH = 12    # and covers the platform this far around


def dense(points):
    """Points along a line, a metre apart at most."""
    return np.vstack([a+(b-a)*np.linspace(0, 1, int(np.ceil(np.hypot(*(b-a)[::2])))+2)[:, None]
                      for a, b in zip(points, points[1:])])


def heights(tile):
    if 'hPlanes' in tile:
        return unpack_heights(tile['hPlanes'])
    return np.frombuffer(b64decode(tile['h']), '<i2').reshape(T+1, T+1)


def surface(island, at, level):
    """Heights of the paving at points, from the triangles the client draws. level is kept outside them."""
    rim = np.asarray(island['points'], float)[:, :3]
    out = level.copy()
    for face in island.get('faces') or paving(rim[:, ::2]):
        a, b, c = rim[face]
        near = np.flatnonzero(((at >= np.min((a, b, c), axis=0)[::2]) & (at <= np.max((a, b, c), axis=0)[::2])).all(axis=1))
        side = np.column_stack((b-a, c-a))[::2]
        if not len(near) or abs(np.linalg.det(side)) < 1e-6:
            continue
        u, v = np.linalg.solve(side, (at[near]-a[::2]).T)
        inside = (u > -1e-6) & (v > -1e-6) & (u+v < 1+1e-6)
        out[near[inside]] = (a[1]+u*(b-a)[1]+v*(c-a)[1])[inside]
    return out


def limits(rata, ground):
    """The highest level of the ground at each lattice point on or beside a platform in the open."""
    rail = np.vstack([dense(np.asarray(line['points'], float)[:, :3]) for line in rata['lines']])
    out = {}
    for island in rata['islands']:
        rim = dense(np.asarray(island['points'], float)[:, :3])
        deck = sh.Polygon(rim[:, ::2]).buffer(0)
        x0, z0, x1, z1 = np.floor(deck.buffer(BESIDE+1).bounds).astype(int)
        at = np.stack(np.meshgrid(np.arange(x0, x1+2), np.arange(z0, z1+2)), axis=-1).reshape(-1, 2)
        away = sh.distance(deck, sh.points(at))
        at, away = at[away <= BESIDE], away[away <= BESIDE]
        # The beds are cut already. Where the tracks nearby lie open, nothing covers the platform either.
        beside = rail[sh.dwithin(deck, sh.points(rail[:, ::2]), REACH)]
        roof = beside[ground(np.rint(beside[:, ::2]).astype(int))-beside[:, 1] > OPEN]
        if len(roof):
            clear_of = cKDTree(roof[:, ::2]).query(at)[0] > REACH
            at, away = at[clear_of], away[clear_of]
        level = surface(island, at, rim[cKDTree(rim[:, ::2]).query(at)[1], 1])-np.where(away == 0, DEEP, FLUSH)
        for x, z, y in zip(*at.T.tolist(), level.tolist()):
            out[x, z] = min(y, out.get((x, z), np.inf))
    return out


def stands(rata):
    """The platforms that touch each tile, as an area and the level of its paving."""
    out = {}
    for island in rata['islands']:
        rim = np.asarray(island['points'], float)[:, :3]
        deck = sh.Polygon(rim[:, ::2]).buffer(0)
        x0, z0, x1, z1 = (np.array(deck.bounds)//T).astype(int).tolist()
        for i in range(x0, x1+1):
            for k in range(z0, z1+1):
                out.setdefault((i, k), []).append((deck, rim[:, 1].max()))
    return out


def weed(tile, decks):
    """Take the plants off platforms. Those on the hill over a tunnel station stay. Returns how many went."""
    def grows(plant):
        at = sh.Point(plant[0], plant[2])
        return not any(plant[1] < level+OPEN and deck.contains(at) for deck, level in decks)
    before = len(tile['plants'])
    tile['plants'] = [p for p in tile['plants'] if grows(p)]
    return before-len(tile['plants'])


def clear(city, output, rata):
    """Write the tiles that change to output, which holds the newer tiles of city. Returns the points lowered."""
    def load(i, k):
        name = f'tiles/{i}_{k}.rc'
        path = output/name if (output/name).exists() else city/name
        if not path.exists():
            return None
        with gzip.open(path) as src:
            return json.load(src)

    @lru_cache(maxsize=64)
    def grid(i, k):
        tile = load(i, k)
        return None if tile is None else heights(tile)*.01

    def ground(at):
        """Heights at lattice points, NaN off the map."""
        out = np.full(len(at), np.nan)
        own = at//T
        for i, k in np.unique(own, axis=0).tolist():
            here = (own == (i, k)).all(axis=1)
            if (h := grid(i, k)) is not None:
                out[here] = h[at[here, 1]-k*T, at[here, 0]-i*T]
        return out

    decks = stands(rata)
    tiles = {key: [] for key in decks}
    for (x, z), y in limits(rata, ground).items():
        # Neighbours share the points on their edge.
        for i in {x//T, (x-1)//T}:
            for k in {z//T, (z-1)//T}:
                tiles.setdefault((i, k), []).append((z-k*T, x-i*T, y))
    lowered = 0
    for (i, k), rows in sorted(tiles.items()):
        tile = load(i, k)
        if tile is None:
            continue
        row, column, y = np.array(rows).reshape(-1, 3).T
        at = row.astype(int), column.astype(int)
        old = heights(tile)
        new = old.copy()
        new[at] = np.minimum(old[at], np.floor(y*100+1e-6))
        if moved := int((old != new).sum()):
            lowered += moved
            raw = b64encode(new.astype('<i2').tobytes()).decode()
            if 'hPlanes' in tile:
                tile['hPlanes'] = planes(raw)
            else:
                tile['h'] = raw
            reseat(i, k, old*.01, new*.01, tile['plants'], tile['props'])
        if not weed(tile, decks.get((i, k), ())) and not moved:
            continue
        pack(output/f'tiles/{i}_{k}.rc', tile)
    return lowered
