"""What hangs on the wall of a house: balconies, rain pipes, vents, lamps, and the long mouldings."""
import math
import random

import numpy as np

from doors import console, turned_out
from shape import BULB, GRANITE, IRON, METAL, PLASTER, STONE, TURN, WOOD, Shape, box, rect, run, tube, turned
from windows import smooth


def bar(s, points, size=.014, kind=IRON):
    """A square bar along a line in space, turned so that its sides face along and out of the wall."""
    points = np.array(points, float)
    n, rings, h = len(points), [], size / 2
    for i, p in enumerate(points):
        way = points[min(i + 1, n - 1)] - points[max(i - 1, 0)]
        way /= np.linalg.norm(way)
        a = np.array((1., 0, 0)) if abs(way[0]) < .7 else np.array((0, 0, 1.))
        a -= way * (a @ way)
        a /= np.linalg.norm(a)
        b = np.cross(way, a)
        rings.append([p + a * h + b * h, p - a * h + b * h, p - a * h - b * h, p + a * h - b * h])
    for a, b in zip(rings, rings[1:]):
        for k in range(4):
            j = (k + 1) % 4
            s.face([a[k], a[j], b[j], b[k]], kind)


def ring(s, centre, rx, ry, along, size=.01, sides=14):
    x, y, z = centre
    points = [(x + rx * math.cos(TURN * k / sides) * along[0], y + ry * math.sin(TURN * k / sides), z + rx * math.cos(TURN * k / sides) * along[1]) for k in range(sides + 1)]
    tube(s, points, size / 2, IRON, 4 if sides > 6 else 3, False)


def balcony(kind, detail=2, wide=2.2, deep=.9, rail=.98):
    """A slab on brackets, with a railing of real bars. The floor lies at y = 0."""
    s, w, fine = Shape(), wide / 2, detail > 1
    # The edge of the slab is moulded, with a groove below that throws the water off.
    edge = [(-.06, -.15), (-.055, -.13), (-.03, -.1), (-.02, -.095), (-.02, -.035), (-.03, -.02)]
    rows = [[(-w - o, y, 0), (-w - o, y, deep + o), (w + o, y, deep + o), (w + o, y, 0)] for o, y in (smooth(edge, .003) if fine else edge[::2] + edge[-1:])]
    for a, b in zip(rows, rows[1:]):
        for k in range(3):
            s.face([a[k], a[k + 1], b[k + 1], b[k]], PLASTER)
    s.face(rows[-1], METAL)
    s.face(rows[0][::-1], PLASTER)
    for side in (-1, 1):
        console(s, side * (w - .3), -.55, .075, .4, [(0, 0), (.05, .01), (.1, .05), (.11, .1), (.09, .15), (.13, .21), (.25, .27), (.42, .3), (.5, .34), (.52, .4)], STONE)
    front = deep - .05
    posts = [(-w + .05, front), (w - .05, front)]
    # Rails: at the foot, below the ornament and at the hand.
    lines = [((-w + .05, 0), posts[0]), (posts[0], posts[1]), (posts[1], (w - .05, 0))]
    for a, b in lines:
        beam(s, a, b, .09, .012, .03)
        beam(s, a, b, rail - .2, .012, .026)
        if fine:
            grip(s, a, b, rail)
        else:
            beam(s, a, b, rail - .012, .036, .036)
    for x, z in posts:
        bar(s, [(x, -.05, z), (x, rail, z)], .026)
        if not fine:
            continue
        turned(s, [(.02, rail + .01), (.012, rail + .025), (.022, rail + .045), (.016, rail + .065), (0, rail + .072)], (x, 0, z), IRON, 8)
    for a, b in lines:
        long = math.dist(a, b)
        n = max(2, round(long / .115))
        way = ((b[0] - a[0]) / long, (b[1] - a[1]) / long)
        # The line runs round the balcony, so that its outside is always on the same hand.
        out = (-way[1], way[0])
        for k in range(1, n):
            t = k / n
            x, z = a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t
            if kind == 'jugend':
                # The bars swell outwards like the belly of a pot.
                belly = [(0, .09), (.09, .3), (0, rail - .2)] if not fine else [(0, .09), (.05, .17), (.09, .3), (.065, .45), (.015, .62), (0, rail - .2)]
                bar(s, [(x + out[0] * d, y, z + out[1] * d) for d, y in belly], .013)
            else:
                bar(s, [(x, .09, z), (x, rail - .2, z)], .013)
                if fine and k % 4 == 2:
                    turned(s, [(.007, .4), (.017, .42), (.019, .435), (.017, .45), (.007, .47)], (x, 0, z), IRON, 6)
        m = max(1, round(long / .2))
        for k in range(m):
            t = (k + .5) / m
            x, z = a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t
            r = min(.088, long / m / 2 - .004)
            ring(s, (x, rail - .105, z), r, .085, way, .012, 14 if fine else 6)
            if fine and kind == 'jugend':
                ring(s, (x, rail - .105, z), r * .45, .044, way, .01, 8)
    return s


def parapet(detail=2, wide=2.2, deep=.9, rail=.95):
    """The balcony of the thirties: a slab with a rendered parapet, a cap of sheet metal and a round rail above."""
    s, w, fine = Shape(), wide / 2, detail > 1
    around = lambda o, y: [(-w - o, y, 0), (-w - o, y, deep + o), (w + o, y, deep + o), (w + o, y, 0)]
    outer = [(-.03, -.11), (-.008, -.105), (0, -.095), (0, .69)]
    cap = [(0, .69), (.022, .686), (.022, .694), (0, .715), (-.07, .722), (-.095, .7), (-.095, .69)]
    for kind, line in ((PLASTER, outer if fine else [outer[0], outer[2], outer[3]]), (METAL, cap if fine else [cap[1], cap[3], cap[4], cap[6]]), (PLASTER, [(-.073, .69), (-.073, .0)])):
        rows = [around(o, y) for o, y in line]
        for a, b in zip(rows, rows[1:]):
            for k in range(3):
                s.face([a[k], a[k + 1], b[k + 1], b[k]], kind)
    s.face(around(-.03, -.11)[::-1], PLASTER)
    s.face(around(-.073, 0), METAL)
    line = [(-w + .036, rail, 0), (-w + .036, rail, deep - .09), (-w + .055, rail, deep - .05), (-w + .09, rail, deep - .036)]
    line += [(-x, y, z) for x, y, z in line[::-1]]
    tube(s, line if fine else [line[0], (-w + .036, rail, deep - .036), (w - .036, rail, deep - .036), line[-1]], .02, IRON, 8 if fine else 4, False)
    for x, z in ((-w + .036, .12), (-w + .036, deep * .6), (-w * .55, deep - .036), (0, deep - .036), (w * .55, deep - .036), (w - .036, deep * .6), (w - .036, .12)):
        tube(s, [(x, .7, z), (x, rail, z)], .011, IRON, 6 if fine else 3, False)
    return s


def beam(s, a, b, y, tall, thick):
    """A flat iron that lies between two points of the plan."""
    long = math.dist(a, b)
    dx, dz = (b[1] - a[1]) / long, -(b[0] - a[0]) / long
    h = thick / 2
    q = [(a[0] + dx * h, a[1] + dz * h), (b[0] + dx * h, b[1] + dz * h), (b[0] - dx * h, b[1] - dz * h), (a[0] - dx * h, a[1] - dz * h)]
    low, high = [(x, y, z) for x, z in q], [(x, y + tall, z) for x, z in q]
    s.face(high[::-1], IRON)
    s.face(low, IRON)
    for k in range(4):
        j = (k + 1) % 4
        s.face([low[j], low[k], high[k], high[j]], IRON)


def grip(s, a, b, y):
    """The hand rail: a flat iron with a round cap rolled over it."""
    beam(s, a, b, y - .012, .012, .03)
    tube(s, [(a[0], y + .006, a[1]), (b[0], y + .006, b[1])], .019, IRON, 8)


#: From the wall to the middle of a rain pipe, and its radius, as in src/town/buildings/residential/pipes.ts.
OUT, PIPE = .15, .055


def clip(s, y, r, n):
    """The band that holds a pipe, on a spike in the wall."""
    turned(s, [(r, y - .016), (r + .006, y - .016), (r + .006, y + .016), (r, y + .016)], (0, 0, OUT), IRON, n)
    for side in (-1, 1):
        box(s, (side * (r + .02) - .016, y - .014, OUT - .008), (side * (r + .02) + .016, y + .014, OUT + .008), IRON, .002, True)
        turned_out(s, side * (r + .024), y, OUT + .008, [(.009, 0), (.009, .006)], IRON, 6)
    bar(s, [(0, y, 0), (0, y, OUT - r)], .014)
    turned_out(s, 0, y, 0, [(.026, 0), (.024, .006), (.01, .008)], IRON, 8)


def pipe(detail=2, long=3.1, r=PIPE):
    """A length of rain pipe with its joint, which slips over the length below, and a clip."""
    s, n = Shape(), 14 if detail > 1 else 7
    turned(s, [(r, 0), (r, long)], (0, 0, OUT), WOOD, n)
    if detail > 1:
        turned(s, [(r, 0), (r + .006, .004), (r + .006, .102), (r, .1)], (0, 0, OUT), WOOD, n)
        clip(s, .42, r, n)
    else:
        turned(s, [(r + .006, 0), (r + .006, .1)], (0, 0, OUT), WOOD, n)
        turned(s, [(r + .009, .4), (r + .009, .44)], (0, 0, OUT), IRON, n)
    return s


def bend(s, r, kind, n):
    """Where a pipe turns out over the pavement."""
    tube(s, [(0, .34, OUT), (0, .28, OUT + .008), (0, .225, OUT + .035), (0, .185, OUT + .08), (0, .15, OUT + .14)], [r, r, r, r, r + .004], kind, n)


def foot(detail=2, r=PIPE):
    s, n = Shape(), 14 if detail > 1 else 7
    bend(s, r, WOOD, n)
    return s


def shoe(detail=2, r=PIPE + .008):
    """The iron foot of a pipe on a street, with its rim and a cleaning lid."""
    s, n = Shape(), 14 if detail > 1 else 7
    turned(s, [(r, .34), (r, 1.5), (r + .014, 1.5), (r + .016, 1.52), (r + .016, 1.6), (r + .008, 1.615), (r - .012, 1.615)], (0, 0, OUT), IRON, n)
    bend(s, r, IRON, n)
    if detail < 2:
        return s
    turned(s, [(r, .335), (r + .01, .34), (r + .01, .37), (r, .375)], (0, 0, OUT), IRON, n)
    box(s, (-.036, .78, OUT + r - .014), (.036, .98, OUT + r + .008), IRON, .006)
    for y in (.8, .96):
        turned_out(s, 0, y, OUT + r + .008, [(.008, 0), (.007, .005)], IRON, 6)
    for y in (.55, 1.3):
        turned(s, [(r, y - .02), (r + .008, y - .02), (r + .008, y + .02), (r, y + .02)], (0, 0, OUT), IRON, n)
        bar(s, [(0, y, 0), (0, y, OUT - r)], .018)
    return s


def hopper(detail=2, r=PIPE):
    """The box under the eaves that takes the water of the gutter."""
    s = Shape()
    line = [(r, 0), (r + .004, .06), (.075, .16), (.11, .2), (.118, .21), (.118, .3), (.126, .305), (.126, .325), (.112, .325), (.108, .22), (0, .2)]
    turned(s, line if detail > 1 else line[:1] + line[2:4] + line[6:9] + line[10:], (0, 0, OUT), WOOD, 14 if detail > 1 else 7)
    return s


def vent(wide=.2, high=.14):
    """An iron grate with slanting slats, for the air of a cellar or a larder."""
    s = Shape()
    w, h = wide / 2, high / 2
    run(s, rect(-w, -h, w, h), [(.014, -.03), (.014, .006), (.01, .009), (-.004, .009), (-.006, .004), (-.006, -.03)], IRON)
    n = 6
    for k in range(n):
        y = -h + .008 + (high - .016) * k / n
        s.face([(-w, y, .005), (w, y, .005), (w, y + .013, -.014), (-w, y + .013, -.014)], IRON)
    s.face([(-w, -h, -.03), (w, -h, -.03), (w, h, -.03), (-w, h, -.03)], IRON)
    for x in (-w - .007, w + .007):
        turned_out(s, x, 0, .009, [(.005, 0), (.004, .003)], IRON, 6)
    return s


def lamp(kind, detail=2):
    """The lamp over a street door."""
    s, n = Shape(), 12 if detail > 1 else 6
    turned_out(s, 0, 0, 0, [(.05, 0), (.05, .008), (.04, .014), (.018, .018)], IRON, n)
    if kind in ('jugend', 'classic'):
        tube(s, [(0, 0, .01), (0, .03, .07), (0, .09, .13), (0, .13, .2), (0, .12, .27), (0, .08, .29), (0, .05, .29)], [.012, .011, .01, .01, .01, .009, .008], IRON, 7 if detail > 1 else 4)
        turned(s, [(.008, .06), (.03, .045), (.05, .035), (.1, -.01), (.108, -.02), (.108, -.032), (.09, -.034)], (0, 0, .29), IRON, n)
        turned(s, [(.03, -.3), (.055, -.285), (.092, -.034)], (0, 0, .29), BULB, n)
        for k in range(6 if detail > 1 else 0):
            a = TURN * k / 6
            tube(s, [(.094 * math.cos(a), -.032, .29 + .094 * math.sin(a)), (.057 * math.cos(a), -.286, .29 + .057 * math.sin(a))], .004, IRON, 4, False)
        turned(s, [(0, -.33), (.012, -.325), (.014, -.315), (.034, -.305), (.06, -.29), (.056, -.28)], (0, 0, .29), IRON, n)
    else:
        tube(s, [(0, 0, .01), (0, 0, .08), (0, -.02, .1), (0, -.05, .1)], .011, METAL, 8)
        turned(s, [(.02, -.045), (.045, -.05), (.045, -.085), (.03, -.09)], (0, 0, .1), METAL, n)
        turned(s, [(0, -.29)] + [(.105 * math.sin(math.pi * k / 8), -.187 - .105 * math.cos(math.pi * k / 8)) for k in range(1, 8)], (0, 0, .1), BULB, n)
    return s


def flag():
    """The iron socket for the pole of a flag, which most houses have beside the door."""
    s = Shape()
    box(s, (-.035, -.09, 0), (.035, .09, .01), IRON, .003)
    tube(s, [(0, -.06, .01), (0, .1, .17)], .024, IRON, 10)
    tube(s, [(0, .085, .155), (0, .1, .17)], .03, IRON, 10)
    bar(s, [(0, .07, .01), (0, .045, .1)], .012)
    for y in (-.075, .075):
        turned_out(s, 0, y, .01, [(.008, 0), (.007, .004)], IRON, 6)
    return s


#: Where the joints of a course of stones are, over 2 m. The last one is a single stone for a narrow pier.
COURSES = ((-1, .08, 1), (-1, -.42, .47, 1), (-1, 1))


def stones(course, detail=2, rough=True, out=.045, high=.6):
    """Two metres of the granite foot of a house. The mason leaves the face as it broke, inside a margin that he works flat.
    Without `rough` the blocks are sawn."""
    s, dice = Shape(), random.Random(course * 7 + 3)
    for a, b in zip(COURSES[course], COURSES[course][1:]):
        x0, y0, x1, y1 = a + .005, .005, b - .005, high - .005
        run(s, rect(x0, y0, x1, y1), [(0, 0), (0, out - .008), (-.008, out)] if detail > 1 else [(0, 0), (0, out)], GRANITE)
        d = .008 if detail > 1 else 0
        if not rough:
            s.face([(x0 + d, y0 + d, out), (x1 - d, y0 + d, out), (x1 - d, y1 - d, out), (x0 + d, y1 - d, out)], GRANITE)
            continue
        run(s, rect(x0, y0, x1, y1), [(-d, out), (-.032, out)], GRANITE)
        n, m = (round((x1 - x0) / .1), 6) if detail > 1 else (3, 3)
        rows = []
        for j in range(m + 1):
            row = []
            for i in range(n + 1):
                edge = i in (0, n) or j in (0, m)
                row.append((x0 + .032 + (x1 - x0 - .064) * i / n + (0 if edge else dice.uniform(-.02, .02)), y0 + .032 + (y1 - y0 - .064) * j / m + (0 if edge else dice.uniform(-.018, .018)),
                            out if edge else out + (dice.uniform(.004, .016) if detail > 1 else .01)))
            rows.append(row)
        for p, q in zip(rows, rows[1:]):
            for i in range(n):
                # Broken stone has flat facets, so each square is two of them.
                s.face([p[i], p[i + 1], q[i + 1]], GRANITE)
                s.face([p[i], q[i + 1], q[i]], GRANITE)
    return s


#: Long mouldings from the foot up: (out of the wall, height). The game draws them as long as the wall.
LONG = {
    # A cove under a broad shelf, with a fillet and a drip.
    'jugend': [(0, 0), (.03, 0), (.035, .03), (.045, .05), (.05, .09), (.07, .15), (.115, .21), (.18, .25), (.25, .265), (.255, .29), (.3, .29), (.3, .335), (.315, .345), (.315, .375), (0, .42)],
    'classic': [(0, 0), (.035, 0), (.035, .06), (.045, .07), (.045, .12), (.06, .13), (.085, .16), (.1, .165), (.1, .29), (.22, .29), (.31, .295), (.31, .37), (.32, .375), (.345, .41), (.375, .43), (.38, .455), (0, .5)],
    'course': [(0, 0), (.02, .004), (.03, .03), (.055, .05), (.06, .055), (.06, .11), (.075, .12), (.08, .135), (0, .165)],
    'plinth': [(0, -.05), (.05, -.05), (.05, .005), (.045, .02), (.03, .03), (.02, .05), (0, .055)],
}


def line(kind, detail):
    """The profile of a moulding, with its edges softened close by."""
    return smooth(LONG[kind], .003) if detail > 1 else LONG[kind][::2] + LONG[kind][-1:]


def long(kind, detail=2, wide=2.):
    """A length of moulding. A classic cornice has teeth under its shelf."""
    s, w = Shape(), wide / 2
    rows = line(kind, detail)
    for (z0, y0), (z1, y1) in zip(rows, rows[1:]):
        s.face([(-w, y0, z0), (w, y0, z0), (w, y1, z1), (-w, y1, z1)], PLASTER)
    if kind == 'classic':
        n = round(wide / .2)
        for k in range(n):
            x = -w + (k + .5) * wide / n
            box(s, (x - .05, .167, .09), (x + .05, .29, .195), PLASTER, .004 if detail > 1 else 0)
    return s


def corner(kind, side, detail=2):
    """The end of a moulding, cut at 45 degrees to meet that of the next wall. The game makes it thinner for other corners."""
    s, rows = Shape(), line(kind, detail)
    turn = 1 if side == 'right' else -1
    for (z0, y0), (z1, y1) in zip(rows, rows[1:]):
        ring = [(0, y0, z0), (turn * z0, y0, z0), (turn * z1, y1, z1), (0, y1, z1)]
        s.face(ring[::turn], PLASTER)
    s.face([(turn * z, y, z) for z, y in (rows[::-1] if turn > 0 else rows)], PLASTER)
    return s
