"""Streets on the roof of a hall or a covered cutting, where the source map names no bridge.

The national elevation model shows the floor of the hall there, so a street on the ground would sink to the rails.
`overrides/street_slabs.json` has the measured outline and heights of each slab. It becomes crossing records in cells,
with the holes of the halls that stand on it.
"""
import json
from pathlib import Path

import mapbox_earcut as earcut
import numpy as np
import shapely as sh

from .crossings import lanes, roadclass, traversable
from .geo import BOUND, Feature, Layer, area_only, parts
from .layout import PAVE, ROAD, SETT

FILE = Path(__file__).with_name('overrides')/'street_slabs.json'
SOURCE = 'slab'
CELLS = 4       # Height squares along one side of a record
DEPTH = .6
FALL = .8       # A railing guards at least this much
SIDE = 1.2      # Metres outside the slab where the ground tells how far one falls
POST = 2.4
ONTO = 3.       # Metres of a street on a slab
OPEN = 3.       # Half of the gap in a railing where a street leaves the slab
GROUND = ('Ajorata', 'Kevyt liikenne', 'Muu rakenneosa', 'Silta')
NO_WAY = ('platform', 'steps', 'corridor', 'elevator', 'proposed', 'construction')


def corners(points, grid):
    """The three grid points around each point, and its share of each. Every square is cut from corner to corner."""
    u, v = ((points[:, n]-grid[o])/grid['step'] for n, o in ((0, 'x'), (1, 'z')))
    i, k = np.floor(u).astype(int), np.floor(v).astype(int)
    u, v = u-i, v-k
    low = u >= v
    at = np.stack([np.stack([k, i]), np.where(low, [k, i+1], [k+1, i]), np.stack([k+1, i+1])])
    return at, np.stack([np.where(low, 1-u, 1-v), np.where(low, u-v, v-u), np.where(low, v, u)])


class Slab:
    def __init__(self, row):
        self.id, self.grid = row['id'], row['heights']
        self.rows = np.array(self.grid['rows'])/100
        self.shape = sh.Polygon(row['rings'][0], row['rings'][1:])
        self.finish = [(dict(SETT=SETT, ROAD=ROAD)[kind], sh.Polygon(ring)) for kind, ring in row.get('finish', ())]

    def height(self, points):
        """Metres above the sea of the surface, also a little outside the slab."""
        at, share = corners(np.atleast_2d(points), self.grid)
        k, i = (np.clip(at[:, n], 0, size-1) for n, size in enumerate(self.rows.shape))
        return (self.rows[k, i]*share).sum(0)

    def halves(self, box):
        """The triangles of the height grid that a box touches."""
        step = self.grid['step']
        x0, z0 = (self.grid[k]+(box[n]-self.grid[k])//step*step for n, k in enumerate('xz'))
        for x in np.arange(x0, box[2], step):
            for z in np.arange(z0, box[3], step):
                a, b, c, d = (x, z), (x+step, z), (x+step, z+step), (x, z+step)
                yield sh.Polygon([a, b, c])
                yield sh.Polygon([a, c, d])

    def triangles(self, shape, halves):
        """A flat shape on the slab as triangles that follow its heights."""
        out = []
        for half in halves:
            for g in parts(shape.intersection(half)):
                if g.geom_type != 'Polygon' or g.area < .01:
                    continue
                rings = [np.asarray(r.coords)[:-1] for r in (g.exterior, *g.interiors)]
                xy = np.vstack(rings).round(2)
                ix = earcut.triangulate_float64(xy, np.cumsum([len(r) for r in rings], dtype=np.uint32)).reshape(-1, 3)
                if len(ix):
                    out.append(np.column_stack((xy[:, 0], self.height(xy).round(2), xy[:, 1]))[ix[:, ::-1]])
        return np.concatenate(out).reshape(-1).tolist() if out else []


def load():
    return [Slab(row) for row in json.loads(FILE.read_bytes())['slabs']]


def on_slab(f):
    """A street or path on the ground of the map. Whoever drew it did not see that a hall lies below."""
    layer = f.get('layer', '0')
    return (f.get('highway') and f.get('highway') not in NO_WAY and f.get('area') != 'yes' and f.get('bridge') in (None, 'no') and
            f.get('tunnel') in (None, 'no') and f.get('indoor') in (None, 'no') and layer == '0')


def carried(ways, shape):
    """The streets and paths on a slab. One that only comes out from under its edge belongs to the floor below."""
    return [w for w in ways.near(shape) if on_slab(w) and (n := w.g.intersection(shape).length) > 1 and
            (n > ONTO or n > w.g.length/2)]


def surfaces(streets, shape):
    """The municipal street surfaces there, whether the city calls that part a bridge or not."""
    kinds = {'Koroke': 'Erotusalue'}
    return Layer(Feature(f.id, f.g, {**f.p, 'paatyyppi': 'Silta', 'alatyyppi': kinds.get(f.get('alatyyppi'), f.get('alatyyppi'))})
                 for f in streets.near(shape) if f.get('paatyyppi') in GROUND)


def paved(slab, area, streets, on):
    """The surfaces of a part of the slab. Where neither the city nor a way says what it is, the slab may."""
    for kind, src, part in lanes(area, streets, on):
        if src != 'infill':
            yield kind, src, part
            continue
        for finish, there in slab.finish:
            if (g := area_only(part.intersection(there))).area > .01:
                yield finish, src, g
                part = area_only(part.difference(there))
        if part.area > .001:
            yield PAVE, src, part


def openings(ways, slab, on):
    """Where a street, a path or a mapped bridge goes on from the slab."""
    edge = slab.shape.boundary
    out = []
    for w in ways.near(edge, 1):
        if w.get('man_made') == 'bridge' and w.g.is_ring:
            out.append(area_only(sh.Polygon(w.g)).buffer(1))
        elif (w.id in on.by_id or w.get('highway') and traversable(w)) and w.g.dwithin(edge, .5):
            out.append(sh.intersection(w.g, edge.buffer(.5)).buffer(OPEN))
    return sh.union_all(out)


def plane(points, y):
    """The record's own straight run through a cell. Whoever needs centimetres reads the triangles."""
    middle = points.mean(0)
    a, b, c = np.linalg.lstsq(np.column_stack((points-middle, np.ones(len(points)))), y, rcond=None)[0]
    size = np.hypot(a, b)
    u = np.array([a, b])/size if size > 1e-6 else np.array([1., 0.])
    along = (points-middle)@u
    start, length = along.min(), max(float(np.ptp(along)), 1.)
    return [*(middle+u*start).round(2), *u.round(6), round(length, 3), round(float(c+size*start), 3),
            round(float(c+size*(start+length)), 3), 0.]


def railed(city, slab, a, b, gaps):
    """Whether a railing belongs on one side of the slab."""
    middle, d = (a+b)/2, b-a
    n = np.array([d[1], -d[0]])/max(np.linalg.norm(d), .01)
    if slab.shape.contains(sh.Point(middle+n*.1)):
        n = -n
    p = sh.Point(middle)
    return (slab.height(middle)[0]-city.land.height([middle+n*SIDE])[0] > FALL and not gaps.intersects(p) and
            not city.buildings.touches(p, 1))


def decks(city, slab, shape):
    """The records of one slab."""
    ways, streets = Layer(carried(city.ways, shape)), surfaces(city.streets, shape)
    gaps = openings(city.ways, slab, ways)
    sh.prepare(gaps)
    edge = slab.shape.boundary.buffer(.05)
    size, (x0, z0) = CELLS*slab.grid['step'], (slab.grid[k] for k in 'xz')
    _, _, x1, z1 = shape.bounds
    n = 0
    for z in np.arange(z0, z1, size):
        for x in np.arange(x0, x1, size):
            box = x, z, x+size, z+size
            halves = list(slab.halves(box))
            for g in parts(shape.intersection(sh.box(*box))):
                if g.geom_type != 'Polygon' or g.area < .5:
                    continue
                on = [w for w in ways.near(g) if w.g.intersects(g)]
                faces = [[kind, src, tri] for kind, src, part in paved(slab, g, streets, on)
                         if (tri := slab.triangles(part, halves))]
                ring = np.asarray(g.exterior.coords).round(2)
                points = np.unique(ring, axis=0)
                name = f'{SOURCE}-{slab.id}-{n}'
                n += 1
                # A hole of a hall can lie inside a cell. Its rim is a flank.
                rims = []
                for r in (g.exterior, *g.interiors):
                    q = np.asarray(r.segmentize(POST).coords).round(2)
                    rail = [edge.contains(sh.Point((a+b)/2)) and railed(city, slab, a, b, gaps) for a, b in zip(q, q[1:])]
                    rims.append(np.column_stack((q[:, 0], slab.height(q).round(2), q[:, 1], [*rail, False])).tolist())
                yield Feature(name, g, dict(
                    way=name, name=next((w.get('name') for w in on if w.get('name')), ''), source=SOURCE, meshLevels=True,
                    axis=plane(points, slab.height(points)), ties=False, depth=DEPTH, outline=ring[:-1].tolist(), rim=rims[0],
                    **({'flanks': rims[1:]} if rims[1:] else {}), members=[w.id for w in on], faces=faces, supports=[],
                    kinds=sorted({PAVE, *map(roadclass, on)})))


def prepare(city):
    """Put the slabs among the crossings, before `road_decks` looks for the ends of the bridges beside them."""
    out = []
    for slab in load():
        if not slab.shape.intersects(BOUND):
            continue
        built = sh.union_all([f.g for f in city.crossings.near(slab.shape)])
        shape = area_only(slab.shape.difference(built))
        out += decks(city, slab, shape)
    city.crossings = Layer([*city.crossings, *out])
    city.counts['street_slabs'] = len(out)
