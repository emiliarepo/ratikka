"""Cut the passages that the map takes through houses.

Municipal shells and extruded outlines are solid from wall to wall, unless the survey happened to see an
arch. Where the map has a passage through a building, the house gets an opening of its width: the walls open
up to a flat ceiling, and the passage gets side walls. Everything above stays.
"""
import mapbox_earcut as earcut
import numpy as np
import shapely as sh

from .canopies import STEP, places
from .objects import prism

PATH, CAR = 2.6, 3.6  # Clear height of a passage for people and for cars
ROOM = .38  # From the middle of a path to a post, so that people get past
NARROW, LANE, WIDE = 1., 1.5, 3.5  # Least half width of an opening for people and for cars, and the most
OUT = .6    # The outline of a house and its shell can differ by this much
REST = 2.   # The map can end a passage this far inside the surveyed wall. Deeper ends are garages and halls
SHORT = 1.  # A way that only touches a corner is no passage
ABOVE = .4  # A house must go on this far above the ceiling. Otherwise it is a roof on posts
FOOT = 10   # Side walls end this many centimetres below the ground
BARE = .35  # A house that keeps less of its ground floor than this has lost its walls, and its roof stands on posts
FAR = 3.    # Posts stand where nothing else within this distance carries the roof
POST = .1
PARTY = .3  # A neighbour this close to the outline shares its wall
SCALE = np.array([.01, 1, .01])  # From centimetres to metres in plan
BACK = np.array([100, 1, 100])


def reaching(line, start, end):
    """A line that goes on straight past its ends, by a length for each."""
    p = sh.get_coordinates(line)
    a, b = p[0]-p[1], p[-1]-p[-2]
    return sh.LineString([p[0]+a/np.hypot(*a)*start, *p[1:-1], p[-1]+b/np.hypot(*b)*end])


def left(line, plan):
    """How much of the house still stands straight ahead of the end of a line, or 0 where that is more than REST."""
    p = sh.get_coordinates(line)
    along = (p[-1]-p[-2])/np.hypot(*(p[-1]-p[-2]))
    ahead, out = sh.LineString([p[-1], p[-1]+along*(REST+OUT)]).intersection(plan), 0.
    for a, b in sorted(sorted(((sh.get_coordinates(g)-p[-1]) @ along)[[0, -1]]) for g in sh.get_parts(ahead) if not g.is_empty):
        if a > out+OUT:
            break
        out = b
    return out if out <= REST else 0.


def openings(plan, ways):
    """What passages take out of a house in plan, as (area, middle line, whether cars use it).

    `ways` are rows of (line, half width, whether cars use it)."""
    rows = {}
    for line, half, car in ways:
        rows.setdefault((round(min(max(half, LANE if car else NARROW), WIDE), 2), bool(car)), []).append(line.intersection(plan))
    pieces = []
    for (half, car), parts in rows.items():
        whole = sh.union_all(parts)
        for piece in sh.get_parts(sh.line_merge(whole) if whole.geom_type == 'MultiLineString' else whole):
            if piece.geom_type == 'LineString' and piece.length > SHORT:
                pieces.append((piece, half, car))
    out = []
    for piece, half, car in pieces:
        # Where passages meet inside the house, none of them goes on into a wall.
        more = [0. if any(p is not piece and p.distance(sh.Point(line.coords[-1])) < .01 for p, *_ in pieces) else left(line, plan)
                for line in (piece.reverse(), piece)]
        piece = reaching(piece, *more)
        out.append((reaching(piece, OUT, OUT).buffer(half, cap_style='flat', join_style='mitre'), piece, car))
    return out


def triangles(shape):
    """Triangles that fill a shape in its own plane."""
    out = []
    for p in sh.get_parts(shape):
        if p.geom_type != 'Polygon' or p.area < 1e-4:
            continue
        rings = [sh.get_coordinates(r)[:-1] for r in (p.exterior, *p.interiors)]
        points = np.concatenate(rings)
        found = earcut.triangulate_float64(points, np.cumsum([len(r) for r in rings], dtype='uint32')).reshape(-1, 3)
        out.append(points[found])
    return np.concatenate(out) if out else np.empty((0, 3, 2))


def facing(tri, normal):
    """Triangles turned so that they look along a normal."""
    turned = np.einsum('ij,j->i', np.cross(tri[:, 1]-tri[:, 0], tri[:, 2]-tri[:, 0]), normal) < 0
    tri[turned] = tri[turned, ::-1]
    return tri


def without(face, area, ceiling):
    """What is left of one triangle outside an opening."""
    normal = np.cross(face[1]-face[0], face[2]-face[0])
    size = np.linalg.norm(normal)
    if size == 0 or face[:, 1].min() >= ceiling:
        return face[None]
    if abs(normal[1]) > .08*size:
        # A floor inside the passage goes. A roof that starts below the ceiling stays.
        if face[:, 1].max() >= ceiling:
            return face[None]
        flat = sh.Polygon(face[:, [0, 2]])
        if not flat.intersects(area):
            return face[None]
        left = triangles(flat.difference(area))
        y = face[0, 1]-((left-face[0, [0, 2]]) @ normal[[0, 2]])/normal[1]
        return facing(np.stack((left[..., 0], y, left[..., 1]), axis=-1), normal)
    along = np.array([-normal[2], normal[0]])/np.hypot(normal[0], normal[2])
    s = (face[:, [0, 2]]-face[0, [0, 2]]) @ along
    start = face[0, [0, 2]]
    trace = sh.LineString([start+along*s.min(), start+along*s.max()]).intersection(area)
    if trace.length < .01:
        return face[None]
    holes = []
    for part in sh.get_parts(trace):
        if part.geom_type == 'LineString':
            at = (sh.get_coordinates(part)-start) @ along
            holes.append(sh.box(at.min(), face[:, 1].min()-1, at.max(), ceiling))
    left = triangles(sh.Polygon(np.column_stack((s, face[:, 1]))).buffer(0).difference(sh.union_all(holes)))
    # A wall that leans a little keeps its plane.
    lean = -normal[1]/np.hypot(normal[0], normal[2])
    out = np.array([normal[0], normal[2]])/np.hypot(normal[0], normal[2])
    flat = start+left[..., :1]*along+(left[..., 1:]-face[0, 1])*lean*out
    return facing(np.stack((flat[..., 0], left[..., 1], flat[..., 1]), axis=-1), normal)


def lines(shape):
    """The straight pieces of a shape made of lines."""
    for g in sh.get_parts(shape):
        if g.geom_type in ('LineString', 'LinearRing'):
            p = sh.get_coordinates(g)
            yield from ((a, b) for a, b in zip(p, p[1:]) if np.hypot(*(b-a)) >= .02)


def lining(plan, rooms, beside=None):
    """Side walls and ceilings of openings, looking into them. `rooms` are rows of (area, middle line, floor, ceiling).

    Where openings meet there is no wall between them, only the step from the lower ceiling to the higher one.
    `beside` are the neighbours. The survey leaves out the wall between two houses, so a passage along it gets one."""
    out, own, taken = [], [], sh.Polygon()
    rim = plan.boundary.buffer(.001)
    party = None if beside is None or beside.is_empty else beside.buffer(PARTY)
    for area, middle, floor, ceiling in sorted(rooms, key=lambda r: -r[3]):
        own.append((sh.make_valid(area.intersection(plan).difference(taken)), middle, floor, ceiling))
        taken = taken.union(area)

    def wall(a, b, low, high):
        flat = np.array([[a, a, b], [a, b, b]])
        y = np.array([[low, high, high], [low, high, low]])
        side = np.stack((flat[..., 0], y, flat[..., 1]), axis=-1)
        u = (b-a)/np.hypot(*(b-a))
        into = np.array([-u[1], u[0]])
        if not room.buffer(.001).contains(sh.Point((a+b)/2+into*.01)):
            into = -into
        out.append(facing(side, (into[0], 0, into[1])))
    def along(a, b, middle):
        at = middle.project(sh.Point((a+b)/2))
        u = np.subtract(middle.interpolate(at+.5).coords[0], middle.interpolate(max(0, at-.5)).coords[0])
        return abs(np.dot(b-a, u)) > .8*np.hypot(*(b-a))*np.hypot(*u) > 0
    for n, (room, middle, floor, ceiling) in enumerate(own):
        flat = triangles(room)
        if not len(flat):
            continue
        out.append(facing(np.insert(flat, 1, ceiling, axis=2), (0, -1, 0)))
        # Where the opening meets the outline of the house it stays open.
        whole = sh.union_all([p.boundary for p in sh.get_parts(room) if p.geom_type == 'Polygon'])
        edge = whole.difference(rim)
        for m, (other, _, _, lower) in enumerate(own):
            if m == n or not other.intersects(room.buffer(.01)):
                continue
            shared = other.buffer(.005)
            if m > n and lower < ceiling:
                for a, b in lines(edge.intersection(shared)):
                    wall(a, b, lower, ceiling)
            edge = edge.difference(shared)
        for a, b in lines(edge):
            wall(a, b, floor, ceiling)
        if party is not None:
            for a, b in lines(whole.intersection(rim).intersection(party)):
                if along(a, b, middle):
                    wall(a, b, floor, ceiling)
    return np.concatenate(out) if out else np.empty((0, 3, 3))


def posts(plan, rooms):
    """Where a roof that lost its walls to passages needs posts, as squares clear of the way through.

    `rooms` are rows of (area, middle line, whether cars use it)."""
    left = plan.difference(sh.union_all([area for area, *_ in rooms]))
    left = left.buffer(-POST/2, join_style='mitre').buffer(POST/2, join_style='mitre')
    if left.area >= BARE*plan.area:
        return []
    out = []
    for p in (p for p in sh.get_parts(plan) if p.geom_type == 'Polygon'):
        # Corners first. Where a way takes one, the next free place along the rim carries the roof.
        rim = sh.get_coordinates(p.buffer(-POST/2-.01).boundary.segmentize(.5))
        for n, at in enumerate((*(corners := list(places(p, POST/2+.01))), *rim)):
            spot = sh.Point(at)
            if ((left.is_empty or left.distance(spot) > FAR) and
                    all(middle.distance(spot) > (LANE+POST if car else ROOM) for _, middle, car in rooms) and
                    all(spot.distance(o) > (1.4 if n < len(corners) else STEP*.7) for o in out)):
                out.append(spot)
    return [sh.orient_polygons(p.buffer(POST/2, cap_style='square')) for p in out]


def opened(faces, area, ceiling):
    """The faces with an opening taken out, and for each the number of the face it comes from."""
    x0, z0, x1, z1 = area.bounds
    low, high = faces[:, :, [0, 2]].min(1), faces[:, :, [0, 2]].max(1)
    hit = (low[:, 0] < x1) & (high[:, 0] > x0) & (low[:, 1] < z1) & (high[:, 1] > z0) & (faces[:, :, 1].min(1) < ceiling)
    parts = [without(f, area, ceiling) for f in faces[hit]]
    return (np.concatenate([faces[~hit], *parts]),
            np.concatenate([np.flatnonzero(~hit), np.repeat(np.flatnonzero(hit), [len(p) for p in parts])]))


def renumber(cuts, old, new, source):
    """The rows that replace triangles where houses touch, for the triangles of the opened house.

    A row holds the number of a triangle and the pieces drawn in its place. `source` gives the number that each new
    triangle had in the old house, or -1. A part of an opened triangle draws what the pieces cover of it."""
    where = {}
    for n, was in enumerate(source.tolist()):
        where.setdefault(was, []).append(n)
    out = []
    for was, *flat in cuts:
        a, b, c = old[was]*SCALE
        normal = np.cross(b-a, c-a)
        up = np.abs(normal).argmax()
        plan = [n for n in range(3) if n != up]
        drawn = None
        for n in where.get(was, ()):
            if (new[n] == old[was]).all():
                out.append([n, *flat])
                continue
            if drawn is None:
                pieces = sh.polygons(np.reshape(flat, (-1, 3, 3))[..., plan]*SCALE[plan]) if flat else []
                drawn = sh.union_all([p for p in pieces if p.area > 0])
            face = sh.Polygon(new[n][:, plan]*SCALE[plan])
            left = triangles(face.intersection(drawn))
            if len(left) and face.difference(drawn).area < 1e-4:
                continue
            faces = np.empty((len(left), 3, 3))
            faces[..., plan] = left
            faces[..., up] = a[up]-((left-a[plan]) @ normal[plan])/normal[up]
            out.append([n, *(facing(faces, normal)*BACK).round(2).ravel().tolist()])
    return sorted(out, key=lambda row: row[0])


def cut(tri, plan, ways, ground, cuts=(), beside=None):
    """A house with its passages, as (triangles in centimetres, areas that are open, rows of `cuts`), or None.

    `tri` holds whole centimetres, `plan` and `ways` metres from the same middle. `ground` gives the height of
    places in centimetres. `cuts` are the rows that replace triangles by their number. `beside` are the outlines of
    the neighbours."""
    faces, rooms = tri*SCALE, []
    numbers, top = np.arange(len(tri)), faces[:, :, 1].max()
    for area, middle, car in openings(plan, ways):
        levels = ground(sh.get_coordinates(sh.segmentize(middle, 1.)))
        if not np.isfinite(levels).all():
            continue
        ceiling = round(levels.max()+100*(CAR if car else PATH))
        if ceiling+100*ABOVE > top:
            ceiling = round(levels.max()+100*PATH)
            if ceiling+100*ABOVE > top:
                continue
        faces, rows = opened(faces, area, ceiling)
        numbers = numbers[rows]
        rooms.append((area, middle, car, levels.min()-FOOT, ceiling))
    if not rooms:
        return None
    stand = posts(plan, [r[:3] for r in rooms])
    low, high = min(r[3] for r in rooms), max(r[4] for r in rooms)
    sides = [side[side[:, :, 1].min(1) < high] for side in (prism(p, low, high) for p in stand)]
    out = np.rint(np.concatenate((faces, lining(plan, [(*r[:2], *r[3:]) for r in rooms], beside), *sides))*BACK).astype(np.int64)
    numbers = np.concatenate((numbers, np.full(len(out)-len(numbers), -1)))
    full = np.cross(out[:, 1]-out[:, 0], out[:, 2]-out[:, 0]).any(axis=1)
    return (out[full], [area.difference(sh.union_all(stand)) for area, *_ in rooms],
            renumber(cuts, tri, out[full], numbers[full]))
