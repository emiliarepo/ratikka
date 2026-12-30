"""The Artic from outside. Numbers are metres from the tip of a cab end, with Z aft and Y up from the rail."""
import math

from artic_skin import EDGE, HALF, STRAIGHT, TURN, along, narrow, nose, side
from kit import box, copy, drape, lathe, mesh, mirrored, move, outward, patch, plate, rect, rounded, sheet, span, tube

REACH = .5
GREYS = {'white': (.8, .4), 'glass': (.05, .12), 'black': (.025, .15), 'rubber': (.03, .7), 'edge': (.05, .6), 'grey': (.35, .4), 'guard': (.09, .6), 'shoulder': (.62, .3), 'dome': (.42, .35),
         'steel': (.5, .25), 'mirror': (.8, .15), 'light': (.9, .3), 'amber': ((.9, .35, .03), .3), 'dark': (.04, .5), 'fin': (.3, .4), 'lower': ((.0, .42, .4), .35), 'belt': ((.0, .42, .4), .35), 'green': ((.2, .9, .4), .3), 'screen': (.05, .12), 'plastic': (.03, .4),
         'reflector': ((.8, .25, .02), .3), 'metal': (.25, .4), 'deck': (.3, .5), 'case': (.45, .4)}
SIDE = (.9, .75, -.45)
#: Two rows of lamps on the side, one overhead and one before the front, turned to follow it.
STRIPS = (6, 1.2, .12), (6, 3.2, .12), (5, 5.2, .15), (1.5, 6.5, .2), (-5, 5.2, .15)
LOOKS = {
    'lamp': dict(parts=['headlamp'], eye=(.2, .1, -.42), aim=(0, 0, .01), fov=36),
    'walker': dict(whole=True, eye=(3.1, 1.65, -1.1), aim=(.75, 1.45, 1.1), fov=74, colours=GREYS, light=SIDE),
    'photo': dict(whole=True, eye=(4.2, 1.75, -4.6), aim=(.1, 1.75, 1.2), fov=44, colours=GREYS, light=SIDE),
    'head': dict(whole=True, eye=(.6, 1.65, -4.6), aim=(0, 1.75, 0), fov=44, colours=GREYS, light=SIDE),
    'profile': dict(whole=True, eye=(7, 1.75, .9), aim=(0, 1.75, .9), fov=34, colours=GREYS, light=SIDE),
    'side': dict(whole=True, eye=(3.2, 1.65, 3.6), aim=(1.2, 1.45, 6.6), fov=70, colours=GREYS, light=SIDE),
    'skirt': dict(whole=True, eye=(2.6, 1.1, 6.6), aim=(1.15, .5, 4.9), fov=60, colours=GREYS, light=SIDE),
    'door': dict(whole=True, eye=(3.0, 1.65, 3.6), aim=(1.2, 1.5, 2.3), fov=70, colours=GREYS, light=SIDE),
    'lines': dict(whole=True, eye=(4.4, 1.6, -3.4), aim=(.6, 1.7, 2.2), fov=62, colours=GREYS, strips=STRIPS, samples=12),
    'lines-side': dict(whole=True, eye=(4.4, 1.6, 1.5), aim=(1.2, 1.7, 7.5), fov=62, colours=GREYS, strips=STRIPS, samples=12),
    'above': dict(whole=True, eye=(3.4, 4.9, -2.8), aim=(0, 2.8, 1.2), fov=46, colours=GREYS, light=SIDE),
}


class Level:
    """How finely a level of detail is made."""
    def __init__(self, bevel, segments, corner, most):
        #: `bevel` is 1 where edges are round, and `far` where only what shows from across the street is left.
        self.bevel, self.segments, self.corner, self.most, self.far = bevel, segments, corner, most, not segments and corner < 3


#: For somebody who stands beside it, for the same street, and for the next one.
LEVELS = NEAR, STREET, FAR = Level(1, 2, 7, .09), Level(0, 0, 3, .2), Level(0, 0, 1, .55)


def ring(middle, thick, n=8):
    """Half a round lip, from its outer foot over the top to its inner foot."""
    return [(middle+thick*math.cos(math.pi*i/n), thick*math.sin(math.pi*i/n)) for i in range(n+1)]


def smooth(v):
    v = min(1, max(0, v))
    return v*v*(3-2*v)


def headlamp(steps):
    """A lamp of radius 1 dm, for the game to scale, that looks towards negative Z from the middle of its glass:
    a rubber seat, a turned metal ring, a deep bowl with ribs, and the light at its end."""
    out = (0, 0, -1)
    seat = lathe([(.1, -.012), (.1, .002), (.094, .008), (.087, .009)], 'rubber', out, steps=steps)
    rim = lathe([(r, h+.009) for r, h in ring(.081, .0065)], 'steel', out, steps=steps)
    # Steps in the bowl catch the light of the lamp one after the other.
    bowl = [(.0745, .009)]
    for i in range(3):
        r, h = .0725-.0075*i, -.001-.014*i
        bowl += [(r, h), (r-.0016, h-.009), (r-.0058, h-.0115)]
    bowl += [(.0475, -.0445), (.0465, -.046)]
    mirror = lathe(bowl, 'mirror', out, steps=steps)
    holder = lathe([(.0465, -.046), (.0465, -.034), (.0435, -.0315)], 'steel', out, steps=steps)
    glow = lathe([(.0435, -.0315), (.0365, -.0235), (.0245, -.0175), (.011, -.0148), (0, -.0142)], 'light', out, steps=steps)
    return [seat, rim, mirror, holder, glow]


# The front.

MOUTH = (.746, .834)


def sill(u):
    return MOUTH[0]+.034*abs(u)/EDGE*.65


def brow(u):
    t = abs(u)/EDGE*.65
    return MOUTH[1]+.078*smooth((t-.282)/.135)+.023*t


def swelling(u):
    """What stands out in front of the skin comes back to it at the corners."""
    return smooth((EDGE+.035-abs(u))/.34)


#: Where the bumper is in two: a joint over its lower edge.
SPLIT = .628
#: Above this line the shoulder is lacquer in one piece, and below it the bumper is dark and dull.
SHOULDER = .703
#: The middle of the bumper is a flap over the coupling, and its corners are apart, so that a scrape costs one of them.
FLAP = .5


def bumper(u, y):
    """The bumper has a shoulder under the lamps that catches the sky, a round edge, and a hollow below it that lies in its shade."""
    top = sill(u)-.006
    k = min(1, max(0, (y-SPLIT)/(top-SPLIT)))
    # From the joint up: the hollow, the edge that stands out most, and the shoulder that runs back to the glass.
    over = .036+.066*smooth(k/.62) if k < .62 else .102-.072*((k-.62)/.38)**1.7
    return .004+over*swelling(u)


def grille(u, y):
    """The dark lower part lies behind the bumper."""
    return .004+.03*swelling(u)


def hood(u, y):
    """The bonnet swells out from the glass down to the lamps."""
    k = (1.142-y)/.25
    return .004+.052*math.sin(min(1, max(0, k))*math.pi/2)**1.3*swelling(u)


#: The lamps of one side, as the game places them: how far across the face, and their radius.
LAMPS = (.432, .047), (.506, .055), (.598, .05)


def sockets(level):
    """Round openings for the bowls of the lamps."""
    n = 24 if level.bevel else 12
    turn = [2*math.pi*i/n for i in range(n)]
    return [[(s*t/.65*EDGE+.82*r*math.cos(a), .844+.025*t+.82*r*math.sin(a)) for a in turn] for s in (-1, 1) for t, r in LAMPS]


class Side:
    """Panels of the front and of the right side of the cab, all on one skin."""
    def __init__(self, level):
        self.level, self.made = level, []
        self.us = [s*u for u in span(0, EDGE, level.most) for s in (-1, 1)]
        turn = 6 if level.bevel else 1 if level.far else 2
        self.us += [EDGE+TURN*i/turn for i in range(1, turn+1)]
        self.us += [EDGE+TURN+u for u in span(0, 2.4, .2 if level.bevel else .5)[1:]]
        self.vs = [.24, .3, .36, .42, .48, .56, .97, 2.88, 2.96, 3.015, 3.05, 3.1, 3.15, 3.2] if level.bevel else [.36, .56, .97, 3.015]

    def panel(self, corners, material, holes=(), out=0, bevel=.003, depth=.02, vs=(), skin=nose):
        level = self.level
        # Holes in the black print are where the glass goes on.
        self.made.append(plate(skin, rounded(corners, level.corner), material, [rounded(h, level.corner) for h in holes], out,
                               bevel*level.bevel, level.segments, 0 if level.far else depth, (sorted({*self.us}), sorted({*self.vs, *vs})),
                               flush=material == 'black'))
        return self.made[-1]


PILLAR = EDGE-.03, EDGE+TURN+.035


def front(level):
    """All between the corners: the windscreen, the bonnet, the lamps' trough, the bumper and the apron."""
    s = Side(level)
    w = PILLAR[0]-.007
    # One sheet of glass from the bonnet to the roof, printed black around what the driver sees through.
    clear = rect(-.985, 1.345, .985, 2.57, .07)
    # The game hangs the sign behind the upper opening.
    shows = rect(-.83, 2.632, .83, 2.934, .02)
    s.panel(rect(-w, 1.147, w, 3.012, .035), 'black', [clear, shows], bevel=.004)
    for pane in (clear, shows):
        s.panel(pane, 'screen', bevel=0, depth=0)
    # What shows in the joints.
    s.panel(rect(-w-.03, 1.1, w+.03, 3.03, .03), 'rubber', [rect(-w+.03, 1.19, w-.03, 2.98, .03)], out=-.003, bevel=0, depth=0)
    end = EDGE+.035
    edge = [(u, brow(u)+.004) for u in span(-end, end, .045 if level.bevel else .2)]
    more = [.9, .93, .97, 1.01, 1.05, 1.09, 1.12]
    s.panel([(end, 1.139, .02), (-end, 1.139, .02), *edge], 'white', out=hood, bevel=.007, depth=.07, vs=more)
    s.panel([(end, .71), (end, .95), (-end, .95), (-end, .71)], 'black', () if level.far else sockets(level), out=.002, bevel=0, depth=0)
    for a, b in [(-end, end)] if level.far else [(-end, -FLAP-.003), (-FLAP+.003, FLAP-.003), (FLAP+.003, end)]:
        s.panel(rect(a, SPLIT, b, SHOULDER-.0035, .004), 'guard', out=lambda u, y: bumper(u, y)-.004, bevel=.006, depth=.07,
                vs=() if level.far else span(SPLIT, SHOULDER, .0125 if level.bevel else .035))
    lip = [(u, sill(u)-.006) for u in reversed(span(-end, end, .09 if level.bevel else .3))]
    s.panel([(-end, SHOULDER, .004), (end, SHOULDER, .004), *lip], 'shoulder', out=bumper, bevel=.007, depth=.07,
            vs=() if level.far else span(SHOULDER, .78, .009 if level.bevel else .03))
    s.panel([(-end, .55), (end, .55), (end, SPLIT+.02), (-end, SPLIT+.02)], 'plastic', out=grille, bevel=0, depth=0)
    if level.bevel:
        # Three ribs of rubber along it.
        for y in (.566, .588, .61):
            s.panel([(-end, y-.006, .003), (end, y-.006, .003), (end, y+.006, .003), (-end, y+.006, .003)], 'edge', out=lambda u, y: grille(u, y)+.016*swelling(u), bevel=.005, depth=.02)
    s.panel([(-end, .5), (end, .5), (end, .735), (-end, .735)], 'rubber', out=lambda u, y: -.006+.018*swelling(u), bevel=0, depth=0)
    s.made += apron(level, end)
    if not level.far:
        # A plain round badge.
        y, steps = 1.0, 40 if level.bevel else 14
        lie = lambda u, v: tuple(a+b*hood(u, v) for a, b in zip(nose(u, v), outward(nose, u, v)))
        s.made.append(lathe([(.041, -.012), (.041, .002), (.039, .0045), (.0365, .005), (.034, .003), (.033, -.001), (.02, .0005), (0, .0015)],
                            'steel', outward(lie, 0, y), lie(0, y), steps))
        # The caps on the shafts of the wipers.
        for side in (-1, 1):
            foot, up = nose(side*.466, 1.32), outward(nose, side*.466, 1.32)
            s.made.append(lathe([(.034, -.004), (.034, .012), (.031, .017), (.024, .019), (.022, .036), (.019, .04), (.0095, .041), (.0085, .047), (0, .048)],
                                'plastic', up, foot, steps))
    return s.made


def smile(u):
    """The crease of the apron, which turns up at both ends."""
    t = abs(u)/EDGE*.65
    return .25+.165*smooth((t-.36)/.2)


def apron(level, end):
    """The white lower lip with its crease, and the black edge under it."""
    def swell(y):
        k = (.544-y)/.35
        return .05-.03*k*k

    def skin(u, y):
        x, y, z = nose(u, y)
        d = y-smile(u)
        # The middle lies a little behind the frame around it.
        behind = .02*smooth((d+.004)/.022)
        n = outward(nose, u, y)
        far = .004+(swell(y)-.004-behind)*swelling(u)
        return x+n.x*far, y+n.y*far, z+n.z*far
    us = span(-end, end, .03 if level.bevel else .3 if level.far else .12)
    # Rows below the crease, in it and above it, so that it runs along them.
    rows = [('low', k) for k in span(0, 1, .25 if level.bevel else 1)]+[('in', k) for k in span(0, 1, .125 if level.bevel else 1)]
    rows += [('up', k) for k in span(0, 1, .1 if level.bevel else .5)]

    def creased(u, row):
        kind, k = rows[max(0, min(len(rows)-1, int(row)))]
        a, b = {'low': (.2, smile(u)-.004), 'in': (smile(u)-.004, smile(u)+.018), 'up': (smile(u)+.018, .54)}[kind]
        return u, a+(b-a)*k
    face = drape(skin, [[creased(u, j) for u in us] for j in range(len(rows))], 'white')

    def rounding(u, k):
        """The upper edge turns back under the bumper, and so do the ends."""
        x, y, z = skin(u, .54)
        a = k*math.pi/2
        return x*(1-.004*(1-math.cos(a))), y+.006*math.sin(a), z+.006*(1-math.cos(a))+max(0, k-1)*.06
    top = patch(rounding, us, [0, .33, .67, 1, 1.5] if level.bevel else [0, 1, 1.5], 'white')

    def foot(u, k):
        """A rubber edge along the bottom, rounded in front."""
        a = math.pi*(k-.5)
        x, y, z = skin(u, .2)
        n = outward(nose, u, .2)
        far = -.012+.022*math.cos(a)
        return x+n.x*far, .172+.028*math.sin(a), z+n.z*far
    rubber = patch(foot, us, [i/8 for i in range(9)] if level.bevel else [0, .5, 1], 'rubber')
    made = [face, top, rubber]
    if level.far:
        return made
    for s in (-1, 1):
        # Reflectors, sunk into the frame below the crease.
        a, b = sorted((s*.55, s*.7))
        shape = [(a, .262, .012), (b, .262, .012), (b, .318, .012), (a, .318, .012)]
        lean = lambda u, y, s=s: skin(u, y+.35*(abs(u)-.625))
        made.append(plate(lean, rounded(shape, level.corner), 'dark', out=.002, bevel=.002*level.bevel, segments=level.segments, depth=.004))
        inner = [(a+.012, .27, .008), (b-.012, .27, .008), (b-.012, .31, .008), (a+.012, .31, .008)]
        made.append(plate(lean, rounded(inner, level.corner), 'reflector', out=.005, bevel=.002*level.bevel, segments=level.segments, depth=.004))
    # The cover of the towing eye.
    hole = lathe([(.036, -.01), (.036, .006), (.032, .01), (.027, .01), (.025, .006), (.025, -.03), (0, -.03)], 'dark', (0, 0, -1),
                 (0, .455, skin(0, .455)[2]), 24 if level.bevel else 10)
    return [*made, hole]


# The roof over the cab, and the white arch around it.

def on(z, y, r=0):
    """A place on the side, as the skin of the nose counts it."""
    return along(z, y), y, r


ARCH = [(PILLAR[0], 1.147, .01), (PILLAR[0], 3.045, .13), on(1.62, 3.2, .7), on(2.72, 3.205, .3), on(3.42, 2.889, .1), on(3.7, 2.889),
        on(3.7, 2.752), on(3.16, 2.752, .12), on(2.56, 3.075, .35), (PILLAR[1], 3.03, .3), (PILLAR[1], 1.147, .01)]


def crossing(outline, u, highest):
    """The highest or the lowest V of an outline at a U."""
    hits = [a[1]+(b[1]-a[1])*(u-a[0])/(b[0]-a[0]) for a, b in zip(outline, outline[1:]+outline[:1]) if (a[0] > u) != (b[0] > u)]
    return (max if highest else min)(hits)


ARCHED = rounded(ARCH, 12)
CROWN = [(.707, 3.017), (.76, 3.085), (.86, 3.15), (1.05, 3.215), (1.35, 3.3), (1.75, 3.385), (2.2, 3.445), (2.6, 3.47), (2.9, 3.47)]


def crown(z):
    """The height of the roof over the middle of the cab."""
    z = min(max(z, CROWN[0][0]), CROWN[-1][0])
    i = max(k for k, p in enumerate(CROWN[:-1]) if p[0] <= z)
    slope = [(b[1]-a[1])/(b[0]-a[0]) for a, b in zip(CROWN, CROWN[1:])]
    lean = lambda k: slope[0]*1.25 if k == 0 else slope[-1] if k == len(slope) else 2*slope[k-1]*slope[k]/(slope[k-1]+slope[k]) if slope[k-1]*slope[k] > 0 else 0
    (z0, y0), (z1, y1) = CROWN[i], CROWN[i+1]
    h = z1-z0
    s = (z-z0)/h
    return (y0*(1+2*s)*(1-s)**2+h*lean(i)*s*(1-s)**2+y1*s*s*(3-2*s)-h*lean(i+1)*s*s*(1-s))


def dome(h, v):
    """The roof over the cab: `h` across from side to side, `v` from the windscreen aft."""
    a, s, v = min(abs(h), 1), 1 if h >= 0 else -1, min(1, max(0, v))
    # Its edge lies under the arch.
    u = PILLAR[0]-.01+(along(2.86, 3.2)-PILLAR[0]+.01)*v**1.15
    if u < PILLAR[0]+.02:
        edge = 3.02+max(0, u-PILLAR[0])*.5
    else:
        edge = max(3.03, crossing(ARCHED, u, True)-.022)
    n = outward(nose, u, edge)
    x, y, z = nose(u, edge)
    x, z = x-.008*n.x, z-.008*n.z
    middle = .7+(2.86-.7)*v**1.15
    at = middle+(z-middle)*a*a
    raised = .05*smooth((.66-a)/.05)*smooth((middle-1.02)/.09)
    return s*x*a, y+(max(crown(middle), y)-y)*(1-a**2.8)+raised, at


def roof(level):
    fine = bool(level.bevel)
    half = [*span(0, .58, .07), .61, .62, .63, .64, .65, .66, .67, *span(.7, .97, .03), .985, 1] if fine else [0, .5, 1] if level.far else [0, .3, .55, .61, .66, .85, 1]
    hs = [-h for h in reversed(half[1:])]+half
    vs = [*span(0, .1, .0125), *span(.115, .2, .008), *span(.23, 1, .035)] if fine else [0, .06, .2, .5, 1] if level.far else [0, .03, .07, .115, .2, .4, .7, 1]
    made = [patch(dome, hs, vs, 'dome')]
    # Its end over the machinery of the roof.
    end = [dome(h, 1) for h in hs]
    made.append(sheet([[(x*.99, y-.3, z+.004) for x, y, z in reversed(end)], [(x, y, z) for x, y, z in reversed(end)]], 'dark'))
    # The upper lamp sits in the front of the raised part.
    v = .152
    n, (x, y, z) = outward(dome, 0, v), dome(0, v)
    tip = math.degrees(math.atan2(n.y, -n.z))
    made.append(move(box((0, 0, 0), (.42, .05, .03), 'dark', .012*level.bevel, 4), (x, y+n.y*.004, z+n.z*.004), tip, 'X'))
    made.append(move(box((0, 0, 0), (.36, .026, .03), 'light', .008*level.bevel, 3), (x, y+n.y*.009, z+n.z*.009), tip, 'X'))
    return made


# The sides. From the first door on, U is simply Z.

def body(z, y):
    return HALF-narrow(y), y, z


PANE = 1.147, 2.372
CIRCLE = 5.57, 1.53, 1.395


def arc(y):
    """Where the white of the cab end ends: a circle over all of the side."""
    z, middle, r = CIRCLE
    return z-math.sqrt(max(0, r*r-(y-middle)**2))


class Wall(Side):
    """The side of a car. `start` and `stop` are the ends of its panels."""
    def __init__(self, level, painted=False):
        super().__init__(level)
        self.us = []
        self.vs = [.24, .3, .36, .42, .48, .56, 2.88, 2.97, 3.06, 3.15, 3.25] if level.bevel else [.56] if level.far else [.36, .56, 2.88]
        self.painted = painted

    def panel(self, corners, material, *more, skin=body, **settings):
        return super().panel(corners, material, *more, skin=skin, **settings)

    def coat(self, corners, colour, **settings):
        """A painted panel. The white of the cab end stops at the circle."""
        low, high = min(c[1] for c in corners), max(c[1] for c in corners)
        line = [(arc(y), y) for y in span(low-.01, high+.01, .02 if self.level.bevel else .2 if self.level.far else .08)]
        first, last = min(c[0] for c in corners), max(c[0] for c in corners)
        if self.painted and any(first < z < last for z, _ in line):
            level = self.level
            bends = [], sorted({*self.vs})
            self.made.append(plate(body, rounded(corners, level.corner), lambda z, y: 'white' if z < arc(y) else colour,
                                   [rounded(h, level.corner) for h in settings.get('holes', ())], settings.get('out', 0),
                                   settings.get('bevel', .004)*level.bevel, level.segments, 0 if level.far else settings.get('depth', .02), bends, [line]))
        else:
            settings = dict(bevel=.004) | settings
            self.panel(corners, 'white' if self.painted and last < CIRCLE[0] else colour, **settings)

    def lamp(self, z, y=.6):
        """An amber side lamp on a rubber foot."""
        if self.level.far:
            return self.panel(rect(z-.055, y-.017, z+.055, y+.017), 'amber', out=.004)
        self.panel(rect(z-.062, y-.022, z+.062, y+.022, .02), 'rubber', out=.004, bevel=.003, depth=.004)
        self.panel(rect(z-.052, y-.014, z+.052, y+.014, .013), 'amber', out=.012, bevel=.007, depth=.01)

    def hatch(self, z, y, w, h):
        """A small door for the workshop with its lock."""
        if self.level.far:
            return
        self.coat(rect(z-w/2, y-h/2, z+w/2, y+h/2, .012), 'lower', out=.0025, bevel=.0025, depth=.004)
        self.panel(rect(z+w/2-.04, y-.011, z+w/2-.018, y+.011, .011), 'steel', out=.004, bevel=.002, depth=.003)

    def windows(self, start, stop, posts):
        """Glass from post to post, printed black where it is glued on, and the black panels over it."""
        lines = [start, *posts, stop]
        for a, b in zip(lines, lines[1:]):
            a, b = a+.004, b-.004
            holes = [rect(a+.053, 1.205, b-.053, 2.322, .045)] if b-a > .3 else []
            self.panel(rect(a, PANE[0], b, PANE[1], .006), 'black', holes, bevel=.0025, depth=.012)
            if holes:
                self.panel(holes[0], 'glass', bevel=0, depth=0)
            self.panel(rect(a, 2.38, b, 2.742, .006), 'black', bevel=.0025, depth=.012)

    def behind(self, start, stop, low=.17, high=2.9):
        """What shows in the joints."""
        self.panel(rect(start, low, stop, PANE[0]+.02), 'rubber', out=-.012, bevel=0, depth=0)
        self.panel(rect(start, PANE[1]-.02, stop, high), 'rubber', out=-.012, bevel=0, depth=0)

    def fins(self, start, stop, joints, front=None):
        """The grille along the roof. `front` gives where a fin begins at its height."""
        fine = bool(self.level.bevel)
        n, low, step = 7, 2.918, .0605
        for i in range(n):
            y = low+step*i
            a = front(y) if front else start
            shape = [(-.036, .002), (-.004, -.007), (0, -.005), (.0025, .001), (.002, .008), (-.003, .015), (-.036, .031)] if fine else [(0, -.004), (-.024, .026)] if self.level.far else [(-.03, 0), (0, 0), (-.03, .03)]
            rows = []
            for far, up in shape:
                x = HALF-narrow(y+up)+far
                rows.append([(x, y+up, stop), (x, y+up, a)])
            self.made.append(sheet(rows, 'fin'))
        back = [(HALF-narrow(y)-.034, y) for y in span(2.885, 3.36, .1)]
        a = lambda y: front(y)-.02 if front else start
        self.made.append(sheet([[(x, y, stop), (x, y, a(y))] for x, y in back], 'dark'))
        # The edge of the roof, rounded in to its deck.
        top = [(.0, 3.338), (.003, 3.35), (.002, 3.372), (-.008, 3.392), (-.028, 3.405), (-.12, 3.41), (-.36, 3.395)] if fine else [(0, 3.338), (0, 3.38), (-.03, 3.405), (-.36, 3.395)]
        at = front(3.36) if front else start
        for z0, z1 in zip([at, *joints], [*joints, stop]):
            self.made.append(sheet([[(HALF-narrow(3.34)+far, y, z1-.004), (HALF-narrow(3.34)+far, y, z0+.004)] for far, y in top], 'fin'))
        if front:
            # Closes the grille towards the cab.
            z = at+.012
            self.made.append(mesh([(.8, 3.1, z), (HALF-.05, 3.1, z), (HALF-.05, 3.3, z), (HALF-narrow(3.34)-.006, 3.392, z), (.8, 3.396, z)],
                                  [(4, 3, 2, 1, 0)], 'dome'))
        for z in () if self.level.far else joints:
            self.panel(rect(z-.012, 2.9, z+.012, 3.35), 'fin', out=.001, bevel=.003, depth=.034)

    def frame(self, z):
        """The rubber frame that holds the bellows."""
        def lip(u, y):
            k = min(1, abs(u)/.036)
            return HALF-narrow(y)-.03+.046*math.sqrt(max(0, 1-k**4)), y, z+u
        us = [-.036, -.0355, -.034, -.031, -.026, -.016, 0, .016, .026, .031, .034, .0355, .036] if self.level.bevel else [-.036, -.03, .03, .036]
        self.made.append(patch(lip, us, [.17, *self.vs, 3.33], 'rubber'))

    def lower(self, start, stop, joints, bogie=None, belly=.19):
        """The painted panels under the windows. Over a bogie the lowest strip is a cover behind a dark slot."""
        top, slot = 1.139, .546
        for a, b in zip([start, *joints], [*joints, stop]):
            a, b = a+.004, b-.004
            corners = [(a, belly, .01), (b, belly, .01), (b, top, .01), (a, top, .01)]
            if bogie is not None:
                p, q = bogie-1.215, bogie+1.215
                # The opening of the bogie, with a slanting end away from the cab.
                cut = [(p, belly, .012), (p, slot, .012), (q-.13, slot, .012), (q, belly, .012)]
                if a < p < b and a < q < b:
                    corners = [corners[0], *cut, *corners[1:]]
                elif a < p < b:
                    corners = [corners[0], cut[0], cut[1], (b, slot, .01), *corners[2:]]
                elif a < q < b:
                    corners = [(a, slot, .01), cut[2], cut[3], *corners[1:]]
                elif p <= a and b <= q:
                    corners = [(a, slot, .01), (b, slot, .01), *corners[2:]]
            self.coat(corners, 'lower', bevel=.005, depth=.03)
        if bogie is not None:
            p, q = bogie-1.215, bogie+1.215
            self.panel(rect(p-.05, .2, q+.05, .6), 'dark', out=-.05, bevel=0, depth=0)
            self.coat([(p+.012, belly+.006, .02), (q-.016, belly+.006, .02), (q-.128, .492, .02), (p+.012, .492, .02)], 'lower', out=-.006, bevel=.006, depth=.03)
            for z in () if self.level.far else (p+.2, bogie-.1, q-.4):
                self.panel(rect(z-.012, .44, z+.012, .464, .012), 'rubber', out=-.004, bevel=.002, depth=.003)


def dots(level):
    """Dots along the circle, over the glass and the panels alike. Their names say how high they are: the fleets colour them by that."""
    z0, middle, r = CIRCLE
    first, last = (math.asin((y-middle)/r) for y in (1.19, 2.69))
    n, made = 14, []
    for j in range(n+1):
        a = first+(last-first)*j/n
        y = middle+r*math.sin(a)
        z = arc(y)
        name = 'dot1' if y < 1.5 else 'dot2' if y < 1.94 else 'dot3' if y < 2.45 else 'dot4'
        k = 24 if level.bevel else 6 if level.far else 12
        rim = [(z+.028*math.cos(2*math.pi*i/k), y+.028*math.sin(2*math.pi*i/k)) for i in range(k)]
        made.append(plate(body, rim, name, out=.0012, bevel=0, depth=0))
    return made


END = 8.41
FIRST, SECOND = (1.892, 2.796), (6.385, 7.909)


def cheek(level):
    """The right side of a cab end: the pillar and its arch, the cab, and the car behind it."""
    s = Side(level)
    gap = .004
    s.panel(ARCH, 'white', out=.009, bevel=.007, depth=.03, vs=[1.6, 2.1, 2.6, 2.8])
    top = lambda u: crossing(ARCHED, u, False)-.007
    rear = PILLAR[1]+.007
    window = [(rear, PANE[0], .012), on(STRAIGHT-gap, PANE[0], .012), on(STRAIGHT-gap, 2.6, .01), (rear, 2.6, .01)]
    clear = [(rear+.06, 1.215, .05), on(1.8, 1.215, .05), on(1.8, 2.53, .05), (rear+.06, 2.53, .05)]
    s.panel(window, 'black', [clear], bevel=.0025, vs=[1.6, 2.1])
    s.panel(clear, 'screen', bevel=0, depth=0, vs=[1.6, 2.1])
    under = lambda a, b: [(u, top(u)) for u in reversed(span(a, b, .06 if level.bevel else .2))]
    s.panel([(rear, 2.608, .008), on(STRAIGHT-gap, 2.608, .004), *under(rear, along(STRAIGHT-gap, 3.05))], 'black', bevel=.0025)
    joint = EDGE+.043
    s.panel([(EDGE+.02, .18), on(STRAIGHT+.025, .18), on(STRAIGHT+.025, .97), on(STRAIGHT+.025, 1.17), (EDGE+.02, 1.17)], 'rubber', out=-.012, bevel=0, depth=0)
    s.panel([(PILLAR[0]+.02, 1.13), on(STRAIGHT+.025, 1.13), on(STRAIGHT+.025, 1.19), (PILLAR[0]+.02, 1.19)], 'rubber', out=-.008, bevel=0, depth=0)
    s.panel([(PILLAR[0]+.02, 1.13), (rear+.03, 1.13), (rear+.03, 2.95), (PILLAR[0]+.02, 2.95)], 'rubber', out=-.0035, bevel=0, depth=0, vs=[1.6, 2.1, 2.6])
    s.panel([(rear-.02, 2.57), on(STRAIGHT+.02, 2.57), *[(u, y+.02) for u, y in under(rear-.02, along(STRAIGHT+.02, 3.05))]], 'rubber', out=-.012, bevel=0, depth=0)
    cap = [on(1.17, .885, .015), on(1.4, .885, .015), on(1.4, 1.035, .015), on(1.17, 1.035, .015)]
    # The front leans from .97 on, so an upright edge has a corner there.
    s.panel([(joint, .507, .008), on(1.21, .507, .06), on(1.3, .57, .06), on(STRAIGHT-gap, .57, .008), on(STRAIGHT-gap, .97), on(STRAIGHT-gap, 1.139, .008), (joint, 1.139, .008)],
            'white', [cap], bevel=.005)
    inset = [on(1.174, .889, .012), on(1.396, .889, .012), on(1.396, 1.031, .012), on(1.174, 1.031, .012)]
    s.panel(inset, 'white', bevel=.003)
    s.panel([on(1.35, .945, .012), on(1.374, .945, .012), on(1.374, .969, .012), on(1.35, .969, .012)], 'steel', out=.003, bevel=.002, depth=.004)
    vents = [[on(z, .452, .012), on(z+.125, .452, .012), on(z+.125, .484, .012), on(z, .484, .012)] for z in (.88, 1.025)]
    s.panel([(joint, .2, .012), on(STRAIGHT-gap, .2, .012), on(STRAIGHT-gap, .562, .008), on(1.303, .562, .06), on(1.213, .499, .06), (joint, .499, .008)],
            'white', vents, out=.004, bevel=.006)
    for z in () if level.far else (.88, 1.025):
        s.panel([on(z+.01, .46, .008), on(z+.115, .46, .008), on(z+.115, .476, .008), on(z+.01, .476, .008)], 'steel', out=-.004, bevel=.003, depth=.006)
    w = Wall(level, painted=True)
    line = [(z, crossing(ARCHED, along(z, 2.95 if z < 3.1 else 2.8), False)-.007) for z in reversed(span(STRAIGHT+gap, 3.692, .06 if level.bevel else .2))]
    lintel = 2.432
    w.panel([(STRAIGHT+gap, lintel, .008), (FIRST[1]+.004, lintel, .008), *[p for p in line if p[0] <= FIRST[1]+.004]], 'black', bevel=.0025)
    w.panel(rect(STRAIGHT, lintel+.03, FIRST[1]+.03, 2.9), 'rubber', out=-.012, bevel=0, depth=0)
    start, stop = FIRST[1]+.008, SECOND[0]-.004
    pitch = (SECOND[0]-FIRST[1]-.054)/2
    post = FIRST[1]+.027+pitch
    w.windows(start, stop, [post])
    # Between the panel over the windows and the slope of the arch.
    slope = [p for p in line if start+.004 <= p[0] and p[1] > 2.752]
    if len(slope) > 1:
        w.panel([(start+.004, 2.75, .004), (slope[0][0], 2.75), *slope], 'black', bevel=.0025)
    w.behind(start-.02, stop+.02)
    belts = [3.708, post+.9, stop]
    for a, b in zip(belts, belts[1:]):
        w.coat(rect(a+(.004 if a != 3.708 else 0), 2.752, b-.004, 2.889, .006), 'belt')
    w.lower(start-.004, stop+.004, [4.56], bogie=4.681)
    w.lamp(start+.16)
    w.lamp(stop-.16)
    w.hatch(3.24, .93, .2, .2)
    w.hatch(3.62, .93, .28, .24)
    w.hatch(5.98, .93, .2, .14)
    # Over and behind the second door.
    a, b = SECOND[1]+.004, END-.05
    w.panel(rect(SECOND[0]-.004, lintel, SECOND[1]+.004, 2.742, .006), 'black', bevel=.0025)
    w.panel(rect(SECOND[0]-.02, lintel+.03, SECOND[1]+.02, 2.9), 'rubber', out=-.012, bevel=0, depth=0)
    w.windows(a, b, [])
    w.behind(a-.02, b)
    w.coat(rect(stop+.004, 2.752, b, 2.889, .006), 'belt')
    w.lower(a, b, [])
    w.lamp(a+.13)
    w.made += dots(level)
    slant = lambda y: 2.76+(3.205-min(y, 3.205))*2.05
    w.fins(None, b, [4.4, 6.38], slant)
    w.frame(END-.02)
    # The pantograph has the place right behind the cab.
    return s.made+w.made+gear(level, 2.7, END-.05, [(4.35, 6.1, False), (6.25, 8.15, True)])


def leaf(level, w, side):
    """A leaf of a door in its own middle, `side` where its button is: dark glass in a black frame with rubber along the edges."""
    d = Wall(level)
    low, high = .366, 2.424
    a, b = -w/2+.012, w/2-.012
    upper, under = rect(a+.048, 1.2, b-.048, 2.31, .045), rect(a+.048, .56, b-.048, 1.1, .045)
    d.panel(rect(a, low, b, high, .02), 'black', [upper, under], out=.001, bevel=.004, depth=.014)
    for hole in (upper, under):
        d.panel(hole, 'glass', out=0, bevel=0, depth=0)
    for z in (a-.006, b+.006):
        # A thick rubber edge with a groove, soft enough for fingers. It goes round to the frame behind the glass.
        way = 1 if z > 0 else -1

        def lip(u, y, z=z, way=way):
            t = min(1, max(0, u if way > 0 else 1-u))
            k = math.pi*t
            round_ = min(1, 2.2*max(0, math.sin(k)))**.6
            return HALF+.003-.02*t, y, z+way*(round_*(.0095+.008*abs(math.sin(2*k))**.6)-.0075)
        d.made.append(patch(lip, [i/20 for i in range(21)] if level.bevel else [0, .5, 1] if level.far else [0, .15, .5, .85, 1], [low, high], 'edge'))
    steps = 32 if level.bevel else 12
    at = (HALF, 1.15, side*(w/2-.1))
    out = (1, 0, 0)
    d.made += [lathe([(.05, -.002), (.05, .007), (.046, .012), (.036, .013), (.033, .01)], 'steel', out, at, steps),
               lathe([(.033, .01), (.031, .006), (.029, .006)], 'rubber', out, at, steps),
               lathe([(.029, .006), (.026, .0095), (.012, .011), (0, .0112)], 'green', out, at, steps)]
    return d.made


def car(level, half, door=None, bogie=None):
    """The right side of a car between two bellows, from its middle."""
    w = Wall(level)
    ends = half-.05
    parts = [(-ends, ends)] if door is None else [(-ends, door[0]-.004), (door[1]+.004, ends)]
    # The posts inside stand where the game puts them.
    for a, b in parts:
        start, stop = (-half if a == -ends else a+.004), (half if b == ends else b-.004)
        n = max(1, round((stop-start)/1.53))
        posts = [start+.027+(stop-start-.054)*j/n for j in range(1, n)]
        w.windows(a, b, posts)
        w.behind(a-.02*(a != -ends), b+.02*(b != ends))
        inner = [] if n < 3 else [0]
        w.lower(a, b, [z for z in inner if a < z < b and bogie is None] or ([-1.32, 1.32] if bogie is not None else []), bogie)
        if b-a > .28:
            w.lamp(a+.15)
            w.lamp(b-.15) if b-a > 2 else None
        for z in [(a+b)/2+.45] if b-a > 2 else []:
            w.hatch(z, .93, .22, .16)
    if door:
        w.panel(rect(door[0]-.004, 2.432, door[1]+.004, 2.742, .006), 'black', bevel=.0025)
        w.panel(rect(door[0]-.02, 2.46, door[1]+.02, 2.9), 'rubber', out=-.012, bevel=0, depth=0)
    belts = [-ends, 0, ends]
    for a, b in zip(belts, belts[1:]):
        w.coat(rect(a+.004*(a != -ends), 2.752, b-.004*(b != ends), 2.889, .006), 'belt')
    w.fins(-ends, ends, [-half/3, half/3])
    w.frame(-half+.02)
    w.frame(half-.02)
    e, k = half-.1, (2*half-.2)/3
    return w.made+gear(level, -half+.05, half-.05, [(-e+.05, -e+k-.05, True), (-e+k+.05, e-k-.05, False), (e-k+.05, e-.05, True)])


def gear(level, start, stop, units):
    """The right half of what stands on the roof: the deck, and its machines as (from, to, whether with a fan)."""
    b, made = level.bevel, [box((.414, 3.3, (start+stop)/2), (.829, .172, stop-start), 'deck', .01*level.bevel, 2)]
    for z0, z1, fan in units:
        z = (z0+z1)/2
        made.append(box((.41, 3.425, z), (.77, .11, z1-z0), 'case', .018*b, 3))
        if level.far:
            continue
        if fan:
            n = 40 if b else 14
            made.append(lathe([(.33, 3.47), (.33, 3.492), (.322, 3.5), (.3, 3.5), (.292, 3.492), (.292, 3.45), (0, 3.45)], 'dark', (0, 1, 0), (.41, 0, z), n))
            for i in range(-4, 5) if b else (-2, 0, 2):
                x = .066*i
                made.append(box((.41+x, 3.49, z), (.012, .012, 2*math.sqrt(.294**2-x*x)), 'steel', .003, 1) if b else
                            box((.41+x, 3.49, z), (.03, .01, .54), 'steel', 0))
        elif b:
            for i in range(12):
                made.append(box((.41, 3.483, z0+.12+(z1-z0-.24)*i/11), (.6, .012, .03), 'dark', .003, 1))
        for s in (z0+.05, z1-.05) if b else ():
            made.append(tube([(.7, 3.47, s), (.7, 3.5, s), (.6, 3.5, s), (.6, 3.47, s)], .008, 'steel', 6))
    return made


GROUND = 'nose', 'cheek', 'flank', 'core', 'bogie', 'single', 'double'


def around(name):
    """The ground takes a part of the sky from all that hangs over it."""
    return [mesh([(-9, 0, -20), (-9, 0, 20), (9, 0, 20), (9, 0, -20)], [(0, 1, 2, 3)], 'dark')] if name in GROUND else []


#: The head of a rail in the street lies this much below the running height, as HEAD in src/core/rail.ts.
HEAD = -.017


def bogie(level):
    """The right half of a bogie: what shows of it under the skirt, down to the rail."""
    out, axle = (1, 0, 0), .302+HEAD
    if level.far:
        return [lathe([(.302, .435), (.302, .565), (0, .56)], 'steel', out, (0, axle, s*.87), 10) for s in (-1, 1)]
    fine, made = bool(level.bevel), []
    n = 48 if fine else 10
    for s in (-1, 1):
        at = (0, axle, .87*s)
        # The tread on the head of the rail, the flange in its groove, and the ring of rubber that carries the tyre.
        made.append(lathe([(.2, .468), (.311, .469), (.317, .473), (.318, .481), (.314, .489), (.3035, .4965), (.302, .504), (.302, .556), (.298, .563), (.262, .565),
                           (.258, .552)], 'steel', out, at, n))
        made.append(lathe([(.258, .552), (.236, .55), (.234, .556)], 'rubber', out, at, n))
        made.append(lathe([(.234, .556), (.21, .562), (.17, .55), (.09, .56), (.085, .6), (.05, .605), (0, .605)], 'metal', out, at, n))
        made.append(lathe([(.19, .62), (.192, .625), (.192, .645), (.19, .65), (.1, .65), (.095, .66), (.06, .66), (.06, .8)], 'metal', out, at, n))
        if fine:
            for i in range(10):
                a = 2*math.pi*i/10
                made.append(lathe([(.011, .552), (.011, .566), (.008, .57), (0, .57)], 'steel', out, (0, axle+.222*math.cos(a), .87*s+.222*math.sin(a)), 6))
        made.append(box((.87, .29, .87*s), (.2, .19, .26), 'dark', .02*level.bevel, 3))
        made.append(box((.87, .4, .87*s), (.16, .06, .2), 'rubber', .01*level.bevel, 2))
        made.append(tube([(.5, .42, 1.25*s), (.5, .2, 1.235*s), (.5, .06, 1.2*s)], .017, 'rubber', 10 if fine else 5))
    made.append(box((.87, .4, 0), (.13, .12, 1.9), 'dark', .025*level.bevel, 3))
    # The brake that drops on the rail, with its two hangers.
    made.append(box((.5, .058, 0), (.085, .062, .98), 'steel', .006*level.bevel, 2))
    made.append(box((.5, .108, 0), (.11, .05, .92), 'dark', .008*level.bevel, 2))
    for s in (-1, 1):
        made.append(box((.5, .2, .36*s), (.05, .16, .06), 'dark', .006*level.bevel, 2))
    return made


def eye(level):
    """A camera that looks back along the side, on its foot. It stands on the skin at the origin."""
    fine = bool(level.bevel)
    n = 28 if fine else 6 if level.far else 12
    foot = lathe([(.06, -.01), (.06, .004), (.055, .01), (.046, .014), (.042, .04)], 'plastic', (1, 0, 0), steps=n)
    # A round head, a little longer than wide, cut off flat behind for the lens.
    rows = []
    for i in range(13 if fine else 6):
        k = i/(12 if fine else 5)
        r = .06*math.sin(math.pi/2*min(1, k*1.6))**.7 if k < .62 else .06-.004*((k-.62)/.38)**2
        rows.append((max(r, 1e-4), -.085+.16*k))
    head = lathe(rows+[(.051, .079), (.048, .076)], 'plastic', (0, 0, 1), (.074, 0, 0), n)
    face = lathe([(.048, .076), (.03, .076), (.028, .079), (.02, .082), (0, .084)], 'lens', (0, 0, 1), (.074, 0, 0), n)
    return [foot, head, face]


def shapes(levels=3):
    single, double = FIRST[1]-FIRST[0], (SECOND[1]-SECOND[0])/2
    kinds = {
        'nose': lambda level: front(level)+roof(level),
        'cheek': cheek,
        'flank': lambda level: car(level, 2.185, bogie=0),
        'core': lambda level: car(level, 2.66, (-1.519, .011)),
        'single': lambda level: leaf(level, single, 1),
        'double': lambda level: leaf(level, double, 1),
        'eye': eye,
        'bogie': bogie,
    }
    # From the next street only the disc of light shows.
    disc = [lathe([(.1, 0), (.05, .001)], 'mirror', (0, 0, -1), steps=6), lathe([(.05, .001), (0, .001)], 'light', (0, 0, -1), steps=6)]
    lamps = [headlamp(n) for n in (40, 16, 8)]+[disc]
    return {'headlamp': lamps} | {name: [make(level) for level in LEVELS[:levels]] for name, make in kinds.items()}


#: Where the cameras stand, as Z and Y.
EYES = (1.72, 2.72), (2.95, 2.56)


def assembled(parts, level):
    """A whole cab end, for the eye only."""
    out = list(parts['nose'][level])
    for s in (-1, 1):
        for t, r in ((.432, .047), (.506, .055), (.598, .05)):
            u = s*t/.65*EDGE
            x, y, z = nose(u, .844+.025*t)
            for o in parts['headlamp'][level]:
                out.append(move(copy(o), (x, y, z-.004), -s*math.degrees(math.atan(.64*t)), size=r*10))
    right = list(parts['cheek'][level])
    middle = sum(SECOND)/2
    for part, at, turned in (('single', sum(FIRST)/2, 1), ('double', middle-.381, 1), ('double', middle+.381, -1)):
        right += [move(copy(o), (0, 0, at), size=(1, 1, turned)) for o in parts[part][level]]
    for z, y in EYES:
        right += [move(copy(o), side(z, y)) for o in parts['eye'][level]]
    for o in right:
        out += [o, mirrored(o)]
    return out
