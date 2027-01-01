"""The end of the film in Blender: along with the camera of the bridge at first, then down the line of its tram into the city, and high over all of Helsinki.

blender -b --factory-startup -P atlas.py -- FOLDER CAMERA FOV OUT FIRST LAST WIDTH [STEP]
CAMERA has the eyes and aims of the last two beats of the shot before, in metres, four a beat. FOV is its angle from top to bottom."""
import json
import sys
from math import atan2, cos, degrees, exp, hypot, radians, sin, tan
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
import bpy  # noqa: E402
import numpy as np  # noqa: E402
import model  # noqa: E402
from model import COLOURS, SCALE, bake, city, flow, glow, pictures, scene, sky, spring, tube, view  # noqa: E402

args = sys.argv[sys.argv.index('--')+1:]
folder, out, before, fov = Path(args[0]), Path(args[3]), json.loads(Path(args[1]).read_text()), float(args[2])
first, last, width, step = map(int, (args[4:]+['1'])[:4])
# How much higher it flies over the city than at first, where lit roofs passed close by. With that, dimmer lights and an even way back
# up at the end it has two flashes a second instead of five.
HIGHER = 12
# The beats before the camera goes its own way, and after.
LEAD, BEATS = 2, 16
at = lambda beat: (beat+LEAD)*model.BEAT+1
model.FOG[:] = 300., 820.
sky()
place, lines, town = city(folder, (0, 0), 12000, taller=1.15)
for node in bpy.data.materials['house'].node_tree.nodes:
    if node.type == 'BSDF_PRINCIPLED':
        node.inputs['Emission Strength'].links[0].from_node.inputs[1].default_value = 1
eyes, aims = ([(i/4-LEAD, (*place(x, z), y*SCALE)) for i, (x, y, z) in enumerate(row)] for row in zip(*before))
hx, hy, high = eyes[-1][1]
home = hx, hy
EYE = [(0, (hx, hy, high)), (1, (hx, hy-.6, high*1.1)), (2.5, (128, 6, 10.5)), (3.9, (93, 23, 7)), (5.2, (52, 32, 7.5)), (6.4, (19, 30, 8.5)), (7.6, (-1, 52, 9.5)), (8.8, (-10, 80, 16)), (10, (-20, 82, 36)),
       (11.5, (-34, 30, 60)), (13, (-51, -42, 77)), (14.5, (-66, -112, 85)), (16, (-78, -176, 84))]
EYE = [(t, (x, y, z+HIGHER*(2 < t < 8))) for t, (x, y, z) in EYE]
AIM = [(0, (hx, hy+high*.035, 0)), (1, (hx-1.5, hy+3, 0)), (2.5, (97, 24, 1)), (3.9, (56, 36, 2)), (5.2, (12, 38, 2.5)), (6.4, (-10, 66, 3)), (7.6, (-12, 104, 3)), (8.8, (-14, 134, 0)), (10, (-13, 142, 0)),
       (11.5, (-10, 132, 0)), (13, (-6, 118, 0)), (14.5, (-2, 110, 0)), (16, (0, 108, 0))]
# The light runs ahead of the camera, over what it is about to see.
FRONT = [(t, *flow(AIM, t)[:2]) for t in np.arange(0, BEATS, .25)]


def when(p):
    """The beat at which the light reaches a place, or many at once."""
    x, y = np.asarray(p, float).T[:2]
    return np.min([t+np.hypot(x-u, y-v)/34 for t, u, v in FRONT], axis=0)-.6


def bars(kind):
    """The vehicles are bars of light."""
    m = bpy.data.meshes.new(kind)
    a, b, c = (1.5, .42, .5) if kind in ('metro', 'train') else (1.1, .36, .45)
    m.from_pydata([(p*a, q*b, r*c) for p in (-1, 1) for q in (-1, 1) for r in (0, 1)], [], [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (1, 5, 7, 3)])
    m.materials.append(glow(kind+' car', tuple(.45+.55*v for v in COLOURS[kind]), 1.6))
    return m


paint, car = ({kind: make(kind) for kind in COLOURS} for make in (lambda kind: glow(kind, COLOURS[kind], 1.6), bars))
seen = set()
for kind, points in lines:
    # The line of the tram on the bridge glows from the start. The others are drawn from where the light meets them.
    lit = min(hypot(p[0]-home[0], p[1]-home[1]) for p in points) < 1
    reached = np.full(len(points), -9.) if lit else when(points)
    near = int(np.argmin(reached))
    for half in (points[near::-1], points[near:]):
        if len(half) < 3:
            continue
        marks = [0]
        for p, q in zip(half, half[1:]):
            marks.append(marks[-1]+hypot(q[0]-p[0], q[1]-p[1]))
        c = tube(kind, half, .16, paint[kind], .5+.06*list(COLOURS).index(kind)).data
        for beat, thick in ((-LEAD, .1), (1, .1), (3, .16), (8.5, .2), (12, .42)):
            c.bevel_depth = thick
            c.keyframe_insert('bevel_depth', frame=at(beat))
        late, count = -9, 0 if lit else 24
        for i in range(count+1):
            n = round((len(half)-1)*i/count) if count else len(half)-1
            late = max(late, float(reached[near-n if half[-1] == points[0] else near+n])+i*.002)
            c.bevel_factor_end = marks[n]/marks[-1]
            c.keyframe_insert('bevel_factor_end', frame=at(late)+i*.01)
        # One vehicle for a stretch, and not two in one place where lines share a street.
        starts = range(12, int(marks[-1])-58, 46)
        if lit:
            # The camera flies close along this line, where every one of them would flash past. One takes over from the tram on the bridge,
            # which is then a little behind the camera.
            tram = marks[min(range(len(half)), key=lambda n: hypot(half[n][0]-home[0], half[n][1]-home[1]))]-high*.16
            starts = range(round(tram-12*LEAD*model.BEAT/60) % 138, int(marks[-1])-58, 138)
        for start in starts:
            way = []
            for i in range(0, (LEAD+BEATS)*2+1):
                s = start+6*i*model.BEAT/60
                n = next(j for j, m in enumerate(marks) if m >= s)
                p, q, u = half[n-1], half[n], (s-marks[n-1])/(marks[n]-marks[n-1])
                way.append((p[0]+(q[0]-p[0])*u, p[1]+(q[1]-p[1])*u, .6))
            spot = round(way[0][0]/9), round(way[0][1]/9)
            if spot in seen:
                continue
            seen.add(spot)
            o = bpy.data.objects.new('car', car[kind])
            scene.collection.objects.link(o)
            o.visible_shadow = False  # Light throws none. On the sea it stood beside the bar as a dark box.
            o.rotation_mode = 'XYZ'
            for i, p in enumerate(way):
                o.location = p
                o.keyframe_insert('location', frame=at(i/2-LEAD))
            for i in range(0, len(way)-1, 2):
                a, b = way[i], way[i+1]
                turn = atan2(b[1]-a[1], b[0]-a[0])
                o.rotation_euler.z += (turn-o.rotation_euler.z+3.14159) % 6.28318-3.14159
                o.keyframe_insert('rotation_euler', index=2, frame=at(i/2-LEAD))
            on = -LEAD-1 if lit else float(when(way[0]))+.2
            for beat, size in ((on, 0), (on+.4, 1)):
                o.scale = (size,)*3
                o.keyframe_insert('scale', frame=at(beat))
for name, power, colour, turn in (('west', 1.5, (1, .55, .5), (68, 0, -62)), ('moon', 1.3, (.4, .62, 1), (48, 0, 140))):
    sun = bpy.data.objects.new(name, bpy.data.lights.new(name, 'SUN'))
    sun.data.energy, sun.data.color, sun.data.angle, sun.data.specular_factor = power, colour, .05, 0
    sun.rotation_euler = [radians(v) for v in turn]
    scene.collection.objects.link(sun)
wide = 36*9/16/2/tan(radians(fov/2))
born = when(town.middles)+.05+.5*town.dice[:, 0]
centre = np.hypot(town.middles[:, 0], town.middles[:, 1]-20)


def grow(t):
    """Houses rise where the light has passed, then a low swell runs through them on each beat."""
    t -= LEAD
    tall = np.maximum(.01, spring(t-born, .8, 3.4))
    if t > 11:
        part = t % 1
        tall = tall*(1+.7*np.exp(-((centre-190*part)/16)**2)*exp(-1.1*part))
    town.move(tall)


def heading(eye, aim):
    """Degrees to the left of north, and down."""
    x, y, z = (q-p for p, q in zip(eye, aim))
    return degrees(atan2(-x, y)), degrees(atan2(z, hypot(x, y)))


AIM = [(t, (x, y, z+HIGHER*.7*(2 < t < 8))) for t, (x, y, z) in AIM]
# Turned by angles, since a view straight down spins when its aim moves a little.
TURN = [(t, (22, -74) if t == 1 else heading(e, a)) for (t, e), (_, a) in zip(EYE, AIM)]


def shot(t):
    """Along with the bridge, down over its line into the city, up the railway to Pasila, and back high over the shore."""
    t -= LEAD
    if t < 0:
        return view(flow(eyes, t), flow(aims, t))
    roll = float(flow([(0, (0,)), (1, (0,)), (2.5, (-9,)), (3.9, (3,)), (5.2, (-4,)), (6.4, (-10,)), (7.8, (0,)), (10, (0,)), (16, (0,))], t)[0])
    place, (left, down) = flow(EYE, t), np.radians(flow(TURN, t))
    return view(place, place+np.array([-sin(left)*cos(down), cos(left)*cos(down), sin(down)]), radians(roll))


# The lines breathe a little on each beat once they are drawn.
for m in paint.values():
    power = next(n for n in m.node_tree.nodes if n.type == 'EMISSION').inputs[1]
    for i in range((LEAD+BEATS)*model.BEAT+1):
        t = i/model.BEAT-LEAD
        power.default_value = 1.2+.25*exp(-3*(t % 1))*(t >= 4)
        power.keyframe_insert('default_value', frame=1+i)
eye = bpy.data.objects.new('eye', bpy.data.cameras.new('eye'))
scene.collection.objects.link(eye)
scene.camera = eye
eye.data.lens, eye.data.sensor_width, eye.data.clip_end = wide, 36, 3000
bake(eye, LEAD+BEATS, shot)
for i in range((LEAD+BEATS)*model.BEAT+1):
    t = i/model.BEAT-LEAD
    eye.data.lens = float(flow([(0, (wide,)), (1, (wide,)), (8, (24,)), (11, (28,)), (16, (30,))], max(t, 0))[0])
    eye.data.keyframe_insert('lens', frame=1+i)
pictures(out, first, last, width, step, grow)
