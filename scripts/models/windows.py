"""Windows of Helsinki houses by age, from own measures. Nothing is copied from a drawing or a scan.

A window has one size here. The game moves its edges apart, as every bar runs straight between two corners.
x runs along the wall from the middle of the opening, y up from its sill, z out of the wall."""
import math

from shape import CLOTH, GLOW, INNER, LEAF, METAL, OUTER, PLASTER, POT, PUTTY, ROOM, TURN, WHITE, WOOD, Shape, box, outwards, put, rect, run, tube, turned

WIDE, HIGH = 1.3, 1.8
#: How high the arch of a window rises over its springing line.
RISE = .55
REACH = .22


def quarter(a, z, r, way=1, steps=3):
    """Points of a hollow or round corner in a moulding."""
    return [(a + r * math.cos(t), z + way * r * math.sin(t)) for t in (TURN / 4 * i / steps for i in range(steps + 1))]


def smooth(points, r=.004):
    """Round every bend of a profile by a small slant, which is what catches the light."""
    out = [points[0]]
    for a, b, c in zip(points, points[1:], points[2:]):
        for p, s in ((a, 1), (c, 1)):
            l = math.dist(b, p)
            t = min(r, l * .4) / l
            out.append((b[0] + (p[0] - b[0]) * t, b[1] + (p[1] - b[1]) * t))
    return out + [points[-1]]


#: Mouldings round an opening, from the wall at their outer edge to the edge of the opening.
MOULDS = {
    # A smooth, heavy band of plaster, rounded by many coats of paint.
    'jugend': smooth([(.15, -.004), (.15, .05), (.143, .062), (.02, .062), (.006, .052), (0, .036)], .008),
    # Fillet, hollow, broad fascia and a bead beside the opening. It stands far enough out to throw a shadow on the wall.
    'classic': [(.148, -.004), (.148, .088), (.138, .095), (.126, .095), (.122, .083), (.115, .07), (.106, .062), (.1, .06), (.098, .052),
                (.094, .052), (.04, .052), (.036, .043), (.031, .043), (.027, .053), (.019, .058), (.009, .055), (.003, .044), (0, .03)],
    'functional': smooth([(.012, -.002), (.004, .001), (0, -.006)], .003),
    'modern': [(.006, -.001), (0, -.006)],
    'timber': smooth([(.115, -.004), (.115, .024), (.105, .03), (.03, .03), (.024, .02), (.006, .02), (0, .014)], .004),
}


def leaf_frame(s, outline, z, wide, deep, kind, glass, putty, detail):
    """The wood round one pane of any outline, the putty and the pane. Gives how deep the pane lies."""
    pane = z - deep * .62
    front = [(0, z - deep), (0, z - .003), (-.003, z), (-(wide - .009), z), (-(wide - .003), z - .004), (-wide, z - .012), (-wide, pane)] if detail > 1 else \
        [(0, z - deep), (0, z), (-wide, z), (-wide, pane)]
    run(s, outline, front, kind)
    path, ways = outwards(outline)
    inside = [tuple(p - w * wide) for p, w in zip(path, ways)]
    if putty and detail > 1:
        run(s, inside, [(0, pane + .011), (-.01, pane)], PUTTY)
    s.face([(x, y, pane) for x, y in inside], glass)
    return pane


def casement(s, x0, y0, x1, y1, z, bars, wide=.044, deep=.038, kind=WOOD, glass=OUTER, bar=.022, putty=True, detail=2):
    """One leaf: stiles and rails with a bevel to the glass, putty in the angle, glazing bars, and the pane behind them."""
    pane = leaf_frame(s, rect(x0, y0, x1, y1), z, wide, deep, kind, glass, putty, detail)
    a, b, c, d = x0 + wide, y0 + wide, x1 - wide, y1 - wide
    ups, across = bars
    w = bar / 2
    for f in ups:
        x = a + (c - a) * f
        section(s, [(x, b), (x, d)], w, pane, z - .004, kind, detail)
    for f in across:
        y = b + (d - b) * f
        section(s, [(a, y), (c, y)], w, pane, z - .005, kind, detail)


def section(s, line, w, back, front, kind, detail):
    """A straight bar with slanting flanks."""
    (x0, y0), (x1, y1) = line
    l = math.hypot(x1 - x0, y1 - y0)
    ox, oy = (y1 - y0) / l, -(x1 - x0) / l
    profile = [(w, back), (w, back + .004), (w * .45, front), (-w * .45, front), (-w, back + .004), (-w, back)] if detail > 1 else [(w, back), (w * .6, front), (-w * .6, front), (-w, back)]
    rows = [[(x + ox * a, y + oy * a, z) for a, z in profile] for x, y in line]
    for a, b, c, d in zip(rows[0], rows[1], rows[1][1:], rows[0][1:]):
        s.face([a, b, c, d], kind)


def sill(s, wide, reach, z, detail=2, kind=METAL):
    """Folded sheet: it falls outwards, turns down over a drip edge and stands up at both ends."""
    w, back, fall = wide / 2, z, .2
    # It clears the edge of the wall and only then falls below the opening.
    top = lambda d: .004 - d * fall
    nose = reach
    rows = [(back, top(back) + .014), (back + .004, top(back) + .002), (nose - .004, top(nose)), (nose, top(nose) - .004), (nose, top(nose) - .03), (nose - .007, top(nose) - .034), (nose - .012, top(nose) - .029)]
    if detail < 2:
        rows = [rows[0], rows[2], rows[4], (nose - .02, top(nose) - .034)]
    for (z0, y0), (z1, y1) in zip(rows, rows[1:]):
        s.face([(-w, y1, z1), (w, y1, z1), (w, y0, z0), (-w, y0, z0)], kind)
    if detail > 1:
        for side in (-1, 1):
            # The upturn that keeps the rain from the end of the plaster.
            x, t = side * w, .0035
            lo, hi = sorted((x, x + side * t))
            base = [(back, top(back)), (nose, top(nose) - .03), (nose, top(nose) + .004), (nose - .012, top(nose) + .02), (back, top(back) + .024)]
            s.face([(hi, y, d) for d, y in base], kind)
            s.face([(lo, y, d) for d, y in base[::-1]], kind)
            for (d0, a), (d1, b) in zip(base, base[1:]):
                s.face([(lo, a, d0), (lo, b, d1), (hi, b, d1), (hi, a, d0)], kind)
        # Two seams with a clinched fold.
        for x in (-w * .36, w * .36):
            for a, b in ((back + .01, nose - .002),):
                s.face([(x - .004, top(a) + .001, a), (x - .004, top(b) + .001, b), (x, top(b) + .005, b), (x, top(a) + .005, a)], kind)
                s.face([(x, top(a) + .005, a), (x, top(b) + .005, b), (x + .004, top(b) + .001, b), (x + .004, top(a) + .001, a)], kind)
    return s


def hinge(s, x, y, z):
    tube(s, [(x, y - .045, z), (x, y + .045, z)], .0075, WOOD, 6)
    tube(s, [(x, y + .045, z), (x, y + .055, z)], [.005, .002], WOOD, 6)


def opening(kind, wide=WIDE, high=HIGH):
    return rect(-wide / 2, 0, wide / 2, high)


FAMILY = {
    # Depth of the frame behind the wall, then what divides the window.
    'jugend': dict(deep=.155, transom=.66, mullion=.5, reach=.06, extra=.17, bench=.1),
    'classic': dict(deep=.155, transom=None, mullion=.5, reach=.065, extra=.19, bench=.12),
    'functional': dict(deep=.075, transom=None, mullion=.745, reach=.035, extra=.06),
    'modern': dict(deep=.1, transom=None, mullion=.7, reach=.03, extra=.02),
    'timber': dict(deep=.02, transom=.68, mullion=.5, reach=.075, extra=.13),
}


def over(w, spring, rise, y, steps):
    """An arch from right to left, from the height `y` on."""
    start = math.asin(max(0, min(1, (y - spring) / rise)))
    return [(w * math.cos(a), spring + rise * math.sin(a)) for a in (start + (math.pi - 2 * start) * i / steps for i in range(steps + 1))]


def window(kind, detail=2, wide=WIDE, high=HIGH, arched=False):
    f, s = FAMILY[kind], Shape()
    w, h, z = wide / 2, high, -f['deep']
    mould = MOULDS[kind] if detail > 1 else thin(MOULDS[kind])
    steps = 28 if detail > 1 else 18
    head = over(w, h - RISE, RISE, h - RISE, steps) if arched else [(w, h), (-w, h)]
    # The moulding stands on the sill, so its line runs up one side, over the head and down the other.
    run(s, [(w, -.012), *head, (-w, -.012)], mould, PLASTER, closed=False)
    last = mould[-1][1]
    run(s, [(w, -.03), *head, (-w, -.03)], [(0, last), (0, z - .02)], PLASTER, closed=False, ends=False)
    if kind == 'timber':
        # A board with a small roof of its own over the head.
        box(s, (-w - .135, h + .112, -.004), (w + .135, h + .2, .034), PLASTER)
        s.face([(-w - .16, h + .2, .085), (w + .16, h + .2, .085), (w + .16, h + .232, -.004), (-w - .16, h + .232, -.004)], METAL)
        s.face([(-w - .16, h + .188, .085), (w + .16, h + .188, .085), (w + .16, h + .2, .085), (-w - .16, h + .2, .085)], METAL)
        s.face([(-w - .16, h + .188, -.004), (w + .16, h + .188, -.004), (w + .16, h + .188, .085), (-w - .16, h + .188, .085)], METAL)
    if kind == 'classic' and not arched:
        hood(s, w + .148, h + .146, detail)
    sill(s, 2 * w + f['extra'] * 2 if kind != 'modern' else 2 * w, f['reach'] + max(p[1] for p in mould), z - .004, detail)
    frame(s, kind, w, h, z, detail, arched and steps)
    return s


def ledge(s, w, line, kind=PLASTER):
    """A moulding from the wall and back to it, with its profile on both ends."""
    for (z0, y0), (z1, y1) in zip(line, line[1:]):
        s.face([(-w, y1, z1), (w, y1, z1), (w, y0, z0), (-w, y0, z0)], kind)
    for side in (-1, 1):
        ring = [(side * w, y, z) for z, y in line]
        s.face(ring[::-1] if side < 0 else ring, kind)


def bench(kind, detail=2):
    """The stone or plaster under the sheet of the sill, where nothing hangs below the window. Its foot draws back, so a dark line runs along it."""
    f, s = FAMILY[kind], Shape()
    w, out, high = WIDE / 2 + f['extra'] - .02, max(p[1] for p in MOULDS[kind]), f['bench']
    top, front = -.022, out + .034
    line = [(-.004, top), (front, top), (front, top - high * .45), (front - .012, top - high * .5), (front - .016, top - high * .62), (front - .05, top - high * .9), (front - .055, top - high), (-.004, top - high)]
    ledge(s, w, line if detail > 1 else [line[0], line[1], line[2], line[5], line[7]])
    return s


def hood(s, w, y, detail):
    """A small cornice over the head of the window, with sheet on top."""
    line = [(-.004, y + .085), (.15, y + .07), (.15, y + .046), (.138, y + .04), (.13, y + .026), (.112, y + .014), (.1, y + .01), (.1, y), (-.004, y)]
    ledge(s, w + .035, line if detail > 1 else [line[0], line[1], line[2], line[5], line[8]])


def thin(profile):
    """The same moulding with a third of its points, for a window across the street."""
    keep = [profile[0], max(profile, key=lambda p: p[1] + p[0] * .1), *profile[len(profile) // 2:-1:5], profile[-1]]
    out = []
    for p in sorted(set(keep), key=profile.index):
        out.append(p)
    return out


def frame(s, kind, w, h, z, detail, arch):
    """The wood in the opening. `arch` is the number of steps in its round head, if it has one."""
    f = FAMILY[kind]
    metal = kind == 'modern'
    edge = .036 if metal else .034
    # The box of the frame, of which a hand's breadth shows beside the leaves.
    spring = h - RISE
    run(s, [(-w, 0), (w, 0), *over(w, spring, RISE, spring, arch)] if arch else rect(-w, 0, w, h), [(0, z - .1), (0, z - .012), (-edge + .003, z - .012), (-edge, z - .015), (-edge, z - .05)], WOOD)
    x = -w + 2 * w * f['mullion']
    post, t = (.028 if metal else .024), spring if arch else f['transom'] and f['transom'] * h
    top = h - edge
    gap = .003
    lights = []
    if t:
        # A transom with a small drip moulding throws the rain off the lower leaves.
        y0, y1 = t - .028, t + .028
        rail = [(y0, z - .05), (y0, z + .004), (y0 + .004, z + .008), (y0 + .018, z + .01), (y0 + .026, z + .022), (y0 + .034, z + .022), (y1 - .008, z + .004), (y1, z + .001), (y1, z - .05)]
        if detail < 2:
            rail = [rail[0], rail[1], rail[5], rail[7], rail[8]]
        a = w - edge
        for (ya, za), (yb, zb) in zip(rail, rail[1:]):
            s.face([(-a, ya, za), (a, ya, za), (a, yb, zb), (-a, yb, zb)], WOOD)
        lights = [(edge, y0, 0)] if arch else [(edge, y0, 0), (y1, top, 1)]
        if arch:
            fanlight(s, kind, w - edge, spring, RISE - edge, y1, z, detail, arch)
    else:
        lights = [(edge, top, 0)]
    for y0, y1, upper in lights:
        halves = [(-w + edge, x, -1), (x, w - edge, 1)]
        for a, b, side in halves:
            small = b - a < .6 * w
            bars = {
                'jugend': (([.5], [.5]) if upper else ([], [])),
                'classic': ([], [.35, .68]),
                'functional': ([], [.3] if small else []),
                'modern': ([], []),
                'timber': ([], []) if upper else ([], [.5]),
            }[kind]
            inset = 0 if detail < 2 else gap
            casement(s, a + (inset if side < 0 else 0), y0 + inset, b - (inset if side > 0 else 0), y1 - inset, z, bars, wide=.05 if metal else .043, putty=not metal, detail=detail, bar=.02)
            if detail > 1 and not metal:
                out = a + .003 if side < 0 else b - .003
                for y in ([.14, .86] if y1 - y0 < 1 else [.1, .5, .9]):
                    hinge(s, out, y0 + (y1 - y0) * y, z + .003)
        if detail > 1 and not metal and kind != 'functional':
            # A half round strip covers the gap between the two leaves.
            strip = [(x + .017, z - .004), (x + .015, z + .008), (x + .007, z + .014), (x - .007, z + .014), (x - .015, z + .008), (x - .017, z - .004)]
            for (xa, za), (xb, zb) in zip(strip, strip[1:]):
                s.face([(xa, y0 + .004, za), (xa, y1 - .004, za), (xb, y1 - .004, zb), (xb, y0 + .004, zb)], WOOD)
    if detail:
        inner(s, w, spring - .02 if arch else h, z, x)
    # The niche in the wall behind the window opens a little into the room.
    a, b, back, front = w - .01, w + .07, z - .5, z - .1
    s.face([(-b, -.03, back), (b, -.03, back), (a, -.0, front), (-a, -.0, front)][::-1], WHITE)
    s.face([(-a, h, front), (a, h, front), (b, h + .03, back), (-b, h + .03, back)][::-1], WHITE)
    for side in (-1, 1):
        ring = [(side * a, 0, front), (side * a, h, front), (side * b, h + .03, back), (side * b, -.03, back)]
        s.face(ring if side < 0 else ring[::-1], WHITE)


def fanlight(s, kind, w, spring, rise, y, z, detail, steps):
    """The fixed light in an arch, with bars like the ribs of a fan or in small squares."""
    wide = .036
    pane = leaf_frame(s, over(w, spring, rise, y, steps), z, wide, .038, WOOD, OUTER, True, detail)
    low, a, b = y + wide, w - wide, rise - wide
    reach = lambda x: spring + b * math.sqrt(max(0, 1 - (x / a) ** 2))
    if kind == 'jugend':
        for x in (-.5 * a, 0, .5 * a):
            section(s, [(x, low), (x, reach(x))], .01, pane, z - .004, WOOD, detail)
        flat = low + (spring + b - low) * .5
        side = a * math.sqrt(1 - ((flat - spring) / b) ** 2)
        section(s, [(-side, flat), (side, flat)], .01, pane, z - .005, WOOD, detail)
        return
    hub = .17
    for i in range(1, 4):
        v = math.pi * i / 4
        c, n = math.cos(v), math.sin(v)
        far = 1 / math.sqrt((c / a) ** 2 + (n / b) ** 2)
        section(s, [(hub * c, low + hub * n), (far * c, spring + far * n)], .01, pane, z - .004, WOOD, detail)
    ring = [(hub * math.cos(math.pi * i / 12), low + hub * math.sin(math.pi * i / 12)) for i in range(13)]
    run(s, ring, [(.01, pane), (.005, z - .004), (-.005, z - .004), (-.01, pane)], WOOD, closed=False, ends=False)


def inner(s, w, h, z, x):
    """The second pane, a finger's length further in, in a plain white leaf of its own."""
    back = z - .1
    for a, b in ((-w + .02, x), (x, w - .02)):
        run(s, rect(a, .02, b, h - .02), [(0, back - .03), (0, back), (-.05, back), (-.05, back - .02)], WHITE)
        s.face([(a + .05, .07, back - .015), (b - .05, .07, back - .015), (b - .05, h - .07, back - .015), (a + .05, h - .07, back - .015)], INNER)


def curtain(side, level=0, wide=WIDE, high=HIGH, share=.3, folds=6, tied=False):
    """One length of cloth in soft folds, hung just inside the niche. The folds open towards the hem."""
    s, columns, rows = Shape(), folds * (2 if level else 6), (3 if level else 7) if tied else 1 if level else 3
    grid = []
    for j in range(rows + 1):
        v = j / rows
        y = high + .02 - v * (high - .03)
        # Tied back to the side at a third of its height, from where it falls straight, or simply hanging.
        reach = share * wide * ((1 - .62 * min(1, v / .6) ** 2.2 + .12 * max(0, v - .6)) if tied else 1 + .1 * v)
        row = []
        for i in range(columns + 1):
            u = i / columns
            t = u * folds * TURN + (TURN / 4 if level else 0)
            deep = (.016 + .02 * v) * (1 + .4 * math.sin(i * .9 + 2.1))
            bend = .22 * math.sin(3.1 * v + u * 9)
            row.append((side * (wide / 2 + .05 - reach * u), y, -.375 + deep * math.sin(t + bend) + .008 * math.sin(2 * t + 1.3)))
        grid.append(row)
    for a, b in zip(grid, grid[1:]):
        for i in range(columns):
            ring = [b[i], b[i + 1], a[i + 1], a[i]]
            s.face(ring if side < 0 else ring[::-1], CLOTH)
    return s


def blind(share=.45, wide=WIDE, high=HIGH):
    s, y = Shape(), high * (1 - share)
    w = wide / 2 - .03
    s.face([(-w, y, -.295), (w, y, -.295), (w, high, -.295), (-w, high, -.295)], CLOTH)
    box(s, (-w, y - .018, -.301), (w, y + .004, -.287), WHITE, .002)
    return s


def pot(s, x, z, r, h):
    turned(s, [(0, .008), (r * .72, .008), (r * .95, h * .82), (r * 1.06, h * .82), (r * 1.08, h), (r * .96, h), (r * .92, h * .86), (0, h * .86)], (x, 0, z), POT, 12)


def leaf(s, root, way, long, wide, droop, kind=LEAF, fold=.25):
    """A leaf of two halves that bends down along its rib."""
    x, y, z = root
    a, up = way
    rib = []
    for i in range(5):
        t = i / 4
        out = long * (math.cos(up) * t)
        rise = long * (math.sin(up) * t - droop * t * t)
        w = wide * math.sin(math.pi * min(1, .12 + t * .88)) ** .7
        rib.append(((x + math.cos(a) * out, y + rise, z + math.sin(a) * out), w))
    side = (-math.sin(a), math.cos(a))
    for s_ in (-1, 1):
        for (p, w), (q, v) in zip(rib, rib[1:]):
            edge = lambda c, w: (c[0] + side[0] * w * s_, c[1] + w * fold, c[2] + side[1] * w * s_)
            ring = [p, q, edge(q, v), edge(p, w)]
            s.face(ring if s_ < 0 else ring[::-1], kind)


def plant(kind, x=0, z=-.36):
    """What stands on the board inside: a rubber plant, a pelargonium or the leaves of a mother-in-law's tongue."""
    s = Shape()
    golden = TURN * .381966
    if kind == 0:
        pot(s, x, z, .075, .13)
        tube(s, [(x, .1, z), (x + .012, .3, z + .008), (x - .004, .52, z)], [.008, .007, .004], LEAF, 5)
        for i in range(13):
            t = i / 12
            leaf(s, (x + .005 * math.sin(i), .15 + .37 * t, z), (golden * i, .75 - .35 * (1 - t)), .19 - .05 * t, .042, .55)
    elif kind == 1:
        for k, dx in enumerate((-.15, .15)):
            pot(s, x + dx, z, .062, .105)
            for i in range(15):
                a, r = golden * i + k, .035 + .012 * i ** .75
                h = .13 + .09 * ((i * 7) % 5) / 4
                p = (x + dx + r * math.cos(a), h + .03, z + r * .8 * math.sin(a))
                n = [(p[0] + .031 * math.cos(b + a), p[1] + .012 * math.cos(b * 2), p[2] + .031 * math.sin(b + a)) for b in (TURN * j / 7 for j in range(7))]
                for u, v in zip(n, n[1:] + n[:1]):
                    s.face([p, v, u], LEAF)
            for i in range(3):
                a = golden * i * 2 + k
                top = (x + dx + .05 * math.cos(a), .29 + .035 * i, z + .04 * math.sin(a))
                tube(s, [(x + dx, .12, z), top], .0025, LEAF, 4, False)
                for j in range(9):
                    b, c = golden * j, .024
                    q = (top[0] + c * math.cos(b), top[1] + .016 * math.sin(j * 2.4), top[2] + c * math.sin(b))
                    e = .013
                    s.face([(q[0] - e, q[1] - e * .3, q[2] + e * .4), (q[0] + e, q[1] - e * .3, q[2] + e * .4), (q[0] + e, q[1] + e, q[2]), (q[0] - e, q[1] + e, q[2])], POT)
    else:
        pot(s, x, z, .085, .12)
        for i in range(9):
            a, r = golden * i, .012 + .014 * i ** .6
            leaf(s, (x + r * math.cos(a), .1, z + r * math.sin(a)), (a, 1.45 - .03 * i), .5 - .035 * ((i * 5) % 7), .026, .02, fold=.5)
    return s


def lamp(x=0, z=-.38):
    """A small lamp on the board, with a shade of paper."""
    s = Shape()
    turned(s, [(0, .012), (.055, .012), (.058, .004), (.05, .02), (.014, .035), (.02, .09), (.028, .13), (.012, .19), (.007, .23)], (x, 0, z), WHITE, 12)
    turned(s, [(.115, .2), (.072, .37)], (x, 0, z), GLOW, 16)
    turned(s, [(.07, .37), (.113, .2)], (x, 0, z), GLOW, 16)
    return s


def candles(x=0, z=-.32):
    """Seven electric candles on a bridge of wood, which most Finnish windows have in December."""
    s = Shape()
    box(s, (x - .2, 0, z - .025), (x + .2, .022, z + .025), WHITE, .004, True)
    for side in (-1, 1):
        a, b = (x + side * .195, .02), (x, .2)
        section(s, [a, b] if side < 0 else [b, a], .011, z - .012, z + .012, WHITE, 1)
    for i in range(7):
        u = (i - 3) / 3
        h = .035 + .165 * (1 - abs(u)) + .012
        turned(s, [(.011, h - .01), (.013, h + .004), (.0065, h + .004), (.0065, h + .06), (0, h + .062)], (x + u * .185, 0, z), WHITE, 7)
        turned(s, [(0, h + .06), (.007, h + .07), (.0055, h + .083), (0, h + .098)], (x + u * .185, 0, z), GLOW, 6)
    return s


def star(x=0, y=1.25, z=-.32):
    """A folded paper star with a lamp inside, hung in the window for the dark weeks."""
    s, long, short = Shape(), .24, .095
    ring = [((long if i % 2 == 0 else short) * math.sin(TURN * i / 14), (long if i % 2 == 0 else short) * math.cos(TURN * i / 14)) for i in range(14)]
    for sign in (1, -1):
        for (a, b), (c, d) in zip(ring, ring[1:] + ring[:1]):
            tri = [(x, y, z + sign * .06), (x + c, y + d, z), (x + a, y + b, z)]
            s.face(tri if sign > 0 else tri[::-1], GLOW)
    tube(s, [(x, y + long, z), (x, HIGH, z)], .002, WHITE, 4, False)
    return s


def plug():
    """A sheet as large as an arched opening. The game puts it over the wall there, as that has no hole."""
    s, w = Shape(), WIDE / 2 + .03
    s.face([(x, y, .012) for x, y in [(-w, 0), (w, 0), *over(w, HIGH - RISE, RISE + .03, HIGH - RISE, 28)]], ROOM)
    return s


LOOKS = {
    age: dict(parts=['window-'+age, 'curtain'], eye=(1.6, 1.2, 2.6), aim=(0, .9, 0), fov=40) for age in FAMILY
}


def shapes():
    parts = {}
    for age in FAMILY:
        put(parts, 'window-'+age, window(age), window(age, 1))
    for age in ('jugend', 'classic'):
        put(parts, f'window-{age}-arched', window(age, arched=True), window(age, 1, arched=True))
        put(parts, 'bench-'+age, bench(age), bench(age, 1))
    put(parts, 'plug-arched', plug())
    put(parts, 'curtain', *(curtain(-1, level).join(curtain(1, level)) for level in (0, 1)))
    put(parts, 'gathered', *(curtain(-1, level, tied=True, share=.44).join(curtain(1, level, tied=True, share=.44)) for level in (0, 1)))
    put(parts, 'blind', blind())
    for i in range(3):
        put(parts, f'plant-{i}', plant(i))
    put(parts, 'inside-lamp', lamp())
    put(parts, 'inside-candles', candles())
    put(parts, 'inside-star', star())
    return parts
