"""What shops put out on the pavement: clothes on a rail, crates of fruit, a board with the menu, plants in pots, buckets of flowers, and the tables and chairs of a café.

Every part stands or hangs at 0, and the game puts them together, so that no two rails are alike. A garment hangs from the rail
at 0 with its shoulders along Z, as it does in a shop: people see its edge. X is the way along the rail and the wall."""
import math

from shape import TURN, Shape, box, tube, turned

REACH = .22
#: Colours that the game gives to each piece: the cloth, and the paint of a chair.
CLOTH, RIB, PAINT = 'cloth', 'rib', 'paint'
OAK, WIRE, TUBE, RUBBER, SLAT, ZINC, SOIL, CLAY, STEM, LEAF, PALE, CHINA, COFFEE, SEAM = (
    'oak', 'wire', 'tube', 'rubber', 'slat', 'zinc', 'soil', 'clay', 'stem', 'leaf', 'leaf-pale', 'china', 'coffee', 'seam')

LOOKS = {
    'clothes': dict(parts=['shirt', 'hanger'], eye=(1.2, -.1, .75), aim=(0, -.45, 0), fov=50),
    'dress': dict(parts=['dress', 'hanger'], eye=(1.3, -.1, .8), aim=(0, -.55, 0), fov=54),
    'tee': dict(parts=['tee', 'hanger'], eye=(1.2, -.1, .75), aim=(0, -.4, 0), fov=50),
    'geranium': dict(parts=['pot', 'geranium'], eye=(.5, 1, 1), aim=(0, .45, 0), fov=50),
    'grass': dict(parts=['pot', 'grass'], eye=(.5, 1, 1), aim=(0, .45, 0), fov=54),
    'winter': dict(parts=['pot', 'winter'], eye=(.6, 1, 1.2), aim=(0, .45, 0), fov=54),
    'cafe': dict(parts=['table', 'cup'], eye=(.5, 1.2, .9), aim=(0, .6, 0), fov=50),
    'roses': dict(parts=['bucket', 'roses'], eye=(.5, .9, 1), aim=(0, .45, 0), fov=50),
    'daisies': dict(parts=['bucket', 'daisies'], eye=(.5, .9, 1), aim=(0, .45, 0), fov=50),
    'coat': dict(parts=['coat', 'hanger'], eye=(1.2, -.1, .75), aim=(0, -.5, 0), fov=54),
    'board': dict(parts=['board'], eye=(1.3, 1, 1.2), aim=(0, .5, 0), fov=50),
    'lantern': dict(parts=['lantern'], eye=(.35, .4, .4), aim=(0, .12, 0), fov=40),
    'knit': dict(parts=['knit', 'hanger'], eye=(1.2, -.1, .75), aim=(0, -.4, 0), fov=50),
    'chair': dict(parts=['chair'], eye=(1, 1, 1.2), aim=(0, .4, 0), fov=44),
    'crate': dict(parts=['crate', 'apples'], eye=(.5, .75, .8), aim=(0, .15, 0), fov=44),
    'pot': dict(parts=['pot', 'box'], eye=(.5, .8, 1), aim=(0, .35, 0), fov=50),
    'tulips': dict(parts=['bucket', 'tulips'], eye=(.6, 1, 1.1), aim=(0, .4, 0), fov=50),
}


def dice(i):
    s = math.sin(i * 127.1 + 11.7) * 43758.5453
    return s - math.floor(s)


def mix(a, b, t):
    return a + (b - a) * t


def smooth(t):
    t = max(0, min(1, t))
    return t * t * (3 - 2 * t)


def skin(s, rows, kind, closed=True):
    """A skin over rings of points, with its outside away from the middle of each ring."""
    n = len(rows[0])
    turns = 0
    for a, b in zip(rows, rows[1:]):
        middle = [sum(p[k] for p in a) / n for k in range(3)]
        for i in range(n if closed else n - 1):
            j = (i + 1) % n
            u, v = [a[j][k] - a[i][k] for k in range(3)], [b[i][k] - a[i][k] for k in range(3)]
            w = (u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0])
            turns += sum(w[k] * (a[i][k] - middle[k]) for k in range(3))
    for a, b in zip(rows, rows[1:]):
        for i in range(n if closed else n - 1):
            j = (i + 1) % n
            ring = [a[i], a[j], b[j], b[i]]
            s.face(ring if turns >= 0 else ring[::-1], kind)
    return s


def pick(level, *values):
    return values[level]


# Clothes.

def garment(level, long, shoulder=.215, hem=.24, sleeve=.56, thick=.024, folds=.014, neck=.075, collar=True, waist=0., seed=1, ribbed=False, lapel=False):
    """`long`, the widths and `sleeve` are metres. Cloth lies on the hanger and falls straight from it, in upright folds that grow towards the hem."""
    s = Shape()
    around, down = pick(level, 32, 16, 8), pick(level, 10, 5, 2)
    phase, quick = seed * 1.7, 30 + 9 * dice(seed)

    def wave(z, v):
        # A fold keeps its place on the way down. Only its depth grows, and a few start further down than others.
        late = smooth(v * 1.5 - .35 * (.5 + .5 * math.sin(z * 11 + phase)))
        return folds * late * (math.sin(z * quick + phase) + .5 * math.sin(z * quick * 1.7 + phase * 2.3)) + .0015 * math.sin(v * 11 + z * 19 + phase)

    def top(z):
        # Over the hanger, and down behind its ends.
        return -.021 - .068 * (abs(z) / .205) ** 1.5 - 1.3 * max(0, abs(z) - .2)
    rows = []
    for j in range(-1, down + 1):
        v = max(0, j / down) ** 1.25
        row = []
        for i in range(around):
            # Even steps over the front and back again over the back, so that folds are as fine in the middle as at the sides.
            t = 2 * i / around
            face = 1 if t < 1 else -1
            side = 1 - 2 * t if t < 1 else 2 * t - 3
            q = face * max(0, 1 - side ** 4) ** .5
            wide = mix(shoulder, hem, smooth(v)) - waist * math.sin(math.pi * min(1, v * 1.5))
            z = wide * side
            # The neck is open, deeper in front than at the back.
            open_ = max(0, 1 - (z / neck) ** 2) ** .5 * (.085 if face > 0 else .02) if neck else 0
            y = mix(top(shoulder * side) - open_ * (1 - min(1, v * 3)), -long + .006 * math.sin(z * 17 + phase) + (.02 * (z / hem) ** 2), v)
            deep = mix(.014, thick, smooth(v * 5)) * (1 - .2 * v)
            if j < 0:
                # Both sides are sewn together along the top of the shoulder.
                deep, y = .003 if not open_ else .012, y + (.007 if not open_ else .004)
            row.append((deep * q + wave(z, v) + .25 * q * wave(z * .8 + .3, v), y, z))
        rows.append(row)
    if level == 2:
        skin(s, rows, CLOTH)
    else:
        # The hem is sewn twice, and lies a little darker.
        last = [tuple(mix(a, b, .82 if not ribbed else .55) for a, b in zip(p, q)) for p, q in zip(rows[-2], rows[-1])]
        skin(s, rows[:-1] + [last], CLOTH)
        skin(s, [last, rows[-1]], RIB)
    if sleeve:
        short = sleeve < .35
        count, ring = pick(level, 5 if short else 9, 3 if short else 5, 2), pick(level, 10, 6, 4)
        for side in (-1, 1):
            # The middle of the sleeve as (z, y). It leaves the shoulder along the hanger, and then falls.
            z0, y0 = shoulder - .06, top(shoulder - .06) - .052
            line = []
            for j in range(count + 1):
                v = j / count
                if short:
                    line.append((z0 + .085 * v, y0 - .03 * v - sleeve * v ** 1.15))
                else:
                    line.append((z0 + .055 * smooth(v * 5) - .05 * v, y0 - .02 * smooth(v * 5) - sleeve * v))
            arm = []
            for j, (z, y) in enumerate(line):
                v = j / count
                (za, ya), (zb, yb) = line[max(0, j - 1)], line[min(count, j + 1)]
                r = math.hypot(zb - za, yb - ya)
                # Across the sleeve, in the plane of the garment.
                nz, ny = -(yb - ya) / r, (zb - za) / r
                flat = mix(.064, .07 if short else .043, v) * (1 + .03 * math.sin(v * 19 + seed) * (not short))
                deep = mix(.017, .02, smooth(v * 3)) * (1 + .16 * math.sin(v * 15 + seed * 2))
                x = .004 + (.005 if short else .02 * smooth(v * 2)) + .004 * math.sin(v * 8 + seed + side)
                arm.append([(x + deep * math.sin(TURN * i / ring), y + ny * flat * math.cos(TURN * i / ring), side * (z + nz * flat * math.cos(TURN * i / ring))) for i in range(ring)])
            skin(s, arm[:-1], CLOTH)
            skin(s, arm[-2:], RIB if level < 2 and not short else CLOTH)
    ring = pick(level, 14, 8, 6)
    if collar and level < 2:
        def loop(y, z, x, dip=0):
            return [(x * math.sin(TURN * i / ring) + .002, y - dip * max(0, math.sin(TURN * i / ring)), z * math.cos(TURN * i / ring)) for i in range(ring)]
        # It stands up from the neck and folds over.
        skin(s, [loop(-.06, .076, .02, .05), loop(-.018, .062, .021, .045), loop(-.017, .068, .027, .05), loop(-.056, .09, .031, .068)][:4 if level == 0 else 3], RIB if ribbed else CLOTH)
    elif neck and level == 0:
        # A narrow ribbed band round the neck.
        band = []
        for w in (0, .012):
            band.append([(.0145 * math.copysign(1, math.sin(TURN * (i + .5) / ring)) * abs(math.sin(TURN * (i + .5) / ring)) ** .3, top((neck + w) * math.cos(TURN * (i + .5) / ring)) - max(0, math.sin(TURN * (i + .5) / ring)) ** .8 * (.087 + w) - max(0, -math.sin(TURN * (i + .5) / ring)) * (.02 + w), (neck + w) * math.cos(TURN * (i + .5) / ring)) for i in range(ring)])
        skin(s, band, RIB)
    if lapel and level < 2:
        # The front of a coat: two lapels, a line of buttons and a pocket.
        out = thick + .008
        for side in (-1, 1):
            s.face([(out + .004, -.07, side * .06), (out + .006, -.17, side * .085), (out + .008, -.36, side * .012), (out + .003, -.1, side * .03)][::side], RIB)
        for y in (-.42, -.54, -.66):
            turned_button(s, out + .006, y, .035)
    return s


def turned_button(s, x, y, z, r=.011):
    ring = [(x, y + r * math.cos(TURN * i / 8), z + r * math.sin(TURN * i / 8)) for i in range(8)]
    s.face(ring, SEAM)


def shirt(level):
    s = garment(level, .76, seed=1)
    if level == 0:
        for k in range(5):
            turned_button(s, .036, -.17 - k * .1, .0, .006)
    return s


def tee(level):
    return garment(level, .69, sleeve=.15, collar=False, neck=.085, seed=2, folds=.011)


def knit(level):
    return garment(level, .66, hem=.215, sleeve=.55, thick=.03, folds=.009, collar=False, ribbed=True, seed=3)


def coat(level):
    return garment(level, 1.02, shoulder=.22, hem=.265, sleeve=.6, thick=.034, folds=.012, lapel=True, seed=4)


def dress(level):
    return garment(level, 1.06, shoulder=.19, hem=.27, sleeve=0, collar=False, neck=.09, waist=.03, folds=.024, seed=5)


def trousers(level):
    """Folded over the bar of the hanger."""
    s = Shape()
    n, m = pick(level, 14, 7, 3), pick(level, 12, 6, 3)
    rows = []
    for j in range(2 * m + 1):
        v = j / m - 1
        down, side = abs(v), math.copysign(1, v)
        y = -.2 - .53 * down + (.012 if not down else 0)
        rows.append([(side * (.006 + .01 * smooth(down * 5)) + .012 * smooth(down) * math.sin(5 * (i / n - .5) * 3 + side), y - .012 * (side > 0) * down * 3, .105 * (1 + .12 * down) * (2 * i / n - 1)) for i in range(n + 1)])
    return skin(s, rows, CLOTH, closed=False)


def hanger(level):
    s, sides = Shape(), pick(level, 3, 3, 2)
    n = pick(level, 9, 5, 3)
    hook = [(0, -.05, 0), (0, -.02, 0)] + [(0, .001 - .017 * math.cos(math.pi * k / n * 1.25) , -.017 * math.sin(math.pi * k / n * 1.25)) for k in range(n + 1)]
    tube(s, hook, .0017, WIRE, 5 if level == 0 else 3, False)
    # A flat arm of beech, thick at the neck.
    m = pick(level, 6, 3, 2)
    for side in (-1, 1):
        rows = []
        for j in range(m + 1):
            v = j / m
            z, y = side * .2 * v, -.049 - .066 * v ** 1.5
            high, deep = mix(.014, .008, v), mix(.0065, .008, v)
            rows.append([(deep * math.sin(TURN * i / (2 * sides) + .3), y + high * math.cos(TURN * i / (2 * sides) + .3), z) for i in range(2 * sides)])
        skin(s, rows, OAK)
        s.face(rows[-1] if side < 0 else rows[-1][::-1], OAK)
    if level == 0:
        tube(s, [(0, -.113, -.18), (0, -.118, 0), (0, -.113, .18)], .004, OAK, 5, False)
    return s


def rail(level):
    """One steel tube bent twice, on two feet with wheels. The clothes hang at 1.42."""
    s, sides, bend = Shape(), pick(level, 12, 8, 5), pick(level, 8, 4, 2)
    w, h, r = .7, 1.42, .1
    path = [(-w, .1, 0), (-w, h - r, 0)]
    path += [(-w + r - r * math.cos(math.pi / 2 * k / bend), h - r + r * math.sin(math.pi / 2 * k / bend), 0) for k in range(1, bend + 1)]
    path += [(-x, y, z) for x, y, z in reversed(path)]
    tube(s, path, .0125, TUBE, sides, False)
    tube(s, [(-w, .2, 0), (w, .2, 0)], .009, TUBE, sides, False)
    for x in (-w, w):
        tube(s, [(x, .092, -.27), (x, .1, -.2), (x, .1, .2), (x, .092, .27)], .0125, TUBE, sides)
        for z in (-.25, .25):
            tube(s, [(x, .09, z), (x, .06, z)], .006, WIRE, 5)
            tube(s, [(x - .011, .031, z + .012), (x + .011, .031, z + .012)], .03, RUBBER, pick(level, 14, 8, 6))
        if level < 2:
            for y, z in ((.72, 0),):
                tube(s, [(x, y - .012, z), (x, y + .012, z)], .0148, WIRE, sides, False)
    return s


def card(level):
    """A price on fluorescent card, clipped to the rail. The game writes on it."""
    s = Shape()
    box(s, (-.105, .035, -.001), (.105, .185, .001), 'card', 0, back=True)
    if level < 2:
        box(s, (-.02, -.012, -.006), (.02, .042, .006), WIRE, .001, back=True)
    return s


# Fruit.

def crate(level):
    """A box of thin sawn slats, nailed to three-cornered posts."""
    s = Shape()
    w, d, h, t = .25, .17, .2, .007
    if level == 2:
        # From across the street only the boards and the dark between them count.
        for y, high in ((.012, .052), (.074, .052), (.138, .055)):
            for side in (-1, 1):
                a, b = y, y + high
                s.face([(-side * w, a, side * (d + t)), (side * w, a, side * (d + t)), (side * w, b, side * (d + t)), (-side * w, b, side * (d + t))], SLAT)
                s.face([(side * w, a, side * d), (side * w, a, -side * d), (side * w, b, -side * d), (side * w, b, side * d)], SLAT)
                s.face([(-side * w, a, side * d), (side * w, a, side * d), (side * w, b, side * d), (-side * w, b, side * d)][::-1], SLAT)
        s.face([(-w, .008, d), (w, .008, d), (w, .008, -d), (-w, .008, -d)], SLAT)
        s.face([(-w, .008, -d), (w, .008, -d), (w, .008, d), (-w, .008, d)], SLAT)
        return s
    bevel = .0012 if level == 0 else 0
    for k, (y, high) in enumerate(((.012, .052), (.074, .052), (.138, .055))):
        for side in (-1, 1):
            shift = .0015 * math.sin(k * 5 + side)
            one = Shape()
            box(one, (-w, y, 0), (w, y + high, t), SLAT, bevel, back=True)
            s.join(one.map(lambda x, a, z, side=side, shift=shift: (x * side, a + shift, side * (d + z))))
            one = Shape()
            box(one, (-d, y + .004, 0), (d, y + high, t), SLAT, bevel, back=True)
            s.join(one.map(lambda x, a, z, side=side: (side * (w - .012 + z), a, -side * x)))
    for x in (-1, 1):
        for z in (-1, 1):
            a, b, c = (x * (w - .012), z * d), (x * (w - .045), z * d), (x * (w - .012), z * (d - .033))
            ring = [a, b, c] if x * z > 0 else [a, c, b]
            s.face([(p, h + .012, q) for p, q in ring], SLAT)
            for (p, q), (u, v) in zip(ring, ring[1:] + ring[:1]):
                s.face([(p, h + .012, q), (p, .004, q), (u, .004, v), (u, h + .012, v)], SLAT)
            if level == 0:
                for y in (.036, .1, .164):
                    one = Shape()
                    one.face([(.004 * math.cos(TURN * i / 6), .004 * math.sin(TURN * i / 6), 0) for i in range(6)], WIRE)
                    s.join(one.map(lambda p, q, r, x=x, z=z, y=y: (x * (w - .02) + p * z, y + q, z * (d + t + .0006))))
    for k in range(4):
        z = -d + .01 + k * .085
        box(s, (-w, .004, z), (w, .011, z + .068), SLAT, 0)
        s.face([(-w, .011, z + .068), (w, .011, z + .068), (w, .011, z), (-w, .011, z)], SLAT)
    return s


def ball(s, at, size, kinds, level, seed, squash=1., dimple=.0, stem=None, nose=0., whole=False):
    """A fruit that lies as it fell. What it turns down is left out, since nobody can see it."""
    n, rows = pick(level, 10, 6, 5), pick(level, (0, 24, 52, 82, 112, 142, 180), (0, 55, 105, 150), (0, 100) if not whole else (0, 90, 180))
    one = Shape()
    rings = []
    for a in map(math.radians, rows):
        r, y = math.sin(a), math.cos(a) * squash
        y -= dimple * math.exp(-(r / .3) ** 2) * math.copysign(1, y)
        y += nose * max(0, math.cos(a)) ** 8
        rings.append([(r * math.cos(TURN * k / n), y, r * math.sin(TURN * k / n)) for k in range(n)])
    for k in range(n):
        one.face([rings[0][0], rings[1][(k + 1) % n], rings[1][k]], kinds)
    for a, b in zip(rings[1:], rings[2:]):
        for k in range(n):
            one.face([a[k], a[(k + 1) % n], b[(k + 1) % n], b[k]] if b[0] != b[1] else [a[k], a[(k + 1) % n], b[k]], kinds)
    if stem and level == 0:
        tube(one, [(0, squash - dimple - .05, 0), (.06, squash + .24, .03)], .035, stem, 4, False)
    tip, turn = dice(seed) * TURN, (.2 + 1.1 * dice(seed + 3)) * (level < 2)
    c, q, a, b = math.cos(turn), math.sin(turn), math.cos(tip), math.sin(tip)

    def lay(x, y, z):
        y, z = y * c - z * q, y * q + z * c
        x, z = x * a - z * b, x * b + z * a
        return at[0] + x * size, at[1] + y * size, at[2] + z * size
    one.map(lay)
    if not whole:
        seen = [i for i, f in enumerate(one.faces) if max(one.points[j][1] for j in f) > at[1] - size * .42]
        one.faces, one.kinds = [one.faces[i] for i in seen], [one.kinds[i] for i in seen]
    for face, kind in zip(one.faces, one.kinds):
        s.face([one.points[i] for i in face], kind)


def heap(level, size, kinds, high=.15, rise=.045, **own):
    """Rows of fruit that fill a crate, higher in the middle."""
    s, step = Shape(), size * 1.8
    wide, deep = .232 - size, .158 - size
    nx, nz = max(1, int(2 * wide / step)), max(1, int(2 * deep / (step * .9)))
    for layer in range(2):
        for k in range(nz + 1 - layer):
            z = -deep + 2 * deep * (k + layer * .5) / nz
            for i in range(nx + 1 - (k + layer) % 2):
                x = -wide + (i + (k + layer) % 2 * .5) * 2 * wide / nx
                seed = layer * 400 + k * 31 + i * 7
                # The second layer lies in the hollows of the first, and some of it is sold.
                if layer and dice(seed + 17) < .3 + .5 * (abs(x) / .23) ** 2:
                    continue
                y = high - size * .35 + layer * size * 1.25 + rise * (1 - (x / .25) ** 2) * (1 - (z / .18) ** 2) + size * .3 * (dice(seed) - .5)
                ball(s, (x + size * .16 * (dice(seed + 1) - .5), y, z + size * .16 * (dice(seed + 2) - .5)), size * (.95 + .14 * dice(seed + 5)), kinds[int(dice(seed + 9) * len(kinds))], level, seed, **own)
    # Below them it is dark, and nobody sees how deep.
    s.face([(-.23, high - size * .5, .16), (.23, high - size * .5, .16), (.23, high - size * .5, -.16), (-.23, high - size * .5, -.16)], SOIL)
    return s


def apples(level):
    return heap(level, .037, ('apple', 'apple', 'apple-dark'), squash=.88, dimple=.2, stem=STEM)


def oranges(level):
    return heap(level, .039, ('orange', 'orange', 'orange-pale'), squash=.96, dimple=.03)


def tomatoes(level):
    return heap(level, .033, ('tomato', 'tomato', 'tomato-pale'), squash=.8, dimple=.12, stem=LEAF)


def lemons(level):
    return heap(level, .03, ('lemon', 'lemon', 'lemon-pale'), squash=1.28, nose=.22)




# Pots and what grows in them.

def pot(level):
    """Terracotta from the wheel, with a rolled rim. Its foot is .16 wide, its rim .235."""
    s, n = Shape(), pick(level, 28, 14, 8)
    lines = [(.15, 0), (.158, .004), (.172, .08), (.19, .17), (.206, .262), (.209, .272), (.229, .276), (.236, .284), (.239, .335), (.234, .346), (.222, .349), (.213, .343), (.207, .318)]
    turned(s, lines if level == 0 else lines[::3] + lines[-1:], (0, 0, 0), CLAY, n)
    turned(s, [(.208, .318), (.14, .326), (.06, .33), (.001, .332)], (0, 0, 0), SOIL, n)
    return s


def bucket(level):
    """Zinc, with two hoops and an ear on each side."""
    s, n = Shape(), pick(level, 20, 10, 6)
    lines = [(.095, 0), (.1, .003), (.108, .07), (.112, .074), (.112, .082), (.109, .086), (.124, .24), (.128, .244), (.128, .252), (.125, .256), (.135, .34), (.14, .345), (.14, .352), (.134, .352), (.13, .33)]
    turned(s, lines if level == 0 else [lines[0], lines[6], lines[11], lines[12], lines[14]], (0, 0, 0), ZINC, n)
    turned(s, [(.131, .325), (.001, .325)], (0, 0, 0), SOIL, n)
    if level < 2:
        for side in (-1, 1):
            tube(s, [(side * .138, .335, -.03), (side * .152, .318, -.024), (side * .157, .3, 0), (side * .152, .318, .024), (side * .138, .335, .03)], .0035, WIRE, 5, False)
    return s


def leaf(s, foot, way, up, long, wide, kind, fold=.25, bend=.25, parts=2):
    """A leaf from its foot along `way`, folded along its rib and bent down at its tip."""
    def cross(a, b):
        return (a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0])

    def unit(a):
        r = math.sqrt(sum(k * k for k in a)) or 1
        return tuple(k / r for k in a)
    way = unit(way)
    side = unit(cross(way, up))
    up = cross(side, way)

    def at(u, v):
        half = wide * .5 * v
        lift = fold * abs(half) - bend * long * u * u
        return tuple(foot[k] + way[k] * long * u + side[k] * half + up[k] * lift for k in range(3))
    if parts == 1:
        s.face([at(0, 0), at(.45, 1), at(1, 0), at(.45, -1)], kind)
        return
    a, m, t = at(0, 0), at(.5, 0), at(1, 0)
    for v in (-1, 1):
        p, q = at(.28, .9 * v), at(.66, .82 * v)
        s.face([a, m, q, p] if v < 0 else [a, p, q, m], kind)
        s.face([m, t, q] if v < 0 else [m, q, t], kind)


def bush(level, count, middle, radius, size, kinds, squash=1., inner=.55, seed=0):
    """A clipped shrub: leaves over a ball, each its own way, and darker ones inside it."""
    s = Shape()
    x0, y0, z0 = middle
    n, m = pick(level, 10, 8, 6), pick(level, 6, 5, 3)
    core = radius * (.86 if level < 2 else .97)
    rings = [[(x0 + core * math.sin(math.pi * j / m) * math.cos(TURN * i / n), y0 + core * squash * math.cos(math.pi * j / m), z0 + core * math.sin(math.pi * j / m) * math.sin(TURN * i / n)) for i in range(n)] for j in range(m + 1)]
    skin(s, rings, 'leaf-deep' if level < 2 else kinds[0])
    for i in range(int(count * pick(level, 1, .3, .08))):
        v = 1 - 2 * (i + .5) / (count * pick(level, 1, .3, .08))
        a, h = i * 2.39996 + seed, math.sqrt(1 - v * v)
        out = (h * math.cos(a), v, h * math.sin(a))
        r = radius * (inner + (1 - inner) * math.sqrt(dice(i + seed)) + .1 * dice(i + 71))
        r = max(r, radius * .84)
        lie = (dice(i + 13) - .5, dice(i + 29) - .35, dice(i + 47) - .5)
        way = tuple(o * .75 + q * 1.5 for o, q in zip(out, lie))
        big = size * (.75 + .5 * dice(i + 5)) * pick(level, 1, 1.7, 3)
        leaf(s, (x0 + out[0] * r, y0 + out[1] * r * squash, z0 + out[2] * r), way, out, big, big * .56, kinds[int(dice(i + 91) * len(kinds))], parts=2 if level == 0 else 1)
    return s


def box_(level):
    """Box, clipped round, on a short stem."""
    s = bush(level, 1150, (0, .575, 0), .225, .03, (LEAF, LEAF, PALE), .96)
    tube(s, [(0, .32, 0), (.006, .4, .004)], .014, STEM, pick(level, 7, 5, 3), False)
    return s


def geranium(level):
    """Round leaves on long stalks with a dark ring in each, and above them heads of many small flowers with five petals."""
    s = Shape()
    many = pick(level, 74, 32, 12)
    for i in range(many):
        a, r = i * 2.39996, .25 * math.sqrt((i + .5) / many)
        y = .55 - 1.7 * r * r + .06 * (dice(i) - .5)
        size = .046 * (.75 + .6 * dice(i + 3)) * pick(level, 1, 1.4, 2.2)
        c, q = math.cos(a), math.sin(a)
        n, tip = pick(level, 11, 6, 5), .5 + 2 * r
        middle = (r * c, y - size * .2, r * q)
        kind = (LEAF, PALE, LEAF, LEAF)[i % 4]

        def ring(far):
            out = []
            for k in range(n):
                b = TURN * k / n + a
                e = size * far * (1 - .3 * max(0, math.cos(b - a - math.pi)) ** 9 + .06 * (k % 2) * (far == 1))
                u, w = e * math.cos(b), e * math.sin(b)
                out.append((middle[0] + u, mix(middle[1], y - (u * c + w * q) * tip * .6 + .007 * math.sin(b * 4 + i), far), middle[2] + w))
            return out
        edge, inner = ring(1), ring(.62)
        for k in range(n):
            j = (k + 1) % n
            if level:
                s.face([middle, edge[j], edge[k]], kind)
                continue
            s.face([middle, inner[j], inner[k]], 'leaf-deep' if i % 3 else kind)
            s.face([inner[k], inner[j], edge[j], edge[k]], kind)
        if level == 0 and i % 3 == 0:
            tube(s, [(r * c * .3, .33, r * q * .3), (r * c * .8, y - .09, r * q * .8), middle], .0028, PALE, 3, False)
    for i in range(10):
        a, r = i * 2.39996 + 1, .05 + .19 * math.sqrt(i / 10)
        x, y, z = r * math.cos(a), .645 - 1.6 * r * r + .07 * dice(i + 40), r * math.sin(a)
        big = .75 + .5 * dice(i + 77)
        if level < 2:
            tube(s, [(x * .4, .4, z * .4), (x * .9, y - .1, z * .9), (x, y, z)], .003, PALE, 3, False)
        heads = pick(level, 24, 11, 5)
        for k in range(heads):
            v = 1 - 1.15 * (k + .5) / heads
            b, h = k * 2.39996 + i, math.sqrt(max(0, 1 - v * v))
            # Each flower looks its own way, and no two stand equally far out.
            out = (h * math.cos(b) + .5 * (dice(i * 40 + k) - .5), v + .35 * (dice(i * 40 + k + 9) - .3), h * math.sin(b) + .5 * (dice(i * 40 + k + 5) - .5))
            far = .042 * big * (.8 + .4 * dice(k * 7 + i))
            blossom(s, (x + h * math.cos(b) * far, y + v * far * .5, z + h * math.sin(b) * far), out, pick(level, .0155, .025, .042), i * 31 + k, level)
        # Between them it is dark red and not empty.
        if level == 0:
            ball(s, (x, y - .004, z), .036 * big, 'petal-deep', 1, i, squash=.42, whole=True)
    return s


def blossom(s, at, way, wide, seed, level):
    """Five petals round an eye, a little cupped."""
    r = math.sqrt(sum(w * w for w in way))
    way = [w / r for w in way]
    side = (way[2], 0, -way[0]) if abs(way[1]) < .95 else (1, 0, 0)
    r = math.sqrt(sum(w * w for w in side))
    side = [w / r for w in side]
    up = (way[1] * side[2] - way[2] * side[1], way[2] * side[0] - way[0] * side[2], way[0] * side[1] - way[1] * side[0])
    n, turn = pick(level, 5, 3, 1), dice(seed) * TURN

    def p(g, far, lift):
        return tuple(at[m] + wide * (far * (side[m] * math.cos(g + turn) + up[m] * math.sin(g + turn)) + lift * way[m]) for m in range(3))
    kind = ('petal', 'petal', 'petal-deep')[seed % 3]
    if n < 5:
        for k in range(2 if level == 1 else 1):
            s.face([p(TURN * (j + .5 * k) / 4, 1, .15 * (j % 2)) for j in range(4)], kind)
        return
    for k in range(n):
        g = TURN * k / n
        s.face([p(g, .12, 0), p(g - .5, .85, .28), p(g, 1.05, .2), p(g + .5, .85, .28)], kind)


def grass(level):
    """A tuft of long leaves that hang over."""
    s = Shape()
    many = pick(level, 190, 80, 26)
    for i in range(many):
        a, far = i * 2.39996, dice(i + 31)
        out, high, wide = .1 + .27 * far, .52 * (1 - .4 * far) * (.75 + .5 * dice(i + 7)), .0042 * (.8 + .6 * dice(i + 3)) * pick(level, 1, 1.7, 3.4)
        c, q, root = math.cos(a), math.sin(a), .015 + .07 * dice(i + 17)
        line, n = [], pick(level, 5, 3, 2)
        for j in range(n + 1):
            v = j / n
            line.append((root + (out - root) * v ** 1.5, .325 + high * (1.75 * v - .95 * v * v * (.75 + .5 * far)), wide * (1 - v ** 3 * .94)))
        kind = (LEAF, PALE, PALE, 'straw')[int(dice(i + 55) * 4)]
        for (r, y, w), (r2, y2, w2) in zip(line, line[1:]):
            s.face([(c * r - q * -w, y, q * r + c * -w), (c * r2 - q * -w2, y2, q * r2 + c * -w2), (c * r2 - q * w2, y2, q * r2 + c * w2), (c * r - q * w, y, q * r + c * w)], kind)
    return s


def winter(level):
    """Heather, twigs of spruce and some of birch, for the months when nothing else stands outside."""
    s = Shape()
    many = pick(level, 30, 14, 7)
    for i in range(many):
        a, far = i * 2.39996, dice(i + 3)
        c, q, long = math.cos(a), math.sin(a), .24 + .1 * dice(i)
        foot, tip = (.04 * c, .335, .04 * q), ((.1 + .19 * far) * c, .36 + long * (1 - .62 * far), (.1 + .19 * far) * q)
        tube(s, [foot, tip], .0035, STEM, 3, False)
        for k in range(pick(level, 34, 10, 4)):
            v, b = .15 + .85 * k / pick(level, 34, 10, 4), k * 2.39996
            p = tuple(mix(foot[m], tip[m], v) for m in range(3))
            size = pick(level, .03, .055, .1) * (1.1 - .5 * v)
            leaf(s, p, (math.cos(b) + c * .8, .5, math.sin(b) + q * .8), (0, 1, 0), size, size * .3 * pick(level, 1, 1.6, 2.4), 'needle', parts=1)
    for i in range(pick(level, 11, 7, 4)):
        a = i * 2.39996 + 2
        c, q, far = math.cos(a), math.sin(a), .05 + .1 * dice(i + 60)
        tube(s, [(.02 * c, .33, .02 * q), (far * .6 * c + .01, .62, far * .6 * q), (far * c, .82 + .16 * dice(i + 8), far * q)], (.004, .003, .0012), 'birch', pick(level, 5, 3, 3), False)
    many = pick(level, 210, 80, 26)
    for i in range(many):
        # A cushion of upright spikes: green at the foot, small bells above.
        a, r = i * 2.39996, .195 * math.sqrt((i + .5) / many)
        c, q, high = math.cos(a), math.sin(a), .13 + .07 * dice(i + 20) - .9 * r * r
        w, b, out = pick(level, .0045, .008, .016), a * 3, 1 + .9 * r / .195 * .4
        for c, q in ((math.cos(b), math.sin(b)), (-math.sin(b), math.cos(b)))[:2 if level == 0 else 1]:
            x, z = r * math.cos(a), r * math.sin(a)
            steps = ((0, .5, 0), (.4, 1, .1), (.8, .8, .5), (1, .1, 1))
            for (v, g, o), (v1, g1, o1) in zip(steps, steps[1:]):
                p, k, p1, k1 = 1 + (out - 1) * o, g * w, 1 + (out - 1) * o1, g1 * w
                kind = 'needle' if v == 0 else ('heather', 'heather-pale', 'heather')[i % 3]
                s.face([(x * p - c * k, .33 + v * high, z * p - q * k), (x * p + c * k, .33 + v * high, z * p + q * k), (x * p1 + c * k1, .33 + v1 * high, z * p1 + q * k1), (x * p1 - c * k1, .33 + v1 * high, z * p1 - q * k1)], kind)
    return s


# Flowers in a bucket.

def bunch(level, head, many, high, spread, blade=(.2, .022)):
    s = Shape()
    count = max(5, int(many * pick(level, 1, .75, .5)))
    for i in range(count):
        a, r = i * 2.39996, spread * math.sqrt((i + .5) / count)
        c, q = math.cos(a), math.sin(a)
        y = high - .8 * r * r / spread * .5 + .05 * (dice(i) - .5)
        x, z = r * c, r * q
        if level < 2:
            tube(s, [(x * .35, .3, z * .35), (x * .75, mix(.3, y, .55), z * .75), (x, y, z)], .0032, PALE, 4 if level == 0 else 3, False)
        for k in range(pick(level, 2, 1, 1)):
            b = a + 1.6 * (k + .3) + dice(i + 11)
            leaf(s, (x * .55, mix(.3, y, .25 + .2 * k), z * .55), (math.cos(b) * .5 + c * .3, 1, math.sin(b) * .5 + q * .3), (math.cos(b), .2, math.sin(b)), blade[0] * (.8 + .4 * dice(i + 9)), blade[1] * pick(level, 1, 1.6, 2.6), (LEAF, PALE)[i % 2], bend=.3, parts=2 if level == 0 else 1)
        head(s, (x, y, z), (c * r / spread * .5, 1, q * r / spread * .5), level, i)
    return s


def tulip(s, at, way, level, i):
    """Six petals that lean on each other."""
    n, m = pick(level, 9, 6, 4), pick(level, 5, 3, 2)
    rows = []
    for j in range(m + 1):
        v = j / m
        r = .021 * math.sin(math.pi * (.14 + .66 * v)) * (1.05 - .2 * v)
        rows.append([(at[0] + way[0] * .055 * v + r * math.cos(TURN * k / n) * (1 + .12 * (k % 3 == 0) * v), at[1] + .055 * v + .007 * (k % 3 == 0) * (v == 1), at[2] + way[2] * .055 * v + r * math.sin(TURN * k / n) * (1 + .12 * (k % 3 == 0) * v)) for k in range(n)])
    skin(s, rows, ('bloom', 'bloom', 'bloom-deep')[i % 3])


def rose(s, at, way, level, i):
    """Petals in rings, each one cupped and rolled back at its lip, tight in the middle."""
    if level == 2:
        ball(s, at, .03, 'bloom', 2, i, squash=.8)
        return
    size, loose = .85 + .35 * dice(i + 3), .7 + .5 * dice(i + 19)
    rings = ((5, .034, -.004, 1.), (4, .025, .004, .62), (3, .015, .009, .3), (2, .007, .011, .1))
    for ring, (n, r, y, open_) in enumerate(rings[:pick(level, 3, 2)]):
        open_ *= loose
        for k in range(n):
            b, w = TURN * (k + ring * .4) / n + i, TURN / n * .66
            rows = []
            for v, far, high in ((0, .25, -.012), (.55, .8 + .1 * open_, .012), (1, .75 + .45 * open_, .026 - .012 * open_))[::pick(level, 1, 2)]:
                row = []
                for t in (-1, 0, 1):
                    g = b + w * t * (.5 + .5 * v)
                    row.append((at[0] + size * r * far * math.cos(g), at[1] + size * (y + high - .004 * t * t * v), at[2] + size * r * far * math.sin(g)))
                rows.append(row)
            for m, (a, c) in enumerate(zip(rows, rows[1:])):
                for t in (0, 1):
                    s.face([a[t], c[t], c[t + 1], a[t + 1]], ('bloom', 'bloom', 'bloom-deep', 'bloom-deep')[ring] if m or level else 'bloom-deep')
    for k in range(4 if level == 0 else 0):
        b = TURN * k / 4 + i
        leaf(s, (at[0], at[1] - .012, at[2]), (math.cos(b), -.3, math.sin(b)), (0, 1, 0), .028, .009, LEAF, parts=1)


def daisy(s, at, way, level, i):
    n = pick(level, 12, 7, 4)
    for k in range(n):
        b = TURN * k / n + i
        leaf(s, (at[0] + .009 * math.cos(b), at[1], at[2] + .009 * math.sin(b)), (math.cos(b), .12 - way[0] * math.cos(b) - way[2] * math.sin(b), math.sin(b)), (0, 1, 0), .034 * (.85 + .3 * dice(i + 50)), .0125 * 13 / n, ('bloom', 'bloom', 'bloom-deep')[i % 3], bend=.12, parts=1)
    ball(s, (at[0], at[1] + .002, at[2]), .0115, 'pollen', min(2, level + 1), i, squash=.5, whole=False)


def tulips(level):
    return bunch(level, tulip, 34, .6, .19)


def roses(level):
    return bunch(level, rose, 30, .64, .19, (.07, .034))


def daisies(level):
    return bunch(level, daisy, 38, .58, .21, (.09, .02))


# In front of a café.

def chair(level):
    """A folding chair of flat steel with slats that are bent to sit on: 42 wide, 45 deep, 82 high, and the seat at 45. It looks along -X."""
    s, fine = Shape(), level == 0
    n = pick(level, 7, 4, 3)

    def bar(points, wide=.016, thick=.0055, kind=PAINT):
        """A flat bar with its broad side along X."""
        if level == 2:
            tube(s, points, .007, kind, 3, False)
            return
        rows = []
        for i, p in enumerate(points):
            a, b = points[max(0, i - 1)], points[min(len(points) - 1, i + 1)]
            dx, dy = b[0] - a[0], b[1] - a[1]
            r = math.hypot(dx, dy) or 1
            u, v = -dy / r * wide / 2, dx / r * wide / 2
            rows.append([(p[0] - u, p[1] - v, p[2] - thick / 2), (p[0] + u, p[1] + v, p[2] - thick / 2), (p[0] + u, p[1] + v, p[2] + thick / 2), (p[0] - u, p[1] - v, p[2] + thick / 2)])
        skin(s, rows, kind)
    for z in (-.19, .19):
        # The long leg runs from the front foot to the top of the back, and the short one crosses it.
        side = math.copysign(1, z)
        bar([(-.2, .0, z), (-.06, .31, z), (.075, .56, z), (.135, .7, z), (.158, .8, z), (.16, .82, z)])
        bar([(.21, .0, z - side * .012), (.05, .27, z - side * .012), (-.165, .435, z - side * .012), (-.2, .447, z - side * .012)])
        bar([(-.205, .449, z - side * .022), (.0, .443, z - side * .022), (.055, .455, z - side * .022), (.1, .5, z - side * .022)][:3])
        if fine:
            for x, y in ((-.028, .335), (.035, .452)):
                tube(s, [(x, y, z - side * .03), (x, y, z + side * .008)], .0055, WIRE, 6)
        if level < 2:
            for x in (-.2, .21):
                box(s, (x - .012, 0, z - .008), (x + .012, .012, z + .008), RUBBER, 0, back=True)
    for x, y in ((-.13, .155), (.13, .145)):
        tube(s, [(x, y, -.19), (x, y, .19)], .0055, PAINT, pick(level, 7, 5, 3), False)

    def slat(line, half):
        """Bent across its length, so that it gives a little. `line` has the two long edges as (x, y)."""
        rows = []
        for i in range(n + 1):
            t = 2 * i / n - 1
            sag = -.008 * (1 - t * t)
            (a, b), (c, d) = line
            thick = .0022
            if abs(c - a) > abs(d - b):
                rows.append([(a, b + sag, t * half), (c, d + sag, t * half), (c, d + sag - thick, t * half), (a, b + sag - thick, t * half)])
            else:
                rows.append([(a + sag * -2.4, b, t * half), (c + sag * -2.4, d, t * half), (c + sag * -2.4 + thick, d, t * half), (a + sag * -2.4 + thick, b, t * half)])
        skin(s, rows, PAINT)
        for end in (0, -1):
            s.face(rows[end] if end else rows[end][::-1], PAINT)
    for k in range(7):
        x = -.2 + k * .038
        slat(((x, .459 - .004 * math.sin(k)), (x + .03, .459 - .004 * math.sin(k))), .205)
    for y in (.665, .745):
        slat(((.118 + (y - .665) * .36, y), (.13 + (y - .665) * .36, y + .055)), .195)
    return s


def table(level):
    """A round top of pressed steel, 60 across, on a pillar with three feet."""
    s, n = Shape(), pick(level, 36, 20, 10)
    turned(s, [(.27, .7), (.296, .702), (.301, .708), (.301, .724), (.297, .73), (.288, .731), (.282, .7285), (.001, .7285)], (0, 0, 0), PAINT, n)
    turned(s, [(.001, .7), (.27, .7)], (0, 0, 0), PAINT, n)
    turned(s, [(.03, .2), (.024, .22), (.0185, .26), (.0185, .66), (.03, .68), (.06, .7)], (0, 0, 0), PAINT, pick(level, 14, 8, 5))
    for k in range(3):
        c, q = math.cos(TURN * k / 3 + .5), math.sin(TURN * k / 3 + .5)
        m = pick(level, 8, 4, 2)
        tube(s, [((.015 + .235 * v) * c, .235 - .22 * v ** 1.7 + .03 * math.sin(math.pi * v), (.015 + .235 * v) * q) for v in (j / m for j in range(m + 1))], [.013 - .004 * j / m for j in range(m + 1)], PAINT, pick(level, 8, 5, 3))
    return s


def board(level):
    """An A of planed wood with a slate in each side. The game writes the menu on it. One reads it walking along the wall, so it looks along X."""
    s = Shape()
    bevel = .003 if level == 0 else 0

    def lean(side):
        # From its own plane, with X along the board and Z out of it, to where it stands.
        c, q = 1 / math.hypot(1, .225), .225 / math.hypot(1, .225)
        return lambda x, y, z: (side * (.262 - q * y + c * z), c * y + q * z, -side * x)
    for side in (-1, 1):
        one = Shape()
        for x in (-1, 1):
            box(one, (x * .275 - .02, -.1, -.016), (x * .275 + .02, 1.06, .016), 'frame', bevel, back=True)
        for y0, y1 in ((.17, .215), (1.0, 1.045)):
            box(one, (-.255, y0, -.013), (.255, y1, .013), 'frame', bevel, back=True)
        box(one, (-.256, .214, -.008), (.256, 1.001, .004), 'slate', 0, back=True)
        s.join(one.map(lean(side)))
    if level < 2:
        # Two hinges at the top, and a chain that keeps the sides from sliding apart.
        for x in (-.18, .18):
            tube(s, [(-.03, 1.035, x), (.03, 1.035, x)], .011, WIRE, 6)
        for x in (-.262, .262):
            tube(s, [(-.19, .3, x), (-.09, .272, x), (0, .262, x), (.09, .272, x), (.19, .3, x)], .0035, WIRE, 4, False)
    return s


def lantern(level):
    """A candle in a small lantern of black iron, for dark afternoons."""
    s = Shape()
    w, h = .062, .2
    box(s, (-.07, 0, -.07), (.07, .014, .07), 'iron', .002 if level == 0 else 0, back=True)
    for x in (-w, w):
        for z in (-w, w):
            box(s, (x - .005, .014, z - .005), (x + .005, h, z + .005), 'iron', 0, back=True)
    # A roof with four slopes, open at its tip.
    for a, b in (((-1, 1), (1, 1)), ((1, 1), (1, -1)), ((1, -1), (-1, -1)), ((-1, -1), (-1, 1))):
        s.face([(a[0] * .076, h, a[1] * .076), (b[0] * .076, h, b[1] * .076), (b[0] * .022, h + .055, b[1] * .022), (a[0] * .022, h + .055, a[1] * .022)], 'iron')
        s.face([(b[0] * .076, h, b[1] * .076), (a[0] * .076, h, a[1] * .076), (a[0] * .022, h + .05, a[1] * .022), (b[0] * .022, h + .05, b[1] * .022)], 'iron')
    n = pick(level, 14, 8, 5)
    turned(s, [(.027, .014), (.027, .095), (.022, .098), (.001, .092)], (0, 0, 0), 'wax', n)
    turned(s, [(.001, .094), (.006, .104), (.0065, .112), (.003, .126), (.0005, .138)], (0, 0, 0), 'flame', pick(level, 8, 5, 4))
    if level < 2:
        tube(s, [(-.03, h + .045, 0)] + [(-.034 * math.cos(math.pi * k / 6), h + .05 + .06 * math.sin(math.pi * k / 6), 0) for k in range(7)], .0025, 'iron', 4, False)
    return s


def cup(level):
    """Coffee on its saucer, a spoon, and a card with the menu in a block of wood."""
    s, n = Shape(), pick(level, 18, 10, 6)
    x, z = .13, .1
    turned(s, [(.03, 0), (.045, .004), (.072, .011), (.073, .013), (.045, .008), (.001, .006)], (x, .73, z), CHINA, n)
    turned(s, [(.02, .007), (.024, .01), (.037, .03), (.041, .058), (.0395, .0595), (.038, .057), (.036, .05)], (x, .73, z), CHINA, n)
    turned(s, [(.0365, .05), (.001, .05)], (x, .73, z), COFFEE, n)
    if level < 2:
        tube(s, [(x + .036, .78, z), (x + .056, .777, z), (x + .057, .757, z), (x + .032, .75, z)], .0035, CHINA, 5, False)
        tube(s, [(x - .03, .743, z + .046), (x + .03, .741, z + .052)], .0022, WIRE, 4)
    box(s, (-.16, .73, -.125), (-.05, .745, -.095), OAK, .001, back=True)
    one = Shape()
    box(one, (-.05, 0, -.0006), (.05, .15, .0006), 'paper', 0, back=True)
    s.join(one.map(lambda a, b, c: (-.105 + a, .742 + b * .97, -.11 + c - b * .2)))
    return s


def solid(shape):
    """A mesh for each material. Faces share the points where they meet, so that round things look round."""
    import kit
    own = {}
    for face, kind in zip(shape.faces, shape.kinds):
        at, points, faces = own.setdefault(kind, ({}, [], []))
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
    return [kit.mesh(points, faces, kind) for kind, (_, points, faces) in sorted(own.items())]


def shapes(levels=3):
    parts = {}
    for name in ('shirt', 'tee', 'knit', 'coat', 'dress', 'trousers', 'hanger', 'rail', 'card', 'crate', 'apples', 'oranges', 'tomatoes', 'lemons',
                 'pot', 'bucket', 'box', 'geranium', 'grass', 'winter', 'tulips', 'roses', 'daisies', 'chair', 'table', 'cup', 'board', 'lantern'):
        make = globals()[{'box': 'box_'}.get(name, name)]
        parts[name] = [solid(make(level)) for level in range(levels)]
    return parts
