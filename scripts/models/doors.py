"""Street doors of Helsinki houses by age, from own measures. The threshold lies at y = 0 and the wall at z = 0."""
import math

from shape import BRASS, DOOR, METAL, OUTER, PLASTER, STONE, TURN, WHITE, Shape, box, rect, run, tube
from windows import section, smooth, thin

WIDE, HIGH, DEEP = 1.5, 2.6, .24

#: A panel seen from its frame: a bead, a groove and a slope up to a flat field.
FIELD = [(0, 0), (-.004, .007), (-.012, .009), (-.02, .003), (-.024, -.014), (-.032, -.016), (-.07, -.004), (-.074, -.001)]
FLAT = [(0, 0), (-.003, .004), (-.012, .004), (-.016, -.012)]


def leaf(s, x0, y0, x1, y1, z, rows, stile=.105, kind=DOOR, detail=2, thick=.05):
    """One leaf of framed work. `rows` lists what fills it from the bottom up: height share, then a panel or glass with its bars."""
    b = .003
    run(s, rect(x0, y0, x1, y1), [(0, z - thick), (0, z - b), (-b, z)], kind)
    a, c = x0 + stile, x1 - stile
    left = y1 - y0 - stile * (1.6 + 1 + .8 * (len(rows) - 1))
    s.face([(x0 + b, y0 + b, z), (a, y0 + b, z), (a, y1 - b, z), (x0 + b, y1 - b, z)], kind)
    s.face([(c, y0 + b, z), (x1 - b, y0 + b, z), (x1 - b, y1 - b, z), (c, y1 - b, z)], kind)
    y, last = y0 + stile * 1.6, y0 + b
    for i, (share, what) in enumerate(rows):
        top = y + left * share
        s.face([(a, last, z), (c, last, z), (c, y, z), (a, y, z)], kind)
        if what == 'panel':
            shape = FIELD if detail > 1 else FLAT
            run(s, rect(a, y, c, top), [(p, z + q) for p, q in shape], kind)
            e, d = -shape[-1][0], z + shape[-1][1]
            s.face([(a + e, y + e, d), (c - e, y + e, d), (c - e, top - e, d), (a + e, top - e, d)], kind)
        else:
            pane = z - .022
            run(s, rect(a, y, c, top), [(0, z), (-.004, z + .006), (-.012, z + .004), (-.018, pane)], kind)
            s.face([(a, y, pane), (c, y, pane), (c, top, pane), (a, top, pane)], OUTER)
            ups, across = what
            for k in range(1, ups):
                x = a + (c - a) * k / ups
                section(s, [(x, y), (x, top)], .011, pane, z, kind, detail)
            for k in range(1, across):
                h = y + (top - y) * k / across
                section(s, [(a, h), (c, h)], .011, pane, z, kind, detail)
        y, last = top + stile * .8, top
    s.face([(a, last, z), (c, last, z), (c, y1 - b, z), (a, y1 - b, z)], kind)


def plate(s, x0, y0, x1, y1, z, kind=BRASS, out=.003):
    box(s, (x0, y0, z), (x1, y1, z + out), kind, .0015)


def pull(s, x, y0, y1, z, kind=BRASS, r=.011, out=.062):
    """A long upright handle on two feet."""
    tube(s, [(x, y0, z + out), (x, y1, z + out)], r, kind, 8)
    for y in (y0 + .07, y1 - .07):
        tube(s, [(x, y, z), (x, y, z + out)], r * .75, kind, 6, False)
        turned_out(s, x, y, z, [(.02, 0), (.02, .004), (r * .8, .008)], kind)


def turned_out(s, x, y, z, profile, kind, sides=10):
    """A rosette: (radius, height) turned round a line that comes out of the wall."""
    rings = [[(x + r * math.cos(TURN * k / sides), y + r * math.sin(TURN * k / sides), z + h) for k in range(sides)] for r, h in profile]
    for a, b in zip(rings, rings[1:]):
        for k in range(sides):
            j = (k + 1) % sides
            s.face([a[k], a[j], b[j], b[k]], kind)
    s.face(rings[-1], kind)


def lever(s, x, y, z, side, kind=BRASS):
    """A plate with a lever and a lock."""
    plate(s, x - .02, y - .12, x + .02, y + .1, z, kind, .004)
    tube(s, [(x, y, z), (x, y, z + .045), (x + side * .012, y, z + .055), (x + side * .115, y - .004, z + .055), (x + side * .125, y - .004, z + .045)], .009, kind, 7)
    turned_out(s, x, y - .075, z + .004, [(.012, 0), (.011, .004), (.004, .005)], kind, 8)


def door(kind, detail=2, wide=WIDE, high=HIGH):
    s = Shape()
    w, h, z = wide / 2, high, -DEEP if kind != 'timber' else -.05
    # The sides and the head of the opening.
    side = PLASTER if kind != 'classic' else STONE
    run(s, [(w, 0), (w, h), (-w, h), (-w, 0)], [(0, 0), (0, z - .05)], side, closed=False, ends=False)
    f = .05
    run(s, [(w, 0), (w, h), (-w, h), (-w, 0)], [(0, z - .05), (0, z + .004), (-.006, z + .01), (-f + .012, z + .01), (-f, z), (-f, z - .05)], DOOR, closed=False)
    # A worn threshold of granite with a brush mat of steel in front of the leaves.
    box(s, (-w, -.02, z - .06), (w, .012, .03), STONE, .008)
    a, y0 = w - f, .014
    if kind in ('jugend', 'classic', 'timber'):
        top = h * .79
        run(s, [(a, top), (-a, top)], [(-.03, z), (-.03, z + .018), (-.02, z + .026), (.012, z + .018), (.02, z + .006), (.02, z)], DOOR, closed=False)
        rows = {
            'jugend': [(.44, 'panel'), (.56, (2, 3))],
            'classic': [(.3, 'panel'), (.16, 'panel'), (.54, 'panel')],
            'timber': [(.42, 'panel'), (.58, 'panel')],
        }[kind]
        for d in (-1, 1):
            x0, x1 = sorted((d * .0015, d * (a - .002)))
            leaf(s, x0, y0, x1, top - .022, z, rows, .1, detail=detail)
            if detail > 1 and kind != 'timber':
                plate(s, x0 + .02, y0 + .02, x1 - .02, y0 + .15, z)
        light(s, -a, top + .03, a, h - f, z, {'jugend': 6, 'classic': 3, 'timber': 4}[kind], 2 if kind == 'jugend' else 1, detail)
        if detail > 1:
            # A strip covers the joint of the two leaves.
            strip = [(.022, z), (.02, z + .01), (.01, z + .018), (-.01, z + .018), (-.02, z + .01), (-.022, z)]
            for (xa, za), (xb, zb) in zip(strip, strip[1:]):
                s.face([(xa, y0, za), (xa, top - .024, za), (xb, top - .024, zb), (xb, y0, zb)], DOOR)
            if kind == 'timber':
                lever(s, .055, 1.02, z, 1)
            else:
                pull(s, .072, .82, 1.32, z)
                turned_out(s, .072, 1.45, z, [(.019, 0), (.018, .005), (.006, .007)], BRASS)
    else:
        # A wide leaf beside a narrow pane.
        metal = kind == 'modern'
        x = a - wide * .27
        stile = .075 if metal else .1
        rows = [(1, (1, 1))] if metal else [(.2, 'panel'), (.8, (1, 1))]
        leaf(s, -a + .002, y0, x - .002, h - f - .003, z, rows, stile, detail=detail)
        run(s, [(x, y0), (x, h - f)], [(-.0, z - .02), (.0, z + .004), (.04, z + .004), (.04, z - .02)], DOOR, closed=False)
        leaf(s, x + .04, y0, a, h - f, z - .008, rows, .05, detail=detail)
        if detail > 1:
            pull(s, x - .05, .75 if metal else .86, 1.75 if metal else 1.3, z, METAL if metal else BRASS, .014 if metal else .011)
            plate(s, -a + .02, y0 + .015, x - .02, y0 + .11 if metal else y0 + .15, z, METAL)
            turned_out(s, x - .05, 1.42 if not metal else .66, z, [(.019, 0), (.018, .005), (.006, .007)], METAL)
    # The stairway behind the glass, with its lamp on the ceiling.
    n, back = z - .06, z - 1.6
    b = w + .35
    for ring, k in (
        ([(-b, 0, n), (b, 0, n), (b, 0, back), (-b, 0, back)], STONE),
        ([(-b, h, back), (b, h, back), (b, h, n), (-b, h, n)], WHITE),
        ([(-b, 0, n), (-b, 0, back), (-b, h, back), (-b, h, n)], WHITE),
        ([(b, 0, back), (b, 0, n), (b, h, n), (b, h, back)], WHITE),
        ([(-b, 0, back), (b, 0, back), (b, h, back), (-b, h, back)], WHITE),
    ):
        s.face(ring, k)
    return s


def light(s, x0, y0, x1, y1, z, ups, across, detail):
    """The panes over a door."""
    pane = z - .03
    run(s, rect(x0, y0, x1, y1), [(0, z), (-.03, z), (-.036, z - .008), (-.036, pane)], DOOR)
    a, b, c, d = x0 + .036, y0 + .036, x1 - .036, y1 - .036
    s.face([(a, b, pane), (c, b, pane), (c, d, pane), (a, d, pane)], OUTER)
    for k in range(1, ups):
        x = a + (c - a) * k / ups
        section(s, [(x, b), (x, d)], .011, pane, z - .004, DOOR, detail)
    for k in range(1, across):
        y = b + (d - b) * k / across
        section(s, [(a, y), (c, y)], .011, pane, z - .004, DOOR, detail)


def surround(kind, detail=2, wide=WIDE, high=HIGH):
    """Stone round the door, which only old houses have."""
    s = Shape()
    w, h = wide / 2, high
    if kind == 'classic':
        post = [(.22, -.01), (.22, .05), (.214, .056), (.2, .056), (.196, .046), (.186, .04), (.05, .04), (.044, .034), (.04, .034), (.03, .046), (.012, .046), (0, .036), (0, 0)]
        run(s, [(w, .32), (w, h), (-w, h), (-w, .32)], post if detail > 1 else thin(post), STONE, closed=False)
        for d in (-1, 1):
            x0, x1 = sorted((d * (w - .0), d * (w + .235)))
            box(s, (x0, 0, -.01), (x1, .32, .07), STONE, .012 if detail > 1 else 0)
            # A console carries each end of the ledge.
            side = [(0, 0), (.05, .015), (.075, .06), (.07, .12), (.09, .17), (.14, .2), (.15, .24)]
            x = d * (w + .13)
            console(s, x, h + .2, .05, .13, side)
        ledge(s, w + .3, h + .44, [(0, 0), (.09, 0), (.1, .012), (.15, .02), (.2, .05), (.215, .055), (.215, .085), (.225, .09), (.225, .11), (0, .135)])
        box(s, (-w - .22, h + .215, -.01), (w + .22, h + .44, .035), STONE, .006 if detail > 1 else 0)
    else:
        # Rough blocks with a round edge, and a wide lintel.
        for d in (-1, 1):
            y = 0
            for i, tall in enumerate((.52, .44, .48, .42, .5, .36)):
                if y >= h:
                    break
                top = min(h, y + tall)
                out = .34 if i % 2 == 0 else .25
                x0, x1 = sorted((d * w, d * (w + out)))
                box(s, (x0, y + .004, -.01), (x1, top - .004, .062 + .01 * (i % 2)), STONE, .022 if detail > 1 else 0)
                y = top
        n = 5
        for i in range(n):
            u, v = -1 + 2 * i / n, -1 + 2 * (i + 1) / n
            tall = .34 + .1 * (1 - abs(u + v) / 2)
            box(s, (u * (w + .3) + .003, h, -.01), (v * (w + .3) - .003, h + tall, .07 + .014 * (i % 2)), STONE, .022 if detail > 1 else 0)
    return s


def ledge(s, half, y, profile, kind=STONE):
    """A moulded shelf with returned ends: (out of the wall, height)."""
    rows = [[(-half - z, y + h, 0), (-half - z, y + h, z), (half + z, y + h, z), (half + z, y + h, 0)] for z, h in smooth(profile, .003)]
    for a, b in zip(rows, rows[1:]):
        for k in range(3):
            s.face([a[k], a[k + 1], b[k + 1], b[k]], kind)


def console(s, x, y, half, tall, side, kind=STONE):
    """A bracket cut from a board: `side` is its outline from the foot up, (out of the wall, height)."""
    line = [(z, y + h) for z, h in side]
    for (z0, h0), (z1, h1) in zip(line, line[1:]):
        s.face([(x - half, h0, z0), (x + half, h0, z0), (x + half, h1, z1), (x - half, h1, z1)], kind)
    for (z0, h0), (z1, h1) in zip(line, line[1:]):
        for d in (-1, 1):
            ring = [(x + d * half, h0, 0), (x + d * half, h0, z0), (x + d * half, h1, z1), (x + d * half, h1, 0)]
            s.face(ring[::-1] if d > 0 else ring, kind)
