"""Stand the lamps, racks, seats and trees of a street on its slab, where the ground is the floor of a hall, and paint
its zebra crossings there.

The compiler sets them on the ground, and the tiles that a Metro station was fitted to keep that ground. The edge of the slab meets the finished ground here.
See compiler/street_slabs.py.

    python scripts/slab_things.py STAGE
"""
import hashlib
import json
import os
from pathlib import Path
import sys

import numpy as np
import shapely as sh

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
os.environ.setdefault('RATIKKA_LINES', '12,13,11,2,3,5,7,9,1,1T,5T,4,10,6,8,15')

from compiler import street_slabs  # noqa: E402
from compiler.geo import T, parts  # noqa: E402
from compiler.layout import CROSSING, SETT  # noqa: E402
from scripts.city_release_v3 import marker  # noqa: E402
from scripts.retaining_walls import packed, read, write  # noqa: E402
from scripts.under_decks import Ground  # noqa: E402

DEEP = 1.   # Metres. What stands less far below the slab is on a bank at its edge
PAINT = .02
LIP = .35     # A step that a street does not have. A higher edge is a wall
EASE = 3.     # Metres in which the slab comes to its own height
LOW = 'bush', 'grass', 'flower'  # Grows on the floor below. No street on a slab has them


def stand(tile, slab):
    """Move what belongs on the slab up to it. Returns how many things moved. The model of a station has its own trees on
    its square, so the mapped ones there go."""
    square = sh.union_all([g for kind, g in slab.finish if kind == SETT])
    trees = [p for p in tile['plants'] if p[4] in LOW or not sh.contains_xy(square, p[0], p[2]) or p[1] > slab.height([(p[0], p[2])])[0]-DEEP]
    gone, tile['plants'] = len(tile['plants'])-len(trees), trees
    rows = [(p, 1, 2, 3) for p in tile['props']]+[(p, 0, 1, 2) for p in tile['plants'] if p[4] not in LOW]
    if not rows:
        return gone
    at = np.array([[p[a], p[c]] for p, a, _, c in rows], float)
    y, moved = slab.height(at), gone
    for n in np.flatnonzero(sh.contains_xy(slab.shape, *at.T)):
        row, _, b, _ = rows[n]
        if row[b] < y[n]-DEEP:
            row[b] = round(float(y[n]), 2)
            moved += 1
    return moved


def stripes(tile):
    """The stripes of the zebra crossings of a tile in local metres. The tile has centimetres from its corner."""
    corner = tile['i']*T, tile['k']*T
    for *_, rings in (tile.get('crosswalks') or {}).values():
        for ring in rings:
            yield sh.Polygon(np.reshape(ring, (-1, 2))/100+corner)


def flats(deck):
    """The triangles of a record without its paint, as an array of corners."""
    return np.concatenate([np.reshape(f[2], (-1, 3, 3)) for f in deck['faces'] if f[0] != CROSSING])


def meet(decks, slab, ground):
    """Lay the edge of a slab on the ground wherever that is close, so that no kerb runs across a street, and
    ease it into its own height."""
    edge = slab.shape.boundary
    sh.prepare(edge)

    def seated(p):
        at = sh.points(p[:, [0, 2]])
        on = np.flatnonzero(sh.dwithin(edge, at, EASE))
        if len(on):
            q = sh.get_coordinates(sh.line_interpolate_point(edge, sh.line_locate_point(edge, at[on])))
            step = ground.at(q)-slab.height(q)
            near = np.abs(step) < LIP
            on, step = on[near], step[near]
            p[on, 1] = (slab.height(p[on][:, [0, 2]])+step*(1-sh.distance(edge, at[on])/EASE)).round(2)
        return p
    for deck in decks:
        for f in deck['faces']:
            f[2] = seated(np.reshape(f[2], (-1, 3)).astype(float)).round(2).reshape(-1).tolist()
        for rim in (deck['rim'], *deck.get('flanks', ())):
            for q, p in zip(rim, seated(np.array(rim, float)[:, :3])):
                q[1] = float(p[1])


def draped(shape, tri):
    """A flat shape cut along the triangles below it, just above them."""
    out = []
    for t, g in zip(tri, sh.intersection(shape, sh.polygons(tri[:, :, [0, 2]]))):
        for part in parts(g):
            if part.geom_type != 'Polygon' or part.area < .001:
                continue
            q = np.asarray(part.exterior.coords)[:-1]
            y = np.linalg.solve(np.column_stack((t[:, [0, 2]]-t[0, [0, 2]], np.ones(3))), t[:, 1])
            q = np.column_stack((q[:, 0], (q-t[0, [0, 2]])@y[:2]+y[2]+PAINT, q[:, 1])).round(2)
            if sh.LinearRing(q[:, [0, 2]]).is_ccw:
                q = q[::-1]
            out += [v for n in range(1, len(q)-1) for r in (q[0], q[n], q[n+1]) for v in r.tolist()]
    return out


def painted(decks, shapes):
    """Give the records of a slab the stripes that lie on them."""
    tree = sh.STRtree(shapes)
    for deck in decks:
        plan = sh.Polygon(deck['outline'])
        tri = flats(deck)
        tri = tri[sh.area(sh.polygons(tri[:, :, [0, 2]])) > 1e-4]
        faces = [f for f in deck['faces'] if f[0] != CROSSING]
        for n in np.sort(tree.query(plan, predicate='intersects')):
            if flat := draped(shapes[n], tri):
                faces.append([CROSSING, 'zebra', flat])
        deck['faces'] = faces


def apply(stage):
    """Change the tiles of a stage that have a slab, and the slab. Returns how many things moved."""
    stage = Path(stage)
    release, moved = json.loads((stage/'release.json').read_bytes()), 0
    before = dict(release['files'])
    paths, ground = read(stage/'city/paths.rc'), Ground(stage/'city')

    def put(name, value):
        data = packed(value)
        write(stage/'city'/name, data)
        release['files'][name] = hashlib.sha256(data).hexdigest()
    for slab in street_slabs.load():
        shapes = []
        x0, z0, x1, z1 = (int(v//T) for v in slab.shape.bounds)
        for name in (f'tiles/{i}_{k}.rc' for i in range(x0, x1+1) for k in range(z0, z1+1)):
            path = stage/'city'/name
            if not path.exists():
                continue
            tile = read(path)
            shapes += [g for g in stripes(tile) if g.intersects(slab.shape)]
            if n := stand(tile, slab):
                put(name, tile)
                moved += n
        decks = [d for d in paths['crossings'] if d['way'].startswith(f'{street_slabs.SOURCE}-{slab.id}-')]
        was = json.dumps(decks)
        meet(decks, slab, ground)
        painted(decks, shapes)
        if json.dumps(decks) != was:
            put('paths.rc', paths)
    if release['files'] != before:
        write(stage/'release.json', marker(release['files']))
    return moved


if __name__ == '__main__':
    print(apply(sys.argv[1]), 'things stand on street slabs')
