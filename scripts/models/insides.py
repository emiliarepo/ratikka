"""What stands in a shop behind its window: the room, its shelves full of goods, counters, tables and lamps, from own measures.

A part stands with its back at 0 and looks out along Z, so that it fits every wall of the room. Nothing has a back or an underside
that nobody can see from the street. The room itself is 1 m deep and the game pulls it to its true depth."""
import math

import numpy as np

from shape import (AMBER, BOARDS, BRASS, BULB, CHALK, CREAM, GOODS, INK, IRON, LEAF, LINEN, METAL, OAK, POT, RED, ROSE, SKY, TEAL, TILES, TURN, WHITE, WOOD, Shape, box, solid, tube,
                   turned)

WIDE, HIGH = 1.2, 2.72
#: Goods of a shelf that may have any colour.
MANY = (RED, CREAM, TEAL, AMBER, INK, GOODS, SKY, LINEN, ROSE, WHITE, POT, GOODS)

#: Rough colours for the pictures of the scripts.
TINTS = dict(red=((.4, .05, .04), .6), teal=((.04, .2, .22), .5), cream=((.7, .62, .5), .7), ink=((.03, .03, .03), .5), goods=((.3, .32, .22), .7), oak=((.3, .16, .08), .5), leaf=((.05, .14, .04), .5),
             amber=((.6, .33, .08), .5), rose=((.6, .3, .3), .6), sky=((.3, .42, .5), .4), wood=((.25, .13, .06), .5), white=((.7, .7, .68), .5), pot=((.4, .16, .08), .7),
             brass=((.6, .4, .15), .3), bulb=((1, .9, .7), .5), linen=((.7, .64, .54), .8), chalk=((.75, .75, .7), .8), metal=((.4, .4, .42), .3))
LOOKS = {name: dict(colours=TINTS, parts=[name], eye=(-1.1, 1.75, 2.9), aim=(0, 1.1, 0), fov=46) for name in (
    'shelf-books-0', 'shelf-food-0', 'shelf-jars', 'shelf-bottles', 'shelf-boxes', 'shelf-folded', 'shelf-plants', 'shelf-frames', 'wall-rail', 'station',
    'counter', 'case', 'cooler', 'gondola', 'setting', 'foldtable', 'block', 'stars', 'arch', 'sledge', 'tulips', 'satchel', 'pumpkins', 'beach')}


def dice(seed):
    return np.random.default_rng(seed)


def cube(s, low, high, kind, top=True, sides=True):
    """A block without bevels, back and underside, for what is small."""
    (x0, y0, z0), (x1, y1, z1) = low, high
    s.face([(x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)], kind)
    if top:
        s.face([(x0, y1, z1), (x1, y1, z1), (x1, y1, z0), (x0, y1, z0)], kind)
    if sides:
        s.face([(x1, y0, z1), (x1, y0, z0), (x1, y1, z0), (x1, y1, z1)], kind)
        s.face([(x0, y0, z0), (x0, y0, z1), (x0, y1, z1), (x0, y1, z0)], kind)


def room(floor):
    """Floor, ceiling and three walls, in fields small enough for the light of the lamps."""
    # Narrow fields along the walls hold the shade of what stands there.
    s, edge = Shape(), WIDE - .12
    xs, zs = sorted((*np.linspace(-WIDE, WIDE, 9), -edge, edge)), sorted((*np.linspace(0, -1, 9), -.94, -.81), reverse=True)
    ys = [0, .09, .5, 1, 1.4, 1.8, 2.1, 2.35, 2.55, HIGH]
    for a, b in zip(xs, xs[1:]):
        for c, d in zip(zs, zs[1:]):
            s.face([(a, 0, c), (b, 0, c), (b, 0, d), (a, 0, d)], floor)
            s.face([(a, HIGH, d), (b, HIGH, d), (b, HIGH, c), (a, HIGH, c)], LINEN)
        for low, top in zip(ys, ys[1:]):
            s.face([(a, low, -1), (b, low, -1), (b, top, -1), (a, top, -1)], GOODS if low else INK)
    for c, d in zip(zs, zs[1:]):
        for low, top in zip(ys, ys[1:]):
            kind = GOODS if low else INK
            s.face([(-WIDE, low, c), (-WIDE, low, d), (-WIDE, top, d), (-WIDE, top, c)], kind)
            s.face([(WIDE, low, d), (WIDE, low, c), (WIDE, top, c), (WIDE, top, d)], kind)
    return s


def around(name):
    """The room gets its shelves only in the game, so boards stand in for them here: a wall of them at the back, and low ones at the sides, where a
    shop may have nothing but pictures. The room is drawn 1 m deep and becomes about three."""
    if name not in ('room-boards', 'room-tiles'):
        return []
    s = Shape()
    for y in (.2, .5, .85, 1.2, 1.55, 1.9):
        box(s, (-WIDE + .02, y - .03, -.99), (WIDE - .02, y, -.88), WOOD)
    for side in (-1, 1):
        low, high = sorted((side * (WIDE - .01), side * (WIDE - .3)))
        box(s, (low, .2, -.86), (high, .23, -.12), WOOD)
    return solid(s, lambda kind: True)


def shelf(levels, high=2.2, deep=.34, kind=WOOD, back=None, fine=True):
    """An open shelf of 1.2 m between two sides. Gives the shape and the height of each board."""
    s, w, t = Shape(), WIDE / 2, .022
    for side in (-1, 1):
        x = side * (w - t / 2)
        (box if fine else cube)(s, (x - t / 2, 0, 0), (x + t / 2, high, deep), kind)
    for y in (*levels, high - .03):
        cube(s, (-w + t, y - .026, 0), (w - t, y, deep - .012), kind)
        s.face([(-w + t, y - .026, 0), (w - t, y - .026, 0), (w - t, y - .026, deep - .012), (-w + t, y - .026, deep - .012)], kind)
    s.face([(-w, 0, .004), (w, 0, .004), (w, high, .004), (-w, high, .004)], kind if back is None else back)
    return s


def books(seed, fine=True):
    levels = (.12, .44, .76, 1.08, 1.4, 1.72)
    s, r = shelf(levels, fine=fine), dice(seed)
    for row, y in enumerate(levels):
        x = -.565
        while x < .53:
            # A run of one series, then others, and now and then a gap with one that leans or shows its cover.
            what, kind = r.random(), MANY[r.integers(len(MANY))]
            if what < .1:
                cube(s, (x + .01, y, .19), (x + .16, y + .235, .215), kind)
                cube(s, (x + .035, y + .13, .215), (x + .135, y + .185, .217), CREAM if kind != CREAM else INK, False, False)
                x += .18
                continue
            if what < .2:
                x += .03 + .07 * r.random()
                continue
            n, tall, thick = r.integers(2, 7), .19 + .08 * r.random(), .018 + .022 * r.random()
            if not fine:
                cube(s, (x, y, .06), (min(x + n * thick, .57), y + tall, .27), kind)
                x += n * thick + .004
                continue
            for _ in range(n):
                if x + thick > .572:
                    break
                h = tall + .012 * r.random()
                cube(s, (x, y, .06), (x + thick * .93, y + h, .262 + .02 * r.random()), kind)
                if thick > .026:
                    cube(s, (x + .003, y + h * .68, .282), (x + thick * .93 - .003, y + h * .78, .2835), BRASS if kind in (INK, RED, TEAL) else INK, False, False)
                x += thick
                if r.random() < .25:
                    kind = MANY[r.integers(len(MANY))]
    return s


def food(seed, fine=True):
    """Packets, tins and jars, each kind in several rows beside each other, with a strip for the prices."""
    levels = (.14, .5, .86, 1.2, 1.54, 1.86)
    s, r = shelf(levels, kind=WHITE, deep=.4, high=2.15, fine=fine), dice(seed)
    for y in levels:
        cube(s, (-.575, y - .034, .39), (.575, y + .004, .4), CREAM, False, False)
        x = -.565
        while x < .5:
            kind, what, w = MANY[r.integers(len(MANY))], r.integers(3), .055 + .06 * r.random()
            band, n = (CREAM, WHITE, INK, AMBER)[r.integers(4)], r.integers(2, 5)
            tall = (.1, .16, .24)[what] * (.85 + .3 * r.random())
            for _ in range(n):
                if x + w > .57:
                    break
                front = .37 - (.09 * r.random() if r.random() < .3 else .01 * r.random())
                if what == 1 or not fine:
                    cube(s, (x, y, .08), (x + w * .95, y + tall, front), kind)
                    if fine:
                        cube(s, (x + w * .1, y + tall * .5, front), (x + w * .85, y + tall * .78, front + .001), band, False, False)
                elif what == 0:
                    turned(s, [(w * .47, 0), (w * .47, tall * .25), (w * .475, tall * .3), (w * .475, tall * .8), (w * .47, tall), (0, tall)], (x + w / 2, y, front - w / 2), kind, 9)
                    turned(s, [(w * .48, tall * .32), (w * .48, tall * .7)], (x + w / 2, y, front - w / 2), band, 9)
                else:
                    turned(s, [(w * .45, 0), (w * .46, tall * .55), (w * .2, tall * .78), (w * .18, tall * .95), (0, tall * .95)], (x + w / 2, y, front - w / 2), kind, 8)
                    turned(s, [(w * .22, tall * .9), (w * .22, tall), (0, tall)], (x + w / 2, y, front - w / 2), band, 7)
                x += w
            x += .008
    return s


def jars(fine=True):
    """The shelf behind a counter: cups in rows, jars with lids, a plant and plates on edge."""
    levels = (.95, 1.3, 1.65)
    s, r, n = Shape(), dice(3), 9 if fine else 6
    for y in levels:
        box(s, (-.58, y - .035, 0), (.58, y, .26), WOOD, .003)
        for x in (-.45, .45):
            tube(s, [(x, y - .035, .22), (x, y - .17, .01)], .008, IRON, 4, False)
        x = -.52
        while x < .5:
            what = r.integers(4)
            if what == 0:
                for k in range(3 if x < .3 else 1):
                    for up in range(2):
                        turned(s, [(.026, 0), (.038, .02), (.041, .07), (.036, .07), (.03, .02), (0, .02)], (x + .045 + k * .095, y + up * .066, .13), WHITE if k % 2 else CREAM, n)
                x += .3
            elif what == 1:
                kind = (AMBER, POT, INK, CREAM, LEAF)[r.integers(5)]
                turned(s, [(.05, 0), (.055, .02), (.055, .14), (.045, .155), (.046, .16), (.046, .185), (.01, .19), (.012, .2), (0, .205)], (x + .06, y, .13), kind, n)
                turned(s, [(.047, .158), (.05, .16), (.05, .185), (0, .19)], (x + .06, y, .13), OAK, n)
                x += .135
            elif what == 2:
                turned(s, [(.045, 0), (.06, .09), (.052, .09), (0, .08)], (x + .07, y, .13), POT, n)
                bush(s, (x + .07, y + .1, .13), .1, 16 if fine else 7, r)
                x += .16
            else:
                for k in range(4 if fine else 2):
                    turned(s, [(.05, k * .022), (.085, k * .022 + .012), (.085, k * .022 + .018), (0, k * .022 + .012)], (x + .1, y, .13), (TEAL, WHITE, SKY)[k % 3], n + 3)
                x += .21
    return s


def bush(s, centre, r, n, rand, kind=LEAF, high=1.3):
    """Leaves that stand out from a middle, each a bent blade."""
    x, y, z = centre
    for k in range(n):
        a, up = k * 2.4 + rand.random(), .25 + rand.random() * high
        c, q, long = math.cos(a), math.sin(a), r * (.75 + .5 * rand.random())
        tip = (x + c * long * math.cos(up), y + long * math.sin(up), z + q * long * math.cos(up))
        mid = (x + c * long * .6 * math.cos(up * 1.15), y + long * .68 * math.sin(up * 1.15) + .01, z + q * long * .6 * math.cos(up * 1.15))
        w = r * .2
        s.face([(x, y, z), (mid[0] - q * w, mid[1], mid[2] + c * w), mid], kind)
        s.face([(x, y, z), mid, (mid[0] + q * w, mid[1], mid[2] - c * w)], kind)
        s.face([(mid[0] - q * w, mid[1], mid[2] + c * w), tip, mid], kind)
        s.face([mid, tip, (mid[0] + q * w, mid[1], mid[2] - c * w)], kind)


def bottles(fine=True):
    """The wall behind a bar: bottles in ranks before a mirror, and glasses that hang from a rack."""
    levels = (.98, 1.3, 1.62)
    s, r, n = Shape(), dice(9), 8 if fine else 5
    s.face([(-.6, .9, .006), (.6, .9, .006), (.6, 2.2, .006), (-.6, 2.2, .006)], SKY)
    box(s, (-.6, 0, 0), (.6, .92, .42), WOOD, .006)
    s.face([(-.6, .922, .42), (.6, .922, .42), (.6, .922, 0), (-.6, .922, 0)], INK)
    for x in (-.3, .3):
        box(s, (x - .27, .1, .42), (x + .27, .84, .432), WOOD, .008)
        turned(s, [(.012, 0), (.012, .02), (0, .02)], (x + (.2 if x < 0 else -.2), .6, .44), BRASS, 6)
    for row, y in enumerate(levels):
        if row:
            cube(s, (-.59, y - .02, 0), (.59, y, .2), WOOD)
            cube(s, (-.59, y - .024, .2), (.59, y - .004, .204), BRASS, False, False)
        k = 0
        x = -.54
        while x < .56:
            kind, w = (LEAF, AMBER, INK, POT, RED, CREAM, SKY, TEAL)[r.integers(8)], .034 + .01 * r.random()
            tall = .24 + .07 * r.random()
            turned(s, [(w, 0), (w, tall * .58), (w * .36, tall * .74), (w * .34, tall * .97), (0, tall)], (x, y, .12 + .03 * (k % 2)), kind, n)
            if fine:
                turned(s, [(w * 1.03, tall * .2), (w * 1.03, tall * .46)], (x, y, .12 + .03 * (k % 2)), CREAM if kind != CREAM else RED, n)
                turned(s, [(w * .42, tall * .86), (w * .42, tall), (0, tall)], (x, y, .12 + .03 * (k % 2)), BRASS, 6)
            x += w * 2 + .012
            k += 1
    cube(s, (-.6, 2.02, 0), (.6, 2.06, .36), WOOD)
    s.face([(-.6, 2.02, 0), (.6, 2.02, 0), (.6, 2.02, .36), (-.6, 2.02, .36)], WOOD)
    for k in range(10):
        turned(s, [(.03, 1.86), (.036, 1.9), (.02, 1.945), (.004, 1.955), (.004, 2.0), (.032, 2.012)], (-.5 + k * .11, 0, .26), WHITE, n)
    return s


def boxes(fine=True):
    """White shelves of a chemist, with small boxes and bottles in straight ranks under a lit edge."""
    levels = (.62, .9, 1.18, 1.46, 1.74)
    s, r = shelf(levels, high=2.15, deep=.3, kind=WHITE, fine=fine), dice(12)
    # Drawers below.
    for row in range(3):
        for col in range(2):
            box(s, (-.57 + col * .575, .06 + row * .175, .28), (-.01 + col * .575, .222 + row * .175, .302), WHITE, .004)
            cube(s, (-.33 + col * .575, .16 + row * .175, .302), (-.25 + col * .575, .17 + row * .175, .312), METAL)
    cube(s, (-.6, 2.15, .02), (.6, 2.3, .3), TEAL)
    for y in levels:
        x = -.56
        while x < .53:
            kind, w, n = (WHITE, SKY, CREAM, TEAL, WHITE, ROSE, LINEN)[r.integers(7)], .05 + .05 * r.random(), r.integers(2, 6)
            tall, band, what = .08 + .1 * r.random(), (TEAL, RED, SKY, GOODS)[r.integers(4)], r.random()
            for _ in range(n):
                if x + w > .57:
                    break
                if what < .3 and fine:
                    turned(s, [(w * .42, 0), (w * .42, tall * .7), (w * .25, tall * .82), (w * .25, tall), (0, tall)], (x + w / 2, y, .2), kind, 8)
                    turned(s, [(w * .43, tall * .2), (w * .43, tall * .5)], (x + w / 2, y, .2), band, 8)
                else:
                    cube(s, (x, y, .05), (x + w * .94, y + tall, .26), kind)
                    cube(s, (x, y + tall * .15, .26), (x + w * .94, y + tall * .4, .261), band, False, False)
                x += w
            x += .012
    return s


def folded(fine=True):
    """Jumpers in piles, bags and shoes."""
    levels = (.14, .52, .9, 1.28, 1.66)
    s, r = shelf(levels, deep=.4, high=2.1, fine=fine), dice(21)
    for row, y in enumerate(levels):
        for col in range(3):
            x = -.385 + col * .385
            if row == 0 or (row, col) == (2, 1):
                for k in (-.085, .085):
                    shoe(s, (x + k, y, .2), (OAK, INK, RED)[(col + row) % 3], fine)
            elif (row, col) in ((4, 0), (3, 2)):
                bag(s, (x, y, .2), (GOODS, POT)[row % 2])
            else:
                kind = MANY[r.integers(len(MANY))]
                for k in range(r.integers(3, 7)):
                    pile(s, x + .012 * r.random(), y + k * .042, .21, .145, .13, .04, kind, fine)
                    if r.random() < .5:
                        kind = MANY[r.integers(len(MANY))]
    return s


def pile(s, x, y, z, w, d, h, kind, fine=True):
    """One folded jumper: a soft roll at the front."""
    if not fine:
        return cube(s, (x - w, y, z - d), (x + w, y + h, z + d), kind)
    line = [(d - .012, 0), (d + .004, h * .25), (d + .004, h * .7), (d - .012, h * .98), (-d, h)]
    for (za, a), (zb, b) in zip(line, line[1:]):
        s.face([(x - w, y + a, z + za), (x + w, y + a, z + za), (x + w, y + b, z + zb), (x - w, y + b, z + zb)], kind)
    for side in (-1, 1):
        ring = [(x + side * w, y + a, z + b) for b, a in line] + [(x + side * w, y, z - d)]
        s.face(ring if side < 0 else ring[::-1], kind)
    return None


def shoe(s, centre, kind, fine=True):
    x, y, z = centre
    rows = [(.038, 0, .0), (.041, .02, 0), (.037, .045, -.008), (.03, .07, -.04), (.027, .1, -.055)]
    n = 9 if fine else 6
    rings = [[(x + r * math.cos(TURN * k / n), y + h, z + f - r * 2.7 * math.sin(TURN * k / n)) for k in range(n)] for r, h, f in rows]
    for a, b in zip(rings, rings[1:]):
        for k in range(n):
            s.face([a[k], a[(k + 1) % n], b[(k + 1) % n], b[k]], kind)
    s.face(rings[-1], INK)


def shoes(fine=True):
    """A wall of shoes in pairs, with their boxes at the bottom."""
    levels = (.62, .92, 1.22, 1.52, 1.82)
    s, r = shelf(levels, deep=.36, high=2.15, fine=fine), dice(23)
    for row, y in enumerate(levels):
        for col in range(4):
            kind, x = (OAK, INK, RED, CREAM, GOODS, POT, INK)[r.integers(7)], -.43 + col * .287
            for k in (-.058, .058):
                shoe(s, (x + k, y, .2), kind, fine)
    for col in range(3):
        for up in range(r.integers(3, 5)):
            box(s, (-.56 + col * .375, .01 + up * .125, .03), (-.2 + col * .375, .13 + up * .125, .3), (LINEN, GOODS, CREAM, OAK)[(col + up) % 4], .003)
    return s


def bag(s, centre, kind):
    x, y, z = centre
    for side in (-1, 1):
        ring = [(x - .14, y, z + side * .06), (x + .14, y, z + side * .06), (x + .115, y + .2, z + side * .025), (x - .115, y + .2, z + side * .025)]
        s.face(ring if side > 0 else ring[::-1], kind)
        s.face([(x + side * .14, y, z + side * .06), (x + side * .14, y, z - side * .06), (x + side * .115, y + .2, z - side * .025), (x + side * .115, y + .2, z + side * .025)], kind)
    tube(s, [(x + .07 * math.cos(a), y + .19 + .11 * math.sin(a), z + .02) for a in np.linspace(0, math.pi, 8)], .006, INK, 5, False)


def plants(fine=True):
    """Steps of pots and buckets with cut flowers, and ferns that hang over."""
    s, r, n = Shape(), dice(31), 10 if fine else 6
    for row, (y, z) in enumerate(((.22, .62), (.52, .42), (.84, .2), (1.55, .14))):
        cube(s, (-.6, y - .035, z - .17), (.6, y, z + .13), WOOD)
        for x in (-.55, .55):
            cube(s, (x - .02, 0, z - .05), (x + .02, y - .035, z), WOOD, False)
        for k in range(4):
            x, big = -.45 + k * .3 + .03 * r.random(), .085 + .02 * r.random()
            kind = (METAL, POT, WHITE, INK, POT)[r.integers(5)]
            high = .2 if kind == METAL else .14
            turned(s, [(big * .7, 0), (big, high), (big * .9, high), (0, high - .02)], (x, y, z), kind, n)
            bush(s, (x, y + high - .01, z), .17 + .05 * r.random(), 18 if fine else 8, r)
            if (k + row) % 2 == 0:
                bloom = (RED, ROSE, AMBER, CREAM, GOODS)[r.integers(5)]
                for j in range(12 if fine else 6):
                    a, d = j * 2.4, .13 * math.sqrt((j + .5) / 12)
                    p = (x + d * math.cos(a), y + high + .2 - d * .5 + .04 * r.random(), z + d * math.sin(a))
                    turned(s, [(.006, -.025), (.03, 0), (.034, .014), (.02, .032), (0, .034)], p, bloom, 6)
                    if fine:
                        tube(s, [(x + d * .3 * math.cos(a), y + high, z + d * .3 * math.sin(a)), p], .003, LEAF, 3, False)
    return s


def spectacles(s, x, y, z, kind, fine=True):
    n = 10 if fine else 6
    for side in (-1, 1):
        ring = [(x + side * .034 + .026 * math.cos(TURN * k / n), y + .021 * math.sin(TURN * k / n), z) for k in range(n + 1)]
        tube(s, ring, .0032, kind, 4 if fine else 3, False)
        tube(s, [(x + side * .06, y + .006, z), (x + side * .068, y + .006, z - .07)], .0025, kind, 3, False)
    tube(s, [(x - .01, y + .006, z), (x + .01, y + .006, z)], .003, kind, 3, False)


def shoesteps(fine=True):
    """Three steps for a shop window with pairs of shoes on them, each a little turned."""
    s, r = Shape(), dice(25)
    for row in range(3):
        y, z = .1 + .16 * row, -.3 - .2 * row
        box(s, (-.8, 0, z - .1), (.8, y, z + .1), OAK, .004)
        for col in range(5):
            one, kind, a = Shape(), (INK, OAK, RED, CREAM, TEAL, POT)[(row * 2 + col) % 6], .5 * (r.random() - .5)
            for k in (-.055, .055):
                shoe(one, (k, 0, .03 * (k > 0)), kind, fine)
            c, q, x = math.cos(a), math.sin(a), -.64 + col * .32
            s.join(one.map(lambda u, v, w: (x + (u * c + w * q) * .85, y + v, z + (w * c - u * q) * .85)))
    return s


def eyesteps(fine=True):
    """Glasses on low stands at three heights, for the window of an optician."""
    s, r = Shape(), dice(27)
    for k in range(9):
        x, z, h = -.72 + k * .18, -.34 - .17 * (k % 3), .16 + .13 * (k % 3)
        box(s, (x - .055, 0, z - .055), (x + .055, h, z + .055), (CREAM, SKY, OAK)[k // 3], .003)
        turned(s, [(.008, 0), (.008, .06), (.0, .06)], (x, h, z), BRASS, 6)
        one = Shape()
        spectacles(one, 0, 0, 0, (INK, POT, RED, TEAL, BRASS, INK)[r.integers(6)], fine)
        s.join(one.map(lambda u, v, w: (x + u * 1.15, h + .062 + v * 1.15, z + .03 + w * 1.15)))
    return s


def frames(fine=True):
    """Glasses in rows on pale panels with a light behind each."""
    s, r = Shape(), dice(41)
    box(s, (-.6, .7, 0), (.6, 2.2, .05), WHITE, .004)
    for row in range(6):
        y = .84 + row * .22
        cube(s, (-.56, y - .045, .05), (.56, y - .033, .15), SKY)
        cube(s, (-.56, y + .125, .05), (.56, y + .135, .056), BULB, False, False)
        for col in range(6):
            spectacles(s, -.45 + col * .18, y - .01, .12, (INK, POT, BRASS, RED, TEAL, GOODS, INK)[r.integers(7)], fine)
    box(s, (-.6, 0, 0), (.6, .62, .4), WOOD, .006)
    for x in (-.3, .3):
        for y in (.05, .33):
            box(s, (x - .28, y, .4), (x + .28, y + .25, .412), WOOD, .005)
    return s


def garment(s, x, z, top, hem, wide, thick, kind, sway, n):
    """Something on a hanger, seen from its side: narrow, with shoulders that fall."""
    rows = [(top + .01, .05, .5), (top - .025, wide * .8, .8), (top - .07, wide, 1), ((top + hem) / 2, wide * .93, .85), (hem, wide * 1.04, 1.05)]
    rings = [[(x + sway * (top - y) * .1 + t * thick * math.cos(TURN * k / n), y, z + r * math.sin(TURN * k / n)) for k in range(n)] for y, r, t in rows]
    for a, b in zip(rings, rings[1:]):
        for k in range(n):
            s.face([a[(k + 1) % n], a[k], b[k], b[(k + 1) % n]], kind)


def rail(fine=True):
    """Coats and shirts on a bar along the wall, under a shelf with hats and boxes."""
    s, r = Shape(), dice(51)
    cube(s, (-.6, 1.83, 0), (.6, 1.86, .4), WOOD)
    s.face([(-.6, 1.83, 0), (.6, 1.83, 0), (.6, 1.83, .4), (-.6, 1.83, .4)], WOOD)
    tube(s, [(-.6, 1.7, .26), (.6, 1.7, .26)], .012, METAL, 7)
    for x in (-.5, .5):
        tube(s, [(x, 1.83, .26), (x, 1.7, .26)], .008, METAL, 5, False)
        for y in (.0,):
            shoe(s, (x * .5, y, .25), OAK, fine)
    x, kind = -.55, GOODS
    while x < .56:
        if r.random() < .4:
            kind = MANY[r.integers(len(MANY))]
        thick = (.022 if fine else .034) + .012 * r.random()
        garment(s, x, .26, 1.63, .72 + .3 * r.random() if r.random() < .6 else .5, .2 + .03 * r.random(), thick, kind, r.random() - .5, 10 if fine else 6)
        if fine:
            tube(s, [(x, 1.635, .26), (x, 1.69, .26), (x, 1.715, .27)], .003, METAL, 3, False)
        x += thick * 2 + .008 + .02 * r.random()
    for x, kind in ((-.4, POT), (.05, CREAM), (.4, INK)):
        turned(s, [(.15, 0), (.15, .008), (.085, .014), (.08, .1), (.06, .115), (0, .115)], (x, 1.86, .2), kind, 14 if fine else 8)
    return s


def station(fine=True):
    """A mirror with a shelf, and the chair of a hairdresser before it."""
    s, n = Shape(), 14 if fine else 8
    box(s, (-.38, .95, 0), (.38, 2.05, .03), WOOD, .008)
    s.face([(-.34, .99, .031), (.34, .99, .031), (.34, 2.01, .031), (-.34, 2.01, .031)], SKY)
    for x in (-.42, .42):
        for k in range(5):
            turned(s, [(.0, 0), (.022, .006), (.03, .03), (.022, .052), (0, .058)], (x, 1.06 + k * .21, .035), BULB, 8)
    box(s, (-.48, .86, 0), (.48, .9, .26), WOOD, .005)
    for k, kind in enumerate((ROSE, SKY, AMBER, WHITE, INK, TEAL)):
        turned(s, [(.022, 0), (.024, .09 + .02 * (k % 3)), (.01, .13 + .02 * (k % 3)), (0, .15 + .02 * (k % 3))], (-.4 + k * .062, .9, .1 + .05 * (k % 2)), kind, 7)
    z = .85
    turned(s, [(.26, 0), (.26, .015), (.06, .04), (.035, .06), (.035, .4)], (0, 0, z), METAL, n)
    box(s, (-.26, .4, z - .25), (.26, .54, z + .25), INK, .03, True)
    box(s, (-.24, .54, z + .16), (.24, 1.05, z + .27), INK, .03, True)
    for x in (-.3, .3):
        box(s, (x - .035, .66, z - .2), (x + .035, .71, z + .18), INK, .01, True)
        tube(s, [(x, .66, z + .1), (x, .45, z + .1)], .014, METAL, 6, False)
    turned(s, [(0, 0), (.075, .01), (.09, .06), (.07, .11), (0, .12)], (0, 1.09, z + .2), INK, n)
    return s


def counter(fine=True):
    """A till on a panelled counter of 1.2 m, with a card reader, a jar and leaflets."""
    s = Shape()
    # It stands on a dark foot that steps back, or it would seem to float over a pale floor.
    cube(s, (-.57, 0, -.27), (.57, .08, .24), INK, False)
    box(s, (-.6, .08, -.3), (.6, .96, .28), WOOD, .006, True)
    for x in (-.4, 0, .4):
        box(s, (x - .17, .14, .28), (x + .17, .84, .292), WOOD, .01)
    box(s, (-.63, .96, -.33), (.63, 1.0, .33), OAK, .008, True)
    # The screen looks to whoever stands behind.
    box(s, (.12, 1.1, -.03), (.44, 1.34, 0), INK, .006, True)
    turned(s, [(.09, 0), (.09, .012), (.02, .02), (.02, .1)], (.28, 1.0, -.02), INK, 10)
    box(s, (-.02, 1.0, .12), (.07, 1.05, .28), INK, .006, True)
    turned(s, [(.05, 0), (.056, .01), (.056, .15), (.04, .17), (.044, .18), (0, .19)], (-.42, 1.0, .12), AMBER, 12 if fine else 7)
    for k in range(3):
        cube(s, (-.27 + k * .07, 1.0, .1 + k * .02), (-.215 + k * .07, 1.12, .12 + k * .02), (CREAM, ROSE, SKY)[k])
    return s


def case(fine=True):
    """A counter with two lit boards of rolls and cakes behind its low front."""
    s, r, n = Shape(), dice(61), 9 if fine else 6
    cube(s, (-.57, 0, -.29), (.57, .07, .28), INK, False)
    box(s, (-.6, .07, -.32), (.6, .5, .32), WOOD, .008, True)
    for k in range(12 if fine else 6):
        x = -.6 + 1.2 * (k + .5) / (12 if fine else 6)
        cube(s, (x - .004, .09, .32), (x + .004, .46, .324), INK, False, False)
    for x in (-.59, .59):
        for z in (-.3, .3):
            tube(s, [(x, .5, z), (x, 1.24, z)], .009, BRASS, 5, False)
    box(s, (-.62, 1.24, -.33), (.62, 1.27, .33), OAK, .005, True)
    cube(s, (-.57, 1.215, .2), (.57, 1.235, .25), BULB)
    s.face([(-.57, 1.215, .2), (.57, 1.215, .2), (.57, 1.215, .25), (-.57, 1.215, .25)][::-1], BULB)
    s.face([(-.59, .52, -.3), (.59, .52, -.3), (.59, 1.24, -.3), (-.59, 1.24, -.3)], CREAM)
    for y, z in ((.54, .02), (.88, -.06)):
        cube(s, (-.58, y - .015, -.28), (.58, y, z + .26), WHITE)
        x = -.5
        while x < .52:
            what = r.integers(3)
            if what == 0:
                for j in range(2):
                    for i in range(3 if x < .3 else 1):
                        bun(s, (x + i * .1, y, z + .16 - j * .11), .046, (AMBER, OAK, POT)[r.integers(3)], n)
                x += .32
            elif what == 1:
                turned(s, [(.1, 0), (.1, .006), (.09, .01)], (x + .06, y, z + .08), WHITE, n + 4)
                turned(s, [(.085, .01), (.088, .07), (.075, .085), (0, .088)], (x + .06, y, z + .08), (CREAM, INK, ROSE)[r.integers(3)], n + 4)
                for k in range(6 if fine else 0):
                    turned(s, [(.012, 0), (.015, .01), (0, .024)], (x + .06 + .06 * math.cos(k * TURN / 6), y + .085, z + .08 + .06 * math.sin(k * TURN / 6)), RED, 5)
                x += .24
            else:
                for j in range(3):
                    cube(s, (x + .01, y + j * .035, z), (x + .15, y + j * .035 + .032, z + .16), (AMBER, OAK)[j % 2])
                x += .2
    return s


def bun(s, centre, r, kind, n):
    turned(s, [(r * .8, 0), (r, r * .3), (r * .85, r * .75), (r * .4, r * 1.02), (0, r * 1.05)], centre, kind, n)


def cooler(fine=True):
    """A tall cabinet with a lit inside, drinks and milk in it, and a dark frame."""
    s, r, n = Shape(), dice(71), 7 if fine else 5
    for side in (-1, 1):
        box(s, (side * .57 - .03, 0, 0), (side * .57 + .03, 2.1, .6), INK, .006)
    box(s, (-.54, 0, 0), (.54, .22, .6), INK, .006)
    box(s, (-.6, 2.0, 0), (.6, 2.2, .62), GOODS, .006)
    s.face([(-.54, .22, .02), (.54, .22, .02), (.54, 2.0, .02), (-.54, 2.0, .02)], WHITE)
    for side in (-1, 1):
        cube(s, (side * .525 - .01, .24, .54), (side * .525 + .01, 1.98, .56), BULB)
    box(s, (-.014, .22, .57), (.014, 2.0, .6), INK, .003)
    tube(s, [(.05, .9, .63), (.05, 1.35, .63)], .009, METAL, 6)
    for y in (.24, .6, .96, 1.32, 1.66):
        cube(s, (-.53, y - .012, .04), (.53, y, .5), METAL)
        x = -.5
        while x < .47:
            kind, w, tall, what = MANY[r.integers(len(MANY))], .06 + .02 * r.random(), .19 + .07 * r.random(), r.integers(2)
            for _ in range(r.integers(2, 5)):
                if x + w > .52:
                    break
                if what and fine:
                    turned(s, [(w * .44, 0), (w * .44, tall * .6), (w * .2, tall * .8), (w * .2, tall), (0, tall)], (x + w / 2, y, .42), kind, n)
                else:
                    cube(s, (x, y, .1), (x + w * .93, y + tall, .45), kind)
                x += w
    return s


def gondola(fine=True):
    """A low shelf with two sides that stands free in the middle, seen from its end and its front."""
    s, r = Shape(), dice(81)
    box(s, (-.6, 0, -.36), (.6, .12, .36), INK, .004, True)
    cube(s, (-.6, .12, -.02), (.6, 1.35, .02), WHITE)
    for side in (-1, 1):
        cube(s, (side * .59 - .01, .12, -.34), (side * .59 + .01, 1.35, .34), WHITE)
    for y in (.14, .52, .9):
        for z0, z1 in ((.02, .34), (-.34, -.02)):
            cube(s, (-.58, y - .02, z0), (.58, y, z1), WHITE)
        x = -.56
        while x < .52:
            kind, w, tall = MANY[r.integers(len(MANY))], .07 + .06 * r.random(), .16 + .14 * r.random()
            band = (CREAM, INK, WHITE, AMBER)[r.integers(4)]
            for _ in range(r.integers(1, 5)):
                if x + w > .57:
                    break
                cube(s, (x, y, .05), (x + w * .94, y + tall, .31 - .03 * r.random()), kind)
                if fine:
                    cube(s, (x + .006, y + tall * .5, .31), (x + w * .94 - .006, y + tall * .75, .3115), band, False, False)
                x += w
            x += .01
    for k in range(5):
        cube(s, (-.52 + k * .22, 1.35, -.12), (-.36 + k * .22, 1.47 + .05 * (k % 2), .12), MANY[(k * 5) % 12])
    return s


def setting(fine=True):
    """A small table between two chairs, laid for somebody."""
    s, n = Shape(), 16 if fine else 8
    turned(s, [(.21, 0), (.2, .015), (.03, .04), (.022, .1), (.022, .7), (.05, .72), (.33, .725), (.34, .73), (.34, .752), (.33, .756), (0, .756)], (0, 0, 0), WOOD, n)
    for x, z in ((-.14, .05), (.13, -.08)):
        turned(s, [(.07, 0), (.068, .006), (.03, .008), (.026, .01), (.04, .05), (.043, .062), (.036, .062), (0, .044)], (x, .756, z), WHITE, 9)
    turned(s, [(.03, 0), (.034, .09), (.018, .12), (.018, .15), (0, .12)], (.03, .756, .14), SKY, 8)
    for side in (-1, 1):
        x, r = side * .55, .19
        turned(s, [(r, .44), (r + .006, .455), (r, .475), (0, .478)], (x, 0, 0), OAK, n)
        s.face([(x + r * math.cos(-TURN * k / n), .44, r * math.sin(-TURN * k / n)) for k in range(n)][::-1], OAK)
        for a in (.8, 2.35, 3.9, 5.5):
            c, q = math.cos(a), math.sin(a)
            tube(s, [(x + r * 1.02 * c, 0, r * 1.02 * q), (x + r * .85 * c, .44, r * .85 * q)], .014, OAK, 5 if fine else 3, False)
        for wide, high in ((.88, .44), (.55, .31)):
            tube(s, [(x + side * (r * .9 + .05 * (1 - t * t)), .46 + high * (1 - t ** 4), r * wide * t) for t in np.linspace(-1, 1, 11 if fine else 6)], .013, OAK, 5 if fine else 3, False)
    return s


def stool(fine=True):
    s, n = Shape(), 12 if fine else 7
    turned(s, [(.17, .7), (.18, .715), (.18, .75), (.165, .765), (0, .77)], (0, 0, 0), RED, n)
    turned(s, [(.2, 0), (.19, .015), (.03, .03), (.02, .06), (.02, .7)], (0, 0, 0), METAL, n)
    turned(s, [(.14, .24), (.148, .247), (.14, .254)], (0, 0, 0), METAL, n)
    return s


def foldtable(fine=True):
    """A low table with jumpers in piles, for the middle of the room."""
    s, r = Shape(), dice(91)
    box(s, (-.6, .7, -.36), (.6, .75, .36), WOOD, .006, True)
    for x in (-.55, .55):
        for z in (-.31, .31):
            box(s, (x - .025, 0, z - .025), (x + .025, .7, z + .025), WOOD, .004, True)
    for col in range(3):
        for z in (-.17, .17):
            kind = MANY[r.integers(len(MANY))]
            for k in range(r.integers(2, 7)):
                pile(s, -.38 + col * .38 + .01 * r.random(), .75 + k * .042, z, .145, .13, .04, kind, fine)
                if r.random() < .4:
                    kind = MANY[r.integers(len(MANY))]
    return s


def booktable(fine=True):
    """The same with books: piles and some that stand up."""
    s, r = Shape(), dice(93)
    box(s, (-.6, .68, -.36), (.6, .73, .36), WOOD, .006, True)
    for x in (-.55, .55):
        for z in (-.31, .31):
            box(s, (x - .025, 0, z - .025), (x + .025, .68, z + .025), WOOD, .004, True)
    for col in range(5):
        for z in (-.18, .16):
            kind, x = MANY[r.integers(len(MANY))], -.46 + col * .23
            n = r.integers(1, 8)
            for k in range(n):
                cube(s, (x - .075, .73 + k * .026, z - .105), (x + .075, .7545 + k * .026, z + .105), kind)
                cube(s, (x - .076, .7345 + k * .026, z - .1), (x + .076, .75 + k * .026, z + .1055), CREAM, False, False)
            if fine and n < 5:
                cube(s, (x - .07, .73 + n * .026, z - .03), (x + .07, .94 + n * .026, z - .01), MANY[r.integers(len(MANY))])
    return s


def menu():
    """A black board with lines in chalk, in a frame."""
    s, r = Shape(), dice(95)
    box(s, (-.58, 1.62, 0), (.58, 2.42, .025), WOOD, .006)
    s.face([(-.55, 1.65, .026), (.55, 1.65, .026), (.55, 2.39, .026), (-.55, 2.39, .026)], INK)
    for col in (-.5, .06):
        for row in range(7):
            y, x = 2.29 - row * .095, col
            end = col + .24 + .08 * r.random()
            while x < end:
                w = .02 + .045 * r.random()
                cube(s, (x, y, .026), (x + w, y + (.045 if row == 0 else .028), .027), CHALK, False, False)
                x += w + .012
            if row:
                cube(s, (col + .37, y, .026), (col + .43, y + .028, .027), AMBER, False, False)
    return s


def picture():
    """Two framed prints."""
    s = Shape()
    for x, y, w, h, kinds in ((-.28, 1.35, .22, .3, (SKY, AMBER, INK)), (.3, 1.45, .18, .24, (ROSE, TEAL, CREAM))):
        box(s, (x - w, y - h, 0), (x + w, y + h, .025), INK, .005)
        s.face([(x - w + .02, y - h + .02, .026), (x + w - .02, y - h + .02, .026), (x + w - .02, y + h - .02, .026), (x - w + .02, y + h - .02, .026)], CREAM)
        for k, kind in enumerate(kinds):
            n, r = 14, .1 - .022 * k
            s.face([(x + (-.05 + k * .05) + r * math.cos(TURN * j / n), y + (-.06 + k * .06) + r * math.sin(TURN * j / n), .0265 + k * .0004) for j in range(n)], kind)
    return s


def bench(fine=True):
    """Panelling up to the shoulder with a padded bench along it."""
    s = Shape()
    box(s, (-.6, 0, 0), (.6, 1.15, .03), WOOD, .002)
    for k in range(6):
        box(s, (-.58 + k * .2, .5, .03), (-.42 + k * .2, 1.06, .04), WOOD, .008)
    box(s, (-.6, 1.15, 0), (.6, 1.19, .06), WOOD, .004)
    box(s, (-.6, 0, .03), (.6, .4, .46), WOOD, .004)
    box(s, (-.6, .4, .03), (.6, .48, .5), RED, .025)
    box(s, (-.6, .52, .04), (.6, .9, .1), RED, .025)
    return s


def tree(fine=True):
    """A big plant in a pot on the floor."""
    s, r = Shape(), dice(97)
    turned(s, [(.14, 0), (.19, .34), (.175, .34), (0, .3)], (0, 0, 0), WHITE, 14 if fine else 8)
    for k in range(4):
        a, h = k * 1.7, .5 + .28 * k
        top = (.1 * math.cos(a), h + .3, .1 * math.sin(a))
        tube(s, [(0, .3, 0), (.05 * math.cos(a), h, .05 * math.sin(a)), top], .009, OAK, 5, False)
        bush(s, top, .3, 20 if fine else 9, r, high=1.0)
    return s


def card():
    """A price on a folded card, written with a pen. It stands at the front of a window."""
    s, r = Shape(), dice(101)
    s.face([(-.07, 0, -.2), (.07, 0, -.2), (.07, .1, -.225), (-.07, .1, -.225)], CREAM)
    s.face([(.07, 0, -.25), (-.07, 0, -.25), (-.07, .1, -.225), (.07, .1, -.225)], CREAM)
    for x, h in ((-.045, .05), (-.02, .05), (.005, .035), (.04, .045)):
        w = .008 + .006 * r.random()
        s.face([(x - w, .03, -.2065), (x + w, .03, -.2065), (x + w * .6, .03 + h, -.2065 - h * .25), (x - w * .6, .03 + h, -.2065 - h * .25)], INK)
    return s


def block(fine=True):
    """One low block with a bag on it, and shoes beside it."""
    s = Shape()
    box(s, (-.17, 0, -.7), (.17, .34, -.4), WHITE, .004)
    bag(s, (0, .34, -.55), GOODS)
    for x in (.3, .42):
        shoe(s, (x, 0, -.42), INK, fine)
    return s


def stars(fine=True):
    """Paper stars that hang at three heights with a lamp in each, as in every other Finnish window in winter."""
    s = Shape()
    for x, y, r, z in ((-.42, -.5, .15, -.5), (.05, -.8, .2, -.42), (.48, -.42, .12, -.55)):
        tube(s, [(x, 0, z), (x, y + r, z)], .0025, INK, 3, False)
        ring = [(x + (r if k % 2 == 0 else r * .45) * math.sin(TURN * k / 12), y + (r if k % 2 == 0 else r * .45) * math.cos(TURN * k / 12)) for k in range(12)]
        for a, b in zip(ring, ring[1:] + ring[:1]):
            for side in (1, -1):
                tri = [(x, y, z + side * r * .3), (*b, z), (*a, z)]
                s.face(tri if side > 0 else tri[::-1], CHALK if (ring.index(a) // 2) % 2 else BULB)
    return s


def arch(fine=True):
    """The wooden arch with seven candles that stands in windows from Advent on."""
    s, z = Shape(), -.42
    box(s, (-.34, 0, z - .05), (.34, .03, z + .05), OAK, .004)
    for k in range(7):
        x = -.27 + k * .09
        h = .1 + .16 * math.cos((k - 3) / 3 * 1.25)
        cube(s, (x - .012, .03, z - .012), (x + .012, h, z + .012), OAK)
        turned(s, [(.024, h), (.024, h + .012), (0, h + .012)], (x, 0, z), OAK, 8)
        turned(s, [(.009, h + .012), (.009, h + .1), (0, h + .1)], (x, 0, z), WHITE, 7)
        turned(s, [(.004, h + .1), (.0095, h + .115), (.006, h + .135), (0, h + .15)], (x, 0, z), BULB, 7)
    for a, b in zip(range(6), range(1, 7)):
        xs = [-.27 + k * .09 for k in (a, b)]
        hs = [.07 + .16 * math.cos((k - 3) / 3 * 1.25) for k in (a, b)]
        tube(s, [(xs[0], hs[0], z), (xs[1], hs[1], z)], .008, OAK, 5, False)
    return s


def sledge(fine=True):
    """A wooden sledge on end with a scarf over it, and a lantern."""
    s, z = Shape(), -.6
    for x in (-.17, .17):
        path = [(x, .02, z + .12), (x, .5, z), (x, .9, z - .1), (x, 1.02, z - .09), (x, 1.09, z - .02), (x, 1.07, z + .05)]
        tube(s, path, .015, OAK, 6 if fine else 4)
    for k in range(6):
        y = .16 + k * .13
        c = z + .12 - (y - .02) * .25 + .06
        box(s, (-.2, y, c - .012), (.2, y + .085, c + .008), OAK, .003, True)
    tube(s, [(-.17, 1.05, z + .04), (0, .9, z + .16), (.17, 1.05, z + .04)], .006, RED, 5, False)
    # The scarf.
    for x0, x1, low in ((-.13, -.02, .42), (.0, .1, .55)):
        s.face([(x0, low, z + .235), (x1, low, z + .235), (x1, .86, z + .11), (x0, .86, z + .11)], RED)
        for k in range(3):
            y = low + .06 + k * .07
            t = (y - low) / (.86 - low)
            s.face([(x0, y, z + .236 - .125 * t), (x1, y, z + .236 - .125 * t), (x1, y + .025, z + .233 - .125 * t), (x0, y + .025, z + .233 - .125 * t)], CREAM)
    x = .42
    box(s, (x - .07, 0, -.5), (x + .07, .02, -.36), INK, .003, True)
    for a in (-.06, .06):
        for b in (-.49, -.37):
            cube(s, (x + a - .006, .02, b - .006), (x + a + .006, .2, b + .006), INK)
    turned(s, [(.095, .2), (.03, .26), (.012, .28), (0, .28)], (x, 0, -.43), INK, 4 if not fine else 8)
    turned(s, [(.028, .02), (.028, .09), (0, .09)], (x, 0, -.43), WHITE, 9)
    turned(s, [(.005, .09), (.011, .11), (0, .14)], (x, 0, -.43), BULB, 7)
    return s


def tulips(fine=True):
    """Two vases of tulips, one tall and one low."""
    s, r = Shape(), dice(103)
    for x, z, h, kind, bloom, n in ((-.2, -.5, .3, SKY, ROSE, 11), (.22, -.42, .17, WHITE, AMBER, 8)):
        turned(s, [(.05, 0), (.085, h * .35), (.075, h * .75), (.045, h * .92), (.055, h), (.045, h - .01), (0, h - .02)], (x, 0, z), kind, 12 if fine else 7)
        for k in range(n):
            a, d = k * 2.4, .13 * math.sqrt((k + .5) / n)
            p = (x + d * math.cos(a), h + .2 - d * .4 + .05 * r.random(), z + d * math.sin(a))
            tube(s, [(x + d * .2 * math.cos(a), h - .02, z + d * .2 * math.sin(a)), p], .004, LEAF, 4, False)
            turned(s, [(.006, 0), (.021, .014), (.023, .034), (.013, .056), (.004, .058)], p, bloom, 8 if fine else 5)
        bush(s, (x, h - .02, z), .2, 7, r, high=1.1)
    return s


def satchel(fine=True):
    """Back to school: a rucksack, a globe and a jar of pencils on a pile of books."""
    s = Shape()
    box(s, (-.42, 0, -.62), (-.1, .4, -.44), GOODS, .04, True)
    box(s, (-.39, .05, -.44), (-.13, .2, -.38), RED, .02)
    box(s, (-.43, .27, -.45), (-.09, .42, -.425), GOODS, .012)
    for x in (-.34, -.18):
        cube(s, (x - .012, .16, -.424), (x + .012, .3, -.42), OAK)
    turned(s, [(.09, 0), (.08, .015), (.015, .03), (.012, .1)], (.12, 0, -.55), OAK, 12)
    turned(s, [(.13 * math.sin(math.pi * k / 8), .24 - .13 * math.cos(math.pi * k / 8)) for k in range(9)], (.12, 0, -.55), SKY, 14 if fine else 8)
    for k in range(5):
        cube(s, (.3, k * .024, -.5), (.46, .022 + k * .024, -.38), MANY[(k * 3) % 12])
    turned(s, [(.032, .12), (.036, .22), (.03, .22), (0, .14)], (.38, 0, -.44), INK, 9)
    for k in range(6):
        a = k * 1.1
        tube(s, [(.38 + .012 * math.cos(a), .15, -.44 + .012 * math.sin(a)), (.38 + .034 * math.cos(a), .3, -.44 + .034 * math.sin(a))], .004, MANY[k], 5)
    return s


def pumpkins(fine=True):
    """Three pumpkins and branches with leaves of autumn."""
    s, r, n = Shape(), dice(107), 20 if fine else 10
    for x, z, w, h, kind in ((-.2, -.5, .17, .22, AMBER), (.12, -.42, .11, .14, POT), (.32, -.58, .13, .2, AMBER)):
        rows = [(.35, .02), (.8, .12), (1, .42), (.93, .72), (.6, .93), (.15, .9)]
        rings = [[(x + w * q * (1 - .09 * (k % 2)) * math.cos(TURN * k / n), h * y, z + w * q * (1 - .09 * (k % 2)) * math.sin(TURN * k / n)) for k in range(n)] for q, y in rows]
        for a, b in zip(rings, rings[1:]):
            for k in range(n):
                s.face([a[(k + 1) % n], a[k], b[k], b[(k + 1) % n]], kind)
        tube(s, [(x, h * .88, z), (x + .01, h * 1.05, z), (x + .03, h * 1.12, z)], .012, LEAF, 5)
    turned(s, [(.05, 0), (.07, .2), (.05, .3), (.04, .3), (0, .1)], (-.5, 0, -.55), TEAL, 10)
    bush(s, (-.5, .3, -.55), .34, 14, r, POT, 1.2)
    bush(s, (-.5, .34, -.55), .3, 8, r, AMBER, 1.2)
    return s


def beach(fine=True):
    """Summer: a folding chair with striped cloth and a straw hat."""
    s = Shape()
    for x in (-.24, .24):
        tube(s, [(x, 0, -.35), (x, .9, -.75)], .014, OAK, 5)
        tube(s, [(x * .93, 0, -.78), (x * .93, .55, -.4)], .014, OAK, 5)
    for a, b in (((-.24, .9, -.75), (.24, .9, -.75)), ((-.23, .54, -.4), (.23, .54, -.4))):
        tube(s, [a, b], .014, OAK, 5)
    cloth = [(.9, -.74), (.62, -.68), (.42, -.6), (.36, -.52), (.42, -.45), (.54, -.4)]
    for k in range(7):
        x0, x1 = -.21 + k * .06, -.15 + k * .06
        for (ya, za), (yb, zb) in zip(cloth, cloth[1:]):
            s.face([(x0, yb, zb), (x1, yb, zb), (x1, ya, za), (x0, ya, za)], TEAL if k % 2 else CREAM)
    turned(s, [(.17, 0), (.17, .008), (.09, .014), (.085, .1), (.06, .12), (0, .125)], (.46, 0, -.45), AMBER, 16 if fine else 9)
    turned(s, [(.088, .02), (.087, .045)], (.46, 0, -.45), RED, 16 if fine else 9)
    return s


def globe(fine=True):
    s, n = Shape(), 14 if fine else 8
    tube(s, [(0, 0, 0), (0, -.55, 0)], .004, INK, 4, False)
    turned(s, [(.02, -.55), (.035, -.57), (.035, -.6)], (0, 0, 0), BRASS, n)
    turned(s, [(.13 * math.sin(math.pi * k / 7), -.73 - .13 * math.cos(math.pi * k / 7)) for k in range(8)], (0, 0, 0), BULB, n)
    return s


def cone(fine=True):
    s, n = Shape(), 16 if fine else 9
    tube(s, [(0, 0, 0), (0, -.7, 0)], .004, INK, 4, False)
    turned(s, [(.02, -.68), (.045, -.7), (.05, -.76), (.09, -.8), (.21, -.92), (.215, -.93), (.2, -.925), (.05, -.8)], (0, 0, 0), GOODS, n)
    turned(s, [(0, -.915), (.045, -.9), (.055, -.86), (.03, -.81)], (0, 0, 0), BULB, n)
    return s


def strip():
    """A lamp of 1.2 m under the ceiling, across the room."""
    s = Shape()
    for a, b in ((-.04, .04),):
        s.face([(a, -.075, -.6), (b, -.075, -.6), (b, -.075, .6), (a, -.075, .6)], BULB)
    for x in (-.04, .04):
        ring = [(x, -.075, -.6), (x, -.075, .6), (x, -.03, .6), (x, -.03, -.6)]
        s.face(ring if x < 0 else ring[::-1], BULB)
    s.face([(-.04, -.075, .6), (.04, -.075, .6), (.04, 0, .6), (-.04, 0, .6)], WHITE)
    cube(s, (-.05, -.03, -.62), (.05, 0, .62), WHITE)
    return s


def downlight():
    s = Shape()
    turned(s, [(.075, 0), (.075, -.012), (.055, -.014)], (0, 0, 0), WHITE, 12)
    s.face([(.055 * math.cos(TURN * k / 12), -.013, .055 * math.sin(TURN * k / 12)) for k in range(12)], BULB)
    return s


def shapes():
    """Each part with its levels of detail."""
    both = lambda make: (make(True), make(False))
    parts = {'room-boards': (room(BOARDS),), 'room-tiles': (room(TILES),)}
    for k in range(2):
        parts[f'shelf-books-{k}'] = (books(5 + k * 7), books(5 + k * 7, False))
        parts[f'shelf-food-{k}'] = (food(6 + k * 5), food(6 + k * 5, False))
    for name, make in {'shelf-jars': jars, 'shelf-bottles': bottles, 'shelf-boxes': boxes, 'shelf-folded': folded, 'shelf-plants': plants, 'shelf-shoes': shoes, 'shoesteps': shoesteps, 'eyesteps': eyesteps, 'shelf-frames': frames,
                       'wall-rail': rail, 'station': station, 'counter': counter, 'case': case, 'cooler': cooler, 'gondola': gondola, 'setting': setting, 'stool': stool,
                       'foldtable': foldtable, 'booktable': booktable, 'bench': bench, 'tree': tree, 'globe': globe, 'cone': cone, 'block': block,
                       'stars': stars, 'arch': arch, 'sledge': sledge, 'tulips': tulips, 'satchel': satchel, 'pumpkins': pumpkins, 'beach': beach}.items():
        parts[name] = both(make)
    for name, make in {'card': card, 'menu': menu, 'picture': picture, 'strip': strip, 'downlight': downlight}.items():
        parts[name] = (make(),)
    return parts
