"""What stands on every pavement. Each part has its foot at the origin, and its face looks towards negative X as a stop does,
or towards positive Z as a sign does."""
import math

from kit import box, lathe, mesh, move, prism, sheet, tube

LOOKS = {
    'bin': dict(parts=['bin'], eye=(-1.05, 1.42, .95), aim=(0, .56, 0), fov=40),
    'bin-top': dict(parts=['bin'], eye=(-.62, 1.3, .3), aim=(0, .86, 0), fov=38),
    'sign': dict(parts=['sign-disc'], eye=(.45, .3, -.9), aim=(0, 0, 0), fov=44),
    'triangle': dict(parts=['sign-triangle'], eye=(-.45, .3, -1.1), aim=(0, .05, 0), fov=44),
    'signal': dict(parts=['signal'], eye=(-.95, -.55, 1.5), aim=(0, 0, .2), fov=40),
    'walk': dict(parts=['signal-walk', 'signal-bracket'], eye=(.7, .25, .85), aim=(0, 0, .12), fov=42),
    'button': dict(parts=['button'], eye=(.25, .12, .5), aim=(0, 0, .05), fov=36),
    'display': dict(parts=['display'], eye=(-.85, -.5, 1.5), aim=(0, 0, 0), fov=44),
    'case': dict(parts=['timetable'], eye=(-.35, .1, .7), aim=(0, 0, .05), fov=36),
    'flag': dict(parts=['flag-end', 'flag-rail', 'flag-clamp'], eye=(-.9, .35, 1.3), aim=(0, 0, 0), fov=48),
    'mast': dict(parts=['mast-foot'], eye=(-1.1, 1.25, 2.1), aim=(0, .75, 0), fov=48),
    'clamp': dict(parts=['mast-clamp'], eye=(-.4, .2, .5), aim=(0, 0, 0), fov=36),
    'stop': dict(parts=['stop-post'], eye=(-.6, .75, 1.1), aim=(0, .45, 0), fov=48),
    'post': dict(parts=['signal-post'], eye=(-.5, .85, 1.2), aim=(0, .5, 0), fov=48),
}
REACH = .35
TAU = 2*math.pi


def around(r, angle, y=0.):
    return (r*math.cos(angle), y, r*math.sin(angle))


def rubbed(o, much):
    """Say by hand where hands and brushes take the colour off. The kit would spread the wear of a corner over the whole face beside it."""
    if 'wear' not in o.data.attributes:
        o.data.attributes.new('wear', 'FLOAT', 'POINT')
    for v, row in zip(o.data.vertices, o.data.attributes['wear'].data):
        row.value = much(v.index, v.co)
    return o


def bar(path, wide, thick, material, soft=.0016):
    """A flat bar along points of (radius, height), standing upright and looking outwards along X."""
    w, t = wide/2, thick/2
    # Three millimetres from an edge its paint is whole again.
    ring = [(t, -w+soft), (t, -w+soft+.003), (t, w-soft-.003), (t, w-soft), (t-soft, w), (-t+soft, w), (-t, w-soft), (-t, -w+soft), (-t+soft, -w), (t-soft, -w)]
    rows = []
    for i, (r, y) in enumerate(path):
        a, b = path[max(i-1, 0)], path[min(i+1, len(path)-1)]
        far = math.hypot(b[0]-a[0], b[1]-a[1])
        out = ((b[1]-a[1])/far, -(b[0]-a[0])/far)
        rows.append([(r+out[0]*u, y+out[1]*u, -v) for u, v in ring])
    n = len(ring)
    points = [p for row in rows for p in row]
    faces = [(j*n+i, j*n+(i+1) % n, (j+1)*n+(i+1) % n, (j+1)*n+i) for j in range(len(rows)-1) for i in range(n)]
    faces += [tuple(range(n-1, -1, -1)), tuple(range((len(rows)-1)*n, len(rows)*n))]
    return rubbed(mesh(points, faces, material, 'bar'), lambda i, _: (i % n in (0, 3))*.85)


def dome(at, out, r, material, steps=8):
    """The head of a rivet or a bolt."""
    return lathe([(r, 0), (r*.86, r*.36), (r*.5, r*.58), (0, r*.66)], material, out, at, steps)


def nut(at, out, r, material):
    return lathe([(r, 0), (r, r*.75), (r*.82, r*.92), (0, r*.92)], material, out, at, 6)


def patch(outline, r, angle, y, material, lift=.0008):
    """Something thin stuck to a round wall. The outline is in metres to the right and up."""
    points = []
    for u, v in outline:
        points.append(around(r+lift, angle-u/r, y+v))
    middle = around(r+lift, angle, y)
    n = len(points)
    return mesh([middle, *points], [(0, i+1, (i+1) % n+1) for i in range(n)], material, 'patch')


def torn(w, h, seed, n=6):
    """A sticker of w by h metres that somebody tried to pull off: one corner is gone."""
    out = []
    corners = [(-w/2, -h/2), (w/2, -h/2), (w/2, h/2), (-w/2, h/2)]
    for k, (a, b) in enumerate(zip(corners, corners[1:]+corners[:1])):
        for i in range(n):
            t = i/n
            rough = .035*math.sin(9.1*(k*n+i)+seed) if k in (seed % 4, (seed+1) % 4) else 0
            x, y = a[0]+(b[0]-a[0])*t, a[1]+(b[1]-a[1])*t
            gone = max(0, 1-math.hypot(x-corners[(seed+1) % 4][0], y-corners[(seed+1) % 4][1])/(.45*w))*.4
            out.append((x*(1-gone+rough), y*(1-gone+rough)))
    return out


SLATS = 22
WALL = [(.189, .085), (.2, .14), (.205, .3), (.2065, .52), (.2065, .7), (.213, .775), (.2235, .83)]


def bin_near():
    parts = []
    # A cast foot on a plate, screwed to the ground.
    parts.append(lathe([(.172, -.05), (.172, .008), (.169, .012), (.128, .014), (.118, .03), (.114, .075), (.15, .088), (0, .09)],
                       'iron', steps=36))
    for i in range(4):
        parts.append(nut(around(.15, TAU*(i+.5)/4, .012), (0, 1, 0), .0105, 'zinc'))
    # The drum inside, dark behind the slats.
    parts.append(lathe([(0, .088), (.178, .088), (.186, .096), (.1905, .3), (.192, .7), (.196, .79)], 'drum', steps=40))
    for i in range(SLATS):
        parts.append(move(bar(WALL, .041, .0052, 'paint'), turn=-360*i/SLATS))
    # Two hoops hold the slats, with a rivet on each.
    for y, r in ((.17, .2035), (.715, .2095)):
        hoop = [(r, y-.014), (r+.0042, y-.0125), (r+.0048, y), (r+.0042, y+.0125), (r, y+.014)]
        parts.append(lathe(hoop, 'paint', steps=44))
        for i in range(SLATS):
            a = TAU*i/SLATS
            parts.append(dome(around(r+.0044, a, y), around(1, a), .0058, 'zinc', 7))
    # A rolled rim.
    parts.append(lathe([(.2235+.0095*math.cos(t), .834+.0095*math.sin(t)) for t in (math.pi*(-.5+1.5*i/7) for i in range(8))]
                       + [(.205, .834), (.196, .8)], 'paint', steps=44))
    # The bag is folded over the rim. It hangs in creases, and its hem goes up and down.
    n = 96

    def crease(a, deep):
        return deep*(.5*math.sin(17*a+1.3)+.32*math.sin(31*a+.4)+.18*math.sin(53*a+2.2))
    rows = []
    for k, (r, y) in enumerate([(.2365, .752), (.2385, .775), (.2375, .8), (.2365, .826), (.2325, .8445), (.2225, .848), (.2115, .842),
                                (.2, .815), (.186, .77), (.168, .72), (.12, .692), (.06, .684), (.0005, .682)]):
        deep = [.0052, .005, .0036, .0016, .0009, .001, .0022, .0046, .0075, .0105, .012, .008, 0][k]
        hem = [1, .55, .2][k] if k < 3 else 0
        rows.append([around(r+crease(a, deep), a, y+hem*(.024*math.sin(2*a+.7)+.012*math.sin(5*a+1)+.006*math.sin(11*a)+.003*math.sin(29*a))
                            + (crease(a, .012) if 8 < k < 12 else 0)) for a in (-TAU*i/n for i in range(n))])
    parts.append(sheet(rows, 'bag', round_=True, name='bag'))
    # What people threw in last: two cups and a crushed carton.
    for x, z, tip, turn in ((-.075, .05, 62, 20), (.05, -.06, 38, 200)):
        cup = lathe([(0, .004), (.026, .004), (.0275, 0), (.036, .086), (.0378, .0885), (.036, .091), (.0345, .088), (.027, .01)], 'paper', steps=22)
        lid = lathe([(.0385, .083), (.0388, .092), (.034, .099), (0, .097)], 'black', steps=22)
        for o in (cup, lid):
            parts.append(move(move(move(o, by=(0, -.045, 0)), turn=tip, axis='X'), by=(x, .728, z), turn=turn))
    parts.append(move(move(box((0, 0, 0), (.14, .045, .1), 'card', .004), turn=28, axis='Z'), by=(.075, .725, .075), turn=37))
    # Three straps carry the lid.
    for i in range(3):
        strap = bar([(.2, .69), (.2, .8), (.1985, .875), (.1995, .962), (.207, .972)], .034, .005, 'paint')
        parts.append(move(strap, turn=-(360*i/3+38)))
        for y in (.725, .755):
            parts.append(dome(around(.2165, TAU*i/3+math.radians(38), y), around(1, TAU*i/3+math.radians(38)), .0062, 'zinc', 8))
    # A spun lid: a lip that turns down, a groove where water stands, and a low crown.
    lid = [(.196, .968), (.226, .966), (.2375, .9615), (.2405, .957), (.2435, .9595), (.2445, .967), (.2425, .976), (.234, .984),
           (.226, .9865), (.219, .9855), (.213, .987), (.19, .9985), (.15, 1.0115), (.105, 1.0195), (.082, 1.0215), (.079, 1.0195), (.0765, 1.0135)]
    parts.append(rubbed(lathe(lid, 'lid', steps=48), lambda _, p: .8*(math.hypot(p.x, p.z) > .2415)+.5*(.0785 < math.hypot(p.x, p.z) < .0795)))
    # For cigarettes: a steel plate with holes, sunk into the crown.
    parts.append(lathe([(.0765, 1.0135), (.074, 1.0155), (.0705, 1.0145), (0, 1.0145)], 'steel', steps=40))
    for ring, count in ((.0, 1), (.021, 6), (.042, 12), (.06, 16)):
        for i in range(count):
            hole = lathe([(.0052, .0003), (0, .0003)], 'hole', at=around(ring, TAU*i/max(count, 1), 1.0145), steps=9)
            parts.append(hole)
    # The door: a post on either side of the slats that open, two hinges and a lock for a three-sided key.
    door = math.radians(180-16)
    side = door-math.radians(66)
    for y in (.27, .62):
        parts.append(tube([around(.2165, side, y-.032), around(.2165, side, y+.032)], .0085, 'zinc', 10))
        parts.append(tube([around(.2165, side, y-.0015), around(.2165, side, y+.0015)], .0098, 'drum', 10))
    plate = [(-.021, -.036), (.021, -.036), (.024, -.033), (.024, .033), (.021, .036), (-.021, .036), (-.024, .033), (-.024, -.033)]
    lock = math.radians(180+30)
    base = [(around(.2085, lock-u/.2085, .49+v)) for u, v in plate]
    out = around(1, lock)
    parts.append(prism(base, tuple(.0065*c for c in out), 'zinc', bevel=.0012))
    parts.append(lathe([(.0125, 0), (.0125, .0035), (.0108, .005), (.0085, .005), (.008, .001), (0, .001)], 'steel', out, around(.2148, lock, .497), 20))
    parts.append(lathe([(.0052, 0), (.0052, .0042), (0, .0042)], 'drum', out, around(.2157, lock, .497), 3))
    # A plate with a sign, bent to the wall, and what others stuck on it.
    sign = math.radians(180-8)
    w, h, r = .062, .082, .2135
    face = [[around(r, sign-u/r, .555+v) for u in (-w+2*w*i/10 for i in range(11))] for v in (-h, h)]
    parts.append(sheet(face, 'plate', name='plate'))
    edge = [around(r-.0005, sign-u/r, .555+v) for u, v in [(-w, -h), (0, -h), (w, -h), (w, 0), (w, h), (0, h), (-w, h), (-w, 0), (-w, -h)]]
    parts.append(tube(edge, .0022, 'zinc', 6))
    # Somebody drops something into a basket: own drawing, no words.
    mark = r+.0004
    parts.append(patch([(-.03, -.052), (.03, -.052), (.038, .002), (-.038, .002)], mark, sign, .555, 'white'))
    parts.append(patch([(-.021, -.043), (.021, -.043), (.027, -.006), (-.027, -.006)], mark, sign, .555, 'plate', .0014))
    parts.append(patch([(-.012, -.011), (.012, -.011), (.012, .011), (-.012, .011)], mark, sign+.03, .59, 'white'))
    parts.append(patch([(-.0125, .0), (0, -.019), (.0125, .0)], mark, sign+.03, .572, 'white'))
    parts.append(patch(torn(.05, .034, 3), mark, sign-.12, .502, 'sticker-red', .0022))
    parts.append(patch(torn(.044, .044, 6), .2137, math.radians(180+62), .6, 'sticker-white', .0016))
    parts.append(patch(torn(.036, .024, 9), .2137, math.radians(180+63), .604, 'sticker-black', .0024))
    parts.append(patch(torn(.058, .03, 5), .2137, math.radians(70), .45, 'sticker-yellow', .0016))
    lid_sticker = [(.128+x*.6, 1.0172-(.0105*(x*.6+.0)/.03 if x else 0), z) for x, z in torn(.05, .05, 11)]
    n = len(lid_sticker)
    parts.append(mesh([(.128, 1.0175, 0), *lid_sticker], [(0, (i+1) % n+1, i+1) for i in range(n)], 'sticker-white', 'lid sticker'))
    return parts


# From here on +Z is towards those who read a sign, and +X to their right.

FRONT = (0, 0, 1)
UP = (0, 1, 0)


def loop(w, h, r, n=4):
    """A rectangle with round corners, anticlockwise as its readers see it."""
    out = []
    for k, (x, y) in enumerate(((w/2-r, h/2-r), (r-w/2, h/2-r), (r-w/2, r-h/2), (w/2-r, r-h/2))):
        out += [(x+r*math.cos(a), y+r*math.sin(a)) for a in (math.pi/2*(k+i/n) for i in range(n+1))]
    return out


def ring(r, n, turn=0., y=0.):
    return [(r*math.cos(turn+TAU*i/n), y+r*math.sin(turn+TAU*i/n)) for i in range(n)]


def hull(levels, material, at=(0, 0, 0), front=True, back=True):
    """A skin over outlines of equally many points, each with its depth, from the back to the front."""
    x, y, z = at
    rows = [[(x+u, y+v, z+d) for u, v in outline] for outline, d in levels]
    n = len(rows[0])
    points = [p for row in rows for p in row]
    faces = [(j*n+i, j*n+(i+1) % n, (j+1)*n+(i+1) % n, (j+1)*n+i) for j in range(len(rows)-1) for i in range(n)]
    faces += [tuple(range(n-1, -1, -1))]*back+[tuple(range((len(rows)-1)*n, len(rows)*n))]*front
    return mesh(points, faces, material, 'hull')


def casing(w, h, back, front, r, material, at=(0, 0, 0), soft=.006, taper=0.):
    """A box with round corners and soft edges at both ends. Its back can be smaller."""
    made = hull([(loop(w-taper-2*soft, h-taper-2*soft, r), back), (loop(w-taper-.6*soft, h-taper-.6*soft, r), back+.3*soft),
                 (loop(w-taper, h-taper, r), back+soft), (loop(w, h, r), front-soft), (loop(w-.6*soft, h-.6*soft, r), front-.3*soft),
                 (loop(w-2*soft, h-2*soft, r), front)], material, at)
    n = len(loop(w, h, r))
    return rubbed(made, lambda i, _: .75*(i//n in (1, 4)))


def band(r, y, high, material, ears=True, n=20, bolt=.0052):
    """A clamp of two halves around a post, with ears at both sides and a bolt through each."""
    parts = [lathe([(r, y-high/2), (r+.003, y-high/2+.0012), (r+.0036, y), (r+.003, y+high/2-.0012), (r, y+high/2)], material, steps=n)]
    for s in (-1, 1) if ears else ():
        for z in (-.0052, .0052):
            parts.append(box((s*(r+.0135), y, z), (.026, high*.9, .0038), material, .001, 1))
        parts.append(nut((s*(r+.016), y, .0072), FRONT, bolt, 'zinc'))
        parts.append(nut((s*(r+.016), y, -.0072), (0, 0, -1), bolt, 'zinc'))
        parts.append(tube([(s*(r+.016), y, -.013), (s*(r+.016), y, .015)], bolt*.52, 'zinc', 6))
    return parts


def foot(r, wide, material='zinc', bolts=4):
    """A plate on the ground with bolts, and the weld around the post."""
    parts = [casing(wide, wide, 0, .012, .018, material, soft=.002)]
    parts[0] = move(move(parts[0], turn=-90, axis='X'), by=(0, .002, 0))
    parts.append(lathe([(r+.012, .013), (r+.008, .019), (r, .026)], material, steps=20))
    for i in range(bolts):
        a = TAU*(i+.5)/bolts
        x, z = (wide/2-.026)*math.copysign(1, math.cos(a)), (wide/2-.026)*math.copysign(1, math.sin(a))
        parts += [lathe([(.0165, .014), (.0165, .0165), (0, .0165)], 'zinc', at=(x, 0, z), steps=14), nut((x, .0165, z), UP, .011, 'zinc'),
                  tube([(x, .02, z), (x, .038, z)], .0058, 'zinc', 8)]
    return parts


def post(r, high, bottom=-.1, material='zinc', sides=20):
    cap = [(r, high-.004), (r+.003, high-.003), (r+.0035, high+.006), (r*.9, high+.013), (r*.5, high+.019), (0, high+.021)]
    return [lathe([(r, bottom), (r, high)], material, steps=sides), lathe(cap, 'black', steps=sides)]


def sign(outline, inner, rails, spot):
    """The back of a sign: sheet metal with a folded rim, two rails and the clamps that hold them to the post. The game paints
    the face, 4 cm in front of the middle of the post."""
    n = len(outline)
    rim = [(outline, .0385), (outline, .0312), (inner, .0306), (inner, .0358)]
    # Seen from behind it goes around the rim and over the sheet.
    parts = [hull(rim[::-1], 'alu', front=False, back=False)]
    parts.append(mesh([(x, y, .0358) for x, y in inner], [tuple(range(n-1, -1, -1))], 'alu', 'sheet'))
    parts.append(hull([(outline, .0372), (outline, .0388)], 'alu', back=False))
    for y, half in rails:
        # A rail with an open slot along it, in which the clamps slide.
        for v in (-.0125, .0125):
            parts.append(box((0, y+v, .0322), (2*half, .0095, .0078), 'alu', .0012, 1))
        parts.append(box((0, y, .0346), (2*half, .016, .003), 'alu', 0))
        for s in (-1, 1):
            parts.append(dome((s*(half-.02), y, .0286), (0, 0, -1), .0052, 'zinc'))
        parts += band(.0305, y, .03, 'zinc')
    x, y = spot
    parts.append(mesh([(x+u, y+v, .0353) for u, v in ((-.03, -.018), (-.03, .018), (.03, .018), (.03, -.018))], [(0, 1, 2, 3)], 'sticker-white', 'label'))
    parts.append(mesh([(x+.01+u, y+.055+v, .0353) for u, v in reversed(torn(.055, .042, 4))], [tuple(range(24))], 'sticker-black', 'label'))
    return parts


def visor(x, y, z, r, long, n=18):
    """A hood over a lens: longest at the top and open below."""
    rows = []
    for depth, out in ((0, 0), (1, 0), (1, .0032), (0, .0032)):
        row = []
        for i in range(n+1):
            a = math.radians(-38+256*i/n)
            reach = long*(.42+.58*max(0, math.sin(a)*.5+.5))
            row.append((x+(r+out)*math.cos(a), y+(r+out)*math.sin(a), z+depth*reach))
        rows.append(row)
    # From inside, over the front edge, back along the outside.
    return sheet([list(reversed(row)) for row in rows], 'black')


def lens(x, y, z, r, material):
    """Coloured glass with rings pressed into it, a little hollow so that the light of the game lies in front of it."""
    profile = [(r, -.001)]
    rings = 7
    for i in range(rings):
        a = r*(1-i/rings)
        profile += [(a-.0008, -.0022), (a-r/rings*.5, -.0046), (a-r/rings+.0006, -.0024)]
    profile = profile[:-1]+[(0, -.004)]
    return lathe(profile, material, FRONT, (x, y, z), 24)


def signal(step, r, tall, wide, out, lenses):
    """One case for each light, joined with rubber, each with a door, a hinge and a wing screw."""
    parts = []
    n = len(lenses)
    high = tall/n
    for k, colour in enumerate(lenses):
        y = (n-1)/2*step-k*step
        parts.append(casing(wide, high-.006, max(out-.2, .088), out-.034, .028, 'paint', (0, y, 0), .008, .03))
        parts.append(casing(wide+.004, high-.004, out-.032, out-.011, .03, 'black', (0, y, 0), .004))
        parts.append(lathe([(r+.0145, 0), (r+.0135, .006), (r+.004, .007), (r+.001, .001), (r, -.001)], 'rubber', FRONT, (0, y, out-.0105), 28))
        parts.append(lens(0, y, out-.0095, r+.001, 'lens-'+colour))
        parts.append(visor(0, y, out-.009, r+.0135, .2 if step > .2 else .12))
        for s in (-1, 1):
            parts.append(tube([(-wide/2-.004, y+s*high*.3-.012, out-.033), (-wide/2-.004, y+s*high*.3+.012, out-.033)], .0048, 'black', 8))
        parts.append(box((wide/2+.006, y, out-.03), (.009, .022, .012), 'black', .002, 1))
    for y in (tall/2-.003, -tall/2+.003):
        parts.append(lathe([(.034, 0), (.034, .007), (.026, .01), (0, .01)], 'black', (0, math.copysign(1, y), 0), (0, y, out-.12), 16))
    return parts


def bracket(out):
    """From a clamp on the post to the end of a case."""
    parts = band(.0565, 0, .042, 'zinc', bolt=.0065)
    parts.append(tube([(0, 0, .055), (0, 0, out-.12)], .0135, 'zinc', 12))
    parts.append(lathe([(.024, 0), (.024, .008), (.0135, .012)], 'zinc', FRONT, (0, 0, .059), 14))
    parts.append(tube([(.02, -.012, .05), (.035, -.03, .08), (.03, -.015, out-.12)], .0045, 'rubber', 6))
    return parts


def button():
    """For those on foot: a yellow case with a round button, a raised arrow and a lamp. Its foot is its middle."""
    parts = band(.0565, .07, .02, 'zinc')+band(.0565, -.07, .02, 'zinc')
    parts.append(casing(.098, .22, .05, .118, .02, 'signal-yellow', soft=.006))
    parts.append(casing(.078, .078, .117, .121, .012, 'black', (0, -.045, 0), .0015))
    parts.append(lathe([(.029, 0), (.029, .004), (.026, .0062), (.024, .0062), (.0235, .003), (.0225, .003), (.0215, .0085), (.012, .0105), (0, .011)],
                       'steel', FRONT, (0, -.045, .121), 24))
    arrow = [(-.009, .03), (.009, .03), (.009, .062), (.021, .062), (0, .088), (-.021, .062), (-.009, .062)]
    parts.append(prism([(x, y, .1178) for x, y in arrow], (0, 0, .0032), 'black', .0008, 1))
    parts.append(lathe([(.0062, 0), (.005, .0026), (0, .0034)], 'lens-red', FRONT, (0, .008, .118), 12))
    return parts


def shaft(r, high, door=.62):
    """The post of a signal: a foot, a small door for the cables and a seam."""
    parts = foot(r, .24)+post(r, high)
    parts.append(hull([(loop(.062, .19, .012), 0), (loop(.062, .19, .012), .004), (loop(.057, .185, .011), .0055)], 'zinc', (0, door, r-.0025)))
    for y in (door-.07, door+.07):
        parts.append(lathe([(.0062, 0), (.0062, .0025), (.0025, .003), (0, .001)], 'steel', FRONT, (0, y, r+.003), 10))
    parts.append(patch(torn(.052, .036, 7), r, math.radians(52), 1.38, 'sticker-white', .001))
    parts.append(patch(torn(.04, .04, 2), r, math.radians(118), 1.52, 'sticker-red', .001))
    parts.append(patch(torn(.045, .022, 12), r, math.radians(200), 1.45, 'sticker-black', .001))
    return parts


def stop_post(high):
    """The pole of a stop, up to the lower edge of its flag."""
    r = .047
    parts = [lathe([(r, -.05), (r, high)], 'pole', steps=28)]
    parts.append(lathe([(.142, -.05), (.142, .006), (.139, .0095), (.075, .017), (.066, .026), (.0615, .06), (.0615, .19), (.058, .1975), (r, .2)], 'iron', steps=32))
    for i in range(6):
        parts.append(nut(around(.114, TAU*i/6, .0125), UP, .0105, 'zinc'))
    for y in (.196,):
        parts.append(lathe([(.0625, y-.03), (.0625, y-.012)], 'zinc', steps=28))
    # Bands of reflecting tape, for cars that turn in the dark.
    for y in (1.02, 1.09):
        parts.append(lathe([(r+.0006, y-.022), (r+.0006, y+.022)], 'white', steps=28))
    parts.append(patch(torn(.05, .05, 8), r, math.radians(100), 1.24, 'sticker-yellow', .001))
    parts.append(patch(torn(.056, .03, 3), r, math.radians(20), 1.3, 'sticker-white', .001))
    return parts


def case():
    """A case for the timetable, .3 by .234 m of paper behind glass. The paper lies 5.4 cm in front of the middle of the post."""
    w, h = .334, .268
    parts = [hull([(loop(w, h, .012), .05), (loop(w, h, .012), .068), (loop(w-.004, h-.004, .011), .0705), (loop(w-.028, h-.028, .005), .0705),
                   (loop(w-.03, h-.03, .004), .068), (loop(w-.03, h-.03, .004), .0545)], 'pole', front=False)]
    parts.append(prism([(-w/2-.006, h/2-.002, .048), (-w/2-.006, h/2+.018, .048), (-w/2-.006, h/2+.004, .086), (-w/2-.006, h/2-.002, .086)][::-1],
                       (w+.012, 0, 0), 'pole', .0015, 1))
    for y in (-.08, .08):
        parts += band(.0475, y, .024, 'zinc')
        parts.append(tube([(-w/2-.003, y-.016, .064), (-w/2-.003, y+.016, .064)], .0048, 'zinc', 8))
    parts.append(lathe([(.0078, 0), (.0078, .0022), (.0062, .003), (.004, .003), (.0036, .0006), (0, .0006)], 'steel', FRONT, (w/2-.0075, 0, .0702), 14))
    return parts


def flag_end():
    """The tube at one side of the flag, at the origin, and the caps that close it."""
    parts = [lathe([(.0165, -.474), (.0165, .474)], 'pole', steps=16)]
    for s in (-1, 1):
        parts.append(lathe([(.0165, 0), (.018, .001), (.018, .008), (.012, .013), (0, .0145)], 'black', (0, s, 0), (0, s*.473, 0), 16))
        parts.append(dome((.0, s*.4, .0163), FRONT, .0048, 'zinc'))
        parts.append(dome((.0, s*.4, -.0163), (0, 0, -1), .0048, 'zinc'))
    return parts


def flag_rail():
    """A metre of the frame over the flag, to be made as wide as it is: a cap that sheds rain, and lips over both faces."""
    cap = [(.045, .4625), (.045, .47), (.03, .4825), (0, .487), (-.03, .4825), (-.045, .47), (-.045, .4625)]
    parts = [sheet([[(x, y, z) for z, y in cap] for x in (-.5, .5)], 'pole', closed=False)]
    # The sheet metal between the two prints.
    parts.append(box((0, 0, 0), (1, .93, .066), 'pole', 0))
    low = [(.0405, -.4625), (.0405, -.473), (.0, -.477), (-.0405, -.473), (-.0405, -.4625)]
    parts.append(sheet([[(x, y, z) for z, y in reversed(low)] for x in (-.5, .5)], 'pole'))
    return parts


def flag_clamp():
    parts = [lathe([(.047, -.52), (.056, -.518), (.058, -.5), (.058, -.482), (.05, -.476)], 'zinc', steps=24)]
    for s in (-1, 1):
        parts.append(box((s*.075, -.4855, 0), (.09, .012, .05), 'zinc', .002, 1))
        parts.append(nut((s*.1, -.4915, 0), (0, -1, 0), .0075, 'zinc'))
        parts.append(nut((s*.0, -.501, s*.058), (0, 0, s), .0075, 'zinc'))
    return parts


def display():
    """The small display. Its middle is the origin, and the picture of the game lies at z .079."""
    w, h = 1.086, .602
    parts = [hull([(loop(w-.05, h-.05, .02), -.074), (loop(w-.012, h-.012, .024), -.066), (loop(w, h, .026), -.05), (loop(w, h, .026), .07),
                   (loop(w-.004, h-.004, .025), .0755), (loop(w-.012, h-.012, .022), .078), (loop(.95, .54, .006), .078), (loop(.946, .536, .005), .074),
                   (loop(.924, .516, .003), .0735)], 'pole', front=False)]
    # A hood with a lip where the drops gather.
    roof = [(-.08, .305), (-.08, .318), (.13, .318), (.152, .309), (.154, .297), (.1515, .297), (.1495, .306), (.128, .3135), (.079, .3135), (.079, .305)]
    parts.append(prism([(-w/2-.012, y, z) for z, y in roof], (w+.024, 0, 0), 'pole', .0012, 1))
    for s in (-1, 1):
        side = [(.07, .305), (.07, -.24), (.09, -.235), (.146, .3), (.146, .305)]
        fin = prism([(s*(w/2+.0085), y, z) for z, y in (side if s < 0 else side[::-1])], (s*.003, 0, 0), 'pole')
        parts.append(fin)
        for y in (-.27, 0, .27):
            parts.append(lathe([(.0072, 0), (.0068, .003), (.004, .0034), (.0036, .001), (0, .001)], 'steel', FRONT, (s*(w/2-.034), y, .0772), 10))
    # Slots for the warm air behind, a door with two locks, and the arms to the post.
    for k in range(7):
        parts.append(box((-.3, -.12+.018*k, -.0745), (.2, .007, .003), 'hole', 0))
        parts.append(box((.3, -.12+.018*k, -.0745), (.2, .007, .003), 'hole', 0))
    for s in (-1, 1):
        parts.append(lathe([(.0125, 0), (.0125, .004), (.009, .005), (.0085, .001), (0, .001)], 'zinc', (0, 0, -1), (s*.41, .2, -.073), 14))
    parts.append(lathe([(.016, 0), (.016, .016), (.0125, .022), (.0125, .03), (.007, .034)], 'black', (0, -1, 0), (.12, -.3, -.02), 12))
    parts.append(tube([(.12, -.325, -.02), (.118, -.36, -.026), (.095, -.385, -.05), (.06, -.38, -.08), (.03, -.36, -.095)], .0062, 'rubber', 8))
    return parts


def mast_foot():
    """The first metre and a half of a pole for the contact wire: a plate on eight bolts, ribs, a door and a number."""
    parts = [lathe([(.265, -.05), (.265, .02), (.26, .026), (.17, .027)], 'iron', steps=36)]
    for i in range(8):
        x, y, z = around(.224, TAU*(i+.5)/8, .027)
        parts += [lathe([(.027, 0), (.027, .005), (0, .005)], 'zinc', at=(x, y, z), steps=16), nut((x, y+.005, z), UP, .021, 'zinc'),
                  nut((x, y+.022, z), UP, .0195, 'zinc'), tube([(x, y+.03, z), (x, y+.062, z)], .0115, 'zinc', 8)]
        rib = [around(.137, 0, .027), around(.245, 0, .027), around(.245, 0, .04), around(.143, 0, .2), around(.137, 0, .2)]
        rib = prism([(p[0], p[1], -.005) for p in rib], (0, 0, .01), 'mast', .0015, 1)
        parts.append(move(rib, turn=-360*i/8))
    parts.append(lathe([(.155, .026), (.148, .034), (.1425, .04)], 'mast', steps=36))
    r = .1375
    door = [loop(.115, .4, .02, 5), loop(.115, .4, .02, 5), loop(.107, .392, .018, 5)]
    bent = []
    for outline, out in zip(door, (-.002, .0055, .0078)):
        bent.append([around(r+out, math.pi/2-u/r, .82+v) for u, v in outline])
    n = len(bent[0])
    points = [p for row in bent for p in row]
    parts.append(mesh(points, [(j*n+i, j*n+(i+1) % n, (j+1)*n+(i+1) % n, (j+1)*n+i) for j in range(2) for i in range(n)]+[tuple(range(2*n, 3*n))], 'mast', 'door'))
    for y in (.67, .97):
        parts.append(lathe([(.0115, 0), (.0115, .003), (.0085, .0045), (.005, .0045), (.0045, .001), (0, .001)], 'steel', FRONT, (0, y, r+.0065), 12))
    parts.append(patch([(-.05, -.035), (.05, -.035), (.05, .035), (-.05, .035)], .1325, math.pi/2, 1.72, 'white', .002))
    for k, x in enumerate((-.03, -.01, .01, .03)):
        parts.append(patch([(x-.0035-.003*(k % 2), -.02), (x+.0035, -.02), (x+.0035, .02), (x-.0035, .02)], .1325, math.pi/2, 1.72, 'black', .0035))
    parts.append(patch(torn(.07, .05, 5), .1335, math.radians(35), 1.5, 'sticker-red', .0012))
    parts.append(patch(torn(.05, .05, 9), .1335, math.radians(150), 1.42, 'sticker-white', .0012))
    parts.append(patch(torn(.1, .14, 13), .1335, math.radians(250), 1.55, 'paper', .0012))
    return parts


def mast_tube():
    """The tapered tube itself, one metre high for the game to stretch."""
    return [lathe([(.143, -.02), (.143, 0), (.077, 1)], 'mast', steps=28), lathe([(.077, 1), (.05, 1.004), (0, 1.0055)], 'mast', steps=28)]


def mast_clamp():
    """Two halves around the pole with four bolts and an eye for the wire. The game makes it as thick as the pole is there."""
    r = .1
    parts = [lathe([(r-.002, -.042), (r+.006, -.042), (r+.0085, -.039), (r+.0085, .039), (r+.006, .042), (r-.002, .042)], 'zinc', steps=18)]
    for s in (-1, 1):
        for z in (-.0095, .0095):
            parts.append(box((s*(r+.026), 0, z), (.044, .08, .008), 'zinc', 0))
        for y in (-.022, .022):
            parts += [nut((s*(r+.03), y, .0135), FRONT, .0105, 'zinc'), nut((s*(r+.03), y, -.0135), (0, 0, -1), .0105, 'zinc')]
    return parts


def shapes():
    square = loop(.6, .6, .03, 5)
    triangle, corner = [], math.radians(-90)
    for k in range(3):
        a = corner+TAU*k/3
        for i in range(6):
            b = a-math.pi/3+2*math.pi/3*i/5
            triangle.append((.46*math.cos(a)+.03*math.cos(b), .06+.46*math.sin(a)+.03*math.sin(b)))
    small = [(x*.95, .06+(y-.06)*.95) for x, y in triangle]
    eight = ring(.4, 8, math.pi/8)
    parts = {
        'bin': [bin_near()],
        'sign-disc': [sign(ring(.32, 36), ring(.306, 36), ((-.13, .25), (.13, .25)), (-.13, -.02))],
        'sign-square': [sign(square, loop(.572, .572, .02, 5), ((-.17, .26), (.17, .26)), (-.15, -.03))],
        'sign-triangle': [sign(triangle, small, ((.0, .19), (.2, .3)), (-.1, .09))],
        'sign-octagon': [sign(eight, [(x*.96, y*.96) for x, y in eight], ((-.17, .28), (.17, .28)), (-.15, -.03))],
        'sign-post': [foot(.03, .17)+post(.03, 2.8, sides=16)],
        'sign-post-tall': [foot(.03, .17)+post(.03, 3.72, sides=16)],
        'signal': [signal(.29, .105, .92, .29, .3, ('red', 'amber', 'green'))],
        'signal-walk': [signal(.25, .095, .52, .25, .24, ('red', 'green'))],
        'signal-bracket': [bracket(.24)],
        'signal-post': [shaft(.056, 3.47)],
        'button': [button()],
        'stop-post': [stop_post(2.41)],
        'stop-post-tall': [stop_post(2.77)],
        'timetable': [case()],
        'flag-end': [flag_end()],
        'flag-rail': [flag_rail()],
        'flag-clamp': [flag_clamp()],
        'display': [display()],
        'mast-foot': [mast_foot()],
        'mast-tube': [mast_tube()],
        'mast-clamp': [mast_clamp()],
    }
    for o in {o.name: o for levels in parts.values() for level in levels for o in level}.values():
        if 'wear' not in o.data.attributes:
            rubbed(o, lambda *_: 0)
    return parts
