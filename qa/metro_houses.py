"""Find house faces in the space of a train on covered Metro tracks.

Run with a regional CITY directory. Named station shells have their own openings in the client.
The Itäkeskus entrance D tile is pinned. Its fitted walls are checked in metro-branch-clearance.test.mts.
"""
from base64 import b64decode
from pathlib import Path
import sys

import numpy as np
from scipy.spatial import cKDTree
import shapely as sh

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from scripts.metro_room import HIGH, STATIONS, T, read, tracks  # noqa: E402

FITTED = STATIONS | {
    'b740114', 'b743764',  # Herttoniemi formation
    'bw1336426505', 'bw6188896',  # Itäkeskus west cover and mall
    'bw666255535', 'bw8041408',  # Myllypuro and Kontula
}
HALF = 1.6  # Half the width of a train
REACH = 200.  # The centre of a large building can be a tile away from the track.


def blocked(tile, rail, tree):
    """Houses whose walls or floor cross the train, including houses with a measured mesh."""
    middle = np.array([tile['i']+.5, tile['k']+.5])*T
    for b in tile['buildings']:
        if b['id'] in FITTED:
            continue
        kind = '<i4' if b.get('wide') else '<i2'
        faces = np.frombuffer(b64decode(b['tri']), kind).reshape(-1, 3, 3)/100
        if not len(faces):
            continue
        plan = faces[:, :, ::2]+middle
        low, high = plan.min((0, 1)), plan.max((0, 1))
        near = tree.query_ball_point((low+high)/2, np.linalg.norm(high-low)/2+HALF)
        if not near:
            continue
        points = rail[near]
        lower, upper = faces[:, :, 1].min(1), faces[:, :, 1].max(1)
        for x, y, z in points:
            if y+HIGH <= b['base'] or y >= b['top']:
                continue
            hits = (lower < y+HIGH) & (upper > y)
            if hits.any() and sh.dwithin(sh.convex_hull(sh.polygons(plan[hits])), sh.Point(x, z), HALF).any():
                yield b['id'], round(x, 1), round(z, 1)
                break


def check(city):
    rail = tracks(city, ('covered',))
    if not len(rail):
        raise ValueError('No covered Metro tracks')
    tree = cKDTree(rail[:, ::2])
    for path in sorted((city/'tiles').glob('*.rc')):
        i, k = map(int, path.stem.split('_'))
        if tree.query([(i+.5)*T, (k+.5)*T])[0] <= REACH+T/np.sqrt(2):
            yield from blocked(read(path), rail, tree)


if __name__ == '__main__':
    found = list(check(Path(sys.argv[1])))
    for row in found:
        print(*row)
    print(len(found), 'houses in covered Metro tracks')
    sys.exit(bool(found))
