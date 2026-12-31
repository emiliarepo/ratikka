"""The small Helsinki in Blender: materials, dusk, houses, sea and lines for phone.py and atlas.py."""
import bpy, json
from math import pi
from mathutils import Matrix, Vector
from pathlib import Path
import numpy as np

BEAT = 14
FOG = [45., 78.]
SCALE = 1/25
COLOURS = dict(tram=(0, .62, .26), light=(0, .52, .62), train=(.5, .12, .85), metro=(1, .2, .02))
at = lambda beat: beat*BEAT+1

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = 'BLENDER_EEVEE'
scene.render.fps = 30
bpy.context.preferences.edit.keyframe_new_interpolation_type = 'LINEAR'
scene.eevee.taa_render_samples = 32
scene.eevee.use_raytracing = True
scene.render.use_motion_blur, scene.render.motion_blur_shutter = True, .45
scene.view_settings.view_transform = 'Standard'
scene.world = bpy.data.worlds.new('dusk')
scene.world.use_nodes = True


class Nodes:
    """A material written as expressions."""
    def __init__(self, name, world=False):
        self.m = scene.world if world else bpy.data.materials.new(name)
        self.m.use_nodes = True
        self.t = self.m.node_tree
        self.t.nodes.clear()
        self.out = self.t.nodes.new('ShaderNodeOutputWorld' if world else 'ShaderNodeOutputMaterial')

    def add(self, kind, into=None, out=0, **kw):
        n = self.t.nodes.new('ShaderNode'+kind)
        for k, v in kw.items():
            setattr(n, k, v)
        for k, v in (into or {}).items():
            if hasattr(v, 'is_output') or isinstance(v, bpy.types.NodeSocket):
                self.t.links.new(v, n.inputs[k])
            else:
                n.inputs[k].default_value = v
        return n.outputs[out]

    def math(self, op, a, b=0., c=0.):
        return self.add('Math', {0: a, 1: b, 2: c}, operation=op)

    def dusk(self, height):
        """The evening of the pantograph render: a red edge under a deep blue sky."""
        ramp = self.t.nodes.new('ShaderNodeValToRGB')
        band = ramp.color_ramp.elements
        band[0].position, band[0].color = .0, (.30, .085, .075, 1)
        band[1].position, band[1].color = 1, (.004, .018, .05, 1)
        for place, colour in ((.12, (.21, .06, .085, 1)), (.34, (.055, .04, .10, 1)), (.62, (.012, .035, .085, 1))):
            band.new(place).color = colour
        self.t.links.new(self.add('MapRange', {0: height, 1: -.03, 2: .62}), ramp.inputs[0])
        return ramp.outputs[0]

    def end(self, socket, fog=True):
        if fog:
            # The far city gives way to the dusk, so that no edge of the model shows.
            deep = self.add('CameraData', out=2)
            up = self.math('MULTIPLY', self.add('SeparateXYZ', {0: self.add('NewGeometry', out=4)}, 2), -1.)
            q = self.add('MapRange', {0: deep, 1: FOG[0], 2: FOG[1], 3: 0., 4: 1.})
            q = self.add('MixShader', {0: q, 1: socket, 2: self.add('Emission', {0: self.dusk(up), 1: 1.})})
            socket = q
        self.t.links.new(socket, self.out.inputs[0])
        return self.m


def mesh(name, points, faces, material, normals=None, parent=None):
    m = bpy.data.meshes.new(name)
    m.from_pydata(points, [], faces)
    m.materials.append(material)
    o = bpy.data.objects.new(name, m)
    scene.collection.objects.link(o)
    o.parent = parent
    return o


def rounded(w, h, r, n=12):
    from math import cos, sin
    return [(sx*(w/2-r)+r*cos(a0+pi/2*i/n), sz*(h/2-r)+r*sin(a0+pi/2*i/n)) for sx, sz, a0 in ((1, 1, 0), (-1, 1, pi/2), (-1, -1, pi), (1, -1, 3*pi/2)) for i in range(n+1)]


def glow(name, colour, strength):
    n = Nodes(name)
    return n.end(n.add('Emission', {0: (*colour, 1), 1: strength}))


def sky():
    n = Nodes('dusk', world=True)
    up = n.add('SeparateXYZ', {0: n.add('TexCoord')}, 2)
    n.end(n.add('Background', {0: n.dusk(up), 1: 1.}), fog=False)


class Town:
    """The houses as a crowd: each can grow, shrink and jump by itself."""
    def __init__(self, thing, points, owner, middles):
        self.mesh, self.rest = thing.data, np.array(points, np.float32)
        self.owner, self.middles = np.array(owner), np.array(middles, np.float32)
        self.dice = np.random.default_rng(12).random((len(middles), 16), np.float32)

    def move(self, tall, up=0.):
        now = self.rest.copy()
        now[:, 2] = now[:, 2]*np.asarray(tall, np.float32)[self.owner]
        if np.ndim(up):
            now[:, 2] += np.asarray(up, np.float32)[self.owner]
        self.mesh.vertices.foreach_set('co', now.ravel())
        self.mesh.update()


def spring(t, swings=1.4, calm=3.2):
    """From 0 to 1 with a swing past it. `t` in beats."""
    t = np.maximum(t, 0)
    return 1-np.exp(-calm*t)*np.cos(2*pi*swings*t)


def bake(thing, beats, pose):
    """Keys on every half picture from a pose as a matrix, so that the blur follows each jolt."""
    thing.rotation_mode, last = 'QUATERNION', None
    for i in range(beats*BEAT*2+1):
        place, turn, size = pose(i/2/BEAT).decompose()
        if last and last.dot(turn) < 0:
            turn.negate()
        last = turn.copy()
        thing.location, thing.rotation_quaternion, thing.scale = place, turn, size
        for path in ('location', 'rotation_quaternion', 'scale'):
            thing.keyframe_insert(path, frame=1+i/2)


def view(eye, aim, roll=0.):
    """The matrix of a camera that looks from one place to another."""
    eye = Vector(eye)
    back = (eye-Vector(aim)).normalized()
    side = Vector((0, 0, 1)).cross(back)
    side = side.normalized() if side.length > 1e-4 else Vector((1, 0, 0))
    m = Matrix((side, back.cross(side), back)).transposed().to_4x4()
    return Matrix.Translation(eye)@m@Matrix.Rotation(roll, 4, 'Z')


def curve(keys, t):
    """Between keys of (beat, numbers), soft at each key and never past it."""
    if t <= keys[0][0]:
        return np.array(keys[0][1], float)
    for (a, p), (b, q) in zip(keys, keys[1:]):
        if t <= b:
            u = (t-a)/(b-a)
            return np.array(p, float)+(np.array(q, float)-np.array(p, float))*u*u*(3-2*u)
    return np.array(keys[-1][1], float)


def flow(keys, t):
    """Through keys of (beat, numbers) in one swing, without a halt."""
    b, p = [k for k, _ in keys], [np.array(q, float) for _, q in keys]
    t = max(b[0], min(b[-1], t))
    i = next(j for j in range(len(b)-1) if t <= b[j+1])
    slope = lambda j: np.zeros(len(p[0])) if j in (0, len(b)-1) else (p[j+1]-p[j-1])/(b[j+1]-b[j-1])
    d = b[i+1]-b[i]
    u = (t-b[i])/d
    return (2*u**3-3*u*u+1)*p[i]+(u**3-2*u*u+u)*d*slope(i)+(3*u*u-2*u**3)*p[i+1]+(u**3-u*u)*d*slope(i+1)


def city(folder, centre, radius, keep=lambda flat: True, taller=1.25):
    """Houses, ground and lines around a point of the map in metres. Returns where a point of the map lies, and the lines."""
    data, k, (cx, cz) = json.loads((folder/'city.json').read_text()), SCALE, centre
    place = lambda x, z: ((x-cx)*k, -(z-cz)*k)
    n = Nodes('house')
    # Rows of windows, some of them lit. A roof has no place along a wall. Far away they melt into an even glow.
    along, high = (n.add('SeparateXYZ', {0: n.add('Attribute', out=1, attribute_name='wall')}, i) for i in (0, 1))
    column, floor = n.math('DIVIDE', along, .13), n.math('DIVIDE', high, .16)
    pane = n.math('MULTIPLY', n.math('GREATER_THAN', n.math('FRACT', column), .48), n.math('GREATER_THAN', n.math('FRACT', floor), .45))
    dice = n.add('TexWhiteNoise', {0: n.add('CombineXYZ', {0: n.math('FLOOR', column), 1: n.math('FLOOR', floor)})}, 0, noise_dimensions='3D')
    block = n.add('TexWhiteNoise', {'W': n.math('FLOOR', n.math('DIVIDE', along, 1.6))}, 0, noise_dimensions='1D')
    away = n.add('MapRange', {0: n.add('CameraData', out=2), 1: 35., 2: 110., 3: 0., 4: 1.})
    own = n.add('Mix', {0: away, 2: n.math('MULTIPLY', pane, n.math('GREATER_THAN', dice, .64)), 3: n.math('MULTIPLY', n.math('POWER', block, 3.), .55)}, data_type='FLOAT')
    own = n.math('MULTIPLY', own, n.math('GREATER_THAN', high, .02))
    house = n.end(n.add('BsdfPrincipled', {'Base Color': (.04, .07, .12, 1), 'Roughness': .5, 'Emission Color': (1, .56, .24, 1), 'Emission Strength': n.math('MULTIPLY', own, 1.5)}))
    points, faces, walls, run, owner, middles = [], [], [], 0, [], []
    for height, rings in data['houses']:
        for ring in rings:
            if abs(ring[0][0]-cx) > radius or abs(ring[0][1]-cz) > radius:
                continue
            flat = [place(*p) for p in (ring[:-1] if ring[0] == ring[-1] else ring)]
            if len(flat) < 3 or not keep(flat):
                continue
            a, m, z = len(points), len(flat), height*k*taller
            points += [(*p, 0) for p in flat]+[(*p, z) for p in flat]
            owner += [len(middles)]*(2*m)
            middles.append([sum(c)/m for c in zip(*flat)])
            faces += [(a+j, a+(j+1) % m, a+m+(j+1) % m, a+m+j) for j in range(m)]+[tuple(range(a+m, a+2*m))]
            for j in range(m):
                (ax, ay), (bx, by) = flat[j], flat[(j+1) % m]
                far = run+((bx-ax)**2+(by-ay)**2)**.5
                walls += [(run, .01, 0), (far, .01, 0), (far, z, 0), (run, z, 0)]
                run = far
            walls += [(0, 0, 0)]*m
    o = mesh('city', points, faces, house)
    town = Town(o, points, owner, middles)
    layer = o.data.attributes.new('wall', 'FLOAT_VECTOR', 'CORNER')
    layer.data.foreach_set('vector', np.array(walls, np.float32).ravel())
    # Sea, parks and streets come from the picture of the ground.
    n = Nodes('ground')
    t = n.t.nodes.new('ShaderNodeTexImage')
    t.image, t.extension = bpy.data.images.load(str((folder/'ground.png').resolve())), 'EXTEND'
    t.image.colorspace_settings.name = 'Non-Color'
    n.t.links.new(n.add('TexCoord', out=2), t.inputs[0])
    sea, park, street = (n.add('SeparateColor', {0: t.outputs[0]}, i) for i in range(3))
    mix = lambda q, a, b: n.add('Mix', {0: q, 6: a, 7: b}, 2, data_type='RGBA')
    land = mix(street, mix(park, (.018, .026, .036, 1), (.012, .048, .034, 1)), (.055, .06, .075, 1))
    wave = n.add('TexNoise', {'Vector': n.add('TexCoord', out=3), 'Scale': 3., 'Detail': 3.})
    ripple = n.add('Bump', {'Strength': n.math('MULTIPLY', sea, .12), 'Height': wave})
    ground = n.end(n.add('BsdfPrincipled', {'Base Color': mix(sea, land, (.004, .012, .024, 1)), 'Roughness': n.math('SUBTRACT', .75, n.math('MULTIPLY', sea, .6)), 'Normal': ripple}))
    west, east, north, south = data['bounds']
    (x0, y1), (x1, y0) = place(west, north), place(east, south)
    o = mesh('ground', [(x0, y0, 0), (x1, y0, 0), (x1, y1, 0), (x0, y1, 0)], [(0, 1, 2, 3)], ground)
    layer = o.data.uv_layers.new()
    for loop, uv in zip(o.data.loops, ((0, 0), (1, 0), (1, 1), (0, 1))):
        layer.data[loop.index].uv = uv
    lines = [(kind, [place(*p) for p in ps]) for kind, ps in data['lines']]
    return place, lines, town


def tube(name, points, thick, material, z=.06):
    c = bpy.data.curves.new(name, 'CURVE')
    c.dimensions, c.bevel_depth, c.bevel_resolution = '3D', thick, 1
    c.bevel_factor_mapping_end = 'SPLINE'
    s = c.splines.new('POLY')
    s.points.add(len(points)-1)
    s.points.foreach_set('co', [v for p in points for v in (*p, z, 1)])
    c.materials.append(material)
    o = bpy.data.objects.new(name, c)
    scene.collection.objects.link(o)
    return o


def light(name, place, aim, size, power, colour):
    d = bpy.data.lights.new(name, 'AREA')
    d.size, d.energy, d.color, d.specular_factor = size, power, colour, .25 if name == 'rim' else 0
    o = bpy.data.objects.new(name, d)
    o.location = place
    o.rotation_euler = (Vector(aim)-Vector(place)).to_track_quat('-Z', 'Y').to_euler()
    scene.collection.objects.link(o)

def vehicle(folder, name, cuts=()):
    """A model of the game, cut where it bends. Returns (section, metres behind its middle) from the front.
    What is still behind the glass of the phone does not show."""
    data = json.loads((folder/f'models/{name}.json').read_text())
    raw = (folder/f'models/{name}.bin').read_bytes()
    floats = lambda s, n, kind=np.float32: np.frombuffer(raw, kind, s[1], s[0]).reshape(-1, n) if n > 1 else np.frombuffer(raw, kind, s[1], s[0])
    made = {}

    def finish(m, coloured):
        code = json.dumps(m)+str(coloured)
        if code in made:
            return made[code]
        n = Nodes('tram')
        colour = n.add('Mix', {0: 1., 6: n.add('Attribute', attribute_name='paint') if coloured else (1, 1, 1, 1), 7: (*(m['color'] or (1, 1, 1)), 1)}, 2, data_type='RGBA', blend_type='MULTIPLY')
        if m['map'] is not None:
            t = n.t.nodes.new('ShaderNodeTexImage')
            t.image = bpy.data.images.load(str((folder/f"models/{name}-{m['map']}.png").resolve()), check_existing=True)
            colour = n.add('Mix', {0: 1., 6: colour, 7: t.outputs[0]}, 2, data_type='RGBA', blend_type='MULTIPLY')
        if 'Basic' in m['type']:
            lamp = m['map'] is None and max(m['color'] or [0]) > .5
            solid = n.add('Emission', {0: colour, 1: 7. if lamp and m['color'][1] < .96 else 1.4})
        else:
            solid = n.add('BsdfPrincipled', {'Base Color': colour, 'Roughness': .28 if (m['shine'] or 40) < 80 else .05, 'Coat Weight': .5, 'Coat Roughness': .06, 'Emission Color': colour, 'Emission Strength': .16})
            if m['transparent']:
                solid = n.add('MixShader', {0: .5, 1: n.add('BsdfTransparent'), 2: solid})
        if m['map'] is not None:
            solid = n.add('MixShader', {0: t.outputs[1], 1: n.add('BsdfTransparent'), 2: solid})
        x, y = (n.add('SeparateXYZ', {0: n.add('NewGeometry')}, i) for i in (0, 1))
        behind = n.math('MULTIPLY', n.math('GREATER_THAN', y, -.03), n.math('LESS_THAN', n.math('ABSOLUTE', x), 4.2))
        solid = n.add('MixShader', {0: behind, 1: solid, 2: n.add('BsdfTransparent')})
        made[code] = n.end(solid)
        return made[code]
    edges = [-99, *cuts, 99]
    cars = [bpy.data.objects.new(f'{name} {i}', None) for i in range(len(cuts)+1)]
    middles = [0.] if not cuts else [(-13.5+cuts[0])/2, *((a+b)/2 for a, b in zip(cuts, cuts[1:])), (cuts[-1]+13.5)/2]
    for car in cars:
        scene.collection.objects.link(car)
    for i, d in enumerate(data['meshes']):
        s = d['shape']
        p, idx = floats(s['p'], 3), floats(s['i'], 1, np.uint32)
        start, count = d['range']
        idx = idx[start:start+count] if count >= 0 else idx
        idx = idx[:len(idx)//3*3]
        if not len(idx):
            continue
        for a in d['at']:
            a = np.array(a).reshape(4, 4).T
            q = (a[:3, :3]@p.T).T+a[:3, 3]
            # The game has y up and drives to -z. Here z is up and the tram comes out to -y.
            q = np.stack([-q[:, 0], q[:, 2], q[:, 1]], 1)
            tri = idx.reshape(-1, 3)
            # Blender 5.3 crashes on a triangle that uses a point twice, and on the same triangle twice.
            tri = tri[(tri[:, 0] != tri[:, 1]) & (tri[:, 1] != tri[:, 2]) & (tri[:, 2] != tri[:, 0])]
            tri = tri[np.sort(np.unique(np.sort(tri, 1), axis=0, return_index=True)[1])]
            deep = q[tri, 1].mean(1)
            for car, low, high, middle in zip(cars, edges, edges[1:], middles):
                own = tri[(deep >= low) & (deep < high)].ravel()
                if not len(own):
                    continue
                m = bpy.data.meshes.new(f'part {i}')
                m.vertices.add(len(q))
                m.vertices.foreach_set('co', (q-[0, middle, 0]).astype(np.float32).ravel())
                m.loops.add(len(own))
                m.loops.foreach_set('vertex_index', own.astype(np.int32))
                m.polygons.add(len(own)//3)
                m.polygons.foreach_set('loop_start', np.arange(0, len(own), 3, dtype=np.int32))
                if s['c']:
                    paint = m.attributes.new('paint', 'FLOAT_COLOR', 'POINT')
                    paint.data.foreach_set('color', np.hstack([floats(s['c'], 3), np.ones((len(q), 1), np.float32)]).ravel())
                if s['uv']:
                    uv = m.uv_layers.new()
                    uv.data.foreach_set('uv', floats(s['uv'], 2)[own].ravel())
                m.update(calc_edges=True)
                if s['n']:
                    r = (np.linalg.inv(a[:3, :3]).T@floats(s['n'], 3).T).T
                    r = np.stack([-r[:, 0], r[:, 2], r[:, 1]], 1)
                    m.polygons.foreach_set('use_smooth', np.ones(len(own)//3, bool))
                    m.normals_split_custom_set_from_vertices(r/np.maximum(np.linalg.norm(r, axis=1, keepdims=True), 1e-6))
                m.materials.append(finish(d['mats'][0], bool(s['c'])))
                o = bpy.data.objects.new(f'part {i}', m)
                o.parent = car
                scene.collection.objects.link(o)
    return list(zip(cars, middles))


def pictures(out, first, last, width, step, each=lambda beat: None):
    """Write the pictures. Those that exist are kept, so it can go on after a stop."""
    out.mkdir(parents=True, exist_ok=True)
    scene.render.resolution_x, scene.render.resolution_y = width, width*9//16
    scene.render.image_settings.file_format, scene.render.image_settings.quality = 'JPEG', 95
    for f in range(first, last+1, step):
        file = out.resolve()/f'{f:04d}.jpg'
        if file.exists():
            continue
        each((f-1)/BEAT)
        scene.frame_set(f)
        scene.render.filepath = str(file)
        bpy.ops.render.render(write_still=True)
