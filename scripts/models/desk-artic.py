"""The desk of the Artic as its driver sees it: a panel with three screens, a wing on each side, and one long rubber lip over both.

Its keys, its lever and all that a hand can move stay in the code, in src/vehicles/artic/console.ts. The faces that they stand on are in the
same places here. Numbers count from the tip of the tram.
"""
import math

import bmesh
from mathutils import Euler, Matrix, Vector

from kit import cut, edit, lathe, mesh, mirrored, move, net, prism, round_edges, sheet, slab, tube

REACH = .16
#: Screens: their size, the distance between them, and the middle and the lean of the panel that holds them.
W, H, STEP, HIGH, DEEP, LEAN = .27, .13, .332, 1.47, .79, .473
#: Half the width of that panel and of the desk, and how far the wings come round towards the driver.
CHEEK, WIDTH, SWEEP = STEP+W/2+.024, 1.05, .35
#: The face of a wing, from its lower edge to its upper one, as height and distance from the tip.
LOW, TOP = (1.374, .83), (1.478, .64)
LONG = math.dist(LOW, TOP)
EYE = (0, 1.9, 1.53)
LOOKS = {
    'seat': dict(eye=EYE, aim=(0, 1.52, .4), fov=78),
    'left': dict(eye=(-.25, 1.75, 1.35), aim=(-.62, 1.42, .72), fov=44),
    'right': dict(eye=(.25, 1.75, 1.35), aim=(.68, 1.42, .72), fov=44, light=(1, .55, -.35)),
    'middle': dict(eye=(.1, 1.72, 1.32), aim=(.17, 1.47, .78), fov=34),
}


def frame(at, tilt, turn=0):
    """The same frames as in the code of the cab: tilted around the axis across the car, then turned around the upright one."""
    return Matrix.Translation(at) @ Euler((tilt, turn, 0)).to_matrix().to_4x4() if not turn else \
        Matrix.Translation(at) @ Matrix.Rotation(turn, 4, 'Y') @ Matrix.Rotation(tilt, 4, 'X')


def put(o, matrix):
    o.data.transform(matrix)
    return o


def sweep(x):
    return max(0, abs(x)-CHEEK-.021)*SWEEP


def wing(x, up, out=0):
    """A place over the face of a wing: metres from the middle of the tram, up from the lower edge, and out from the face."""
    side = math.copysign(1, x)
    v = up/LONG
    across, along = Vector((1, 0, side*SWEEP)), Vector((0, TOP[0]-LOW[0], TOP[1]-LOW[1]))
    way = across.cross(along).normalized()
    if way.y < 0:
        way = -way
    # The wings roll down to the wall.
    end = max(0, abs(x)-WIDTH+.1)
    return Vector((x, LOW[0]+(TOP[0]-LOW[0])*v-10.4*end*end, LOW[1]+(TOP[1]-LOW[1])*v+sweep(x)))+way*out


def on_wing(o, side):
    """Bend a shape drawn flat, with x across the tram and y up the face, onto a wing. `side` -1 mirrors it to the left."""
    def bend(bm):
        for v in bm.verts:
            v.co = wing(side*v.co.x, v.co.y, v.co.z)
        if side < 0:
            bmesh.ops.reverse_faces(bm, faces=bm.faces)
    return edit(o, bend)


def mixed(a, b, t):
    return a+(b-a)*t


def smooth(low, high, x):
    t = min(1, max(0, (x-low)/(high-low)))
    return t*t*(3-2*t)


def both(make):
    """A shape for the right, and its mirror image for the left."""
    right = make()
    return [right, mirrored(right)]


def spread(low, high, step):
    n = max(1, round((high-low)/step))
    return [mixed(low, high, i/n) for i in range(n+1)]


def droop(x):
    """The hood over the screens comes down a little at its ends."""
    return .016*max(0, (abs(x)-CHEEK+.119)/.12)**3 if abs(x) < CHEEK+.004 else .016


def screw(at, r=.0034):
    """The head of a socket screw, with its hexagon."""
    head = lathe([(r, -.001), (r, .0009), (r-.0005, .0014), (.0021, .0014), (.0018, .0011)], 'screw', (0, 0, 1), steps=16)
    socket = lathe([(.0019, .0012), (.0017, -.0004), (0, -.0004)], 'hole', (0, 0, 1), steps=6)
    return [move(o, (at[0], at[1], at[2] if len(at) > 2 else 0)) for o in (head, socket)]


# The body.

def edge():
    """The rounded edge over the knees and the ledge for the running sheet, from wall to wall."""
    rows = [(1.16, .93), (1.23, .946), (1.3, .962), (1.311, .9655), (1.32, .9655), (1.328, .962), (1.3345, .954), (1.3375, .944), (1.339, .934), (1.3405, .91),
            (1.342, .89), (1.3432, .872), (1.3437, .864), (1.344, .84)]
    xs = spread(-WIDTH-.05, WIDTH+.05, .022)
    return sheet([[(x, y, z+sweep(x)) for x in xs] for y, z in rows], 'desk')


def board():
    """The board behind the screens, and the hood over them: up, out over the screens, and down again to the windscreen."""
    face = [(mixed(1.349, 1.546, i/12), mixed(.857, .751, i/12)) for i in range(13)]
    hood = [(1.5505, .7505), (1.5535, .7575), (1.556, .772), (1.560, .777), (1.568, .777), (1.5718, .772), (1.5725, .765), (1.5705, .752), (1.564, .735), (1.552, .71), (1.535, .68), (1.514, .64),
            (1.49, .6), (1.457, .54), (1.42, .48), (1.36, .36)]
    xs = spread(-CHEEK, CHEEK, .0145)
    return sheet([[(x, y-(droop(x) if j > 13 else 0), z) for x in xs] for j, (y, z) in enumerate([(1.338, .8655), (1.3435, .8605), *face, *hood])], 'desk')


def cheek():
    """The end of the panel. It stands a little in front of the board and frames the screens."""
    outline = [(1.332, .87), (1.347, .8735), (1.354, .866), (1.5285, .7745), (1.5395, .778), (1.5515, .777), (1.5545, .768), (1.547, .733), (1.519, .678), (1.474, .598), (1.404, .478), (1.35, .38), (1.32, .5)]
    return prism([(CHEEK-.0015, y, z) for y, z in outline], (.0085, 0, 0), 'desk', bevel=.0026, segments=3)


def flank():
    """A wing: a fillet behind the ledge, its face a little below the plate that is screwed on it, a ridge, and the slope behind."""
    x0, x1 = CHEEK+.004, WIDTH
    xs = spread(x0, x1-.1, .016)+spread(x1-.1, x1-.012, .016)[1:]+[x1-.004, x1+.004]
    rows = []
    for y, z in ((1.3425, .885), (1.343, .872), (1.349, .858), (1.356, .8475), (1.364, .8405)):
        rows.append([(y, z)]*len(xs))
    out = []
    for row in rows:
        out.append([Vector((x, y-10.4*max(0, x-x1+.1)**2-(.08 if x > x1 else 0), z+sweep(x))) for x, (y, z) in zip(xs, row)])
    for i in range(15):
        out.append([wing(x, mixed(-.004, LONG+.0045, i/14), -.003)-Vector((0, .08 if x > x1 else 0, 0)) for x in xs])
    for y, z in ((1.4838, .622), (1.4845, .61), (1.482, .597), (1.476, .588), (1.455, .572), (1.43, .56), (1.395, .545), (1.36, .36)):
        out.append([Vector((x, y-10.4*max(0, x-x1+.1)**2-(.08 if x > x1 else 0), z+sweep(x))) for x in xs])
    return sheet(out, 'desk')


def lip():
    """A bead of rubber along the edge of the hood, down behind the screens and along the ridges of the wings to the wall."""
    middle = []
    for x in spread(0, WIDTH-.008, .011):
        t = smooth(CHEEK-.03, CHEEK+.075, x)
        end = max(0, x-WIDTH+.1)
        # It swells between the screens, as if something under it held it up.
        swell = .0022*math.cos(2*math.pi*x/STEP+math.pi)*(1-t)
        middle.append(Vector((x, mixed(1.5648-min(droop(x), .016)+swell, 1.4822-10.4*end*end, t), mixed(.7815, .6215+sweep(x), smooth(CHEEK-.02, CHEEK+.085, x)))))
    middle = [Vector((-p.x, p.y, p.z)) for p in reversed(middle[1:])]+middle
    # Around the bead, from below: flat on the hood, full towards the driver.
    ring = [(-.007, -.0055), (-.001, -.0076), (.0045, -.0068), (.0085, -.0038), (.01, .0006), (.0088, .005), (.0052, .0082), (0, .0092), (-.0055, .0086), (-.0095, .0064), (-.0115, .0032), (-.0105, -.002)]
    rows = []
    for i, p in enumerate(middle):
        way = (middle[min(i+1, len(middle)-1)]-middle[max(i-1, 0)]).normalized()
        up = (Vector((0, 1, 0))-way*way.y).normalized()
        out = way.cross(up)*-1
        if out.z < 0:
            out = -out
        size = 1.05+.12*math.cos(2*math.pi*p.x/STEP+math.pi)*(1-smooth(CHEEK-.03, CHEEK+.05, abs(p.x)))
        rows.append([p+out*a*size+up*b*size for a, b in ring])
    o = sheet(rows, 'lip', round_=True)
    return edit(o, lambda bm: bmesh.ops.recalc_face_normals(bm, faces=bm.faces))


# What is fixed to it.

def device(x):
    """The case of a screen: a bevelled rim with a seam, a step down to the glass, a screw in each corner, a lamp and a sensor."""
    w, h = W+.026, H+.026
    rim = [(0, -.004), (0, .0026), (.0006, .0032), (.0012, .0032), (.0012, .0042), (.0018, .0062), (.0032, .0072), (.0048, .0074), (.0092, .0072), (.0102, .0066), (.0112, .0046), (.0118, .0042), (.0128, .004), (.0131, .0012)]
    parts = [net(slab(w, h, .0105, rim, 'frame', arc=7, open_=True), .03)]
    for sx in (-1, 1):
        for sy in (-1, 1):
            parts += screw((sx*(w/2-.0068), sy*(h/2-.0068), .0062), .0026)
    parts.append(lathe([(.0016, .006), (.0016, .0076), (.0008, .0082), (0, .0083)], 'led', (0, 0, 1), (-w/2+.026, h/2-.0066, 0), 12))
    parts.append(lathe([(.0024, .006), (.0024, .0074), (.0019, .0074), (.0017, .0066), (0, .0066)], 'glass', (0, 0, 1), (-w/2+.034, h/2-.0066, 0), 14))
    return [put(o, frame((x, HIGH, DEEP), -LEAN)) for o in parts]


def keyway(x):
    """The strip between two screens, with a well for each of its five keys."""
    plate = slab(.0325, .1455, .0045, [(0, -.004), (0, .0028), (.0004, .0036), (.0012, .004)], 'plate', arc=5)
    wells = []
    for i in range(5):
        wells.append(slab(.0236, .0226, .0036, [(0, -.0034), (0, .02)], 'hole', arc=4))
        move(wells[-1], (0, .0525-i*.02625, 0))
        edit(wells[-1], lambda bm: bmesh.ops.holes_fill(bm, edges=[e for e in bm.edges if e.is_boundary]))
    edit(plate, lambda bm: bmesh.ops.holes_fill(bm, edges=[e for e in bm.edges if e.is_boundary]))
    for well in wells:
        cut(plate, well)
    return put(round_edges(plate, .0007, 2), frame((x, HIGH, DEEP), -LEAN))


def cover(side):
    """The plate on a wing, with its switches. A bevel, and a screw at each corner and in the middle of its long sides."""
    x0, x1, y0, y1 = CHEEK+.05, WIDTH-.072, .011, LONG-.011
    w, h, x, y = x1-x0, y1-y0, (x0+x1)/2, (y0+y1)/2
    plate = slab(w, h, .013, [(0, -.0045), (0, -.0012), (.0005, -.0004), (.0014, 0)], 'plate', arc=7)
    net(plate, .0125)
    parts = [move(plate, (x, y, 0))]
    for sx in (-1, 0, 1):
        for sy in (-1, 1):
            parts += screw((x+sx*(w/2-.0095), y+sy*(h/2-.0095), -.0002), .0036)
    return [on_wing(o, side) for o in parts]


def gate():
    """The plate of the lever, with a raised ring around its bellows."""
    parts = [net(slab(.142, .15, .01, [(0, -.012), (0, .0002), (.0006, .0013), (.0016, .0017)], 'plate', arc=6), .0125)]
    move(parts[0], (.016, 0, 0))
    parts.append(lathe([(.0415, .001), (.0415, .0036), (.0405, .0048), (.0385, .0052), (.0362, .0048), (.0352, .0034), (.0352, .001)], 'steel', (0, 0, 1), steps=44))
    for sx in (-.049, .081):
        for sy in (-.069, .069):
            parts += screw((sx, sy, .0014), .003)
    v = .42
    at = (-.644, mixed(LOW[0], TOP[0], v), mixed(LOW[1], TOP[1], v)+sweep(-.644))
    return [put(o, frame(at, -1.07*.94)) for o in parts]


def rail():
    """A bar of brushed steel along the edge, to pull oneself up by."""
    half = [(0, 1.298, 1.013), (.1, 1.298, 1.013), (.185, 1.298, 1.013)]
    bend = [(.185+.03*math.sin(a), 1.298, .983+.03*math.cos(a)) for a in (math.pi/2*i/7 for i in range(1, 8))]
    right = half+bend+[(.215, 1.299, .955)]
    path = [(-x, y, z) for x, y, z in reversed(right[1:])]+right
    parts = [tube(path, .0095, 'steel', sides=18, ends=False)]
    for s in (-1, 1):
        parts.append(lathe([(.019, -.002), (.019, .0025), (.0175, .004), (.0115, .0045), (.0098, .006)], 'steel', (0, -.12, 1), (s*.215, 1.2995, .9635), 28))
    return parts


def microphone():
    """A microphone on a bent neck, at the back of the left wing."""
    foot = Vector(wing(-.735, .168))
    path = []
    for i in range(57):
        t = i/56
        path.append(foot+Vector((.012*t+.085*t*t, .205*t-.03*t**3, -.018*math.sin(t*math.pi*.5)+.115*t**2.6)))
    rows, side = [], None
    for i, p in enumerate(path):
        way = (path[min(i+1, 56)]-path[max(i-1, 0)]).normalized()
        side = way.orthogonal().normalized() if side is None else (side-way*side.dot(way)).normalized()
        other = way.cross(side)
        # A neck of wound steel.
        r = .0042 if i % 2 else .0035
        rows.append([p+(side*math.cos(a)+other*math.sin(a))*r for a in (2*math.pi*k/10 for k in range(10))])
    neck = sheet(rows, 'neck', round_=True)
    way = (path[-1]-path[-3]).normalized()
    collar = lathe([(.0042, -.012), (.0068, -.011), (.0072, -.009), (.0072, .006), (.0064, .0075)], 'plate', way, path[-1], 18)
    foam = lathe([(.0072, .004), (.0135, .0062), (.0162, .012), (.0168, .0195), (.0155, .0275), (.0115, .0342), (.006, .0375), (0, .0384)], 'foam', way, path[-1], 22)
    out = wing(-.735, .168, 1)-foot
    base = lathe([(.021, -.004), (.021, .0045), (.0195, .0068), (.0165, .0078), (.0088, .009), (.0074, .0115), (.0066, .019), (.0048, .021)], 'plate', out, foot, 30)
    return [neck, collar, foam, base]


# The posts beside the windscreen.

EDGE, WINDOW, FOOT, SIDE, HEAD = .65, .714, 1.345, 1.19, 2.57


def nose(t, y):
    """The skin of the front as in src/vehicles/artic/cab.ts: from the middle at 0 around the corner to the side."""
    across, turn = min(1, t/.65), max(0, (t-.65)/.35)
    rake = max(0, min(y, 3.015)-.97)*.345+max(0, y-3.015)*.84
    width = 1.207-max(0, .52-y)*.185-max(0, y-3.015)*.16
    z = rake+.221*across**2
    return Vector(((width-.145)*across+.145*turn*(2-turn), y, z+(1.84-z)*turn*(.12+.88*turn)))


def between(t0, t1, y, u, inward):
    """A place on the way from one place of the skin to another, `inward` metres inside of it."""
    a, b = nose(t0, y), nose(t1, y)
    d = b-a
    far = math.hypot(d.x, d.z)
    return Vector((a.x+d.x*u-d.z/far*inward, y, a.z+d.z*u+d.x/far*inward))


def post():
    """A padded cover with a seam, a bead of rubber on each side of it, and the dark dots at the edge of the glass."""
    low, high = SIDE-.08, HEAD+.05
    seam = low+(high-low)*.3
    section = [(0, -.004), (0, .008), (.012, .0125), (.04, .0185), (.09, .027), (.16, .0355), (.25, .0425), (.36, .0468), (.47, .0482), (.58, .0474), (.69, .0436), (.79, .0368), (.88, .0275), (.95, .0185), (.99, .0125), (1, .008), (1, -.004)]
    ys = [(y, 0) for y in spread(low, high, .045)]
    ys += [(seam-.0052, 0), (seam-.0034, .0008), (seam-.0018, .0052), (seam+.0018, .0052), (seam+.0034, .0008), (seam+.0052, 0)]
    ys.sort()
    pad = sheet([[between(EDGE-.043, WINDOW+.012, y, u, h-deep) for u, h in section] for y, deep in ys], 'lining')
    parts = [pad]
    ring = [(1, 0), (.92, .006), (.7, .0115), (.4, .0142), (0, .015), (-.4, .0142), (-.7, .0115), (-.92, .006), (-1, 0)]
    for t, half in ((EDGE-.05, .0125), (WINDOW+.014, .0125)):
        parts.append(sheet([[between(t-half, t+half, y, .5-.5*a, b) for a, b in ring] for y in spread(low, high, .06)], 'seal'))
    # The thin lip that lies on the glass.
    parts.append(sheet([[between(EDGE-.075, EDGE-.055, y, u, h) for u, h in ((0, .0118), (.05, .0136), (.5, .0142), (1, .015))] for y in spread(low, high, .06)], 'seal'))
    points, faces = [], []
    for row, (t, r) in enumerate(((EDGE-.0785, .0021), (EDGE-.0835, .0017), (EDGE-.0885, .0012), (EDGE-.0935, .0008))):
        n = round((high-FOOT)/.0058)
        for i in range(n):
            y = FOOT+(i+.5*(row % 2))*.0058
            a, b = between(t, t+.004, y, 0, .0116), between(t, t+.004, y, 1, .0116)
            across, along = (b-a).normalized(), Vector((0, .945, .326))
            first = len(points)
            points += [a+across*r*math.cos(k*math.pi/3)+along*r*math.sin(k*math.pi/3) for k in range(6)]
            faces.append(tuple(range(first, first+6)))
    parts.append(mesh(points, faces, 'dots'))
    for y in (seam-.03, seam+.03, HEAD-.06):
        a, b = between(EDGE-.043, WINDOW+.012, y, 0, 0), between(EDGE-.043, WINDOW+.012, y, 1, 0)
        turn = math.atan2(b.x-a.x, b.z-a.z)
        parts += [put(o, frame(between(EDGE-.043, WINDOW+.012, y, .5, .0476), 0, turn-math.pi/2)) for o in screw((0, 0))]
    return parts


def shapes():
    desk = [edge(), board(), *both(cheek), *both(flank), lip()]
    for x in (-STEP, 0, STEP):
        desk += device(x)
    desk += [keyway(-STEP/2), keyway(STEP/2), *cover(-1), *cover(1), *gate(), *rail(), *microphone()]
    posts = post()
    return {'desk': [desk], 'posts': [posts+[mirrored(o) for o in posts]]}
