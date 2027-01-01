"""The cars of the street, all of our own drawing. Panels are cut out of the skins in cars_skin.py, with true gaps between them.

Parts of car N: `N` is the body with its cabin, `N-half` what its two sides share, as the right one of them, `N-glass` what one sees through, `N-driver` who drives it and `N-head` that person's head,
`N-wheel` a wheel at the origin with its outside towards positive X, and `N-snow` what a winter night leaves on it. CARS=0,3 in the environment makes only those, to look at.
"""
import math
import os

import bmesh
from mathutils import Vector
from mathutils.bvhtree import BVHTree

from cars_skin import Skin, clamp, coachworks, mix, smooth, stances
from kit import box, copy, drape, lathe, mesh, move, plate, rounded, sheet, span, tube
import kit

REACH = .45
# The pressed panels. Their shade is smooth.
SHEETS = 'paint',
GREYS = {'paint': ((.16, .02, .025), .22), 'trim': (.03, .55), 'gloss': (.012, .1), 'rubber': (.02, .8), 'chrome': (.6, .15), 'alloy': (.45, .3), 'rim': (.05, .3), 'mirror': (.85, .08),
         'void': (.004, .9), 'cloth': (.05, .9), 'dash': (.03, .7), 'lens': (.7, .05), 'drl': (.9, .3), 'red-glass': ((.4, .006, .01), .06), 'red': ((.35, .01, .012), .12), 'glow': ((.7, .05, .03), .2),
         'amber': ((.8, .3, .03), .2), 'plate': (.75, .4), 'glass': (.02, .05), 'clear': (.3, .05), 'disc': (.3, .35), 'skin': ((.5, .32, .24), .6), 'shirt': ((.1, .15, .3), .8),
         'taxi': ((.9, .6, .1), .4), 'card': ((.05, .15, .5), .5), 'paper': (.5, .8), 'steel': (.06, .5), 'snow': (.85, .8)}
STRIPS = (5.5, 3.6, .4), (7, 1.5, .25), (-3, 3.6, .3), (.8, 4.5, .4)
LIGHT = (1, 1.1, -.9)
LOOKS = {
    'photo': dict(eye=(3.6, 1.55, -5), aim=(.05, .66, -.1), fov=38, colours=GREYS, light=LIGHT),
    'cab': dict(eye=(2.7, 2.3, -5.2), aim=(0, .7, 0), fov=36, colours=GREYS, light=LIGHT),
    'profile': dict(eye=(8, 1.2, 0), aim=(0, .72, 0), fov=34, colours=GREYS, light=LIGHT),
    'back': dict(eye=(3.4, 1.6, 5), aim=(0, .68, .2), fov=38, colours=GREYS, light=(1, 1.1, .9)),
    'lines': dict(eye=(4, 1.5, -3.4), aim=(0, .65, 0), fov=36, colours=GREYS, strips=STRIPS),
    'far': dict(eye=(3.4, 1.55, -4.2), aim=(.05, .62, -.2), fov=36, colours=GREYS, light=LIGHT, level=1),
    # A body that looks like a toy in clay is one.
    **{f'{coat}-{side}': dict(eye=eye, aim=aim, fov=fov, studio=True, colours=GREYS if coat == 'paint' else None, width=640, height=400, samples=12)
       for side, (eye, aim, fov) in {'front': ((4.6, 1.5, -6.2), (0, .62, -.1), 35), 'side': ((12, 1.1, 0), (0, .7, 0), 25), 'back': ((4.6, 1.6, 6.2), (0, .62, .1), 35), 'face': ((1.3, 1.3, -7.2), (0, .66, -1), 23)}.items()
       for coat in ('clay', 'paint')},
}
#: What gives each body a character of its own, in the order of `coachworks`.
STYLES = [
    # A small hatchback: a rising waist and a stub of a tail under a spoiler.
    dict(line=.77, rise=.07, low=.24, climb=.09, narrow=.235, wedge=.09, haunch=.016, hips=.008, fall=.06, spoiler=.08, spokes=5, face='round', lid=.78, float=True, bright=True,
         windows=dict(kick=.24, start=.5, fall=.05, lean=.12), size=dict(roof=-.035, belt=-.005, nose=.025, foot=.02, front=.02, w=.012), chin=.5, rake=.13),
    # The tall one: a high waist, square arches, dark plastic round its foot.
    dict(line=.83, rise=.01, low=.36, climb=.03, flare=.02, narrow=.225, clad=True, arch=.036, spokes=5, bright=True, face='tall', mirror='gloss', fall=.06, spoiler=.09,
         windows=dict(kick=.13, start=.55, fall=.04, lean=.14), size=dict(foot=.08, front=.0, back=-.12, nose=-.0, belt=.02, roof=-.09, w=.012), rake=.13, chin=.6, wedge=.05, haunch=.015),
    # A long saloon that is nearly a coupe.
    dict(line=.82, rise=.05, low=.2, climb=.08, lean=.056, narrow=.265, wedge=.055, haunch=.02, hips=.008, spokes=10, face='slim', fall=.05, lid=.62,
         windows=dict(kick=.14, start=.7, fall=.1, lean=.3), size=dict(nose=-.0, front=.06, foot=.04, belt=.025, roof=.01, w=.015), rake=.15, chin=.5),
    # A quick estate whose roof falls to a raked tailgate.
    dict(line=.8, rise=.06, low=.21, climb=.07, narrow=.235, wedge=.065, haunch=.022, hips=.008, spokes=5, twin=True, face='angular', box=True, bar=True, fall=.065, spoiler=.11,
         windows=dict(kick=.17, start=.56, fall=.07, lean=.2), size=dict(back=-.2, roof=-.03, belt=-.025, nose=.0, foot=.06, front=.05, w=.015), rake=.12, chin=.52),
    # A van with a short bonnet that runs on into the windscreen, and a face that leans back.
    dict(line=.66, p=4.3, q=8, size=dict(nose=-.13, foot=-.09), bonnet=1.2, rake=.2, chin=.48, narrow=.15, lean=.02, soft=.012, bow=.014, flare=.013, lip=.03, wedge=.0, spokes=0, face='van', mirror='trim', shoulder=.05, fall=.0, ledge=.25, rise=.0, climb=.0),
    # The estate of a taxi firm: long flat roof, upright tail, one straight line from end to end.
    dict(line=.85, rise=-.005, low=.22, climb=.02, narrow=.22, wedge=.02, spokes=0, cover=True, face='blade', fall=.03, lid=.8, spoiler=.06,
         windows=dict(kick=.07, lean=.05, wrap=True), size=dict(front=.0, foot=.05, back=.0, belt=.0, roof=-.04, nose=.0, w=.015), rake=.11, chin=.55),
    # What is left of the nineties.
    dict(line=.62, p=3.6, q=4.4, lean=.028, snout=.055, stern=.05, tuck=.04, barrel=.018, ridge=.004, roll=.005, groove=.004, ledge_=.004, sill=.0, bonnet=1.25, wedge=.01, narrow=.23, spokes=0, face='old', mirror='trim', shoulder=.034, hatch=.02, rake=.03, flare=.012, fall=.01, arch=.05),
    # The electric crossover: a smooth nose without a grille, a black roof that seems to float, strong hips.
    dict(line=.78, rise=.07, low=.34, climb=.05, flare=.02, hips=.01, narrow=.26, clad=True, arch=.036, spokes=5, swirl=.55, face='electric', mirror='gloss', wedge=.06, haunch=.03, fall=.13, spoiler=.1,
         float=True, windows=dict(kick=.24, start=.5, fall=.1, lean=.3), size=dict(back=-.28, roof=-.12, belt=-.02, nose=-.0, foot=.08, front=.06, w=.012), rake=.16, chin=.5),
    # An estate of fifteen years: soft lamps that reach far back, black steel wheels, and the box of last year's holiday on its roof.
    dict(line=.76, rise=.02, low=.24, climb=.02, barrel=.032, narrow=.225, wedge=.03, haunch=.006, spokes=0, steel=True, face='drop', fall=.03, lid=.76, spoiler=.03, box=True, load=True, heater=True,
         mirror='trim', windows=dict(kick=.05, start=.6, fall=.03, lean=.08), size=dict(back=-.03, roof=-.02, belt=-.02, nose=-.01, foot=.03, front=.02, w=.01), snout=.12, stern=.085, rake=.14, chin=.46),
    # A small car of the town: short, tall and round, with plain covers on its wheels.
    dict(line=.7, rise=.03, low=.26, climb=.03, barrel=.04, narrow=.2, wedge=.04, haunch=.008, spokes=0, cover=True, face='puck', fall=.035, lid=.78, spoiler=.03, heater=True, bonnet=1.35,
         windows=dict(kick=.1, start=.55, fall=.04, lean=.08), size=dict(back=.06, roof=.03, belt=-.01, nose=.03, foot=-.1, front=-.05), snout=.13, stern=.09, rake=.16, chin=.48),
]
GAP = .0018
#: How far inside the edge of the shoulder the bonnet and the tailgate end. No corner may be tighter, or the sheet folds.
RIM = .068
#: What throws shade on a part without belonging to it, by level.
BESIDE = {}
#: The names of all shapes that have a twin on the left, and of those twins. The file only holds the right ones.
RIGHT, LEFT = set(), set()


def thin(o):
    """A strip that lies on the paint. It would darken the whole panel under it."""
    o['thin'] = True
    return o


def reflected(o):
    """The same shape on the other side, with its exact normals. Turning a mesh over makes Blender guess them anew, and glass then mirrors in ripples."""
    data = o.data
    way = {(face.index, data.loops[k].vertex_index): tuple(data.corner_normals[k].vector) for face in data.polygons for k in face.loop_indices}
    twin = kit.mirrored(o)
    if data.has_custom_normals:
        made = twin.data
        rows = [None]*len(made.loops)
        for face in made.polygons:
            for k in face.loop_indices:
                x, y, z = way[face.index, made.loops[k].vertex_index]
                rows[k] = -x, y, z
        made.normals_split_custom_set(rows)
    return twin


def mirrored(o):
    twin = reflected(o)
    if o.get('thin'):
        thin(twin)
    RIGHT.add(o.name)
    LEFT.add(twin.name)
    return twin


#: The lamps, from the end near the middle (0) to the end at the side (1): the height of the upper and of the lower edge over the middle.
#: `inner` is the share of the width where they begin. Today they are slits, and only a van and an old car have more.
EYES = {
    'round': (.56, ((0, .02, -.03), (.2, .034, -.056), (.5, .05, -.066), (.8, .062, -.05), (1, .07, -.006))),
    'tall': (.6, ((0, .012, -.07), (.2, .032, -.086), (.65, .048, -.08), (1, .06, -.02))),
    'drop': (.5, ((0, .012, -.05), (.25, .038, -.08), (.6, .07, -.076), (1, .11, .02))),
    'puck': (.52, ((0, .03, -.05), (.16, .062, -.08), (.5, .078, -.088), (.84, .066, -.06), (1, .04, -.01))),
    'slim': (.5, ((0, .008, -.034), (.4, .026, -.046), (.75, .042, -.034), (1, .058, .012))),
    'angular': (.5, ((0, .026, -.05), (.14, .03, -.066), (.55, .044, -.054), (.8, .052, -.034), (1, .06, .01))),
    'blade': (.52, ((0, .03, -.05), (.75, .036, -.05), (1, .044, -.006))),
    'electric': (.52, ((0, .012, -.026), (.5, .028, -.04), (1, .05, .004))),
    'van': (.56, ((0, .026, -.034), (.3, .04, -.058), (.7, .075, -.05), (1, .125, .03))),
    'old': (.52, ((0, .064, -.088), (1, .064, -.088))),
}
#: Where the blocks of light sit in a lamp, as shares of its length.
BLOCKS = {'drop': (.3, .6), 'puck': (.42,), 'round': (.3, .62), 'tall': (.26, .56), 'slim': (.42, .7), 'angular': (.3, .58), 'blade': (.24, .52), 'electric': (.42, .7), 'van': (.16, .34, .5)}
#: The same for the tail, from the front end to the lid. The first number is how long they are.
TAILS = {
    'drop': (.19, ((0, .05, -.06), (.4, .052, -.15), (1, .044, -.15))),
    'puck': (.17, ((0, .07, -.03), (.4, .085, -.1), (1, .07, -.11))),
    'round': (.27, ((0, .05, .02), (.4, .056, -.05), (1, .044, -.06))),
    'tall': (.3, ((0, .046, .0), (.3, .042, -.05), (1, .036, -.056))),
    'slim': (.4, ((0, .036, .018), (.4, .036, -.03), (1, .03, -.04))),
    'angular': (.36, ((0, .044, .016), (.4, .042, -.036), (.7, .038, -.066), (1, .036, -.066))),
    'blade': (.2, ((0, .036, -.12), (.4, .036, -.12), (.46, .036, -.05), (1, .034, -.05))),
    'electric': (.36, ((0, .024, .002), (1, .022, -.024))),
    'van': (.13, ((0, .24, -.24), (1, .24, -.24))),
    'old': (.19, ((0, .055, -.08), (1, .055, -.08))),
}
#: How far the lamp goes on over the tailgate, in metres.
WRAPS = {'round': .17, 'tall': .25, 'slim': .27, 'angular': .23, 'electric': .3}
#: Which of them are joined by a line of light in a dark band.
JOINED = 'angular', 'electric'
#: The grille: its upper and lower edge, how much narrower it is below, and which way its bars run. It is a dark opening without a frame.
GRILLES = {'round': (-.004, .03, .96, 'flat'), 'tall': (-.004, .046, .97, 'flat'), 'drop': (.0, .1, .8, 'flat'), 'puck': (-.02, .05, .9, 'flat'), 'slim': (.004, .15, .74, 'mesh'), 'angular': (.024, .165, .86, 'flat'),
           'blade': (.022, .028, 1, 'flat'), 'van': (.014, .17, .86, 'flat'), 'old': (.055, .07, 1, 'upright')}


def between(shape, t, k):
    """The height at a share t along a lamp and a share k from its lower to its upper edge."""
    for (t0, a0, b0), (t1, a1, b1) in zip(shape, shape[1:]):
        if t <= t1:
            q = (t-t0)/(t1-t0)
            return mix(mix(b0, b1, q), mix(a0, a1, q), k)
    return mix(shape[-1][2], shape[-1][1], k)


def ring_of(shape, a, b, y):
    """The outline of a lamp with small round corners."""
    def fine(row):
        # The skin bends, so long edges need points of their own.
        out = [row[0]]
        for p, q in zip(row, row[1:]):
            n = max(1, round((q[0]-p[0])*(b-a)/.07))
            out += [tuple(mix(c, d, i/n) for c, d in zip(p, q)) for i in range(1, n+1)]
        return out
    lower, upper = fine([(t, low) for t, _, low in shape]), fine([(t, high) for t, high, _ in shape])
    ends = {0, len(lower)-1}
    corners = [(mix(a, b, t), y+v, .009 if i in ends else .004) for i, (t, v) in enumerate(lower)]
    ends = {0, len(upper)-1}
    corners += [(mix(a, b, t), y+v, .009 if i in ends else .004) for i, (t, v) in reversed(list(enumerate(upper)))]
    return rounded(corners, 3)


class Level:
    def __init__(self, step, bevel, segments, steps, near):
        self.step, self.bevel, self.segments, self.steps, self.near = step, bevel, segments, steps, near


LEVELS = Level(.12, .0022, 1, 36, True), Level(.22, 0, 0, 16, False)


class Car:
    def __init__(self, car, style, level):
        self.car, self.skin, self.level, self.style = car, Skin(car, style), level, style
        self.body, self.glass, self.driver, self.head = [], [], [], []
        self.van, self.old, self.clad = car.get('van'), style.get('face') == 'old', style.get('clad')
        s = self.skin
        # What the rear corner is cut from: the wall of a van runs up to its roof.
        self.flank = s.wall if self.van else s.lower
        self.rows = sorted({round(s.clear+k*(1.05-s.clear), 4) for k in (.06, .15, .36, .52, .88)}) if level.near else [s.clear+.12, .5, .7]

    def panel(self, skin, outline, material='paint', holes=(), out=0, depth=.016, bends=None, into=None, bevel=None, flush=False, both=True, drawn=()):
        bevel = self.level.bevel if bevel is None else bevel
        into = self.body if into is None else into
        # A panel over the middle of the car is made whole, and its right half is kept.
        half = not both and into is self.body
        o = plate(skin, outline, material, holes, out, bevel, max(1, self.level.segments), depth if self.level.near else 0, bends or self.bends(outline), flush=flush, half=half, drawn=drawn)
        into.append(o)
        if both or half:
            into.append(mirrored(o))
        return o

    def bends(self, outline, rows=None):
        us, vs = [p[0] for p in outline], [p[1] for p in outline]
        a, b, c, d = min(us), max(us), min(vs), max(vs)
        step = self.level.step
        lines = [v for v in rows or () if c+.01 < v < d-.01]
        plain = {*span(a, b, step)[1:-1], *(m for m in (0, self.skin.low.long) if a+.01 < m < b-.01)}
        return self.turns(a, b) if rows else sorted(plain), sorted(lines or span(c, d, step)[1:-1])

    def net(self, outline, rows, middle):
        """An even net for the nose and the tail, which bend both ways at once: without it a mirrored street breaks between two openings."""
        if not self.level.near:
            return dict(bends=self.bends(outline, rows))
        s = self.skin
        us, vs = [p[0] for p in outline], [p[1] for p in outline]
        a, b, c, d = min(us), max(us), min(vs), max(vs)
        right = span(0, b-middle, .058)[1:-1]
        across = [middle-k for k in reversed(right)]+[middle]+[middle+k for k in right]
        # Over the shoulder the rows follow its bend. No level line may graze the upper edge, which rises and falls a little.
        crest = min(s.rim(u) for u in (a, *across, b))-.03
        points = [a-.02, *across, b+.02]
        top = lambda u: self.over_shoulder(u, RIM)-s.rim(u)
        drawn = [[(u, s.rim(u)+k*top(u)) for u in points] for k in (-.08, .16, .38, .6, .82)] if d > crest+.05 else []
        return dict(bends=(across, [v for v in span(c, min(d, crest), .036)[1:-1]]), drawn=drawn)

    def turns(self, a, b):
        """Where the outline of the lower skin needs a line between two u: often where it turns and round the wheels, seldom on a door."""
        s, near = self.skin, self.level.near
        plan = s.low
        for middle in (0, plan.long):
            if a < middle-.01 and b > middle+.01:
                right = [u-middle for u in self.turns(middle, b)] if middle == 0 else [middle-u for u in self.turns(a, middle)]
                return [middle+u for u in sorted({-u for u in right} | {0} | set(right))]
        out, sum_, before, fine = [], 0, None, .02
        n = max(2, round((b-a)/fine))
        for i in range(n+1):
            u = mix(a, b, i/n)
            x, _, z = s.lower(u, s.r+.12)
            if before:
                dx, dz = x-before[0], z-before[1]
                way, far = math.atan2(dx, dz), math.hypot(dx, dz)
                wheel = near and any(s.arch-.45 < abs(z-axle) < s.arch+.17 for axle in s.axles)
                if before[2] is not None:
                    sum_ += abs(math.remainder(way-before[2], math.tau))/((.13 if self.van else .055) if near else .5)+far*((9 if self.van else 30) if wheel else 12 if near and not self.van and not s.axles[0] < z < s.axles[1] else 2.6)
                if sum_ >= 1 and b-u > .025:
                    out.append(u)
                    sum_ = 0
                before = x, z, way
            else:
                before = x, z, None
        return out

    def flow(self, outline, tall=False):
        """The bends and the drawn lines of a panel in the side. All rows run with the two lines of the side, so that a highlight does as well."""
        us, vs = [p[0] for p in outline], [p[1] for p in outline]
        a, b = min(us), max(us)
        if not self.level.near:
            return dict(bends=self.bends(outline, self.rows+[self.skin.rim((a+b)/2)+k for k in ((0, .2, .4, .6) if tall else (0, .05))]))
        s, across = self.skin, self.turns(a, b)
        points = [a-.02, *across, b+.02]
        def heights(u):
            sharp, soft, rim = s.crease_v(u, 0), s.crease_v(u, 1), s.rim(u)
            return [mix(s.clear, soft, .5), soft-.004, soft+.014, soft+.03, *(mix(soft, sharp, k) for k in ((.5,) if self.van else (.16, .33, .5, .67, .84))), sharp-.035, sharp-.004, sharp+.012, sharp+.028,
                    *(mix(sharp+.028, rim, k) for k in ((.5,) if self.van else (.33, .66))), *(rim+k for k in ((-.02, .06, .16, .28, .42, .56, .68) if tall else (0, .025, .055, .085, .12)))]
        lines = [[(u, v) for u, v in zip(points, row)] for row in zip(*(heights(u) for u in points))]
        if self.van:
            # The lip round a wheel is narrow, so it needs lines of its own.
            lips = .014, .03, .06
        else:
            lips = .012, .023, .034, .047, .06, .08, .1, .125, .15
        low = s.clear+.12
        lines += [self.arch(axle, s.low.u, low, gap) for axle in s.axles for gap in lips if a < s.low.u(axle)+s.arch and b > s.low.u(axle)-s.arch]
        return dict(bends=(across, []), drawn=[line for line in lines if any(min(vs)-.02 < v < max(vs)+.02 for _, v in line)])

    # Places on the lower skin.

    def over_shoulder(self, u, d):
        return self.skin.over(u, d)

    def arch(self, axle, u_of, bottom, gap=0, n=24):
        """The edge of a wheel opening from its rear foot over the top to its front foot, as (u, v)."""
        s, r = self.skin, self.skin.arch+gap
        low = math.asin(max(-1, (bottom-s.r)/r))
        n = n if self.level.near else 7
        return [(u_of(axle+r*math.cos(a)), s.r+r*math.sin(a)) for a in (mix(low, math.pi-low, i/n) for i in range(n+1))]

    def shell(self):
        s, near = self.skin, self.level.near
        u, low = s.low.u, s.clear
        f, r = s.axles
        ledge = .1                                             # how far the panels reach in under the windows
        rim_rows = lambda at: [s.rim(at)+k for k in ((0, .025, .055, .085, .12) if near else (0, .05))]
        rows = lambda at: self.rows+rim_rows(at)
        hinge, post = max(s.foot+.32, f+s.arch+.06), (s.front+s.back)/2-.04 if not self.van else s.front+1.25
        end = r-s.arch*.72 if not self.van else post
        sill = low+(.17 if self.clad else .105)
        joint_f, joint_r = u(f-s.arch-.012), u(r+s.arch+.012)
        # The upper edge of the sides, which ends at the bonnet, under the windows and at the lid.
        def top(a, b, inset=ledge):
            return [(at, self.over_shoulder(at, inset)) for at in reversed(span(a, b, .09 if near else .3))]
        bonnet = RIM if not self.van else .085
        U = u(hinge-GAP)
        # Front wing. It runs up the side of the windscreen.
        front_arch = [p for p in reversed(self.arch(f, u, sill))]
        # Wing and bumper meet a little above the axle, at the edge of the opening.
        guard = low+(.2 if self.van or self.clad else .1)
        meet = max(s.r+.07, guard+.04)
        rim_at = lambda axle, way: (u(axle+way*math.sqrt(s.arch**2-(meet-s.r)**2)), meet)
        ahead = [rim_at(f, -1), *(p for p in front_arch if p[0] > u(f) or p[1] > meet+.02)]
        self.panel(s.lower, [(u(f+s.arch)+.004, sill), (U, sill), *top(joint_f+GAP, U, bonnet), (joint_f+GAP, meet), *ahead], **self.flow([(joint_f, 0), (U, 1.4)]))
        # Doors.
        if self.van:
            doors = [(hinge, post)]
        else:
            doors = [(hinge, post), (post, end)]
        over_wheel = lambda z: s.r+math.sqrt(max(0, s.arch**2-(z-r)**2))
        for a, b in doors:
            A, B = u(a+GAP), u(b-GAP)
            out = [(A, sill), (B, sill), *top(A, B), ]
            rear_arch = self.arch(r, u, sill)
            if b == end and not self.van:
                # The rear door gives way to the wheel.
                foot = [p for p in reversed(rear_arch) if p[0] < B-.01]
                out = [(A, sill), *foot, (B, over_wheel(b-GAP)), *top(A, B)]
            self.panel(s.lower, out, **self.flow(out))
        # Rear side, round the corner as far as the lamps go.
        lid = s.low.across(s.w*(.8 if self.van else self.style.get('lid', .74)), rear=True)
        A, B = u((post if self.van else end)+GAP), lid-GAP
        ledge_rear = low+(.3 if self.van else .36)
        back = [p for p in reversed(self.arch(r, u, sill))]
        behind = [*(p for p in back if p[0] < u(r) or p[1] > meet+.02), rim_at(r, 1)]
        first = [p for p in behind if p[0] > A+.01]
        start = [(A, sill), (first[0][0]-.002, sill)] if first[0][0]-A > .02 and first[0][1] < sill+.05 else [(A, over_wheel(end+GAP))]
        eaves = lambda a, b: [(at, s.eaves(at)) for at in reversed(span(a, b, .09 if near else .3))]
        side = [*start, *first, (joint_r-GAP, meet), (joint_r-GAP, ledge_rear), (B, ledge_rear), *(eaves(A, B) if self.van else top(A, B, ledge))]
        lamp = self.tail_lamp(lid)
        holes = [lamp[0]]
        if self.van:
            # The sliding door hangs from a rail in a groove that runs on to the lamp, and closes against the opening of the wheel.
            rail = rounded([(A+.12, .985, .012), (lamp[0][0][0]-.09, .985, .012), (lamp[0][0][0]-.09, 1.02, .012), (A+.12, 1.02, .012)], 2)
            holes.append(rail)
            self.hollow(self.flank, rail, .014, 'trim', self.body)
            for z, low_ in ((r-.12, s.r+s.arch+.012),):
                line = [[s.wall(u(z)+k, v) for v in span(low_, s.eaves(u(z))-.05, .1)] for k in (.0035, -.0035)]
                seam = thin(sheet([[(x+.003, y, z_) for x, y, z_ in row] for row in line], 'void'))
                self.body += [seam, mirrored(seam)]
        self.panel(self.flank, side, holes=holes, **self.flow(side, self.van), flush=True)
        # Bumpers. They take the stones, so the lowest part is bare plastic.
        end_u = s.low.long
        nose_top = [(at, self.over_shoulder(at, bonnet)) for at in reversed(span(-joint_f, joint_f, .08 if near else .25))]
        holes, face = self.face(joint_f)
        # Below the axle the bumpers follow the opening of the wheel.
        def edge(axle, way, a, b):
            heights = [a, *(v for v in span(a, b, .035)[1:-1]), b] if near else [a, b]
            return [(u(axle+way*(.012+math.sqrt(max(0, s.arch**2-min(0, v-s.r)**2)))), v) for v in heights]
        flip = lambda row, middle=0: [(2*middle-p, v) for p, v in reversed(row)]
        round_f, round_r = edge(f, -1, guard, meet-GAP), edge(r, 1, guard, meet-GAP)
        front = [*round_f, *nose_top, *flip(round_f)]
        self.panel(s.lower, front, holes=[h for h in holes if h], **self.net(front, rows(0)+(rim_rows(joint_f) if self.van else []), 0), both=False, flush=True)
        for axle, way, middle in ((f, -1, 0), (r, 1, end_u)):
            side_edge = edge(axle, way, low-.03, guard-GAP)
            lip = [*side_edge, *flip(side_edge, middle)]
            if way > 0:
                lip = lip[::-1]
            self.panel(s.lower, lip, 'trim', out=.004, both=False, bends=self.bends(lip, [low, low+.05]))
        rear = [*flip([*round_r, (joint_r, ledge_rear-2*GAP)], end_u)[::-1], *[*round_r, (joint_r, ledge_rear-2*GAP)][::-1]]
        self.panel(s.lower, rear, both=False, **self.net(rear, [guard+.05, guard+.1, guard+.16, guard+.22], end_u))
        # The door at the back, or the lid of the boot down to the bumper.
        C = lid+GAP
        lid_top = [(at, self.over_shoulder(at, bonnet)) for at in reversed(span(C, 2*end_u-C, .09 if near else .3))]
        gate = [(C, ledge_rear), (2*end_u-C, ledge_rear), *lid_top]
        well = [(end_u+k, v) for k, v in rounded([(-.29, self.number()-.075, .02), (.29, self.number()-.075, .02), (.29, self.number()+.075, .02), (-.29, self.number()+.075, .02)], 3)]
        if self.van:
            # No daylight between the rear doors.
            self.body.append(box((0, 1.17, s.l-.17), (.08, 1.3, .01), 'void', 0))
        halves = [gate] if not self.van else [[(C, ledge_rear), (end_u-GAP, ledge_rear), *eaves(C, end_u-GAP)]]
        for half in halves if self.van else ():
            # Each rear door is one sheet from the bumper to the roof, and its window lies in the same surface.
            pane = rounded([(C+.09, 1.2, .05), (end_u-.07, 1.2, .05), (end_u-.07, 1.7, .05), (C+.09, 1.7, .05)], 5)
            lines = span(C, end_u-GAP, .08 if near else .25)[1:-1], span(ledge_rear, 1.86, .09 if near else .3)[1:-1]
            self.panel(s.wall, half, holes=[pane], bends=lines)
            self.panel(s.wall, pane, 'gloss', holes=[[(p+((C+end_u)/2-p)*.05, v+(1.45-v)*.06) for p, v in pane]], out=-.002, bevel=0, depth=0, bends=lines)
            self.panel(s.wall, [(p+((C+end_u)/2-p)*.04, v+(1.45-v)*.05) for p, v in pane], 'glass', out=-.003, bevel=0, depth=0, bends=lines, into=self.glass)
        for half in halves if not self.van else ():
            over, _ = self.wrap(lid)
            twins = [over, [(2*end_u-p, v) for p, v in reversed(over)]] if over else []
            self.panel(s.lower, half, holes=[well, *twins], **self.net(half, [ledge_rear+.06, ledge_rear+.12, ledge_rear+.2, ledge_rear+.3, *rim_rows(end_u)], end_u), both=self.van, flush=True)
        if not self.van:
            self.hollow(s.lower, well, .022, 'paint', self.body, both=False)
        # Sills.
        A, B = u(f+s.arch+.01), u(r-s.arch-.01)
        skirt = [(A, low-.012), (B, low-.012), (B, sill-GAP), (A, sill-GAP)]
        self.panel(s.lower, skirt, 'trim' if self.clad else 'paint', out=.006, bends=self.bends(skirt, [low+.02, low+.05, low+.08, low+.12]))
        # The bonnet, and the lid of a saloon.
        self.lids(bonnet)
        # Wheel houses, floor and the dark behind the gaps.
        for axle in s.axles:
            for x in (1, -1):
                liner = [[(x*(s.w-inward), s.r+q*(s.arch+.012)*math.sin(a), axle-x*q*(s.arch+.012)*math.cos(a)) for a in (mix(-.35, math.pi+.35, i/14) for i in range(15))]
                         for inward, q in ((.3, 1), (.035, 1))]
                self.body.append(sheet(liner, 'void'))
                self.body.append(sheet([[(x*(s.w-.3), s.r+q*(s.arch+.012)*math.sin(a), axle-x*q*(s.arch+.012)*math.cos(a)) for a in (mix(-.35, math.pi+.35, i/14) for i in range(15))] for q in (.05, 1)], 'void'))
            if self.clad:
                ring = [*[(p[0], p[1]) for p in self.arch(axle, u, low+.02)], *[(q[0], q[1]) for q in reversed(self.arch(axle, u, low+.02, .068))]]
                self.panel(s.lower, ring[::-1], 'trim', out=.018, depth=.024, bends=([], []))
        self.body.append(box((0, low+.03, 0), (2*s.w-.34, .03, 2*s.l-1.1), 'void', 0))
        inner = lambda a, v: tuple(k*q for k, q in zip(s.lower(a, v), (.925, 1, .955)))
        us = [a for a in span(0, end_u, .2)]
        for a, b in ((joint_f+.02, u(f-s.arch*.5)), (u(f+s.arch*1.02), u(r-s.arch*1.02)), (joint_r, end_u)):
            o = drape(inner, [[(a+(b-a)*i/8, v) for i in range(9)] for v in (low+.02, .5, s.belt-.08)], 'void')
            self.body += [o, mirrored(o)]
        self.lights(face, lamp)

    def lids(self, inset):
        """What lies between the two shoulders."""
        s, near = self.skin, self.level.near
        def rim(z, side, more=0):
            at = s.low.u(z)
            x, _, q = s.lower(at, self.over_shoulder(at, inset+2*GAP+more))
            return x, q
        n = 16 if near else 6
        def lid(z0, z1, name):
            edge = [rim(mix(z0, z1, i/n), 1) for i in range(n+1)]
            # The front of the bonnet follows the nose.
            nose = [s.lower(at, self.over_shoulder(at, inset+2*GAP)) for at in span(0, s.low.u(z0), .06 if near else .2)] if name == 'bonnet' else \
                [s.lower(at, self.over_shoulder(at, inset+2*GAP)) for at in span(s.low.u(z1), s.low.long, .06 if near else .2)]
            right = [(x, z) for x, _, z in nose]+edge if name == 'bonnet' else edge+[(x, z) for x, _, z in nose]
            clean = []
            for x, z in right:
                if not clean or math.hypot(x-clean[-1][0], z-clean[-1][1]) > .015:
                    clean.append((x, z))
            around = [(-x, z) for x, z in clean]+[(x, z) for x, z in reversed(clean) if x > .01]
            # The bonnet is one smooth sheet with even lines.
            xs = sorted({k*q for k in (-1, 1) for q in ([.07*i for i in range(12)] if near and not self.van else (0, .16, .32, .46, .58, .7) if near else (0, .5))})
            self.panel(s.lid, around, bends=(xs, span(-s.l, s.l, .09 if near and not self.van else self.level.step*1.7)), both=False)
        base = s.foot-.02
        lid(-s.l+.3, base, 'bonnet')
        # The dark tray with the wipers, under the edge of the windscreen.
        tray = [[(x*wide, s.height(x*wide, z)-.03, z) for x in (-1, -.5, 0, .5, 1)] for z, wide in ((s.foot+.2, s.w-.36), (s.foot-.06, s.w-.24))]
        self.body.append(sheet(tray, 'trim'))
        if s.tail < s.l-.25:
            lid(s.tail+.13, s.l-.25, 'boot')
        if near:
            for x0, x1 in ((-.02, .56), (-.6, -.04)):
                foot, tip = s.top.across(abs(x0)), s.top.across(abs(x1))
                a, b = (math.copysign(foot, x0), math.copysign(tip, x1))
                blade = [s.upper(mix(a, b, i/5), mix(.02, .07, i/5)) for i in range(6)]
                blade = [(x, y+.006, z-.012) for x, y, z in blade]
                self.body.append(tube(blade, .006, 'rubber', sides=5))

    def number(self):
        """The height of the plate at the back."""
        s = self.skin
        return s.clear+.46 if self.van else mix(s.clear+.36, s.deck, .46 if self.old else .36)

    def front_number(self):
        """The height of the plate at the front."""
        return self.skin.clear+(.41 if self.van or self.clad else .285)

    def face(self, limit):
        """The openings of the front: two lamps, a grille, an air intake and two slots."""
        s, kind = self.skin, self.style['face']
        y = s.nose*.8+(.085 if kind == 'van' else .035 if kind == 'old' else .055)
        inner, shape = EYES[kind]
        a = s.low.across(s.w*inner)
        # They reach round the corner, and up to where the shoulder begins to roll.
        b = min(limit-.04, s.low.across(s.w*.97)+(.3 if kind == 'van' else .17)) if kind != 'old' else s.low.across(s.w*.965)
        shape = [(t, min(high, s.rim(mix(a, b, t))+.022-y), low) for t, high, low in shape]
        lamp = ring_of(shape, a, b, y)
        left = [(-u, v) for u, v in reversed(lamp)]
        g, grille = a-.022, None
        if kind in GRILLES:
            high, deep, foot, *_ = GRILLES[kind]
            deep = min(deep, y-self.front_number()-.082)
            g *= .96
            grille = rounded([(-g*foot, y-deep, .02), (g*foot, y-deep, .02), (g, y+high, .008 if deep < .03 else .02), (-g, y+high, .008 if deep < .03 else .02)], 4)
        c = s.clear+(.27 if self.van or self.clad else .17)
        # How wide the intake is, and how far it reaches up and down.
        wide, up, down, foot = {'round': (.6, .1, .05, .8), 'slim': (.7, .035, .034, 1.08), 'tall': (.66, .05, .055, .86), 'drop': (.66, .05, .05, .92), 'puck': (.6, .06, .05, .84), 'angular': (.62, .06, .055, .86), 'blade': (.78, .03, .034, .95),
                                'electric': (.72, .045, .06, .88)}.get(kind, (.6, .04, .045, 1))
        up = min(up, self.front_number()-.082-c)
        w = s.low.across(s.w*wide)
        intake = rounded([(-w*foot, c-down, .025), (w*foot, c-down, .025), (w, c+up, .03), (-w, c+up, .03)], 4)
        x0, x1 = max(w*max(1, foot)+.05, s.low.across(s.w*.76)), min(limit-.05, s.low.across(s.w*.95))
        slot = {'round': [(x1-.1, c-.045, .01), (x1, c-.04, .01), (x1, c+.1, .015), (x1-.05, c+.1, .015)], 'tall': [(x1-.13, c-.05, .015), (x1, c-.04, .015), (x1, c+.13, .02), (x1-.06, c+.13, .015)],
                'slim': [(x0+.04, c-.05, .01), (x1, c-.045, .01), (x1, c+.09, .02), (x1-.05, c+.06, .02)], 'angular': [(x1-.12, c-.05, .012), (x1, c-.045, .012), (x1, c+.12, .015), (x1-.045, c+.12, .015)],
                'electric': [(x1-.07, c-.03, .01), (x1, c-.025, .01), (x1, c+.12, .015), (x1-.045, c+.12, .015)]}.get(kind, [(x0, c-.03, .012), (x1, c-.025, .012), (x1, c+.02, .012), (x0, c+.02, .012)])
        slot = rounded(slot, 3)
        # The plate lies in a hollow of its own.
        n = self.front_number()
        well = rounded([(-.272, n-.07, .012), (.272, n-.07, .012), (.272, n+.07, .012), (-.272, n+.07, .012)], 3)
        slots = [slot, [(-u, v) for u, v in reversed(slot)]]
        return [lamp, left, grille, intake, well, *slots], dict(well=well, lamp=lamp, grille=grille, intake=intake, slot=slot, a=a, b=b, y=y, shape=shape, kind=kind, c=c)

    def tail_lamp(self, lid):
        s, kind = self.skin, self.style['face']
        long, shape = TAILS[kind]
        a, b, y = lid-long, lid-.012, 1.11 if self.van else s.deck*(.8 if self.old else .83)+.012
        return ring_of(shape, a, b, y), a, b, y, shape

    def wrap(self, lid):
        """The rest of the tail lamp, on the tailgate."""
        kind = self.style['face']
        if kind not in WRAPS:
            return None, None
        _, _, _, y, shape = self.tail_lamp(lid)
        a, high, low = lid+.012, shape[-1][1], shape[-1][2]
        rest = (0, high, low), (.55, high*.95, low*.95), (1, high*.6, low*.25)
        return ring_of(rest, a, a+WRAPS[kind], y), rest

    def hollow(self, skin, ring, depth, material, into, floor=None, both=True):
        """The walls behind an opening, and its floor."""
        deep = lambda u, v: self.sunk(skin, u, v, depth(u) if callable(depth) else depth)
        area = sum(p[0]*q[1]-q[0]*p[1] for p, q in zip(ring, ring[1:]+ring[:1]))
        ring = ring if area > 0 else ring[::-1]
        walls = sheet([[skin(*p) for p in ring], [deep(*p) for p in ring]], material, round_=True)
        ground = plate(deep, ring, floor or material, bevel=0, depth=0, bends=self.bends(ring))
        into += [walls, ground]
        if both:
            into += [mirrored(walls), mirrored(ground)]

    def sunk(self, skin, u, v, depth):
        from kit import outward
        p, n = skin(u, v), outward(skin, u, v)
        return tuple(a-b*depth for a, b in zip(p, n))

    def lights(self, face, tail):
        s, near = self.skin, self.level.near
        f = face
        kind = f['kind']
        # A lamp is deep beside the grille and shallow round the corner, where its floor would fold.
        bay = lambda u: mix(.05, .012, smooth((abs(u)-mix(f['a'], f['b'], .5))/((f['b']-f['a'])*.35)))
        self.hollow(s.lower, f['lamp'], .06 if self.old else .022 if self.van else bay, 'chrome' if self.old else 'gloss', self.body, 'chrome' if self.old else 'alloy' if self.van else 'gloss')
        self.panel(s.lower, f['lamp'], 'clear', out=-.001, bevel=0, depth=0, into=self.glass)
        from mathutils import Vector
        steps = 20 if near else 8
        place = lambda t, k: (mix(f['a'], f['b'], t), f['y']+between(f['shape'], t, k))
        if self.old:
            (u, v0), (_, v1) = place(.4, 0), place(.4, 1)
            p = Vector(self.sunk(s.lower, u, (v0+v1)/2, .035))
            for profile, name in (([(.07, .004), (.066, 0), (.05, -.014), (.04, -.026)], 'mirror'), ([(.044, -.022), (.04, -.008), (.028, .003), (0, .008)], 'lens')):
                o = lathe(profile, name, (.05, 0, -1), p, steps)
                self.body += [o, mirrored(o)]
        # Blocks of light side by side in a dark bay, each in a bright cup.
        for share in BLOCKS.get(kind, ()):
            (u, v0), (_, v1) = place(share, .16), place(share, .74)
            v, high = (v0+v1)/2, min(.03, (v1-v0)/2)
            wide = min(.034, high*1.5)
            if not self.van:
                # A lens of glass in a bright ring, deep in the dark bay, that looks straight ahead whatever way the skin turns.
                size = max(.017, min(.029, (v1-v0)*.5))
                p = Vector(self.sunk(s.lower, u, v, .02))
                for profile, name in (([(1.2, .002), (1.14, .004), (1.02, -.006), (.98, -.02)], 'mirror'), ([(1, -.012), (.95, -.006), (.75, -.001), (.4, .003), (0, .004)], 'lens')):
                    o = lathe([(q*size, h) for q, h in profile], name, (.12, 0, -1), p, 18 if near else 8)
                    self.body += [o, mirrored(o)]
                continue
            for k, deep, name in ((1.22, .013, 'mirror'), (1, .006, 'lens')):
                skin = lambda a, b, deep=deep: self.sunk(s.lower, a, b, deep)
                block = [(u+k*wide*x, v+k*high*q, .3*high) for x, q in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
                o = plate(skin, rounded(block, 3 if near else 1), name, bevel=0, depth=.006, bends=([], []))
                self.body += [o, mirrored(o)]
        # The line of daylight. Each face carries it in another place.
        name, thick = 'amber' if self.old else 'drl', .011
        def strip(points, flat=True):
            rows = [[self.sunk(s.lower, u+(0 if flat else k), v+(k if flat else 0), .006) for u, v in points] for k in ((-thick/2, thick/2) if flat else (thick/2, -thick/2))]
            bar = sheet(rows, name)
            self.body.extend([bar, mirrored(bar)])
        along = [i/10 for i in range(11)]
        # Under the lamp or over it, and on some a hook at the inner or the outer end.
        under = kind in ('slim', 'round', 'electric')
        edge = [place(mix(.03, .96, t), 0 if under else 1) for t in along]
        strip([(u, v+(.007 if under else -.007)) for u, v in edge])
        for t in {'tall': (.03,), 'angular': (.05, .13), 'blade': (.03, .96), 'round': (.95,), 'van': (.05,)}.get(kind, ()):
            strip([place(t, k) for k in (.08, .4, .65, .94)], flat=False)
        if kind == 'electric':
            # One thin line of light from lamp to lamp.
            line = [[self.sunk(s.lower, u, f['y']+k, -.002) for u in span(-f['a']+.01, f['a']-.01, .08)] for k in (-.006, .006)]
            self.body.append(thin(sheet(line, 'drl')))
        if f['grille']:
            self.hollow(s.lower, f['grille'], .07 if self.van else .035, 'void', self.body, both=False)
            us = [p[0] for p in f['grille']]
            vs = [p[1] for p in f['grille']]
            foot, pattern = GRILLES[kind][2:]
            low, high = min(vs), max(vs)
            half = lambda v: max(us)*mix(foot, 1, (v-low)/(high-low))*.985
            def slat(points, wide, upright=False):
                rows = [[self.sunk(s.lower, u+(k if upright else 0), v+(0 if upright else k), d) for u, v in points] for k, d in ((-wide, .024), (-wide*.8, .007), (wide*.8, .007), (wide, .024))]
                self.body.append(sheet([row[::-1] for row in rows] if upright else rows, 'alloy' if self.old else 'trim'))
            if pattern != 'upright':
                n = max(2, round((high-low)/{'flat': .026, 'broad': .04, 'mesh': .024}[pattern]))
                for i in range(1, n):
                    v = mix(low, high, i/n)
                    slat([(u, v) for u in span(-half(v), half(v), .12)], .006 if pattern == 'flat' else .003)
            if pattern in ('upright', 'mesh') and near:
                n = round(2*max(us)/(.05 if pattern == 'upright' else .035))
                for i in range(1, n):
                    t = mix(-1, 1, i/n)
                    slat([(t*half(v), v) for v in (low+.004, high-.004)], .006 if pattern == 'upright' else .002, True)
        self.hollow(s.lower, f['intake'], .05, 'void', self.body, both=False)
        self.hollow(s.lower, f['well'], .022, 'trim', self.body, both=False)
        if self.van:
            # The face leans back over the intake, so one would look in under its floor.
            self.body.append(box((0, f['c']-.01, s.lower(0, f['c'])[2]+.1), (s.w*1.25, .17, .01), 'void', 0))
        vs = [p[1] for p in f['intake']]
        for i in range(1, 4):
            v = mix(min(vs), max(vs), i/4)
            row = span(-s.w*.52, s.w*.52, .12)
            self.body.append(sheet([[self.sunk(s.lower, u, v+k, d) for u in row] for k, d in ((-.007, .03), (-.006, .008), (.006, .008), (.007, .03))], 'trim'))
        # Air for the brakes goes in at the corners.
        self.hollow(s.lower, f['slot'], .03, 'void', self.body)
        # Tail lamps: a red glass over a tray with a bright bar, and the end of it amber.
        ring, a, b, y, shape = tail
        self.hollow(self.flank, ring, .045 if self.old or self.van else .022, 'red', self.body)
        self.panel(self.flank, ring, 'red-glass', out=-.001, bevel=0, depth=0, into=self.glass)
        def bar(t0, t1, k0, k1, name, deep=.02):
            rows = [[self.sunk(self.flank, mix(a, b, t), y+between(shape, t, k), deep) for t in span(t0, t1, .12)] for k in (k0, k1)]
            o = sheet(rows, name)
            self.body.extend([o, mirrored(o)])
        def loop(outline):
            if not near:
                return
            # A tube of light follows the edge of the lamp, over a floor of small prisms.
            cx, cy = sum(p[0] for p in outline)/len(outline), sum(p[1] for p in outline)/len(outline)
            inset = lambda k, d: [self.sunk(self.flank, cx+(p-cx)*(1-k*.6), cy+(v-cy)*(1-k), d) for p, v in outline]
            for rows, name in (([inset(.2, .02), inset(.24, .008), inset(.4, .008), inset(.44, .02)], 'glow'),):
                o = sheet(rows, name, round_=True)
                self.body.extend([o, mirrored(o)])
        # The indicator has an amber lens of its own. Behind red glass it would be lost by day.
        if self.old or self.van:
            for row in ((.12, .88, .7, .92, 'glow'), (.12, .88, .06, .3, 'glow')):
                bar(*row)
            bar(.05, .95, .34, .67, 'amber', -.003)
        else:
            area = sum(p[0]*q[1]-q[0]*p[1] for p, q in zip(ring, ring[1:]+ring[:1]))
            loop(ring if area > 0 else ring[::-1])
            if not near:
                bar(.12, .9, .72, .9, 'glow')
            bar(.42, .95, .3, .72, 'amber', -.003)
            over, rest = self.wrap(b+.012)
            if over:
                self.hollow(s.lower, over, .022, 'red', self.body)
                self.panel(s.lower, over, 'red-glass', out=-.001, bevel=0, depth=0, into=self.glass)
                area = sum(p[0]*q[1]-q[0]*p[1] for p, q in zip(over, over[1:]+over[:1]))
                loop(over if area > 0 else over[::-1])
                # Whoever comes from behind sees only this part, so the amber goes on over it.
                rows = [[self.sunk(s.lower, b+.024+WRAPS[kind]*t, y+between(rest, t, k), -.003) for t in span(.05, .9, .2)] for k in (.3, .72)]
                o = sheet(rows, 'amber')
                self.body += [o, mirrored(o)]
        if not self.old:
            # A reflector low at each corner.
            v = s.clear+(.27 if self.van or self.clad else .17)
            o = sheet([[self.sunk(s.lower, u, v+k, -.002) for u in span(b+.02, b+.2, .06)] for k in (-.012, .012)], 'red')
            thin(o)
            self.body += [o, mirrored(o)]
        if kind in JOINED:
            # A line of light in a dark band joins both lamps.
            us = span(b+.03+WRAPS[kind], s.low.long, .08)
            v = y+between(shape, 1, .55)
            for wide, name, out in ((.016, 'gloss', .002), (.005, 'glow', .0035)):
                o = thin(sheet([[self.sunk(s.lower, u, v+q, -out) for u in us] for q in (-wide, wide)], name))
                self.body += [o, mirrored(o)]
        # Plates stand upright on the bumper and in the well of the lid.
        for y, end in ((self.front_number(), -1), (self.number(), 1)):
            u = 0 if end < 0 else s.low.long
            rows = [s.lower(u, y+k)[2] for k in (-.065, 0, .065)]
            # Both stand in their wells, clear of whatever bulges behind them. That of a van is screwed to its door.
            z = min(rows)+.006 if end < 0 else rows[1]+.006 if self.van else max(rows)-.008
            self.body.append(box((0, y, z), (.5, .125, .012), 'trim', .003 if near else 0))
            self.body.append(sheet([[(-end*-.234*k, y+j, z+end*.0075) for k in (-1, 1)] for j in (-.054, .054)], 'plate'))
        self.badges()

    def badges(self):
        """A plain disc where makers put their sign, the handle of the tailgate and the lamps over its plate."""
        from kit import outward
        s, near = self.skin, self.level.near
        y = self.number()
        spots = [] if self.style['face'] == 'electric' else [(0, s.nose*.8+.095)]
        if not self.van:
            spots.append((s.low.long, y+.185))
        for u, v in spots:
            p, n = s.lower(u, v), outward(s.lower, u, v)
            self.body.append(thin(lathe([(.036, -.004), (.036, .003), (.033, .005), (.029, .0035), (0, .005)], 'chrome', tuple(n), tuple(p), 20 if near else 8)))
        if self.van:
            return
        end = s.low.long
        self.panel(s.lower, rounded([(end-.19, y+.082, .008), (end+.19, y+.082, .008), (end+.18, y+.112, .008), (end-.18, y+.112, .008)], 2), 'gloss' if not self.old else 'trim', out=.009, depth=.008,
                   bends=([end-.1, end, end+.1], []), both=False, bevel=.002 if near else 0)
        if near:
            for x in (-.1, .1):
                self.body.append(box((x, y+.079, s.lower(end, y+.08)[2]+.001), (.035, .007, .014), 'chrome', 0))

    def cabin(self):
        s, near = self.skin, self.level.near
        top = s.top
        u = lambda z, h: self.top_u(z, h)
        ws, rw = top.across((s.w-.1)*.86 if not self.van else s.w*.93), top.across((s.w-.1)*.8, rear=True) if not self.van else u(s.front+1.25, .5)-GAP
        rise = [.0, .2, .4, .6, .8, 1]
        post_z = (s.front+s.back)/2-.04 if not self.van else s.front+1.25
        # The side of the cabin is one pressing with an opening for the glass.
        side = [(ws, -.04), *[(p, -.04) for p in span(ws, rw, .1)[1:-1]], (rw, -.04), (rw, .5), (rw, 1), *[(p, 1) for p in reversed(span(ws, rw, .1)[1:-1])], (ws, 1), (ws, .5)]
        a, b = ws+.075, (rw-.11 if s.rails_ else rw-.2) if not self.van else u(post_z, .5)-.03
        shape = self.style.get('windows', {})
        kick, drop, lean = shape.get('kick', 0), shape.get('fall', 0), shape.get('lean', .07 if not self.van else 0)
        if shape.get('wrap'):
            b = rw-.05
        turn = mix(a, b, shape.get('start', .6))
        corners = [(a+.05, .07, .02), (turn, .075, .05), (b-.01, .09+kick, .035), (b-lean, .9-drop, .06), (mix(a, b, .55), .93, .05), (a+(.16 if not self.van else .1), .925, .05)]
        hole = rounded([p for k, p in enumerate(corners) if k not in ((1, 4) if self.van or self.old else ())], 5)
        self.panel(s.upper, side, holes=[hole], bends=(span(ws, rw, self.level.step*1.2)[1:-1], rise[1:-1]), depth=.02)
        # A seal of rubber with a bright strip, the glass a little deeper, and the post between the doors.
        middle = (sum(p[0] for p in hole)/len(hole), .5)
        smaller = lambda k, q: [(p+(middle[0]-p)*k, v+(.5-v)*q) for p, v in hole]
        self.panel(s.upper, hole, 'rubber', holes=[smaller(.026, .07)], out=-.004, bends=(span(a, b, .12), []), bevel=0)
        if not self.van:
            # A black line round the windows.
            self.panel(s.upper, smaller(-.009, -.028), 'rubber', holes=[hole], out=.002, bevel=0, depth=.004)
        if self.style.get('float'):
            # The last pillar is black, so that the roof seems to float.
            back = [(b-.012, .1+kick), (rw-.004, .12), (rw-.004, .97), (b-lean-.1, .97), (b-lean+.012, .9-drop)]
            self.panel(s.upper, back, 'gloss', out=.0015, bevel=0, depth=.004)
        pane = smaller(.012, .035)
        posts = [] if self.van else [post_z] if self.old or not shape.get('wrap') and not s.rails_ else [post_z, mix(post_z, s.back, .74 if shape.get('wrap') else .7)]
        self.panel(s.upper, pane, 'glass', out=-.007, bevel=0, depth=0, bends=(span(a, b, .16 if near else .4), [.25, .5, .75]), into=self.glass)
        for k, z in enumerate(posts):
            wide = .045 if not k else .022
            strip = [(u(z, .06)-wide, .06), (u(z, .06)+wide, .06), (u(z, .93)+wide*.9, .935), (u(z, .93)-wide*.9, .935)]
            self.panel(s.upper, strip, 'gloss' if not self.old else 'paint', out=-.0035, bevel=0, bends=([], [.3, .6]))
        # Windscreen and rear window with their black edges.
        for middle_u, half, low, high in ((0, ws, .02, 1.004), *(((top.long, top.long-rw, .06, 1.0 if self.style.get('spoiler') else .975),) if not self.van else ())):
            frame = [(middle_u-half+.002, low), (middle_u+half-.002, low), (middle_u+half-.002, high), (middle_u-half+.002, high)]
            window = [(middle_u+x, v) for x, v in rounded([(-half+.03, low+.05, .05), (half-.03, low+.05, .05), (half-.035, high-.05, .06), (-half+.035, high-.05, .06)], 5)]
            lines = ([middle_u+k for k in span(-half, half, .12 if near else .3)[1:-1]], [.25, .5, .75])
            lines[0].append(middle_u)
            self.panel(s.upper, frame, 'gloss', holes=[window], out=-.005, bevel=0, bends=lines, both=False, flush=True)
            self.panel(s.upper, window, 'glass', out=-.006, bevel=0, depth=0, bends=lines, into=self.glass, both=False)
            if middle_u and self.old is False:
                self.panel(s.upper, [(middle_u-half, low-.07), (middle_u+half, low-.07), (middle_u+half, low), (middle_u-half, low)], both=False, bends=(lines[0], []))
        # The roof in one piece, down to the gutter.
        drops = [0, .025, .055, .085, .13, .22, .42] if near else [0, .05, .1, .25, .42]
        ring = [q for q in span(0, 2*top.long, (.07 if self.van else .14) if near else .3)][:-1]
        rows = [[s.crown(q, d*min(1, 1)) for q in ring] for d in drops]
        middle_z = (s.front+s.back)/2
        def shaped(p, d):
            x, y, z = p
            # From the shoulder in, the sheet is one shallow dome.
            k = max(0, 1-(abs(x)/(s.w-.2))**2)*max(0, 1-(abs(z-middle_z)/((s.back-s.front)/2+.1))**4)
            return x, y+(s.roof_at(z)-y)*smooth(d/.2)*(.35+.65*k), z
        rows = [[shaped(p, d) for p in row] for row, d in zip(rows, drops)]
        skin = 'gloss' if self.style.get('float') else 'paint'
        # The rows run inwards, so they are turned to look at the sky.
        self.body.append(sheet(rows[::-1], skin, round_=True))
        spine = rows[-1]
        half = len(spine)//2
        bridge = [[(p[0]*(1-k), mix(p[1], max(p[1], s.roof_at(p[2])), 1-(1-k)**2), p[2]) for p in (spine[0:half+1])] for k in (0, .5, 1)]
        self.body += [sheet(bridge[::-1], skin), sheet([[(-x, y, z) for x, y, z in reversed(row)] for row in bridge[::-1]], skin)]
        if self.style.get('spoiler'):
            # A lip of the roof reaches out over the rear window.
            # It grows out of the sheet, so that its ends lie close.
            reach = top.across((s.w-.1)*.8, rear=True)
            us, rows = span(reach, 2*top.long-reach, .08), []
            for d, out, lift in ((.12, 0, -.004), (.09, 0, .003), (.09, 1, -.004), (.09, 1.04, -.016), (.07, .7, -.026), (.0, 0, -.004)):
                row = []
                for q in us:
                    x, y, z = shaped(s.crown(q, d), d)
                    ends = 1-abs((q-top.long)/(top.long-reach))**6
                    row.append((x, y+lift*ends, z+out*(self.style['spoiler']+.09)*ends))
                rows.append(row)
            self.body.append(sheet(rows, skin))
        ceiling = [[(x*(s.w-.4), s.roof_at(z)-.1, z) for x in (1, -1)] for z in (s.front+.15, s.back-.2)]
        self.body.append(sheet(ceiling, 'cloth'))
        if s.rails_:
            for x in (1, -1):
                rail = [(x*(s.w-.29), s.roof_at(mix(s.front+.2, s.back-.08, t))-.022+h, mix(s.front+.2, s.back-.08, t)) for t, h in ((0, -.01), (.03, .028), (.5, .036), (.97, .028), (1, -.01))]
                self.body.append(tube(rail, .013, 'gloss' if self.clad else 'alloy', sides=8 if near else 4))
        if not self.van and not self.old and near:
            self.body.append(tube([(0, s.roof_at(s.back)+h, s.back+z) for h, z in ((-.01, -.22), (.018, -.17), (.045, -.12), (.05, -.105))], .011, 'gloss', sides=6))
        if self.style.get('spoiler') and near:
            foot, tip = top.long-.02, top.long-.42
            line = [s.upper(mix(foot, tip, i/5), mix(.1, .16, i/5)) for i in range(6)]
            self.body.append(tube([(x, y+.004, z+.012) for x, y, z in line], .006, 'rubber', sides=5))
            x, y, z = s.upper(foot, .1)
            self.body.append(box((x, y, z+.008), (.05, .04, .03), 'trim', .008))
        if self.style.get('load'):
            # A box for skis and tents on two bars.
            z0, z1, base = s.front+.28, s.back-.12, s.roof+.075
            rows = []
            for k, high in ((.9, 0), (1, .05), (1, .13), (.93, .21), (.7, .27), (.02, .29)):
                ring = []
                for i in range(28 if near else 12):
                    a = 2*math.pi*i/(28 if near else 12)
                    c, q = math.copysign(abs(math.cos(a))**.35, math.cos(a)), math.copysign(abs(math.sin(a))**.35, math.sin(a))
                    # It is pointed at the front.
                    nose = 1-.3*clamp((-q-.3)/.7)**2
                    ring.append((-.14+.36*k*c*nose, base+high*(1-.35*clamp((-q-.2)/.8)), (z0+z1)/2-(z1-z0)/2*(k+.5)/1.5*-q))
                rows.append(ring)
            self.body.append(sheet(rows[::-1], 'gloss', round_=True))
            for z in (z0+.25, z1-.25):
                self.body.append(box((0, s.roof+.055, z), (2*s.w-.5, .025, .05), 'trim', .006))
        if self.old or self.van:
            self.body.append(tube([(.35, s.roof-.03, s.front+.05), (.35, s.roof+.3, s.front+.25)], .003, 'trim', sides=4))
        if s.taxi_:
            self.body += [box((0, s.roof+.017, .16), (.41, .026, .16), 'trim', .006), box((0, s.roof+.049, .16), (.36, .056, .125), 'taxi', .012)]

    def top_u(self, z, h):
        s, low, high = self.skin, 0, self.skin.top.long
        for _ in range(30):
            at = (low+high)/2
            low, high = (at, high) if s.upper(at, h)[2] < z else (low, at)
        return low

    def fittings(self):
        """Mirrors, handles, strips, tow bar and exhaust."""
        s, near = self.skin, self.level.near
        u = s.low.u
        z = s.foot+.42
        x = s.w-.06
        y = s.belt+.1
        steps = 9 if near else 5
        def bowl(scale, dz, drop=0):
            ring = []
            for i in range(steps*2):
                a = 2*math.pi*i/(steps*2)
                c, q = math.cos(a), math.sin(a)
                # A box with round corners, a little lower at its outer end.
                k = (abs(c)**3.4+abs(q)**3.4)**(-1/3.4)
                ring.append((x+.15+.112*k*c*scale-.22*dz, y+.03+.072*k*q*(scale-drop)*(1-.12*c), z+dz+.1*(.112*k*c*scale)))
            return ring
        coat = self.style.get('mirror', 'paint')
        cover = sheet([bowl(k, dz) for k, dz in ((1, .05), (1.01, .02), (.98, -.012), (.92, -.036), (.78, -.052), (.52, -.064), (.02, -.069))][::-1], coat, round_=True)
        pane = sheet([bowl(k, dz) for k, dz in ((.02, .04), (.93, .04), (.955, .05), (1, .05))][::-1], 'trim', round_=True)
        shine = sheet([bowl(k, .0415) for k in (.9, .02)], 'mirror', round_=True)
        # A flat foot carries it from the corner of the window.
        arm = sheet([[(x+dx, y+dy+h*c, z-.005+deep*q) for c, q in ((-1, -1), (-1, 1), (1, 1), (1, -1))] for dx, dy, h, deep in ((-.07, -.055, .03, .06), (.0, -.045, .022, .045), (.07, -.03, .016, .03))], 'trim', round_=True)
        self.body += [o for p in (cover, pane, shine, arm) for o in (p, mirrored(p))]
        hinge, post = max(s.foot+.32, s.axles[0]+s.arch+.06), (s.front+s.back)/2-.04 if not self.van else s.front+1.25
        end = s.axles[1]-s.arch*.72
        doors = [post] if self.van else [post, end]
        for b in doors:
            at = u(b-.15)
            v = s.rim(at)-.035
            if near:
                cup = rounded([(at-.08, v-.036, .028), (at+.06, v-.036, .028), (at+.06, v+.024, .028), (at-.08, v+.024, .028)], 3)
                self.panel(s.lower, cup, 'void', out=.002, bevel=0, depth=0, bends=(span(at-.08, at+.06, .035)[1:-1], span(v-.036, v+.024, .015)[1:-1]))
            if self.style['face'] == 'electric':
                # The handles lie flush in the door.
                continue
            grip = lambda k, q, out: tuple(p+n for p, n in zip(s.lower(at+k, v+q), (out, 0, 0)))
            rows = [[grip(mix(-.11, .11, i/6), q, o*(1 if 0 < i < 6 else .15)) for i in range(7)] for q, o in ((-.016, .014), (-.012, .034), (.01, .037), (.016, .016))]
            bar = sheet([row[::-1] for row in rows], 'paint' if not self.old and not self.van else 'trim')
            self.body += [bar, mirrored(bar)]
        if self.old or self.van:
            y0 = s.clear+.36
            A, B = u(s.axles[0]+s.arch+.05), u(s.axles[1]-s.arch-.05)
            self.panel(s.lower, [(A, y0-.022), (B, y0-.022), (B, y0+.022), (A, y0+.022)], 'trim', out=.009)
            for o in self.body[-2:]:
                thin(o)
        if near:
            flap = u(s.axles[1]+.12)
            top = s.crease_v(flap, 0)-.02 if not self.van else .955
            low = max(top-.16, s.r+s.arch+.02)
            o = plate(s.lower, rounded([(flap-.08, low, .02), (flap+.08, low, .02), (flap+.08, top, .02), (flap-.08, top, .02)], 3), 'paint', out=.0022, bevel=.0025, segments=1, depth=.006, bends=(span(flap-.08, flap+.08, .04)[1:-1], span(low, top, .04)[1:-1]))
            self.body.append(o)
        if self.style.get('heater') and near:
            # The socket for the block heater: a round cap beside the plate.
            from kit import outward
            at, v = s.low.across(.42), self.front_number()-.03
            p, n = s.lower(at, v), outward(s.lower, at, v)
            self.body.append(thin(lathe([(.026, -.004), (.026, .006), (.022, .01), (0, .011)], 'trim', tuple(n), tuple(p), 14)))
        if self.style.get('bar'):
            self.body.append(tube([(0, s.clear+.08, s.l-.25), (0, s.clear+.07, s.l+.0), (0, s.clear+.09, s.l+.035), (0, s.clear+.15, s.l+.04)], .015, 'trim', sides=6))
            self.body.append(lathe([(.002, .05), (.018, .042), (.025, .025), (.018, .008), (.012, 0)], 'chrome', (0, 1, 0), (0, s.clear+.14, s.l+.04), 12))
        if self.style.get('face') != 'electric':
            self.body.append(tube([(-.45, s.clear+.01, s.l-.3), (-.45, s.clear+.005, s.l-.07)], .026, 'chrome', sides=10 if near else 5, ends=False))

    def inside(self):
        s, near = self.skin, self.level.near
        belt, front = s.belt, s.front
        seat = max(s.foot+.98, front+.4)
        low, high, x = belt+.05, min(.42, s.roof-belt-.14), s.w*.44
        n = 9 if near else 5
        def cushion(cx, zc, y0, y1, wide, deep, lean, material='cloth'):
            rows = []
            for t, k in (((0, .9), (.12, 1), (.5, 1.02), (.85, .93), (.97, .8), (1, .5)) if near else ((0, 1), (.8, .95), (1, .7))):
                rows.append([(cx+wide*k*math.copysign(abs(math.cos(a))**.6, math.cos(a)), mix(y0, y1, t), zc+lean*t-deep*k*math.copysign(abs(math.sin(a))**.7, math.sin(a))) for a in (2*math.pi*i/n for i in range(n))])
            self.body.append(sheet(rows, material, round_=True))
            self.body.append(sheet([[(px, y1, pz) for px, _, pz in rows[-1]], [(cx, y1+.004, zc+lean)]*n], material, round_=True))
        benches = [seat]+([min(seat+.86, s.back-(.12 if s.tail > s.l-.25 else .34))] if s.back-seat > .5 and not self.van else [])
        for row in benches:
            for side in (-1, 1):
                cushion(side*x, row, s.clear+.35, low+high*.6, .235, .075, .1)
                cushion(side*x, row+.1, low+high*.6, low+high*.94, .125, .05, .02)
        # The dash with a hood over the instruments, and the wheel.
        dash = [[(k*(s.w-narrow), y, z) for k in (1, .5, 0, -.5, -1)] for y, z, narrow in ((belt-.02, s.foot+.06, .42), (belt+.04, s.foot+.25, .24), (belt+.05, s.foot+.42, .17), (belt+.015, s.foot+.5, .15), (belt-.3, s.foot+.5, .15))]
        self.body.append(sheet([row[::-1] for row in dash][::-1], 'dash'))
        hub = (-x, low+min(.055, high*.71-.2), seat-.5)
        ring = [(hub[0]+.18*math.sin(a), hub[1]+.18*math.cos(a), hub[2]-.42*.18*math.cos(a)) for a in (2*math.pi*i/(24 if near else 10) for i in range(25 if near else 11))]
        self.body.append(tube(ring, .013, 'dash', sides=6 if near else 4, ends=False))
        self.body.append(box(hub, (.12, .1, .06), 'dash', .01))
        # Door linings, a shelf or a load floor, and what people leave in a car.
        # The linings follow the body, which grows narrow behind the rear wheels.
        along = [s.front-.1, *(mix(s.axles[1]-.1, s.back, k) for k in ((0, .3, .6, .8, 1) if near else (0, .5, 1)))]
        across = [min(s.w-.12, *(s.lower(s.low.u(z), y)[0]-.07 for y in (belt-.1, belt-.02))) for z in along]
        for side in (-1, 1):
            row = list(zip(across, along))[::-side]
            self.body.append(sheet([[(side*x, y, z) for x, z in row] for y in (s.clear+.2, belt+.005)][::-1], 'cloth'))
        self.body.append(sheet([[(k*(s.w-.3), belt+.01, z) for k in (1, -1)] for z in (benches[-1]+.16, max(benches[-1]+.2, s.heel-.28))], 'cloth'))
        self.body.append(box((.33, belt+.056, s.foot+.33), (.11, .006, .11), 'card', 0))
        if near and not self.van:
            shelf = max(benches[-1]+.26, s.heel-.42)
            if self.style.get('box'):
                self.body.append(box((.28, belt+.075, shelf), (.34, .13, .2), 'paper', .006))
            else:
                # A folded blanket and a hat.
                self.body.append(box((-.26, belt+.035, shelf), (.38, .05, .2), 'card', .02))
                cushion(.3, shelf+.03, belt+.015, belt+.1, .1, .1, 0, 'paper')
        if near:
            # A receipt that nobody took off the dash.
            self.body.append(box((-.16, belt+.058, s.foot+.36), (.07, .004, .13), 'paper', 0))

    def person(self):
        """A figure behind the wheel that is dark enough to be anybody."""
        s = self.skin
        seat = max(s.foot+.98, s.front+.4)
        low, high, x = s.belt+.05, min(.42, s.roof-s.belt-.14), -s.w*.44
        n = 12 if self.level.near else 7
        def loft(rows, material, into=self.driver):
            into.append(sheet([[(x+dx+w*math.cos(a), y, seat+z-d*math.sin(a)) for a in (2*math.pi*i/n for i in range(n))] for y, w, d, z, dx in rows], material, round_=True))
        loft([(s.clear+.4, .19, .11, -.1, 0), (low+high*.1, .2, .12, -.13, 0), (low+high*.32, .215, .105, -.14, 0), (low+high*.42, .16, .085, -.15, 0), (low+high*.48, .06, .055, -.17, 0), (low+high*.6, .05, .05, -.19, 0)], 'shirt')
        c, h = low+high*.71, min(.124, high*.31)
        loft([(c+h*math.sin(t), .076*math.cos(t)+.001, .093*math.cos(t)+.001, -.205, 0) for t in (mix(-1.45, 1.52, i/8) for i in range(9))], 'skin', self.head)
        loft([(c+.008+h*1.03*math.sin(t), .081*math.cos(t)+.001, .096*math.cos(t)+.001, -.19, 0) for t in (mix(.15, 1.54, i/5) for i in range(6))], 'dash', self.head)
        for side in (-1, 1):
            arm = [(x+side*.2, low+high*.33, seat-.14), (x+side*.23, low+.03, seat-.27), (x+side*.165, low+min(.055, high*.71-.2)+.05, seat-.5)]
            self.driver.append(tube(arm, .045, 'shirt', sides=n-4))
            self.driver.append(tube([arm[-1], (arm[-1][0]-side*.01, arm[-1][1]+.035, arm[-1][2]-.045)], .03, 'skin', sides=n-4))

    def snow(self):
        """A blanket over all that lies level enough to hold it: thick on the roof and the bonnet, ragged at its edge."""
        s, step = self.skin, .095
        bm = bmesh.new()
        for o in (*self.body, *self.glass):
            bm.from_mesh(o.data)
        below = BVHTree.FromBMesh(bm)
        bm.free()
        xs, zs = span(-s.w-.24, s.w+.24, step), span(-s.l, s.l, step)
        top = [[(below.ray_cast(Vector((x, 4, z)), Vector((0, -1, 0)))[0] or Vector((0, -1, 0))).y for x in xs] for z in zs]
        uneven = lambda x, z: math.sin(x*7.1+z*3.3)*.4+math.sin(x*15.7-z*11.9)*.3+math.sin(x*31-z*27+1)*.3
        holds = lambda j, i: 0 <= j < len(zs) and 0 <= i < len(xs) and top[j][i] > s.nose*.72+.05*uneven(xs[i], zs[j])
        tiles = []
        for j in range(len(zs)-1):
            for i in range(len(xs)-1):
                corners = [(j, i), (j, i+1), (j+1, i+1), (j+1, i)]
                if all(holds(*c) for c in corners):
                    level = [top[a][b] for a, b in corners]
                    # It slides off the side windows and stays on the windscreen.
                    if max(level)-min(level) < .13:
                        tiles.append(corners)
        near = {}
        for corners in tiles:
            for c in corners:
                near[c] = near.get(c, 0)+1
        depth = {}
        for (j, i), count in near.items():
            # Thin at the rim, and it fills steps such as the foot of the windscreen.
            ring = [near.get((j+a, i+b), 0) for a in (-1, 0, 1) for b in (-1, 0, 1)]
            full = sum(ring)/36
            around = [top[j+a][i+b] for a in (-1, 0, 1) for b in (-1, 0, 1) if (j+a, i+b) in near]
            filled = max(top[j][i], sum(around)/len(around))
            x, z = xs[i], zs[j]
            if s.rails_:
                # It lies over the rails as well.
                full += .8*math.exp(-((abs(x)-s.w+.29)/.08)**2) if s.front+.1 < z < s.back else 0
                filled += .03*math.exp(-((abs(x)-s.w+.29)/.08)**2) if s.front+.1 < z < s.back else 0
            depth[j, i] = (x+.012*uneven(z, x), filled+(.004 if count < 4 else mix(.022, .062, clamp(full*1.6-.6))+.009*uneven(x*1.3, z)), z+.012*uneven(x+2, z))
        # The rim runs smoothly: each of its corners moves to the middle of its neighbours, and lies on what is under it there.
        rim = {}
        for corners in tiles:
            for a, b in zip(corners, corners[1:]+corners[:1]):
                rim[frozenset((a, b))] = rim.get(frozenset((a, b)), 0)+1
        beside = {}
        for a, b in (tuple(edge) for edge, count in rim.items() if count == 1):
            beside.setdefault(a, []).append(b)
            beside.setdefault(b, []).append(a)
        for _ in range(3):
            moved = {c: [(depth[c][k]+sum(depth[o][k] for o in others)/len(others))/2 for k in (0, 2)] for c, others in beside.items()}
            for c, (x, z) in moved.items():
                hit = below.ray_cast(Vector((x, 4, z)), Vector((0, -1, 0)))[0]
                y = hit.y+.004 if hit and abs(hit.y-depth[c][1]) < .08 else depth[c][1]
                depth[c] = (x, y, z)
        order = {c: k for k, c in enumerate(depth)}
        return [mesh(list(depth.values()), [tuple(order[c] for c in reversed(corners)) for corners in tiles], 'snow')]

    def wheel(self):
        """A tyre with a tread and a round shoulder, a rim with spokes, and the disc and caliper behind them."""
        s, near = self.skin, self.level.near
        r, steps, out = s.r, 30 if near else 14, []
        plain = self.old or self.van or not self.style.get('spokes')
        rim = r*(.71 if not plain else .62)
        steel = self.style.get('steel')
        alloy = 'steel' if steel else 'alloy' if plain or self.style.get('bright') else 'rim'
        # A wide tyre fills the arch and stands flush with it.
        more = 0 if plain else -.012
        put = lambda profile, material, n=steps: out.append(lathe([(a, b) for a, b in profile], material, (1, 0, 0), (0, 0, 0), n))
        tread = [(r*.8, -.215), (r-.012, -.21), (r, -.195)]
        if near:
            for k in (-.14, -.1, -.06):
                tread += [(r, k-.004), (r-.007, k-.003), (r-.007, k+.003), (r, k+.004)]
        # Along the street a tyre and a rim need their outlines alone.
        put([*tread, (r, -.032), (r-.005, -.015), (r-.018, -.004), (mix(r, rim, .3), .003), (mix(r, rim, .36), .0055), (mix(r, rim, .5), .006), (mix(r, rim, .56), .0035), (mix(r, rim, .8), .0025), (rim+.012, .0), (rim, -.012)] if near else
            [(r*.8, -.215), (r, -.2), (r, -.03), (r-.014, -.004), (mix(r, rim, .45), .006), (rim, -.004)], 'rubber')
        put([(rim, -.012), (rim+.004, -.004), (rim-.004, .0), (rim-.012, -.006), (rim-.018, -.04), (rim-.03, -.13), (rim-.04, -.19)] if near else [(rim, -.004), (rim-.012, -.006), (rim-.02, -.05), (rim-.04, -.19)], alloy)
        # The lip of the rim is bare metal, whatever colour the rest has.
        if near:
            put([(rim+.003, -.003), (rim-.002, .002), (rim-.009, .0), (rim-.013, -.008)], 'steel' if steel else 'alloy')
        put([(rim-.03, -.15), (0, -.151)][0:2], 'void')
        spokes = self.style.get('spokes')
        if spokes:
            put([(rim*.8, -.105), (rim*.8, -.082), (rim*.42, -.08), (rim*.4, -.07), (.05, -.068)], 'disc')
            if near:
                # The caliper grips the disc behind the axle.
                arc = [(rim*q*math.cos(a), rim*q*math.sin(a)) for q, way in ((.86, 1), (.56, -1)) for a in (mix(-.42, .42, (i if way > 0 else 5-i)/5) for i in range(6))]
                out.append(sheet([[(x, y, z) for y, z in arc] for x in (-.112, -.05)][::-1], 'trim', round_=True))
                out.append(mesh([(-.05, y, z) for y, z in arc], [(i, i+1, 10-i, 11-i) for i in range(5)], 'trim'))
            hub = .062
            # Pairs of thin spokes, or wide ones that lean like the blades of a turbine.
            swirl = self.style.get('swirl', 0)
            turns = [2*math.pi*i/spokes+k for i in range(spokes) for k in ((-.17, .17) if self.style.get('twin') else (0,))]
            for start in turns:
                half = (.05, .062) if swirl else (.017, .013) if self.style.get('twin') else (.034, .024) if spokes < 8 else (.018, .012)
                def at(q, side, x):
                    a = start+swirl*(q/rim)**1.5
                    c, d = math.cos(a), math.sin(a)
                    return x, q*c-side*d, q*d+side*c
                line = [(hub*.6, half[0]*1.1, -.012), (hub*1.3, half[0]*.85, -.014), (rim*.55, half[1]*.85, -.022), (rim*.85, half[1], -.02), (rim-.008, half[1]*1.5, -.01)]
                rows = [[at(q, -w, x-.03), at(q, -w, x-.004), at(q, -w*.7, x), at(q, w*.7, x), at(q, w, x-.004), at(q, w, x-.03)] for q, w, x in line]
                out.append(sheet([row[::-1] for row in rows], alloy))
            put([(hub+.006, -.03), (hub+.004, -.012), (hub*.75, -.007), (.028, -.007), (.026, -.002), (.002, 0)], alloy, 20 if near else 8)
            if near:
                for i in range(5):
                    a = 2*math.pi*(i+.5)/5
                    out.append(lathe([(.0075, -.012), (.007, -.004), (0, -.003)], 'chrome', (1, 0, 0), (0, .046*math.cos(a), .046*math.sin(a)), 6))
        else:
            # A steel wheel with a dished cover that has slots near its edge.
            cover = [(rim-.012, -.012), (rim*.93, -.006), (rim*.8, -.028), (rim*.62, -.03), (rim*.5, -.012), (rim*.3, -.004), (.03, -.004), (.002, -.002)]
            if steel:
                cover = [(rim-.012, -.03), (rim*.9, -.05), (rim*.74, -.052), (rim*.6, -.03), (rim*.42, -.026), (rim*.34, -.045), (.045, -.045), (.04, -.02), (.002, -.018)]
            put(cover, 'steel' if steel else 'alloy')
            for i in range(10 if near else 0):
                a = 2*math.pi*i/10
                q = rim*.71
                c, d = math.cos(a), math.sin(a)
                deep = -.05 if steel else -.0265
                ring = [(deep, (q+.017*math.cos(t))*c-.022*math.sin(t)*d, (q+.017*math.cos(t))*d+.022*math.sin(t)*c) for t in (2*math.pi*k/8 for k in range(8))]
                out.append(sheet([ring[::-1], [(deep+.0002, q*c, q*d)]*8], 'void', round_=True))
        return [move(o, (more, 0, 0)) for o in out] if more else out


def bodies():
    """The sizes of all bodies. The electric crossover stands on the floor of the tall one, so that traffic knows only the one."""
    known = coachworks()
    tall = {k: v for k, v in known[1].items() if k not in ('rails', 'clad')}
    known.append(dict(tall, foot=tall['foot']-.12, front=tall['front']-.05, nose=tall['nose']-.04))
    # The old estate and the small one stand on the floors of the younger ones.
    known += [dict(known[3]), dict(known[0])]
    return [dict(sizes, **stance) for sizes, stance in zip(known, stances())]


#: The bodies of this file. The others are in cars_more.py, because no file may be larger than 1.5 MB.
OWN = range(5)


def shapes(levels=2, own=OWN):
    wanted = os.environ.get('CARS')
    parts = {}
    for i, sizes in enumerate(bodies()):
        if str(i) not in wanted.split(',') if wanted else i not in own:
            continue
        made = []
        for level in LEVELS[:levels]:
            car = Car(sizes, STYLES[i], level)
            car.skin.rails_, car.skin.taxi_ = sizes.get('rails'), sizes.get('taxi')
            car.shell()
            car.cabin()
            car.fittings()
            car.inside()
            car.person()
            wheels = car.wheel()
            made.append((car.body, car.glass, car.driver, wheels, car.head, car.snow() if level.near else None))
        for k, name in enumerate((f'{i}', f'{i}-glass', f'{i}-driver', f'{i}-wheel', f'{i}-head', f'{i}-snow')):
            parts[name] = [m[k] for m in made if m[k]]
        whole = parts[f'{i}']
        parts[f'{i}'] = [[o for o in level if o.name not in RIGHT | LEFT] for level in whole]
        parts[f'{i}-half'] = [[o for o in level if o.name in RIGHT] for level in whole]
        BESIDE[f'{i}'] = [[o for o in level if o.name in RIGHT | LEFT] for level in whole]
        BESIDE[f'{i}-half'] = [[o for o in level if o.name not in RIGHT] for level in whole]
    return parts


def assembled(parts, level):
    """One car on its wheels."""
    name = next(iter(parts))
    s = bodies()[int(name)]
    # The clear covers of the lamps would only hide them in these pictures.
    out = [o for part in (name, name+'-glass', name+'-driver', name+'-head', *((name+'-snow',) if os.environ.get('SNOW') else ())) for o in parts[part][level] if 'clear' not in o.data.materials]
    for o in parts[name+'-half'][level]:
        out += [o, reflected(o)]
    for z in s['axles']:
        for o in parts[name+'-wheel'][level]:
            right = move(copy(o), (s['w']-.012, s['r'], z))
            out += [right, move(copy(o), (-s['w']+.012, s['r'], z), 180)]
    return out


for _look in LOOKS.values():
    _look.update({'width': 720, 'height': 460, 'samples': 10} | _look | {'whole': True})
