"""Shapes from profiles: a moulding is a line of points that runs round an opening. Metres, x along the wall, y up, z out of it."""
import math

import numpy as np

TURN = math.pi * 2


class Shape:
    """Points and flat faces with a material each. `corners` makes the triangles that the game takes."""

    def __init__(self):
        self.points, self.faces, self.kinds = [], [], []

    def face(self, points, kind):
        at = len(self.points)
        self.points += [tuple(map(float, p)) for p in points]
        self.faces.append(tuple(range(at, at + len(points))))
        self.kinds.append(kind)

    def join(self, other, move=(0, 0, 0)):
        at = len(self.points)
        self.points += [tuple(a + b for a, b in zip(p, move)) for p in other.points]
        self.faces += [tuple(i + at for i in f) for f in other.faces]
        self.kinds += other.kinds
        return self

    def map(self, change):
        self.points = [tuple(map(float, change(*p))) for p in self.points]
        return self

    def triangles(self):
        return sum(len(f) - 2 for f in self.faces)

    def corners(self, crease=38):
        """Points, normals, triangles and the material of each, with soft normals across edges flatter than `crease` degrees.
        A large face counts more than a small one, so that a thin bevel bends the light and the faces beside it stay flat."""
        points = np.array(self.points)
        flat = []
        for f in self.faces:
            ring = points[list(f)]
            flat.append(np.cross(ring, np.roll(ring, -1, 0)).sum(0) / 2)
        areas = [np.linalg.norm(n) for n in flat]
        units = [n / a if a > 1e-12 else n for n, a in zip(flat, areas)]
        around = {}
        keys = [tuple(np.round(p, 5)) for p in points]
        for k, f in enumerate(self.faces):
            for i in f:
                around.setdefault(keys[i], []).append(k)
        limit, seen, out, tris, kinds = math.cos(math.radians(crease)), {}, [], [], []
        for k, f in enumerate(self.faces):
            if areas[k] < 1e-12:
                continue
            ring = []
            for i in f:
                n = sum((flat[j] for j in around[keys[i]] if units[j] @ units[k] > limit), np.zeros(3))
                n = n / np.linalg.norm(n)
                key = (keys[i], tuple(np.round(n, 3)), self.kinds[k])
                if key not in seen:
                    seen[key] = len(out)
                    out.append((points[i], n))
                ring.append(seen[key])
            for a, b in zip(ring[1:], ring[2:]):
                if len({ring[0], a, b}) == 3:
                    tris.append((ring[0], a, b))
                    kinds.append(self.kinds[k])
        return np.array([p for p, _ in out]), np.array([n for _, n in out]), np.array(tris), np.array(kinds)


def outwards(path, closed=True):
    """Which way is out at each point of a line in the wall, longer where two sides meet, so that mitres fit."""
    path = np.array(path, float)
    n = len(path)
    ways = []
    for i in range(n):
        sides = []
        for a, b in ((i - 1, i), (i, i + 1)):
            if closed or (a >= 0 and b < n):
                d = path[b % n] - path[a % n]
                d /= np.linalg.norm(d)
                sides.append(np.array([d[1], -d[0]]))
        way = sum(sides) / len(sides)
        ways.append(way / max(way @ way, .15))
    return path, np.array(ways)


def run(shape, path, profile, kind, closed=True, ends=True):
    """Draw `profile`, a list of (away from the line, out of the wall), along a line that turns left round its inside."""
    path, ways = outwards(path, closed)
    rows = [[(*(p + w * a), z) for a, z in profile] for p, w in zip(path, ways)]
    n = len(rows)
    for i in range(n if closed else n - 1):
        a, b = rows[i], rows[(i + 1) % n]
        for j in range(len(profile) - 1):
            shape.face([a[j], b[j], b[j + 1], a[j + 1]], kind)
    if not closed and ends:
        shape.face(rows[0], kind)
        shape.face(rows[-1][::-1], kind)
    return shape


def rect(left, bottom, right, top):
    return [(left, bottom), (right, bottom), (right, top), (left, top)]


def box(shape, low, high, kind, bevel=.003, back=False):
    """A block with a small bevel on the edges that face out. Its back is left out unless asked for."""
    (x0, y0, z0), (x1, y1, z1) = low, high
    b = min(bevel, (x1 - x0) / 3, (y1 - y0) / 3, (z1 - z0) / 2)
    run(shape, rect(x0, y0, x1, y1), [(0, z0), (0, z1 - b), (-b, z1)] if b else [(0, z0), (0, z1)], kind)
    shape.face([(x0 + b, y0 + b, z1), (x1 - b, y0 + b, z1), (x1 - b, y1 - b, z1), (x0 + b, y1 - b, z1)], kind)
    if back:
        shape.face([(x0, y0, z0), (x0, y1, z0), (x1, y1, z0), (x1, y0, z0)], kind)
    return shape


def tube(shape, points, radius, kind, sides=8, caps=True):
    """A round bar along a line in space."""
    points = np.array(points, float)
    n, rings = len(points), []
    side = None
    for i, p in enumerate(points):
        way = points[min(i + 1, n - 1)] - points[max(i - 1, 0)]
        way /= np.linalg.norm(way)
        if side is None:
            side = np.cross(way, (0, 0, 1) if abs(way[2]) < .9 else (1, 0, 0))
        side = side - way * (side @ way)
        side /= np.linalg.norm(side)
        other = np.cross(way, side)
        r = radius[i] if isinstance(radius, (list, tuple)) else radius
        rings.append([p + (side * math.cos(TURN * k / sides) + other * math.sin(TURN * k / sides)) * r for k in range(sides)])
    for a, b in zip(rings, rings[1:]):
        for k in range(sides):
            j = (k + 1) % sides
            shape.face([a[k], a[j], b[j], b[k]], kind)
    if caps:
        shape.face(rings[0][::-1], kind)
        shape.face(rings[-1], kind)
    return shape


def turned(shape, profile, centre, kind, sides=12):
    """A pot or a shade: (radius, height) turned round an upright line."""
    x, y, z = centre
    rings = [[(x + r * math.cos(TURN * k / sides), y + h, z - r * math.sin(TURN * k / sides)) for k in range(sides)] for r, h in profile]
    for a, b in zip(rings, rings[1:]):
        for k in range(sides):
            j = (k + 1) % sides
            shape.face([a[k], a[j], b[j], b[k]], kind)
    return shape


def arc(centre, radius, start, end, steps):
    return [(centre[0] + radius * math.cos(start + (end - start) * i / steps), centre[1] + radius * math.sin(start + (end - start) * i / steps)) for i in range(steps + 1)]


#: What a face is made of. The game has a paint for each name.
NAMES = ('plaster', 'wood', 'sheet', 'outer', 'inner', 'white', 'cloth', 'leaf', 'pot', 'iron', 'putty', 'room', 'glow', 'door', 'brass', 'stone', 'bulb',
         'frame', 'oak', 'linen', 'ink', 'cream', 'red', 'teal', 'goods', 'canvas', 'granite',
         'boards', 'tiles', 'chalk', 'amber', 'rose', 'sky')
PLASTER, WOOD, METAL, OUTER, INNER, WHITE, CLOTH, LEAF, POT, IRON, PUTTY, ROOM, GLOW, DOOR, BRASS, STONE, BULB, FRAME, OAK, LINEN, INK, CREAM, RED, TEAL, GOODS, CANVAS, GRANITE, BOARDS, TILES, CHALK, AMBER, ROSE, SKY = range(33)


def solid(shape, wanted):
    """The shape for Blender, a mesh for each material. Faces share the points where they meet, so that round things look round."""
    import kit
    out = []
    for kind in sorted(set(shape.kinds)):
        if not wanted(kind):
            continue
        at, points, faces = {}, [], []
        for face in (f for f, k in zip(shape.faces, shape.kinds) if k == kind):
            ring = []
            for i in face:
                key = tuple(round(v, 5) for v in shape.points[i])
                if key not in at:
                    at[key] = len(points)
                    points.append(key)
                if at[key] not in ring:
                    ring.append(at[key])
            if len(ring) > 2:
                faces.append(ring)
        out.append(kit.mesh(points, faces, NAMES[kind]))
    return out


def put(parts, name, *levels):
    """Add a part with its levels of detail. Its panes become a part of their own, as the game draws them after what is behind."""
    glass = (OUTER, INNER)
    parts[name] = [solid(s, lambda k: k not in glass) for s in levels]
    panes = [solid(s, lambda k: k in glass) for s in levels]
    if all(panes):
        parts[name+'-glass'] = panes
