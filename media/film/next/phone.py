"""The phone in 3D, in Blender: it lands in a small Helsinki that dances to the beat, trams and a Metro train
shoot out of its screen, and after a flip the camera goes through the glass into the next shot.

blender -b --factory-startup -P phone.py -- FOLDER PORTRAIT.mp4 NEXT.mp4 OUT FIRST LAST WIDTH [STEP]
FOLDER has `models/` from models.py and `city.json` from miniature.py. The first pictures of NEXT play on the glass
in the last two beats, so the cut to NEXT comes two beats into it."""
import bpy, json, sys
from math import exp, pi, radians, sin
from mathutils import Matrix, Vector
from pathlib import Path
import numpy as np
sys.path.insert(0, str(Path(__file__).resolve().parent))
from model import BEAT, COLOURS, Nodes, at, bake, city, curve, glow, light, mesh, pictures, rounded, scene, sky, spring, tube, vehicle, view  # noqa: E402

folder, portrait, after, out = (Path(p) for p in sys.argv[sys.argv.index('--')+1:][:4])
first, last, width, step = (int(v) for v in (sys.argv[sys.argv.index('--')+5:]+['1'])[:4])
BEATS = 8
W, H = 7, 7*662/306
# How much of its first wildness the scene keeps. All of it was more than five flashes a second, and three are the limit. A glass that
# lights up with every blow is a flash, and when the lens punches in, every lit window of the city is one more.
WILD = .1

# The phone. It stands on its lower edge, and the glass is the plane y = 0.
def phone():
    n = Nodes('case')
    metal = n.end(n.add('BsdfPrincipled', {'Base Color': (.32, .36, .38, 1), 'Metallic': 1., 'Roughness': .24}), fog=False)
    n = Nodes('front')
    black = n.end(n.add('BsdfPrincipled', {'Base Color': (.002, .002, .003, 1), 'Roughness': .06}), fog=False)
    rim, deep = .34, 1.05
    pivot = bpy.data.objects.new('phone', None)
    scene.collection.objects.link(pivot)
    outline = rounded(W+2*rim, H+2*rim, 1.35)
    rows, r = [], .16
    for y, inset in ((.03, r), (.03+r*.3, r*.3), (.03+r, 0), (deep-r, 0), (deep-r*.3, r*.3), (deep, r)):
        rows.append([(x*(1-2*inset/(W+2*rim)), y, z*(1-2*inset/(H+2*rim))) for x, z in outline])
    m = len(outline)
    points = [p for row in rows for p in row]
    faces = [(i*m+j, i*m+(j+1) % m, (i+1)*m+(j+1) % m, (i+1)*m+j) for i in range(len(rows)-1) for j in range(m)]
    case = mesh('case', points, faces+[tuple(range((len(rows)-1)*m, len(rows)*m))], metal, parent=pivot)
    for p in case.data.polygons:
        p.use_smooth = len(p.vertices) == 4
    mesh('front', rows[0], [tuple(range(m))], black, parent=pivot)
    n = Nodes('sign')
    t = n.t.nodes.new('ShaderNodeTexImage')
    t.image = bpy.data.images.load(str(Path(__file__).resolve().parents[3]/'web/identity/apple-touch-icon.png'))
    sign = mesh('sign', [(x, deep+.012, z+1.6) for x, z in rounded(3.4, 3.4, .75)], [tuple(range(52))], n.end(n.add('Emission', {0: t.outputs[0], 1: .95}), fog=False), parent=pivot)
    layer = sign.data.uv_layers.new()
    for loop in sign.data.loops:
        x, _, z = sign.data.vertices[loop.vertex_index].co
        layer.data[loop.index].uv = (.5-x/3.4, (z-1.6)/3.4+.5)
    # The side buttons.
    for z, long in ((3.4, 1.7), (1.2, 1), (-.2, 1)):
        x = (W/2+rim+.05)*(1 if long > 1.5 else -1)
        q = [(x+a*.06, .54+b*.13, z+c*long/2) for a in (-1, 1) for b in (-1, 1) for c in (-1, 1)]
        mesh('button', q, [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)], metal, parent=pivot)
    n = Nodes('screen')
    uv = n.add('TexCoord', out=2)
    clips = []
    for name, file in (('portrait', portrait), ('after', after)):
        image = bpy.data.images.load(str(file.resolve()))
        clips.append(image)
    u, v = (n.add('SeparateXYZ', {0: uv}, i) for i in (0, 1))

    def film(image, vector, begin):
        t = n.t.nodes.new('ShaderNodeTexImage')
        t.image, t.extension, t.interpolation = image, 'CLIP', 'Cubic'
        t.image_user.use_auto_refresh, t.image_user.frame_duration = True, image.frame_duration
        t.image_user.frame_start, t.image_user.frame_offset = round(at(begin)), 0
        n.t.links.new(vector, t.inputs[0])
        return t.outputs[0]
    up = film(clips[0], uv, 0)
    # On its side: right is where the lower edge was, and the picture keeps 16 to 9.
    part = W*16/9/H
    wide = n.add('CombineXYZ', {0: n.math('ADD', n.math('DIVIDE', n.math('SUBTRACT', .5, v), part), .5), 1: u})
    turned = film(clips[1], wide, BEATS-2)
    swap = n.add('Value')
    swap.node.name = 'swap'
    picture = n.add('Mix', {0: swap, 6: up, 7: turned}, 2, data_type='RGBA')
    shine = n.add('Value')
    shine.node.name = 'shine'
    power = n.add('Value')
    power.node.name = 'power'
    screen = n.end(n.add('BsdfPrincipled', {'Base Color': (0, 0, 0, 1), 'Roughness': .04, 'Specular IOR Level': shine, 'Emission Color': picture, 'Emission Strength': power}), fog=False)
    o = mesh('screen', [(x, 0, z) for x, z in rounded(W, H, 1.05)], [tuple(range(52))], screen, parent=pivot)
    layer = o.data.uv_layers.new()
    for loop in o.data.loops:
        x, _, z = o.data.vertices[loop.vertex_index].co
        layer.data[loop.index].uv = (x/W+.5, z/H+.5)
    tree = screen.node_tree
    for name, keys in (('swap', ((5.5, 0.), (5.7, 1.))), ('shine', ((6, .5), (7, 0.))), ('power', ((0, .85),))):
        s = tree.nodes[name].outputs[0]
        for beat, value in keys:
            s.default_value = value
            s.keyframe_insert('default_value', frame=at(beat))
    return pivot, H/2+rim+.05


def clear(flat):
    """No house stands under the phone or before the camera."""
    x, y = (sum(c)/len(flat) for c in zip(*flat))
    return not (abs(x) < 10.5 and -40 < y < 5 or any(abs(p[0]) < 2.2 and -20 < p[1] < 3 for p in flat))


def stance(t):
    """Where the phone is at a beat. It falls, squashes, rocks on its corners, then jumps, flips and lies on its side."""
    if t < 1:
        u = t*t
        return Matrix.Translation((-5*(1-u), -3*(1-u), mid+19*(1-u)))@Matrix.Rotation(radians(-200*(1-t)), 4, 'Z')@Matrix.Rotation(radians(28*(1-t)), 4, 'X')
    # It springs slowly, or the bright glass goes up and down three times a second.
    dent = .2*exp(-3*(t-1))*np.cos(2*pi*.8*(t-1))
    for beat, hard in ((3.2, .06), (4.75, .1)):
        if t > beat:
            dent += hard*exp(-3*(t-beat))*sin(2*pi*.8*(t-beat))
    if t < 5:
        tilt = radians(5)*sin(pi/2*(t-1))*min(1, (t-1)*2)
        tall = 1-dent
        # It stands on the corner it leans to.
        rise = mid*tall+W/2*abs(sin(tilt))*.8+.5*abs(sin(pi/2*(t-1)))*min(1, (t-1)*2)
        return Matrix.Translation((-sin(tilt)*2.4, 0, rise))@Matrix.Rotation(tilt, 4, 'Y')@Matrix.Diagonal((1+dent*.55, 1, tall, 1))
    u = min(1, (t-5)/1.15)
    turn = -pi/2*float(spring((t-5)*.95, .62, 4.2))
    calm = max(0, min(1, (7.1-t)/.8))
    turn = turn*calm-pi/2*(1-calm)
    return Matrix.Translation((0, 0, mid+3*u+3*sin(pi*u)))@Matrix.Rotation(turn, 4, 'Y')


def road(keys):
    """A smooth way through points, as places for each half metre."""
    p = [Vector(k) for k in keys]
    p = [2*p[0]-p[1], *p, 2*p[-1]-p[-2]]
    fine = [((2*b)+(c-a)*u+(2*a-5*b+4*c-d)*u*u+(3*b-a-3*c+d)*u**3)/2 for a, b, c, d in zip(p, p[1:], p[2:], p[3:]) for u in np.linspace(0, 1, 60, endpoint=False)]
    marks = np.concatenate([[0], np.cumsum([(b-a).length for a, b in zip(fine, fine[1:])])])
    even = np.arange(0, marks[-1], .5)
    return np.stack([np.interp(even, marks, [q[i] for q in fine]) for i in range(3)], 1)


def ride(cars, way, begin, speed, colour, hop=0.):
    """Send the sections of a vehicle along a way. They lean into its bends, and light rails run ahead of them."""
    # Between two places of the way, so that nothing steps.
    def fine(s):
        i = max(0, min(len(way)-2, int(s*2)))
        return Vector(way[i]).lerp(Vector(way[i+1]), max(-60, min(60, s*2-i)))

    def stand(s, t):
        a, b = fine(s-3), fine(s+3)
        ahead = (b-a).normalized()
        bend = (fine(s+7)-fine(s)).normalized()-(fine(s)-fine(s-7)).normalized()
        side = ahead.cross(Vector((0, 0, 1))).normalized()
        lean = max(-.75, min(.75, bend.dot(side)*1.5))+.07*sin(9*t+s*.2)
        up = (side.cross(ahead)+side*lean).normalized()
        side = ahead.cross(up).normalized()
        jump = hop*abs(sin(pi*(t-begin)*1.5)) if t > begin else 0
        return Matrix.Translation((a+b)/2+up*jump)@Matrix((-side, -ahead, up)).transposed().to_4x4()
    for car, middle in cars:
        bake(car, BEATS, lambda t: stand(speed*(t-begin)*28/60-middle, t))
    # The rails begin at the glass, or where the way begins.
    skip = next((i for i, p in enumerate(way) if p[1] <= 0), 0)
    long = (len(way)-skip)/2
    for side in (-.5, .5):
        points = []
        for i in range(skip, len(way), 2):
            m = stand(i/2, 0)
            points.append(m@Vector((side, 0, -.05)))
        c = bpy.data.curves.new('rail', 'CURVE')
        c.dimensions, c.bevel_depth, c.bevel_factor_mapping_end, c.bevel_factor_mapping_start = '3D', .075, 'SPLINE', 'SPLINE'
        line = c.splines.new('POLY')
        line.points.add(len(points)-1)
        line.points.foreach_set('co', [v for p in points for v in (*p, 1)])
        c.materials.append(glow('rail', colour, 1.1))
        scene.collection.objects.link(bpy.data.objects.new('rail', c))
        for i in range(BEATS*BEAT+1):
            head = speed*(i/BEAT-begin)*28/60-skip/2
            c.bevel_factor_end = max(.0001, min(1, (head+34)/long))
            c.bevel_factor_start = max(0, min(.9999, (head-42)/long))
            c.keyframe_insert('bevel_factor_end', frame=1+i)
            c.keyframe_insert('bevel_factor_start', frame=1+i)


def tickets():
    """Paper in the air from every blow."""
    dice = np.random.default_rng(5)
    paints = [glow('ticket', c, 1) for c in ((.95, .93, .85), (0, .55, .28), (1, .62, .06), (1, .27, .05), (.1, .42, .9))]
    for beat, count, x, y, z, force in ((1, 90, 0, -1, 1, 1), (2, 26, 0, -1, 3, .8), (3.2, 26, 0, -1, 3, .8), (4.1, 26, 0, -1, 3, .8), (5, 50, 0, -1, 1, 1)):
        for i in range(count):
            a, out, up = dice.uniform(-pi, pi), dice.uniform(3, 15)*force, dice.uniform(12, 30)*force
            go = Vector((np.cos(a)*out, -abs(np.sin(a))*out*1.1, up))
            spin, axis, w = dice.uniform(-14, 14), Vector(dice.normal(size=3)).normalized(), dice.uniform(.16, .34)
            o = mesh('ticket', [(-w, -w*.55, 0), (w, -w*.55, 0), (w, w*.55, 0), (-w, w*.55, 0)], [(0, 1, 2, 3)], paints[i % len(paints)])
            size = lambda t: 0. if t <= beat else max(0., min(1., (7-t)*2))

            def fly(t):
                s = max(0, t-beat)*28/60
                slow = (1-exp(-1.6*s))/1.6
                return Matrix.Translation((x+go.x*slow+.5*sin(5*s+i), y+go.y*slow, max(.2, z+go.z*slow-9*s*s)))@Matrix.Rotation(spin*s, 4, axis)@Matrix.Scale(max(.001, size(t)), 4)
            bake(o, BEATS, fly)


def dance(t):
    """The houses: a wave from the landing, then up and down on each beat like the bars of a player."""
    away = np.hypot(town.middles[:, 0], town.middles[:, 1])
    if t < 1:
        return town.move(np.ones(len(away)))
    calm = max(0, min(1, (6.8-t)/1.2))
    beat, part = int(t), t % 1
    wave = np.exp(-((away-34*(t-1))/4.5)**2)*4.5*exp(-.5*(t-1))
    for blow in (3.2, 4.1, 5):
        if t > blow:
            wave += np.exp(-((away-34*(t-blow))/4)**2)*1.8
    bars = 1+calm*1.3*WILD*town.dice[:, beat % 16]**2*min(1, part*12)*exp(-2.6*part)
    town.move(bars, wave*calm)


def shot(t):
    """The camera. Each blow shakes it, and it goes into the glass with full speed."""
    eye = curve([(0, (9, -31, 1.8)), (1, (7.5, -27, 1.6)), (2.4, (3, -26, 2.2)), (3.6, (-5, -26.5, 3)), (4.7, (5, -27, 2.4)), (5.4, (2, -30, 5)), (6.3, (.5, -27, mid+1.5))], t)
    aim = curve([(0, (-2, 0, 15)), (1, (0, 0, 8)), (2.4, (-1, 0, 7.6)), (3.6, (0, 0, 8.4)), (4.7, (0, 0, 7.6)), (5.5, (0, 0, mid+6)), (6.3, (0, 0, mid+3))], t)
    roll = float(curve([(0, (9,)), (1, (-7,)), (2, (6,)), (3.2, (-8,)), (4.1, (8,)), (5, (-9,)), (5.9, (12,)), (7, (0,))], t)[0])*WILD
    calm = max(0, min(1, (6.9-t)/.9))
    shake = sum(h*exp(-4.5*(t-b))*(t > b) for b, h in ((1, 1.1), (2, .3), (3.2, .4), (4.1, .4), (5, .5)))
    sway = np.array([sin(31*t)+.6*sin(47*t+1), .5*sin(37*t+2), sin(41*t+.5)+.5*sin(59*t)])*shake*.55*WILD*calm
    idle = np.array([.25*sin(2.1*t), 0, .2*sin(2.9*t+1)])*calm
    if t > 6.3:
        u = ((t-6.3)/1.7)**2.4
        goal = np.array([0, -near, mid+3])
        eye = eye+(goal-eye)*u
    return view(eye+sway+idle, aim+sway*.6, radians(roll*calm if t > 6 else roll))


sky()
_, lines, town = city(folder, (-185, -40), 1900, clear)
# Lit windows melt into an even glow nearer by than on the map, or thousands of them twinkle round the phone.
for node in bpy.data.materials['house'].node_tree.nodes:
    if node.type == 'MAP_RANGE' and node.inputs[1].default_value == 35:
        node.inputs[1].default_value, node.inputs[2].default_value = 20, 60
    elif node.type == 'BSDF_PRINCIPLED':
        node.inputs['Emission Strength'].links[0].from_node.inputs[1].default_value = .8
for kind, points in lines:
    points = [p for p in points if max(map(abs, p)) < 85]
    if len(points) > 1:
        tube(kind, points, .055, glow(kind, COLOURS[kind], 1.6))
pivot, mid = phone()
bake(pivot, BEATS, stance)
# One comes out of the glass and bends away round the phone. The two others pass behind it. Nearer than some 45 to the camera
# the windows and gaps of a tram fill enough of the picture to flash, and three near ones in a row flashed eight times a second.
ride(vehicle(folder, 'artic', (-5, 5)), road([(0, 30, 1), (0, 14, 1), (0, 0, 1), (0, -5, 1.2), (-4, -9, 2.6), (-11, -7.5, 5), (-16, 0, 7.5), (-17, 12, 9.5), (-8, 24, 11), (8, 28, 12), (24, 25, 12), (42, 34, 14), (64, 60, 18)]), 1.4, 36, (.1, 1, .45))
ride(vehicle(folder, 'valmet', (-3.2, 3.2)), road([(-90, 42, 2), (-60, 35, 2), (-34, 27, 3), (-14, 22, 4.5), (6, 21, 6), (24, 24, 7), (48, 36, 6), (84, 62, 4)]), -1.2, 44, (1, .75, .1), hop=1.5)
ride(vehicle(folder, 'm300'), road([(92, 56, 15), (56, 38, 16), (28, 28, 18), (4, 25, 20), (-20, 28, 23), (-46, 40, 27), (-84, 62, 33)]), -.2, 46, (1, .3, .04))
tickets()
light('key', (22, -26, 30), (0, -8, 5), 14, 7000, (1, .93, .82))
light('rim', (-26, 22, 20), (0, 0, 7), 12, 8500, (.45, .8, 1))
light('low', (-20, -30, 7), (0, -12, 3), 8, 3200, (1, .5, .45))
LONG = 24
near = LONG/36*W*16/9
eye = bpy.data.objects.new('eye', bpy.data.cameras.new('eye'))
scene.collection.objects.link(eye)
scene.camera = eye
eye.data.lens, eye.data.sensor_width, eye.data.clip_end = LONG, 36, 400
bake(eye, BEATS, shot)
# A punch closer on each beat.
for i in range(BEATS*BEAT+1):
    t = i/BEAT
    eye.data.lens = LONG*(1+.13*WILD*exp(-5*(t % 1))*(1 <= t < 6))
    eye.data.keyframe_insert('lens', frame=1+i)
eye.data.dof.use_dof, eye.data.dof.focus_object, eye.data.dof.aperture_fstop = True, pivot, .09
pictures(out, first, last, width, step, dance)
