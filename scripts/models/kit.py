"""Shapes from Blender. Each script in this folder models one family, and `build.py` runs it.

A script has a function `shapes` that gives a list of shapes for each level of detail of each part, the finest first:
`{'lamp': [[bowl, ring], [far_ring]]}`. A part is what the game can place, move or leave out by itself. `around(name)` can give
shapes that only throw shade on a part, such as the ground, and `assembled(parts, level)` the whole thing to look at. `LOOKS` has
places to look at it from, as `{'side': dict(eye=(3, 1.6, 0), aim=(0, 1, 0))}`. `REACH` is how far shade reaches in metres.
`SHEETS` names the materials of smooth panels.

Numbers are those of the game: metres, Y up, and the front of a vehicle looks towards negative Z. Everything here gives the
same file for the same script, so keep random numbers, clocks and the order of sets out of a script.
"""
import gzip
import hashlib
import json
import math
import sys
from pathlib import Path

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree
from mathutils.geometry import delaunay_2d_cdt

HERE = Path(__file__).resolve().parent
FORMAT = 1
#: Edges sharper than this stay sharp, unless a bevel rounds them.
SHARP = math.radians(38)


def _made(name, bm, material):
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    return _object(name, mesh, material)


def _object(name, mesh, material):
    mesh.materials.append(bpy.data.materials.get(material) or bpy.data.materials.new(material))
    o = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(o)
    return o


def mesh(points, faces, material, name='mesh'):
    """Any shape. Points of a face run anticlockwise as seen from outside."""
    made = bpy.data.meshes.new(name)
    made.from_pydata([tuple(p) for p in points], [], [tuple(f) for f in faces])
    made.validate()
    return _object(name, made, material)


def sheet(rows, material, round_=False, closed=False, name='sheet'):
    """A skin over rows of points. Its outside is where the rows go up while their points go to the right.
    `round_` joins the last point of a row to its first, `closed` the last row to the first."""
    high, wide = len(rows), len(rows[0])
    points = [p for row in rows for p in row]
    faces = []
    for j in range(high if closed else high-1):
        for i in range(wide if round_ else wide-1):
            k, n = (i+1) % wide, (j+1) % high
            faces.append((j*wide+i, j*wide+k, n*wide+k, n*wide+i))
    made = mesh(points, faces, material, name)
    edit(made, lambda bm: bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6))
    return made


def box(centre, size, material, bevel=.003, segments=2, name='box'):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1, matrix=Matrix.Translation(centre) @ Matrix.Diagonal((*size, 1)))
    o = _made(name, bm, material)
    return round_edges(o, bevel, segments) if bevel else o


def lathe(profile, material, axis=(0, 1, 0), at=(0, 0, 0), steps=32, name='lathe'):
    """Turn a line of (radius, distance along the axis) around it. The outside is on the right of the line as it goes up."""
    along = Vector(axis).normalized()
    side = along.orthogonal().normalized()
    other = along.cross(side)
    middle = Vector(at)
    rows = [[middle+along*h+(side*math.cos(a)+other*math.sin(a))*r for a in (2*math.pi*i/steps for i in range(steps))]
            for r, h in profile]
    return sheet(rows, material, round_=True, name=name)


def tube(path, radius, material, sides=12, ends=True, name='tube'):
    """A round bar along points, with corners as they are. Give a bend as many points as it should have."""
    path = [Vector(p) for p in path]
    rows, side = [], None
    for i, p in enumerate(path):
        way = ((path[min(i+1, len(path)-1)]-p).normalized()+(p-path[max(i-1, 0)]).normalized()).normalized()
        side = way.orthogonal().normalized() if side is None else (side-way*side.dot(way)).normalized()
        other = way.cross(side)
        bend = 1
        if 0 < i < len(path)-1:
            bend = 1/max(.3, way.dot((path[i+1]-p).normalized()))
        rows.append([p+(side*math.cos(a)+other*math.sin(a))*radius*bend for a in (2*math.pi*k/sides for k in range(sides))])
    o = sheet(rows, material, round_=True, name=name)
    if ends:
        edit(o, lambda bm: bmesh.ops.holes_fill(bm, edges=[e for e in bm.edges if e.is_boundary]))
    return o


def prism(outline, way, material, bevel=0, segments=2, name='prism'):
    """An outline of points, anticlockwise as seen against `way`, pushed out along `way`."""
    n, way = len(outline), Vector(way)
    points = [Vector(p) for p in outline]
    points += [p+way for p in points]
    faces = [tuple(reversed(range(n))), tuple(range(n, 2*n))]+[(i, (i+1) % n, n+(i+1) % n, n+i) for i in range(n)]
    o = mesh(points, faces, material, name)
    return round_edges(o, bevel, segments) if bevel else o


# Panels cut out of a curved skin. A skin is a function that gives the place of (u, v), which are metres along and up it.
# Its outside is where u goes to the left and v up, as on the right side of a car seen from outside, where u is Z.

def rounded(corners, steps=6):
    """An outline from corners (u, v, radius), each turned into an arc."""
    out, n = [], len(corners)
    for i, (u, v, *r) in enumerate(corners):
        p, r = Vector((u, v)), r[0] if r else 0
        a, b = Vector(corners[i-1][:2])-p, Vector(corners[(i+1) % n][:2])-p
        la, lb = a.length, b.length
        a, b = a/la, b/lb
        half = math.acos(max(-1, min(1, a.dot(b))))/2
        if r <= 0 or half > 1.5533:
            out.append((u, v))
            continue
        far = min(r/math.tan(half), la*.499, lb*.499)
        r = far*math.tan(half)
        middle = p+(a+b).normalized()*(r/math.sin(half))
        first, last = p+a*far-middle, p+b*far-middle
        turn = math.atan2(first.x*last.y-first.y*last.x, first.dot(last))
        for k in range(steps+1):
            angle = turn*k/steps
            c, s = math.cos(angle), math.sin(angle)
            out.append((middle.x+first.x*c-first.y*s, middle.y+first.x*s+first.y*c))
    return out


def rect(u0, v0, u1, v1, r=0):
    return [(u0, v0, r), (u1, v0, r), (u1, v1, r), (u0, v1, r)]


def outward(skin, u, v, e=1e-3):
    p = [Vector(skin(*at)) for at in ((u-e, v), (u+e, v), (u, v-e), (u, v+e))]
    return (p[3]-p[2]).cross(p[1]-p[0]).normalized()


def _split(ring, lines, drawn=()):
    """More points where the sides of a ring cross the lines along which its skin bends, or lines that are drawn on it."""
    out = []
    for a, b in zip(ring, ring[1:]+ring[:1]):
        cuts = {0.}
        for axis in (0, 1):
            way = b[axis]-a[axis]
            if abs(way) > 1e-9:
                cuts |= {round(k, 9) for k in ((at-a[axis])/way for at in lines[axis]) if 1e-4 < k < 1-1e-4}
        for p, q in (pair for line in drawn for pair in zip(line, line[1:])):
            d = (b[0]-a[0])*(q[1]-p[1])-(b[1]-a[1])*(q[0]-p[0])
            if abs(d) > 1e-12:
                k = ((p[0]-a[0])*(q[1]-p[1])-(p[1]-a[1])*(q[0]-p[0]))/d
                m = ((p[0]-a[0])*(b[1]-a[1])-(p[1]-a[1])*(b[0]-a[0]))/d
                if 1e-4 < k < 1-1e-4 and 0 <= m <= 1:
                    cuts.add(round(k, 9))
        out += [(a[0]+(b[0]-a[0])*k, a[1]+(b[1]-a[1])*k) for k in sorted(cuts)]
    return out


def _inside(p, ring):
    hit = False
    for (x0, y0), (x1, y1) in zip(ring, ring[1:]+ring[:1]):
        if (y0 > p[1]) != (y1 > p[1]) and p[0] < x0+(x1-x0)*(p[1]-y0)/(y1-y0):
            hit = not hit
    return hit


def plate(skin, outline, material, holes=(), out=0, bevel=.003, segments=2, depth=.012, bends=((), ()), drawn=(), flush=False,
          name='plate', half=False):
    """A panel that lies `out` metres over a skin, with an edge that is `bevel` round and turns `depth` inwards.
    `out` can be a function of (u, v). `bends` are the u and the v where the panel gets points to follow the skin.
    `material` can be a function of (u, v) as well, if the lines between the colours are `drawn` as lists of points.
    The holes have the same edge, unless they are `flush` with what fills them. With `half` only what lies right of X 0 is kept, for a
    twin on the other side. One of the bends must run along that line."""
    over = out if callable(out) else lambda u, v: out
    lie = (lambda u, v: Vector(skin(u, v))+outward(skin, u, v)*over(u, v)) if callable(out) else skin
    points, places, normals, wear, faces, rims = [], [], [], [], [], []

    def point(u, v, way, high=0., side=0., drop=0., rub=0.):
        """`way` leads into the panel along the skin. `high` and `side` share out the normal."""
        p, n = Vector(skin(u, v)), outward(skin, u, v)
        face = outward(lie, u, v)
        points.append(p+n*(over(u, v)-drop))
        if side:
            e = 1e-3
            flat = Vector(skin(u-way[0]*e, v-way[1]*e))-p
            face = (face*high+(flat-n*flat.dot(n)).normalized()*side).normalized()
        normals.append(face)
        wear.append(rub)
        places.append((u, v))
        return len(points)-1

    for number, ring in enumerate((outline, *holes)):
        ring = [tuple(p[:2]) for p in ring]
        area = sum(a[0]*b[1]-b[0]*a[1] for a, b in zip(ring, ring[1:]+ring[:1]))
        if (area > 0) != (number == 0):
            ring.reverse()
        ring = _split(ring, bends, drawn)
        n, ways = len(ring), []
        for i in range(n):
            a, p, b = (Vector(ring[k % n]) for k in (i-1, i, i+1))
            d0, d1 = (p-a).normalized(), (b-p).normalized()
            n0, n1 = Vector((-d0.y, d0.x)), Vector((-d1.y, d1.x))
            ways.append((n0+n1)/max(.35, 1+n0.dot(n1)))
        if number and flush:
            rims.append(ring)
            continue
        rims.append([(u+w.x*bevel, v+w.y*bevel) for (u, v), w in zip(ring, ways)])
        rows = []
        if bevel:
            for k in range(segments+1):
                a = math.pi/2*k/segments
                rows.append((bevel*(1-math.sin(a)), bevel*(1-math.cos(a)), math.cos(a), math.sin(a), math.sin(2*a)))
        elif depth:
            rows.append((0, 0, 0, 1, 0))
        if depth and depth > bevel:
            rows.append((0, depth, 0, 1, 0))
        made = [[point(u+w.x*far, v+w.y*far, w.normalized(), high, side, drop, rub) for (u, v), w in zip(ring, ways)]
                for far, drop, high, side, rub in rows]
        for lower, upper in zip(made[1:], made):
            for i in range(n):
                j = (i+1) % n
                faces.append((lower[j], lower[i], upper[i], upper[j]))
    flat = [p for ring in rims for p in ring]
    edges, first = [], 0
    for ring in rims:
        edges += [(first+i, first+(i+1) % len(ring)) for i in range(len(ring))]
        first += len(ring)
    for line in drawn:
        flat += [tuple(p[:2]) for p in line]
        edges += [(first+i, first+i+1) for i in range(len(line)-1)]
        first += len(line)
    corners, _, triangles, *_ = delaunay_2d_cdt([Vector(p) for p in flat], edges, [], 0, 1e-7)
    bm = bmesh.new()
    spots = [bm.verts.new((*p, 0)) for p in corners]
    for t in triangles:
        middle = [sum(corners[i][axis] for i in t)/3 for axis in (0, 1)]
        if _inside(middle, rims[0]) and not any(_inside(middle, ring) for ring in rims[1:]):
            bm.faces.new([spots[i] for i in t])
    for axis in (0, 1):
        for at in bends[axis]:
            place, way = [0, 0, 0], [0, 0, 0]
            place[axis], way[axis] = at, 1
            bmesh.ops.bisect_plane(bm, geom=[*bm.verts, *bm.edges, *bm.faces], plane_co=place, plane_no=way, dist=1e-5)
    bmesh.ops.triangulate(bm, faces=bm.faces)
    bm.verts.index_update()
    own = {v.index: point(v.co.x, v.co.y, (0, 0)) for v in bm.verts if v.link_faces}
    for f in bm.faces:
        ring = [v.index for v in f.verts]
        (ax, ay), (bx, by), (cx, cy) = (v.co.xy for v in f.verts)
        if (bx-ax)*(cy-ay)-(by-ay)*(cx-ax) > 0:
            ring.reverse()
        faces.append(tuple(own[i] for i in ring))
    bm.free()
    if half:
        faces = [f for f in faces if sum(points[i].x for i in f) > 0]
        kept = {i: k for k, i in enumerate(sorted({i for f in faces for i in f}))}
        faces = [tuple(kept[i] for i in f) for f in faces]
        points, places, normals, wear = ([row[i] for i in kept] for row in (points, places, normals, wear))
    if callable(material):
        material = [material(*(sum(places[i][axis] for i in f)/len(f) for axis in (0, 1))) for f in faces]
    return _smooth(points, faces, normals, wear, material, name)


def patch(skin, us, vs, material, name='patch'):
    """A skin over a grid of its own, lit as the exact shape."""
    return drape(skin, [[(u, v) for u in us] for v in vs], material, name)


def drape(skin, rows, material, name='drape'):
    """The same over any rows of (u, v), from the lowest up."""
    points = [Vector(skin(u, v)) for row in rows for u, v in row]
    normals = [outward(skin, u, v) for row in rows for u, v in row]
    w = len(rows[0])
    faces = [(j*w+i+1, j*w+i, (j+1)*w+i, (j+1)*w+i+1) for j in range(len(rows)-1) for i in range(w-1)]
    return _smooth(points, faces, normals, [0.]*len(points), material, name)


def _smooth(points, faces, normals, wear, material, name):
    """A shape that brings its normals. `finished` leaves it alone. `material` is one, or one for each face."""
    lost = [i for i, n in enumerate(normals) if not Vector(n).length > .5]
    if lost:
        raise ValueError(f'{name} in {material if isinstance(material, str) else "many colours"} has no outside at {tuple(points[lost[0]])}')
    made = bpy.data.meshes.new(name)
    made.from_pydata([tuple(p) for p in points], [], faces)
    made.shade_smooth()
    made.normals_split_custom_set_from_vertices([tuple(n) for n in normals])
    made.attributes.new('wear', 'FLOAT', 'POINT').data.foreach_set('value', wear)
    names = [material] if isinstance(material, str) else sorted(set(material))
    o = _object(name, made, names[0])
    for other in names[1:]:
        made.materials.append(bpy.data.materials.get(other) or bpy.data.materials.new(other))
    if names[1:]:
        made.polygons.foreach_set('material_index', [names.index(m) for m in material])
    o['lit'] = True
    return o


def span(a, b, most):
    """Points from a to b that are at most so far apart."""
    n = max(1, math.ceil(abs(b-a)/most-1e-9))
    return [a+(b-a)*i/n for i in range(n+1)]


def slab(w, h, radius, steps, material, arc=6, open_=False, name='slab'):
    """A flat shape with round corners, wide along x and high along y: pairs of an inset from its rim and a height along z, from its foot
    upwards. The last pair is closed, unless it is `open_`."""
    rows = []
    for inset, z in steps:
        r, row = max(.0003, radius-inset), []
        for q, (sx, sy) in enumerate(((1, 1), (-1, 1), (-1, -1), (1, -1))):
            for k in range(arc):
                a = (q+k/(arc-1))*math.pi/2
                row.append((sx*(w/2-inset-r)+r*math.cos(a), sy*(h/2-inset-r)+r*math.sin(a), z))
        rows.append(row)
    o = sheet(rows, material, round_=True, name=name)
    if open_:
        return o
    top = steps[-1][1]
    return edit(o, lambda bm: bmesh.ops.contextual_create(bm, geom=[e for e in bm.edges if e.is_boundary and all(abs(v.co.z-top) < 1e-7 for v in e.verts)]))


def net(o, step, ways='XY'):
    """Cut the faces of a shape along a grid. Shade changes only at points, so a large flat face needs some."""
    def cuts(bm):
        for way in ways:
            axis = 'XYZ'.index(way)
            normal = Vector([float(i == axis) for i in range(3)])
            places = [v.co[axis] for v in bm.verts]
            low, high = min(places), max(places)
            n = max(1, round((high-low)/step))
            for i in range(1, n):
                bmesh.ops.bisect_plane(bm, geom=[*bm.verts, *bm.edges, *bm.faces], plane_co=normal*(low+(high-low)*i/n), plane_no=normal, dist=1e-6)
    return edit(o, cuts)


def edit(o, change):
    """Work on the points and faces of a shape with bmesh."""
    bm = bmesh.new()
    bm.from_mesh(o.data)
    change(bm)
    bm.to_mesh(o.data)
    bm.free()
    return o


def _apply(o, kind, **settings):
    modifier = o.modifiers.new(kind, kind)
    for key, value in settings.items():
        setattr(modifier, key, value)
    deps = bpy.context.evaluated_depsgraph_get()
    made = bpy.data.meshes.new_from_object(o.evaluated_get(deps), preserve_all_data_layers=True, depsgraph=deps)
    o.modifiers.clear()
    o.data = made
    return o


def round_edges(o, width=.003, segments=2, angle=30):
    """Bevel every edge sharper than `angle` degrees. This is what catches the light."""
    return _apply(o, 'BEVEL', width=width, segments=segments, limit_method='ANGLE', angle_limit=math.radians(angle),
                  harden_normals=False, use_clamp_overlap=True)


def cut(o, tool, keep=False):
    """Take `tool` away from a closed shape. The cut faces have the material of the tool."""
    _apply(o, 'BOOLEAN', operation='DIFFERENCE', solver='EXACT', object=tool)
    if not keep:
        bpy.data.objects.remove(tool)
    return o


def thicken(o, depth):
    """Give an open skin a back, `depth` metres behind it."""
    return _apply(o, 'SOLIDIFY', thickness=depth, offset=-1)


def coarse(o, share):
    """A copy with about this share of the triangles, for the distance."""
    return _apply(copy(o), 'DECIMATE', ratio=share)


def copy(o):
    made = o.copy()
    made.data = o.data.copy()
    bpy.context.scene.collection.objects.link(made)
    return made


def move(o, by=(0, 0, 0), turn=0, axis='Y', size=1):
    """Turn around the origin by degrees, scale, then move. A negative size in one direction mirrors."""
    scale = Matrix.Diagonal((*((size,)*3 if isinstance(size, (int, float)) else size), 1))
    matrix = Matrix.Translation(by) @ Matrix.Rotation(math.radians(turn), 4, axis) @ scale
    o.data.transform(matrix)
    if matrix.determinant() < 0:
        o.data.flip_normals()
    return o


def mirrored(o, axis='X'):
    return move(copy(o), size=tuple(-1 if a == axis else 1 for a in 'XYZ'))


def finished(o):
    """Smooth all but the sharp edges. Large faces decide how their edges are lit, so that a bevel does not bend the light of the
    flat beside it."""
    if o.get('lit'):
        return o
    o.data.shade_smooth()
    o.data.set_sharp_from_angle(angle=SHARP)
    return _apply(o, 'WEIGHTED_NORMAL', keep_sharp=True, weight=50)


# What a file holds.

def _corners(objects):
    """Every corner of every triangle: place, normal, wear and material."""
    names, out = [], []
    for o in objects:
        data = o.data
        data.calc_loop_triangles()
        place = np.empty(len(data.vertices)*3, np.float32)
        data.vertices.foreach_get('co', place)
        place = place.reshape(-1, 3)
        loops = np.empty(len(data.loops), np.int32)
        data.loops.foreach_get('vertex_index', loops)
        normal = np.empty(len(data.loops)*3, np.float32)
        data.corner_normals.foreach_get('vector', normal)
        triangles = np.empty(len(data.loop_triangles)*3, np.int32)
        data.loop_triangles.foreach_get('loops', triangles)
        kind = np.empty(len(data.loop_triangles), np.int32)
        data.loop_triangles.foreach_get('material_index', kind)
        own = [m.name for m in data.materials]
        for name in own:
            if name not in names:
                names.append(name)
        numbers = np.array([names.index(name) for name in own])[np.clip(kind, 0, len(own)-1)]
        vertex = loops[triangles]
        out.append((place[vertex], normal.reshape(-1, 3)[triangles], _wear(o)[vertex], np.repeat(numbers, 3)))
    return names, [np.concatenate(columns) for columns in zip(*out)]


def _wear(o):
    """1 on edges so tight that hands and brushes rub them bare, and 0 on what is flat or hollow."""
    if 'wear' in o.data.attributes:
        return np.array([v.value for v in o.data.attributes['wear'].data], np.float32)
    data = o.data
    most = np.zeros(len(data.vertices), np.float32)
    normals = [v.vector for v in data.vertex_normals]
    for e in data.edges:
        a, b = e.vertices
        way = data.vertices[b].co-data.vertices[a].co
        far = way.length_squared
        if far > 1e-12:
            bend = (normals[b]-normals[a]).dot(way)/far
            most[a], most[b] = max(most[a], bend), max(most[b], bend)
    return np.clip((most-50)/250, 0, 1)


def _rays(n=80):
    """Directions over a half sphere, more of them near its top, always the same."""
    turn = math.pi*(3-math.sqrt(5))
    out = []
    for i in range(n):
        high = math.sqrt(1-(i+.5)/n)
        flat = math.sqrt(1-high*high)
        out.append((flat*math.cos(turn*i), flat*math.sin(turn*i), high))
    return out


def _outside(p, n, tree, cover=.03):
    """A start just outside a sheet. A strip or the next sheet may lie on its edge, and from under it a corner sees no sky at all."""
    start, left = p+n*.006, cover
    while left > 0:
        far = tree.ray_cast(start, n, left)[3]
        if far is None:
            break
        start, left = start+n*(far+.004), left-far-.004
    return start


def _even(sky, normal, solid, sheet, step=.06):
    """Lift every corner inside a smooth sheet that is more than `step` darker than its neighbours there: one dark corner shows as a
    diamond with straight sides."""
    edges = np.concatenate([solid[:, [0, 1]], solid[:, [1, 2]], solid[:, [2, 0]]])
    edges = np.unique(np.concatenate([edges, edges[:, ::-1]]), axis=0)
    a, b = edges.T
    a, b = edges[sheet[a] & sheet[b] & ((normal[a]*normal[b]).sum(1) > .9)].T
    count = np.bincount(a, minlength=len(sky))
    inside = count >= 3
    for _ in range(200):
        mean = np.bincount(a, sky[b], len(sky))/np.maximum(count, 1)
        lifted = np.where(inside, np.maximum(sky, mean-step), sky)
        if np.abs(lifted-sky).max(initial=0) < 1e-4:
            break
        sky = lifted
    return sky


def _open(places, normals, tree, reach, sheet, rays=_rays()):
    """How much of the sky over each point nothing nearer than `reach` metres takes away."""
    out = np.empty(len(places), np.float32)
    for i, (p, n) in enumerate(zip(places, normals)):
        n = Vector(n).normalized()
        side = n.orthogonal().normalized()
        other = n.cross(side)
        start = _outside(Vector(p), n, tree) if sheet[i] else Vector(p)+n*.0015
        closed = 0
        for x, y, z in rays:
            far = tree.ray_cast(start, side*x+other*y+n*z, reach)[3]
            if far is not None:
                closed += 1-(far/reach)**2
        out[i] = 1-closed/len(rays)
    return out


def _pack(corners, tree, reach, sheets):
    """Join equal corners, in the order in which the triangles need them. `sheets` are the numbers of the materials of smooth panels."""
    place, normal, wear, kind = corners
    normal = normal/np.maximum(np.linalg.norm(normal, axis=1, keepdims=True), 1e-9)
    # A sliver has no normal. The game reads that as one along Z, so its shade is measured there.
    normal[np.isin(kind, sheets) & ~normal.any(1)] = 0, 0, 1
    # An octahedron unfolded onto a square holds a direction in two numbers.
    flat = normal/np.abs(normal).sum(1, keepdims=True)
    folded = (1-np.abs(flat[:, [1, 0]]))*np.where(flat[:, :2] >= 0, 1, -1)
    square = np.where(flat[:, 2:] >= 0, flat[:, :2], folded)
    coded = np.round(square*32767).astype(np.int32)
    key = np.concatenate([np.round(place*20000).astype(np.int32), coded//64, kind[:, None].astype(np.int32)], axis=1)
    _, first, index = np.unique(key, axis=0, return_index=True, return_inverse=True)
    order = np.argsort(first, kind='stable')
    rank = np.empty_like(order)
    rank[order] = np.arange(len(order))
    index, first = rank[index.reshape(-1)], first[order]
    solid = index.reshape(-1, 3)
    solid = solid[(solid[:, 0] != solid[:, 1]) & (solid[:, 1] != solid[:, 2]) & (solid[:, 0] != solid[:, 2])]
    sheet = np.isin(kind[first], sheets)
    sky = _open(place[first], normal[first], tree, reach, sheet)
    if sheet.any():
        sky = _even(sky, normal[first], solid, sheet)
    if len(first) > 65535:
        raise SystemExit(f'{len(first)} points in one part. Split it: 65535 is the most')
    return place[first], coded[first], np.round(sky*255), np.round(wear[first]*255), kind[first], solid.reshape(-1)


def save(parts, out, script, around=None, reach=.5, beside=None, sheets=()):
    """Write the family. `around` gives shapes for the name of a part that only throw shade on it, and `beside` has a list of them
    for each of its levels. What is marked as `thin` lies on a panel like paint, so it throws none. `sheets` names the materials of smooth panels, whose shade is measured outside
    of what covers their edges."""
    materials, header, sections, triangles = [], [], [[] for _ in range(6)], {}
    points = corners = 0
    for name, levels in parts.items():
        made = []
        for k, level in enumerate(levels):
            names, data = _corners(level)
            for n in names:
                if n not in materials:
                    materials.append(n)
            data[3] = np.array([materials.index(n) for n in names])[data[3]]
            bm = bmesh.new()
            for o in (*level, *(around(name) if around else ()), *(beside[name][k] if beside and name in beside else ())):
                if not o.get('thin'):
                    bm.from_mesh(o.data)
            made.append(_pack(data, BVHTree.FromBMesh(bm), reach, [materials.index(s) for s in sheets if s in materials]))
            bm.free()
        everything = np.concatenate([m[0] for m in made])
        low, high = everything.min(0), everything.max(0)
        size = np.maximum(high-low, 1e-6)
        rows = []
        for place, normal, sky, wear, kind, index in made:
            rows.append([points, len(place), corners, len(index)])
            points += len(place)
            corners += len(index)
            steps = np.diff(index, prepend=0).astype(np.int64) % 65536
            for section, values in zip(sections, (np.round((place-low)/size*65535).astype('<u2').T, normal.astype('<i2').T, sky.astype('u1'),
                                                  wear.astype('u1'), kind.astype('u1'), steps.astype('<u2'))):
                section.append(values)
        header.append(dict(name=name, at=[round(float(v), 6) for v in low], size=[round(float(v), 6) for v in size], levels=rows))
        triangles[name] = [len(m[5])//3 for m in made]
    place, normal, sky, wear, kind, steps = sections
    # What has two bytes comes first, so that each list begins at an even place.
    arrays = [*np.concatenate(place, axis=1), *np.concatenate(normal, axis=1), *(np.concatenate(s) for s in (steps, sky, wear, kind))]
    text = json.dumps(dict(format=FORMAT, sources=sources(script), points=points, corners=corners, materials=materials, parts=header),
                      separators=(',', ':')).encode()
    text += b' '*(-len(text) % 4)
    body = b'RCM1'+len(text).to_bytes(4, 'little')+text+b''.join(a.tobytes() for a in arrays)
    out.write_bytes(gzip.compress(body, 9, mtime=0))
    return dict(triangles=triangles, points=points, bytes=out.stat().st_size, sha256=hashlib.sha256(out.read_bytes()).hexdigest()[:16])


def sources(script):
    """The scripts that made a file, without the kit. A test compares them with the ones in the tree."""
    files = {Path(m.__file__).resolve() for m in list(sys.modules.values()) if getattr(m, '__file__', None)}
    own = {script.resolve()} | {f for f in files if f.parent == HERE and f.name not in ('kit.py', 'build.py')}
    return {f.name: hashlib.sha256(f.read_bytes()).hexdigest()[:16] for f in sorted(own)}


def look(objects, out, eye, aim, fov=40, width=1100, height=760, samples=24, light=(-1, .55, -.35), colours=None, strips=(), studio=False):
    """A grey picture with light from one side, to judge the shape alone. `colours` gives materials a grey of their own.
    With `strips` it is dark but for long lamps along Z, each as (x, y, width), and everything is polished: their mirror images
    show every bump and break of a body. A `studio` has a floor, and wide soft lamps over it and beside it."""
    if studio:
        strips = (0, 5, 2.6), (7, 2.6, 1.8), (-7, 3, 1.4)
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.samples, scene.cycles.use_denoising, scene.cycles.seed = samples, True, 1
    scene.render.resolution_x, scene.render.resolution_y = width, height
    scene.view_settings.view_transform = 'AgX'
    wanted = set(objects)
    for o in scene.collection.objects:
        if o.type == 'MESH':
            o.hide_render = o not in wanted
    for m in bpy.data.materials:
        grey, rough = (colours or {}).get(m.name, (.42, .45))
        m.use_nodes = True
        shader = m.node_tree.nodes['Principled BSDF']
        shader.inputs['Base Color'].default_value = (*((grey,)*3 if isinstance(grey, (int, float)) else grey), 1)
        shader.inputs['Roughness'].default_value = .04 if strips and not studio else rough
        if strips and (not studio or colours and m.name == 'paint'):
            shader.inputs['Coat Weight'].default_value = 1
    world = bpy.data.worlds.new('sky')
    world.use_nodes = True
    world.node_tree.nodes['Background'].inputs[0].default_value = (.5, .56, .66, 1)
    world.node_tree.nodes['Background'].inputs[1].default_value = .45 if studio else .02 if strips else .55
    scene.world = world
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
    sun.data.energy, sun.data.angle = 0 if strips else 3.6, math.radians(3)
    sun.matrix_world = _facing(-Vector(light), Vector((0, 0, 0)))
    lamps = []
    for x, y, w in strips:
        way = Vector((0, 1.6, 0))-Vector((x, y, 0))
        flat = Vector((-way.y, way.x, 0)).normalized()*w/2
        lamp = mesh([(x-flat.x, y-flat.y, -30), (x+flat.x, y+flat.y, -30), (x+flat.x, y+flat.y, 40), (x-flat.x, y-flat.y, 40)], [(0, 1, 2, 3)], 'strip')
        glow = bpy.data.materials['strip']
        glow.use_nodes = True
        glow.node_tree.nodes['Principled BSDF'].inputs['Emission Color'].default_value = (1, 1, 1, 1)
        glow.node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value = 5 if studio else 9
        lamp.visible_camera = not studio
        lamps.append(lamp)
    if studio:
        lamps.append(mesh([(-30, 0, -30), (-30, 0, 30), (30, 0, 30), (30, 0, -30)], [(0, 1, 2, 3)], 'floor'))
        floor = bpy.data.materials['floor']
        floor.use_nodes = True
        floor.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.2, .2, .21, 1)
        floor.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = .7
    camera = bpy.data.objects.new('eye', bpy.data.cameras.new('eye'))
    camera.data.angle, camera.data.clip_start = math.radians(fov), .01
    camera.matrix_world = _facing(Vector(aim)-Vector(eye), Vector(eye))
    for o in (sun, camera):
        scene.collection.objects.link(o)
    scene.camera = camera
    scene.render.filepath = str(out)
    bpy.ops.render.render(write_still=True)
    for o in (sun, camera, *lamps):
        bpy.data.objects.remove(o)


def _facing(way, at):
    back = -Vector(way).normalized()
    side = Vector((0, 1, 0)).cross(back)
    side = side.normalized() if side.length > 1e-6 else Vector((1, 0, 0))
    up = back.cross(side)
    return Matrix([(side[i], up[i], back[i], at[i]) for i in range(3)]+[(0, 0, 0, 1)])
