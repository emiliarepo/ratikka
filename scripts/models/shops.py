"""Shop fronts and what stands in their windows, from own measures. A bay is 2.4 m wide and stands between piers of the wall.

The middle of a bay, the pavement and the face of the wall are at 0. X runs along the wall and Z out of it. The glass lies
9 cm deep. Behind it is a stage for the goods, and behind that the game paints the rest of the shop."""
import math

import numpy as np

import insides
from doors import FIELD, leaf, plate, pull, turned_out
from fittings import bar
from shape import AMBER, BOARDS, BRASS, BULB, CANVAS, CLOTH, CREAM, DOOR, FRAME, GOODS, GRANITE, INK, INNER, IRON, LEAF, LINEN, METAL, OAK, OUTER, POT, RED, ROSE, SKY, STONE, TEAL, TILES, TURN, WHITE, WOOD, Shape, box, put, rect, run, tube, turned
from windows import section, smooth

WIDE, HIGH, DEEP = 2.4, 2.72, .95
GLASS = -.09
IN = -.126
REACH = .25

LOOKS = {
    'timber': dict(parts=['bay-timber', 'stage-timber', 'fascia', 'awning', 'bust', 'spot'], eye=(-1.6, 1.5, 3.4), aim=(0, 1.5, 0), fov=52),
    'entry': dict(parts=['entry-timber', 'lobby'], eye=(-1.2, 1.5, 2.6), aim=(0, 1.3, 0), fov=52),
    'grille': dict(parts=['bay-metal', 'grille'], eye=(-1.6, 1.5, 3.0), aim=(0, 1.2, 0), fov=52),
    **{name: dict(colours=insides.TINTS, parts=[name], eye=(-1.2, 1.5, 2.2), aim=(0, .7, -.4), fov=46) for name in ('dinner', 'ledge', 'crates', 'baskets', 'waiting', 'care', 'bistro')},
    'tag': dict(colours=insides.TINTS, parts=['tag'], eye=(-.2, -.6, .8), aim=(0, -.85, -.27), fov=40),
    'metal': dict(parts=['bay-metal', 'stage-metal', 'books'], eye=(-1.6, 1.5, 3.0), aim=(0, 1.2, 0), fov=52),
    **insides.LOOKS,
}
#: Height of the sill, by the kind of front.
SILL = {'timber': .47, 'metal': .3}
#: A front of steel whose glass goes down to the floor, where people sit or stand behind it.
LOW = .1


def frame(s, x0, y0, x1, y1, kind, fine, slim=False):
    """The posts and the head round a bay, from the pier to the glass."""
    if slim:
        line = [(0, -.13), (0, .012), (-.003, .015), (-.042, .015), (-.045, .012), (-.045, GLASS + .02), (-.057, GLASS + .02), (-.057, GLASS)]
    else:
        line = [(0, -.13), (0, .022), (-.006, .03), (-.034, .03), (-.04, .024), (-.044, .016), (-.05, .013), (-.06, .013), (-.067, .02), (-.074, .02), (-.08, .012), (-.084, -.004),
                (-.084, GLASS + .02), (-.096, GLASS + .012), (-.096, GLASS)]
    run(s, [(x1, y0), (x1, y1), (x0, y1), (x0, y0)], line if fine else line[:2] + line[4:5] + line[-3:], kind, closed=False, ends=False)
    return -line[-1][0]


def glass(s, x0, y0, x1, y1):
    s.face([(x0, y0, GLASS), (x1, y0, GLASS), (x1, y1, GLASS), (x0, y1, GLASS)], OUTER)


def rail(s, x0, x1, y, tall, kind, fine, out=.012):
    """A bar across the bay."""
    h = tall / 2
    line = [(-h, GLASS), (-h + .008, GLASS + .012), (-h + .012, out - .012), (-h + .02, out), (h - .02, out), (h - .012, out - .012), (h - .008, GLASS + .012), (h, GLASS)]
    if not fine:
        line = [line[0], line[3], line[4], line[-1]]
    for (a, za), (b, zb) in zip(line, line[1:]):
        s.face([(x0, y + a, za), (x1, y + a, za), (x1, y + b, zb), (x0, y + b, zb)], kind)


def foot(s, x0, x1, tall, fine):
    """The block of granite at the bottom, which takes the splashes and the kicks."""
    box(s, (x0, -.35, -.05), (x1, tall, .05), STONE, .008 if fine else 0)


def sill(s, x0, x1, y, kind, fine):
    line = [(.0, y - .05), (.05, y - .048), (.056, y - .04), (.078, y - .034), (.082, y - .026), (.08, y - .012), (.07, y - .006), (GLASS, y + .012)]
    rows = line if fine else [line[0], line[3], line[5], line[7]]
    for (za, a), (zb, b) in zip(rows, rows[1:]):
        s.face([(x0, a, za), (x1, a, za), (x1, b, zb), (x0, b, zb)], kind)


def bay(kind, detail=2, wide=WIDE, high=HIGH):
    s, w, fine, y = Shape(), wide / 2, detail > 1, SILL.get(kind, LOW)
    if kind != 'timber':
        e = frame(s, -w, y, w, high, FRAME, fine, True)
        foot(s, -w, w, y - .045, fine)
        sill(s, -w, w, y, FRAME, fine)
        glass(s, -w + e, y, w - e, high - e)
        return s
    e = frame(s, -w, .1, w, high, WOOD, fine)
    foot(s, -w, w, .12, fine)
    # A panelled board under the glass.
    a, b, c, d = -w + .07, .12, w - .07, y - .05
    run(s, rect(a, b, c, d), [(0, .012), (-.05, .012)] + [(p - .05, .012 + q) for p, q in (FIELD if fine else FIELD[::4])], WOOD)
    f = -FIELD[-1][0] + .05 if fine else .05 - FIELD[::4][-1][0]
    s.face([(a + f, b + f, .011), (c - f, b + f, .011), (c - f, d - f, .011), (a + f, d - f, .011)], WOOD)
    sill(s, -w, w, y, WOOD, fine)
    glass(s, -w + e, y, w - e, high - e)
    # Small panes above the transom.
    top = 2.14
    rail(s, -w + e, w - e, top, .07, WOOD, fine)
    n = 6
    for k in range(1, n):
        x = -w + e + (2 * w - 2 * e) * k / n
        section(s, [(x, top + .03), (x, high - e)], .013, GLASS, GLASS + .035, WOOD, detail)
    return s


def entry(kind, detail=2, wide=1.15, high=HIGH):
    """A glazed door with its frame, a pane above it and a worn step."""
    s, w, fine = Shape(), wide / 2, detail > 1
    metal = kind == 'metal'
    paint = FRAME if metal else WOOD
    e = frame(s, -w, 0, w, high, paint, fine, metal)
    top = 2.16
    rail(s, -w + e, w - e, top + .035, .07, paint, fine)
    glass(s, -w + e, top + .06, w - e, high - e)
    rows = [(1, (1, 1))] if metal else [(.24, 'panel'), (.76, (1, 1))]
    leaf(s, -w + e + .003, .012, w - e - .003, top, GLASS + .045, rows, .06 if metal else .1, paint, detail)
    box(s, (-w, -.35, -.2), (w, .008, .09), STONE, .012 if fine else 0)
    z = GLASS + .045
    if not fine:
        return s
    x = w - e - .055
    pull(s, x, .8 if metal else .95, 1.6 if metal else 1.38, z, METAL if metal else BRASS, .013)
    plate(s, -w + e + .03, .03, w - e - .03, .03 + (.1 if metal else .16), z, METAL if metal else BRASS)
    turned_out(s, x, .62 if metal else .86, z, [(.018, 0), (.017, .006), (.006, .008)], METAL if metal else BRASS)
    # The closer over the door, and its arm.
    box(s, (-w + e + .08, top - .085, z), (-w + e + .33, top - .03, z + .045), METAL, .004)
    bar(s, [(-w + e + .3, top - .025, z + .03), (-w + e + .52, top + .015, z + .02)], .014, METAL)
    # A letter box. The opening hours hang beside the door.
    if not metal:
        plate(s, -.14, .36, .14, .43, z + .001, BRASS, .006)
    return s


def stage(kind, detail=2, wide=WIDE, high=HIGH):
    """Floor and ceiling behind the glass, and what closes the ends of the floor towards a door."""
    s, w, y = Shape(), wide / 2, SILL[kind] - .012
    a, b = GLASS - .005, -DEEP
    # From IN on a part counts as indoors, so no snow lies there. The strip at the glass is a face of its own.
    for near, far in ((a, IN), (IN, b)):
        s.face([(-w, y, near), (w, y, near), (w, y, far), (-w, y, far)], OAK if kind == 'timber' else WHITE)
    s.face([(-w, y, b + .012), (w, y, b + .012), (w, y + .075, b + .012), (-w, y + .075, b + .012)], OAK if kind == 'timber' else WHITE)
    s.face([(-w, high, b), (w, high, b), (w, high, a), (-w, high, a)], LINEN)
    for side in (-1, 1):
        ring = [(side * w, .01, a), (side * w, .01, b), (side * w, y, b), (side * w, y, a)]
        s.face(ring[::-1] if side < 0 else ring, OAK if kind == 'timber' else WHITE)
    # The track of the spotlights.
    box_down(s, (-w, high - .035, -.34), (w, high, -.3), INK)
    return s


def ground(floor, wide=WIDE, high=HIGH):
    """The floor of the shop itself as far as the glass, with the ceiling over it. It lies a finger above the pavement."""
    s, w = Shape(), wide / 2
    a, b = GLASS - .005, -DEEP
    levels = [a, IN, *(IN + (b - IN) * i / 4 for i in range(1, 5))]
    for near, far in zip(levels, levels[1:]):
        s.face([(-w, .008, near), (w, .008, near), (w, .008, far), (-w, .008, far)], floor)
    s.face([(-w, high, b), (w, high, b), (w, high, a), (-w, high, a)], LINEN)
    box_down(s, (-w, high - .035, -.34), (w, high, -.3), INK)
    return s


def grille(detail=2, wide=WIDE, high=HIGH):
    """The box and the rails of a rolling grille behind the glass. The game draws the lattice on the inner sheet, once the shop has shut."""
    s, w, z = Shape(), wide / 2, -.17
    box_down(s, (-w, high - .19, z - .1), (w, high - .001, z + .03), INK)
    for x in (-w + .02, w - .05):
        box(s, (x, .05, z - .015), (x + .03, high - .19, z + .015), INK, 0)
    s.face([(-w, .05, z), (w, .05, z), (w, high - .19, z), (-w, high - .19, z)], INNER)
    return s


def side(kind, high=HIGH):
    """The wall at the end of a shop, in the light of its spots: plaster over a panel. Both its faces show."""
    s, a, b = Shape(), GLASS - .005, -DEEP
    levels = [.01, .5, 1, 1.4, 1.8, 2.1, 2.35, 2.55, high]
    depths = [a, *(IN + (b - IN) * i / 5 for i in range(6))]
    for low, top in zip(levels, levels[1:]):
        for near, far in zip(depths, depths[1:]):
            s.face([(0, low, near), (0, low, far), (0, top, far), (0, top, near)], LINEN if low > .4 else OAK if kind == 'timber' else WHITE)
    return s


def box_down(s, low, high, kind):
    (x0, y0, z0), (x1, y1, z1) = low, high
    s.face([(x0, y0, z0), (x1, y0, z0), (x1, y0, z1), (x0, y0, z1)], kind)
    s.face([(x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)], kind)
    s.face([(x1, y0, z0), (x0, y0, z0), (x0, y1, z0), (x1, y1, z0)], kind)


def lobby(wide=1.15, high=HIGH):
    """The floor behind a shop door, with a brush mat."""
    s, w = Shape(), wide / 2
    s.face([(-w, .006, GLASS), (w, .006, GLASS), (w, .006, -DEEP), (-w, .006, -DEEP)], TILES)
    # Coir in a rim of rubber.
    box(s, (-w + .1, .0, -.8), (w - .1, .016, -.17), INK, .004)
    s.face([(-w + .13, .0175, -.2), (w - .13, .0175, -.2), (w - .13, .0175, -.77), (-w + .13, .0175, -.77)], OAK)
    s.face([(-w, high, -DEEP), (w, high, -DEEP), (w, high, GLASS), (-w, high, GLASS)], LINEN)
    return s


def fascia(detail=2, wide=WIDE):
    """The board of the shop's name, under a small cornice."""
    s, w = Shape(), wide / 2
    line = [(.0, -.01), (.235, -.01), (.24, .0), (.24, .035), (.25, .04), (.262, .045), (.262, .05), (.257, .056), (.257, .535), (.262, .541), (.262, .555), (.25, .56), (.252, .575), (.275, .59), (.315, .615), (.335, .62), (.335, .645), (.325, .65), (0, .69)]
    rows = smooth(line, .003) if detail > 1 else [line[k] for k in (0, 1, 8, 12, 15, 16, 18)]
    for (za, a), (zb, b) in zip(rows, rows[1:]):
        s.face([(-w, a, za), (w, a, za), (w, b, zb), (-w, b, zb)], WOOD if b < .64 else METAL)
    for side in (-1, 1):
        ring = [(side * w, y, z) for z, y in rows]
        s.face(ring if side < 0 else ring[::-1], WOOD)
    return s


def lintel(detail=2, wide=WIDE):
    """A band of stone over the glass, which carries the name where there is no deep board. It covers what the wall has there."""
    s, w = Shape(), wide / 2
    line = [(0, 0), (.1, 0), (.1, .55), (.115, .56), (.115, .6), (.1, .61), (0, .62)]
    for (za, a), (zb, b) in zip(line, line[1:]):
        s.face([(-w, a, za), (w, a, za), (w, b, zb), (-w, b, zb)], GRANITE)
    for side in (-1, 1):
        ring = [(side * w, y, z) for z, y in line]
        s.face(ring if side < 0 else ring[::-1], GRANITE)
    return s


def slim(detail=2, wide=WIDE):
    """A narrow board under a strip of zinc."""
    s, w = Shape(), wide / 2
    line = [(0, .04), (.07, .04), (.078, .048), (.078, .37), (.07, .378), (.095, .38), (.095, .392), (0, .41)]
    for (za, a), (zb, b) in zip(line, line[1:]):
        s.face([(-w, a, za), (w, a, za), (w, b, zb), (-w, b, zb)], WOOD if b < .379 else METAL)
    for side in (-1, 1):
        ring = [(side * w, y, z) for z, y in line]
        s.face(ring if side < 0 else ring[::-1], WOOD)
    return s


def sheet(detail=2, wide=WIDE):
    """A flat sheet of enamel, held off the wall by a frame of steel."""
    s, w = Shape(), wide / 2
    box(s, (-w, .02, 0), (w, .56, .03), METAL, .004 if detail > 1 else 0)
    box(s, (-w + .03, .05, .03), (w - .03, .53, .042), DOOR, .004 if detail > 1 else 0)
    return s


def porch(detail=2, wide=1.15, high=HIGH):
    """The space before a door that is set back: a floor of tiles, panes to both sides and a lamp in the ceiling. It is 1 m deep and the game pulls it."""
    s, w = Shape(), wide / 2
    for k in range(4):
        a, b = -k / 4, -(k + 1) / 4
        s.face([(-w, .012, a), (w, .012, a), (w, .012, b), (-w, .012, b)], TILES)
    s.face([(-w, -.35, 0), (w, -.35, 0), (w, .012, 0), (-w, .012, 0)], STONE)
    s.face([(-w, high, -1), (w, high, -1), (w, high, 0), (-w, high, 0)], LINEN)
    s.face([(.06 * math.cos(TURN * k / 10), high - .004, -.5 + .1 * math.sin(TURN * k / 10)) for k in range(10)], BULB)
    for side in (-1, 1):
        x = side * (w - .02)
        def wall(y0, y1, z0, z1, kind, at=x):
            ring = [(at, y0, z0), (at, y0, z1), (at, y1, z1), (at, y1, z0)]
            s.face(ring if side < 0 else ring[::-1], kind)
        wall(.012, .42, 0, -1, FRAME)
        wall(high - .08, high, 0, -1, FRAME)
        wall(.42, high - .08, 0, -.06, FRAME)
        wall(.42, high - .08, -.94, -1, FRAME)
        wall(.42, high - .08, -.06, -.94, OUTER)
    return s


def swan(detail=2):
    """A lamp on a bent pipe, which lights the name of the shop."""
    s, n = Shape(), 12 if detail > 1 else 6
    way = [(0, 0, .02), (0, .1, .03), (0, .22, .1), (0, .28, .22), (0, .27, .36), (0, .2, .44)]
    tube(s, way, .009, BRASS, 7 if detail > 1 else 4)
    turned_out(s, 0, 0, 0, [(.035, 0), (.033, .01), (.012, .022)], BRASS, n)
    turned(s, [(.012, .06), (.03, .055), (.045, .03), (.1, -.03), (.104, -.04), (.096, -.04)], (0, .16, .46), WOOD, n)
    turned(s, [(.0, -.05), (.03, -.042), (.036, -.02), (.02, .01)], (0, .16, .46), BULB, n)
    return s


def awning(detail=2, wide=WIDE):
    """Canvas on two arms. It hangs a little between its ribs, and its edge has scallops."""
    s, w, fine = Shape(), wide / 2, detail > 1
    n, rows, out, drop = 11, 7 if fine else 2, 1.0, .42
    dip = lambda u: .02 * math.sin(math.pi * ((u * 3) % 1)) if fine else 0
    top = lambda x, t: (x, -t * drop - .05 * math.sin(math.pi * t) - dip((x + w) / wide) * math.sin(math.pi * t), .27 + out * t)
    per = 2 if fine else 1
    for k in range(n):
        kind = CANVAS if k % 2 == 0 else LINEN
        for j in range(per):
            x0, x1 = -w + wide * (k + j / per) / n, -w + wide * (k + (j + 1) / per) / n
            for i in range(rows):
                a, b = i / rows, (i + 1) / rows
                s.face([top(x0, b), top(x1, b), top(x1, a), top(x0, a)], kind)
        # The valance, one scallop to a stripe.
        a, b = -w + wide * k / n, -w + wide * (k + 1) / n
        z, y = .27 + out, -drop
        curve = [(a + (b - a) * q / 6, y - .15 - .055 * math.sin(math.pi * q / 6), z + .012 * math.sin(math.pi * q / 6 + k)) for q in range(7)] if fine else [(a, y - .17, z), (b, y - .17, z)]
        s.face(curve + [(b, y, z), (a, y, z)], kind)
    tube(s, [(-w, -drop - .012, .27 + out - .012), (w, -drop - .012, .27 + out - .012)], .016, METAL, 7 if fine else 4)
    for side in (-1, 1):
        x = side * (w - .07)
        tube(s, [(x, -.5, .05), (x, -.42, .62), (x, -drop - .02, .27 + out - .03)], .013, METAL, 6 if fine else 3)
        if fine:
            turned_out(s, x, -.5, .0, [(.035, 0), (.033, .012), (.013, .02), (.013, .05)], METAL, 8)
    return s


# What is for sale. The floor of the stage is at 0 and the middle of the thing at x = 0, some 45 cm behind the glass.
MID = -.5


def spot():
    """A small lamp on the track, turned to the goods."""
    s = Shape()
    tube(s, [(0, 0, -.32), (0, -.07, -.32)], .008, INK, 6, False)
    tube(s, [(0, -.06, -.29), (0, -.15, -.35)], .032, INK, 10)
    a = np.array((0, -.15, -.35)) + np.array((0, -.832, -.555)) * .002
    side, other = np.array((1, 0, 0)), np.array((0, .555, -.832))
    s.face([tuple(a + (side * math.cos(TURN * k / 10) + other * math.sin(TURN * k / 10)) * .026) for k in range(10)][::-1], BULB)
    return s


def oval(s, rows, centre, kind, sides=16, squash=.62):
    """Like a turned shape, but flatter from front to back: (half width, height, forward)."""
    x, y, z = centre
    rings = [[(x + r * math.cos(TURN * k / sides), y + h, z + f - r * squash * math.sin(TURN * k / sides)) for k in range(sides)] for r, h, f in rows]
    for a, b in zip(rings, rings[1:]):
        for k in range(sides):
            j = (k + 1) % sides
            s.face([a[k], a[j], b[j], b[k]], kind)
    s.face(rings[-1], kind)


def bust(detail=2, skirt=True):
    """A dress form on a turned foot, in a coat or a dress of the season."""
    s, n = Shape(), 18 if detail > 1 else 9
    turned(s, [(.16, 0), (.16, .012), (.05, .03), (.014, .05), (.014, .72)], (0, 0, MID), BRASS, 10 if detail > 1 else 6)
    body = [(.185, .78, 0), (.2, .86, 0), (.19, .95, 0), (.15, 1.06, .005), (.135, 1.12, .008), (.15, 1.2, .015), (.175, 1.28, .025), (.18, 1.33, .02), (.19, 1.4, .005), (.175, 1.45, 0), (.1, 1.485, -.005), (.062, 1.5, -.005)]
    if skirt:
        body = [(.29, .32, 0), (.285, .34, 0), (.262, .5, 0), (.23, .7, 0)] + body[1:]
    oval(s, body if detail > 1 else body[::2] + body[-1:], (0, 0, MID), GOODS, n)
    oval(s, [(.062, 1.5, -.005), (.05, 1.53, -.005), (.05, 1.57, -.003), (.03, 1.585, -.003)], (0, 0, MID), CREAM, n, .9)
    if detail > 1:
        # Folds: the hem and the skirt swing in and out.
        s.map(lambda x, y, z: (x * (1 + .05 * math.sin(9 * math.atan2(z - MID, x)) * max(0, .8 - y)), y, z + .03 * math.sin(7 * math.atan2(z - MID, x) + 1) * max(0, .8 - y) * (y > .3)))
        # A scarf round the neck and a belt.
        oval(s, [(.075, 1.46, .0), (.1, 1.475, .004), (.1, 1.51, .004), (.075, 1.53, 0)], (0, 0, MID), RED, 12, .85)
        oval(s, [(.139, 1.095, .006), (.144, 1.1, .006), (.142, 1.13, .008), (.137, 1.135, .008)], (0, 0, MID), INK, n)
    return s


def books():
    """Books on the table: two piles, a fan and some that stand with the cover to the street."""
    s = Shape()
    kinds = (RED, TEAL, CREAM, INK, GOODS, OAK, POT, LINEN)
    for x, z, n, seed in ((-.42, -.45, 6, 1), (.02, -.38, 3, 4), (.5, -.55, 8, 2)):
        y = 0
        for k in range(n):
            t, w, d = .022 + .007 * ((k * seed) % 3), .1 + .01 * ((k + seed) % 3), .075 + .008 * (k % 2)
            a = .16 * math.sin(k * 2.3 + seed)
            one = Shape()
            box(one, (-w, y, -d), (w, y + t, d), kinds[(k * 3 + seed) % 8], .002)
            one.face([(-w, y + t, d), (w, y + t, d), (w, y + t, -d), (-w, y + t, -d)], kinds[(k * 3 + seed) % 8])
            c, q = math.cos(a), math.sin(a)
            s.join(one.map(lambda u, v, r: (x + u * c + r * q, v, z - u * q + r * c)))
            y += t + .0005
    for k, x in enumerate((-.72, -.2, .24, .78)):
        one = Shape()
        box(one, (-.085, 0, -.012), (.085, .25, .012), kinds[(k * 3 + 1) % 8], .002)
        box(one, (-.06, .15, .012), (.06, .2, .0125), CREAM, 0)
        s.join(one.map(lambda u, v, r: (x + u, v * .97, -.7 + r - v * .22)))
    return s


def flowers(detail=2):
    """Zinc buckets full of cut flowers."""
    s = Shape()
    rand = np.random.default_rng(5)
    for x, z, h, bloom in ((-.5, -.5, .32, RED), (-.1, -.42, .24, CREAM), (.3, -.55, .36, GOODS), (.68, -.45, .26, CANVAS)):
        turned(s, [(.075, 0), (.1, h - .012), (.108, h - .01), (.108, h), (.1, h), (.095, h - .03), (0, h - .03)], (x, 0, z), METAL, 12)
        for k in range(16 if detail > 1 else 8):
            a, r = k * 2.4, .16 * math.sqrt((k + .5) / 16)
            p = (x + r * math.cos(a), h + .24 - r * .5 + .05 * rand.random(), z + r * .8 * math.sin(a))
            tube(s, [(x + r * .35 * math.cos(a), h - .02, z + r * .3 * math.sin(a)), p], .0035, LEAF, 3, False)
            turned(s, [(.008, -.02), (.034, 0), (.036, .012), (.02, .03), (0, .034)], p, bloom, 7 if detail > 1 else 5)
            q = a + 1
            s.face([(x + r * .5 * math.cos(q), h + .02, z + r * .5 * math.sin(q)), (p[0] + .03 * math.cos(q), h + .1, p[2] + .03 * math.sin(q)), (p[0] + .05 * math.cos(q + .5), h + .19, p[2] + .05 * math.sin(q + .5)), (p[0], h + .1, p[2])], LEAF)
    return s


def cakes(detail=2):
    """Stands with cakes, a loaf board and a jug, for cafés and bakers."""
    s, n = Shape(), 16 if detail > 1 else 9
    for x, z, h, r, kind in ((-.55, -.48, .2, .15, GOODS), (.0, -.55, .3, .17, CREAM), (.55, -.45, .14, .15, RED)):
        turned(s, [(.075, 0), (.07, .012), (.018, .03), (.016, h - .03), (.05, h - .012), (r + .02, h - .008), (r + .025, h + .004), (r + .015, h + .006), (0, h + .006)], (x, 0, z), WHITE, n)
        turned(s, [(r - .02, .006), (r - .015, .05), (r - .02, .085), (r - .035, .095), (0, .097)], (x, h, z), kind, n)
        for k in range(8 if detail > 1 else 0):
            a = TURN * k / 8
            turned(s, [(.014, 0), (.017, .01), (.008, .024), (0, .026)], (x + (r - .045) * math.cos(a), h + .095, z + (r - .045) * math.sin(a)), CREAM if kind != CREAM else RED, 6)
    for k in range(3):
        x = .22 + .1 * k
        one = Shape()
        turned(one, [(.0, -.13), (.03, -.115), (.042, -.05), (.043, .04), (.033, .11), (0, .13)], (0, 0, 0), OAK, 9)
        s.join(one.map(lambda u, v, r: (x + r * .8, .045 + u * .8, -.3 + v)))
    return s


def table(detail=2):
    """A round table with two cups and a bentwood chair, in the window of a café."""
    s, n = Shape(), 18 if detail > 1 else 9
    turned(s, [(.2, 0), (.19, .015), (.03, .04), (.022, .1), (.022, .66), (.06, .69), (.3, .7), (.31, .705), (.31, .725), (.3, .73), (0, .73)], (.12, 0, MID), INK, n)
    turned(s, [(.297, .731), (.29, .733), (0, .733)], (.12, 0, MID), CREAM, n)
    for x, z in ((.0, -.4), (.24, -.6)):
        turned(s, [(.07, 0), (.068, .006), (.03, .008), (.026, .01), (.04, .05), (.043, .062), (.039, .062), (.036, .045), (0, .044)], (x, .733, z), WHITE, 12)
    turned(s, [(.03, 0), (.034, .01), (.034, .09), (.018, .12), (.018, .16), (.015, .16), (.0, .12)], (.13, .733, -.62), TEAL, 10)
    tube(s, [(.13, .88, -.62), (.14, 1.0, -.6), (.16, 1.07, -.57)], .003, LEAF, 4, False)
    turned(s, [(.006, -.02), (.026, .0), (.024, .02), (0, .03)], (.16, 1.08, -.57), RED, 7)
    x, z, r = -.42, MID - .05, .185
    turned(s, [(r, .44), (r + .006, .455), (r, .47), (0, .472)], (x, 0, z), OAK, n)
    for a in (.8, 2.35, 3.9, 5.5):
        c, q = math.cos(a), math.sin(a)
        tube(s, [(x + r * 1.02 * c, 0, z + r * 1.02 * q), (x + r * .85 * c, .44, z + r * .85 * q)], .013, OAK, 6 if detail > 1 else 4, False)
    ring = [(x - r * .9 + .02 * abs(t) - .05 * (1 - t * t), .46 + .44 * (1 - t ** 4), z + r * .85 * t) for t in np.linspace(-1, 1, 13 if detail > 1 else 7)]
    tube(s, ring, .013, OAK, 6 if detail > 1 else 4, False)
    ring = [(x - r * .85 + .02 * abs(t) - .035 * (1 - t * t), .46 + .3 * (1 - t ** 4), z + r * .55 * t) for t in np.linspace(-1, 1, 11 if detail > 1 else 5)]
    tube(s, ring, .009, OAK, 5 if detail > 1 else 3, False)
    return s


def bottles(detail=2):
    """Steps with bottles, jars and boxes, for a chemist, a bar or a kitchen shop."""
    s, n = Shape(), 11 if detail > 1 else 6
    kinds = (GOODS, TEAL, CREAM, RED, INK, WHITE, POT)
    for row in range(3):
        y, z = .16 * row + .1, -.32 - .17 * row
        box(s, (-.8, 0, z - .085), (.8, y, z + .085), WHITE, .004)
        s.face([(-.8, y, z + .085), (.8, y, z + .085), (.8, y, z - .085), (-.8, y, z - .085)], WHITE)
        for k in range(8):
            x, kind, what = -.7 + .2 * k, kinds[(k // 2 + row * 2) % 7], (k // 2 + row) % 3
            if what == 0:
                turned(s, [(.032, 0), (.035, .01), (.035, .13), (.014, .165), (.013, .21), (.016, .212), (.016, .23), (0, .23)], (x, y, z), kind, n)
            elif what == 1:
                turned(s, [(.042, 0), (.045, .01), (.045, .08), (.04, .09), (.043, .092), (.043, .115), (0, .117)], (x, y, z), kind, n)
            else:
                box(s, (x - .045, y, z - .035), (x + .045, y + .17, z + .035), kind, .002)
                s.face([(x - .045, y + .17, z + .035), (x + .045, y + .17, z + .035), (x + .045, y + .17, z - .035), (x - .045, y + .17, z - .035)], kind)
    return s


def plinths(detail=2):
    """Three blocks with a bag, shoes and a lamp of glass."""
    s, n = Shape(), 14 if detail > 1 else 7
    for x, h in ((-.6, .55), (0, .3), (.6, .75)):
        box(s, (x - .17, 0, MID - .17), (x + .17, h, MID + .17), WHITE, .004)
        s.face([(x - .17, h, MID + .17), (x + .17, h, MID + .17), (x + .17, h, MID - .17), (x - .17, h, MID - .17)], WHITE)
    run(s, [(-.73, .55), (-.47, .55), (-.5, .74), (-.7, .74)], [(0, MID - .05), (0, MID + .042), (-.008, MID + .05)], GOODS)
    s.face([(-.722, .558, MID + .05), (-.478, .558, MID + .05), (-.507, .732, MID + .05), (-.693, .732, MID + .05)], GOODS)
    tube(s, [(-.66, .73, MID)] + [(-.6 - .06 * math.cos(math.pi * k / 6), .73 + .11 * math.sin(math.pi * k / 6), MID) for k in range(1, 6)] + [(-.54, .73, MID)], .007, INK, 6, False)
    box(s, (-.615, .69, MID + .05), (-.585, .72, MID + .055), BRASS, .001)
    for x in (-.065, .065):
        one = Shape()
        oval(one, [(.04, 0, 0), (.042, .02, 0), (.036, .05, -.005), (.028, .075, -.03), (.024, .1, -.045)], (0, 0, 0), RED, 10 if detail > 1 else 7, 2.6)
        s.join(one, (x, .3, MID))
    turned(s, [(.07, 0), (.06, .02), (.02, .05), (.03, .1), (.075, .17), (.06, .27), (.04, .3)], (.6, .75, MID), TEAL, n)
    turned(s, [(.13, .3), (.1, .46), (.0, .46)], (.6, .75, MID), BULB, n)
    return s


def pendant(detail=2):
    """A lamp of glass on its cord. Its top is at the ceiling."""
    s, n = Shape(), 14 if detail > 1 else 7
    tube(s, [(0, 0, MID), (0, -.62, MID)], .004, INK, 4, False)
    turned(s, [(.014, -.6), (.03, -.625), (.032, -.66), (.05, -.67), (.15, -.76), (.153, -.77), (.143, -.77), (.05, -.69)], (0, 0, MID), TEAL, n)
    turned(s, [(0, -.79), (.03, -.78), (.042, -.75), (.034, -.72), (.015, -.7)], (0, 0, MID), BULB, n)
    return s


def tag(detail=2):
    """A price on a card that hangs on two threads from the rail, written with a thick pen. Its top is at the ceiling."""
    s, y, z = Shape(), -.92, -.27
    turn = .22
    at = lambda x, h, out=0: (x * math.cos(turn) + out * math.sin(turn), y + h, z - x * math.sin(turn) + out * math.cos(turn))
    for x in (-.1, .1):
        tube(s, [(x * .9, 0, z), at(x, .19)], .0016, INK, 3, False)
    w = .14
    s.face([at(-w, 0), at(w, 0), at(w, .2), at(-w, .2)], CREAM)
    s.face([at(w, 0, -.003), at(-w, 0, -.003), at(-w, .2, -.003), at(w, .2, -.003)], CREAM)
    s.face([at(-w + .012, .165, .002), at(w - .012, .165, .002), at(w - .012, .188, .002), at(-w + .012, .188, .002)], RED)
    stroke = .009

    def line(*points):
        for (ax, ay), (bx, by) in zip(points, points[1:]):
            long = math.hypot(bx - ax, by - ay)
            nx, ny = -(by - ay) / long * stroke, (bx - ax) / long * stroke
            ring = [at(ax + nx, ay + ny, .002), at(ax - nx, ay - ny, .002), at(bx - nx, by - ny, .002), at(bx + nx, by + ny, .002)]
            s.face(ring, INK)
    # 24,–
    line((-.105, .115), (-.085, .137), (-.055, .13), (-.052, .105), (-.105, .04), (-.045, .04))
    line((.012, .035), (.012, .137), (-.027, .07), (.03, .07))
    line((.05, .045), (.04, .02))
    line((.06, .085), (.115, .088))
    return s


def dinner(detail=2):
    """A table for two right behind the glass."""
    s = Shape()
    s.join(insides.setting(detail > 1), (0, 0, MID - .04))
    # A candle in a glass, and the menu that stands on every table.
    turned(s, [(.03, .757), (.032, .83), (.028, .83), (.026, .765), (0, .765)], (-.02, 0, MID + .16), AMBER, 8)
    s.face([(.06, .757, MID + .12), (.17, .757, MID + .08), (.17, .93, MID + .06), (.06, .93, MID + .1)], CREAM)
    s.face([(.075, .87, MID + .1085), (.155, .87, MID + .0795), (.155, .9, MID + .0761), (.075, .9, MID + .1051)], RED)
    return s


def bistro(detail=2, wide=1.2):
    """Half a curtain on a rod of brass, which hides the plates of the guests and not their faces."""
    s, w, n = Shape(), wide / 2, 60 if detail > 1 else 24
    top, z = 1.22, -.16
    tube(s, [(-w, top + .012, z), (w, top + .012, z)], .008, BRASS, 6, False)
    xs = np.linspace(-w, w, n + 1)
    fold = lambda x, h: z + (.012 + .012 * h) * math.sin(x * 2 * math.pi / .1) + .006 * math.sin(x * 2 * math.pi / .4)
    levels = [(top, 0), (top - .06, .3), (.85, .8), (.5, 1)]
    for a, b in zip(xs, xs[1:]):
        for (h0, k0), (h1, k1) in zip(levels, levels[1:]):
            s.face([(a, h1, fold(a, k1)), (b, h1, fold(b, k1)), (b, h0, fold(b, k0)), (a, h0, fold(a, k0))], LINEN)
    return s


def ledge(detail=2):
    """A board along the glass to eat at, with stools behind it, a holder for napkins and two bottles of sauce."""
    s, n = Shape(), 10 if detail > 1 else 6
    box(s, (-.6, .98, -.5), (.6, 1.02, -.15), OAK, .006 if detail > 1 else 0, True)
    for x in (-.5, .5):
        box(s, (x - .02, .82, -.42), (x + .02, .98, -.17), INK, 0)
        tube(s, [(x, 0, -.32), (x, .82, -.32)], .02, INK, 6, False)
    box(s, (-.09, 1.02, -.34), (.05, 1.13, -.24), METAL, .006)
    s.face([(-.075, 1.13, -.25), (.035, 1.13, -.25), (.03, 1.16, -.3), (-.07, 1.16, -.3)], WHITE)
    for x, kind in ((.12, RED), (.19, AMBER)):
        turned(s, [(.026, 0), (.028, .01), (.028, .11), (.012, .15), (.005, .19), (0, .19)], (x, 1.02, -.3), kind, n)
    for x in (-.3, .3):
        s.join(insides.stool(detail > 1), (x, 0, -.74))
    return s


def crates(detail=2):
    """Fruit in crates on a rack that leans towards the street."""
    s, rand = Shape(), insides.dice(77)
    fruit = (AMBER, RED, LEAF, ROSE, POT, AMBER)
    for row in range(3):
        y, z = .22 + .27 * row, -.27 - .24 * row
        for k in range(2):
            x0 = -.57 + .58 * k
            for low, high in (((x0, y, z), (x0 + .55, y + .13, z + .015)), ((x0, y + .05, z - .3), (x0 + .55, y + .18, z - .285))):
                box(s, low, high, OAK, 0, True)
            for x in (x0, x0 + .535):
                box(s, (x, y, z - .3), (x + .015, y + .15, z), OAK, 0, True)
            kind = fruit[(row * 2 + k) % 6]
            s.face([(x0, y + .06, z), (x0 + .55, y + .06, z), (x0 + .55, y + .11, z - .3), (x0, y + .11, z - .3)], kind)
            across, back = (7, 3) if detail > 1 else (5, 2)
            for i in range(across):
                for j in range(back):
                    r = .27 / across * (1.1 + .15 * rand.random())
                    turned(s, [(r * .95, 0), (r * .85, r * .55), (0, r)], (x0 + .035 + (i + .5) * .48 / across + .008 * rand.random(), y + .055 + .013 * j + .012 * rand.random(), z - .035 - j * .24 / back), kind, 6 if detail > 1 else 5)
            # The price stands in the crate.
            box(s, (x0 + .2, y + .1, z - .012), (x0 + .36, y + .21, z - .006), WHITE, 0)
            for a, b in ((.225, .24), (.255, .285), (.3, .33)):
                s.face([(x0 + a, y + .13, z - .0045), (x0 + b, y + .13, z - .0045), (x0 + b, y + .185, z - .0045), (x0 + a, y + .185, z - .0045)], RED)
    for x in (-.59, .59):
        box(s, (x - .015, 0, -.3), (x + .015, .4, -.27), INK, 0, True)
        box(s, (x - .015, 0, -1.05), (x + .015, .95, -1.02), INK, 0, True)
    return s


def baskets(detail=2):
    """A stack of shopping baskets, a little askew."""
    s = Shape()
    for k in range(7):
        y, dx, dz = .03 + .055 * k, .012 * ((k * 5) % 3 - 1), .01 * ((k * 7) % 3 - 1)
        line = [(0, .0), (.012, .2), (.022, .205), (.022, .222), (.0, .222)] if k == 6 else [(.0085, .15), (.012, .2), (.022, .205), (.022, .222)]
        for (o0, h0), (o1, h1) in zip(line, line[1:]):
            a = [(-.2 - o0 + dx, y + h0, MID + .14 + o0 + dz), (.2 + o0 + dx, y + h0, MID + .14 + o0 + dz), (.2 + o0 + dx, y + h0, MID - .14 - o0 + dz), (-.2 - o0 + dx, y + h0, MID - .14 - o0 + dz)]
            b = [(-.2 - o1 + dx, y + h1, MID + .14 + o1 + dz), (.2 + o1 + dx, y + h1, MID + .14 + o1 + dz), (.2 + o1 + dx, y + h1, MID - .14 - o1 + dz), (-.2 - o1 + dx, y + h1, MID - .14 - o1 + dz)]
            for i in range(4):
                j = (i + 1) % 4
                s.face([a[i], a[j], b[j], b[i]], RED)
    tube(s, [(-.21, .56, MID), (-.2, .62, MID + .1), (.2, .62, MID + .1), (.21, .56, MID)], .008, INK, 6, False)
    return s


def waiting(detail=2):
    """Two low chairs with a table between them, and what one reads while the dye takes."""
    s, n, fine = Shape(), 14 if detail > 1 else 8, detail > 1
    for x in (-.6, .6):
        box(s, (x - .29, .26, MID - .27), (x + .29, .43, MID + .27), TEAL, .04 if fine else .02, True)
        box(s, (x - .29, .43, MID - .31), (x + .29, .84, MID - .19), TEAL, .04 if fine else .02, True)
        for a in (-.22, .22):
            for b in (-.2, .2):
                tube(s, [(x + a * 1.1, 0, MID + b * 1.1), (x + a, .27, MID + b)], .013, OAK, 5 if fine else 3, False)
    turned(s, [(.17, 0), (.17, .012), (.02, .03), (.02, .4), (.21, .41), (.215, .425), (.21, .435), (0, .435)], (0, 0, MID + .02), OAK, n)
    for k, (kind, a) in enumerate(((ROSE, .1), (SKY, -.25), (WHITE, .3))):
        c, q, y = math.cos(a), math.sin(a), .437 + .006 * k
        ring = [(px * c - pz * q + .02 * k, y + .005, MID + .02 + px * q + pz * c) for px, pz in ((-.09, .12), (.09, .12), (.09, -.12), (-.09, -.12))]
        s.face(ring, kind)
    return s


def care(detail=2):
    """A narrow shelf of steel with bottles for the hair, three boards high."""
    s, n = Shape(), 9 if detail > 1 else 6
    kinds = (WHITE, ROSE, INK, AMBER, CREAM, TEAL, SKY)
    for x in (-.44, .44):
        for z in (-.34, -.58):
            tube(s, [(x, 0, z), (x, 1.28, z)], .009, INK, 5, False)
    for row, y in enumerate((.3, .72, 1.14)):
        box(s, (-.46, y, -.6), (.46, y + .02, -.32), WHITE, .003, True)
        for k in range(9):
            if (k * 5 + row) % 9 == 4:
                continue
            x, z, r, h = -.38 + .095 * k, -.41 - .05 * ((k + row) % 2), .026 + .005 * ((k // 3 + row) % 2), .15 + .05 * ((k // 3 + row * 2) % 3)
            kind = kinds[(k // 3 + row * 3) % 7]
            turned(s, [(r, 0), (r * 1.04, .008), (r * 1.04, h * .78), (r * .5, h * .86), (r * .42, h), (0, h)], (x, y + .02, z), kind, n)
    return s


around = insides.around


def shapes():
    parts = {}
    for kind in SILL:
        put(parts, 'bay-'+kind, bay(kind), bay(kind, 1))
        put(parts, 'entry-'+kind, entry(kind), entry(kind, 1))
        put(parts, 'stage-'+kind, stage(kind))
        put(parts, 'side-'+kind, side(kind))
    put(parts, 'lobby', lobby())
    put(parts, 'bay-low', bay('low'), bay('low', 1))
    put(parts, 'ground-boards', ground(BOARDS))
    put(parts, 'ground-tiles', ground(TILES))
    put(parts, 'tag', tag())
    put(parts, 'grille', grille())
    for name in ('fascia', 'lintel', 'slim', 'sheet', 'porch', 'swan', 'awning', 'bust', 'flowers', 'cakes', 'table', 'bottles', 'plinths', 'pendant', 'dinner', 'bistro', 'ledge', 'crates', 'baskets', 'waiting', 'care'):
        make = globals()[name]
        put(parts, name, make(), make(1))
    put(parts, 'books', books())
    put(parts, 'spot', spot())
    for name, made in insides.shapes().items():
        put(parts, name, *made)
    return parts
