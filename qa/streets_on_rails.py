"""Find streets and paths that lie on a track of the Metro or the trains, where vehicles would drive through each other.

    python qa/streets_on_rails.py CITY [OTHER]

A street that crosses a track has to pass well above it or below it, on the ground or on a deck. The ground can be the
floor of a hall while the street is on its roof and the source map names no bridge. With OTHER, the published city, only
places that it does not have count.
"""
import gzip
import json
import os
from pathlib import Path
import sys

import numpy as np
from scipy.spatial import cKDTree
import shapely as sh

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
os.environ.setdefault('RATIKKA_LINES', '12,13,11,2,3,5,7,9,1,1T,5T,4,10,6,8,15')

from compiler.geo import GEODATA, T  # noqa: E402
from compiler.roads import on_top  # noqa: E402
from qa.world.ways import mapped, network  # noqa: E402
from scripts.compact_tiles import unpack_heights  # noqa: E402

METRO = 'trunk/metro.rc', 'vuosaari.json', 'mellunmaki.json', 'matinkyla.json', 'kivenlahti.json'
STEP = 2.
ABOVE = 3.5   # Metres. A street this far above the rails has its own deck or hill, and room for a train below it
BELOW = 1.5   # Under the rails it is an underpass, which other checks measure
NEAR = 1.5    # Half a train
SAME = 15.    # Places of two cities this close are one


def read(path):
    data = path.read_bytes()
    return json.loads(gzip.decompress(data) if data[:2] == b'\x1f\x8b' else data)


def even(points):
    """A point of a track every two metres."""
    points = np.asarray(points, float)
    s = np.r_[0, np.cumsum(np.hypot(*np.diff(points[:, [0, 2]], axis=0).T))]
    at = np.arange(0, s[-1], STEP)
    return np.column_stack([np.interp(at, s, points[:, n]) for n in range(3)])


def tracks(city, paths):
    """Points of every track of the Metro and the trains."""
    out = [even([p[1:4] for p in way['points']]) for name in METRO if (city/name).exists() for way in read(city/name).get('directions', ())]
    out += [even([p[:3] for p in way['points']]) for way in paths['routes'].values() if way.get('vehicle') == 'sm5' and 'points' in way]
    return np.concatenate(out)


class Surface:
    """The height that cars and people get at a point, like the client: a deck near that level first, then the ground."""
    def __init__(self, city, paths):
        self.city, self.tiles = city, {}
        self.decks = [d for d in paths['crossings'] if len(d.get('outline') or ()) > 2]
        self.tree = sh.STRtree([sh.Polygon(d['outline']).buffer(.3) for d in self.decks])

    def ground(self, x, z):
        key = int(x//T), int(z//T)
        if key not in self.tiles:
            path = self.city/f'tiles/{key[0]}_{key[1]}.rc'
            self.tiles[key] = unpack_heights(read(path)['hPlanes'])/100 if path.exists() else None
        h = self.tiles[key]
        return np.nan if h is None else float(h[round(z-key[1]*T), round(x-key[0]*T)])

    def at(self, x, z):
        near = [self.decks[n] for n in self.tree.query(sh.Point(x, z), predicate='intersects')]
        return max((float(on_top([d], [(x, z)])[0]) for d in near), default=None)


def places(city, ways):
    """Where a way lies on a track, as (x, z, metres above the rails, way, name)."""
    paths = read(city/'paths.rc')
    return lying(tracks(city, paths), Surface(city, paths), ways)


def lying(rails, surface, ways):
    out = []
    tree = cKDTree(rails[:, [0, 2]])
    for ident, _, below, bridge, half, name, flat in ways:
        if below or bridge:
            continue
        line = sh.LineString(np.reshape(flat, (-1, 2)))
        p = sh.get_coordinates(sh.line_interpolate_point(line, np.arange(0, line.length, STEP)))
        far, n = tree.query(p, distance_upper_bound=NEAR)
        worst = None
        for (x, z), rail in ((p[k], rails[n[k], 1]) for k in np.flatnonzero(np.isfinite(far))):
            y = surface.ground(x, z)
            if -BELOW < y-rail < ABOVE and ((deck := surface.at(x, z)) is None or deck-rail < ABOVE):
                worst = min(worst or (9,), (round(abs(y-rail), 1), round(float(x)), round(float(z)), round(y-rail, 1)))
        if worst:
            out.append((*worst[1:], ident, name))
    return out


def public():
    """The open streets and paths. The ways of the rescue service and the railway end on the track itself."""
    source = GEODATA/'osm/features.jsonl'
    shut = {ident for ident, tags, _ in mapped(source) if tags.get('access') in ('no', 'private')}
    return [w for w in network(source) if w[0] not in shut]


def main():
    ways = public()
    found, *others = (places(Path(city), ways) for city in sys.argv[1:3])
    known = [q for other in others for q in other]
    new = [q for q in found if not any(np.hypot(q[0]-o[0], q[1]-o[1]) < SAME for o in known)]
    for x, z, high, ident, name in sorted(new):
        print(f'{ident} {name} lies {high} m above the rails at ({x}, {z})')
    print(len(found), 'streets and paths on a track,', len(new), 'new' if others else 'in all')
    return int(bool(new))


if __name__ == '__main__':
    sys.exit(main())
