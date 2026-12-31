"""The skins of a car in metres: its middle on the ground is the origin, the nose looks towards negative Z, the right side has positive X.

A body is two closed shapes. The lower one runs round the bumpers and the sides and rolls over its shoulder onto the bonnet, so that a
highlight never breaks where one panel ends. The upper one holds the windows. In plan both are superellipses, which have no point where a
straight side turns into a round corner. The sizes come from `coachworks` in src/vehicles/cars/coachwork.ts, which traffic and parking use.
"""
import math
import re
from bisect import bisect
from pathlib import Path

SOURCE = Path(__file__).resolve().parent.parent.parent/'src/vehicles/cars/coachwork.ts'


def coachworks():
    """The bodies of the game, in its own order."""
    text = SOURCE.read_text()
    def read(body, base=None):
        out = dict(base or {})
        for key, value in re.findall(r'(\w+):(\[[^\]]*\]|true|-?[\d.]+)', body):
            out[key] = True if value == 'true' else [float(v) for v in value[1:-1].split(',')] if value[0] == '[' else float(value)
        return out
    estate = read(re.search(r'const estate:Coachwork=\{(.*?)\}', text)[1])
    rows = re.search(r'export const coachworks:readonly Coachwork\[\]=\[\n(.*?)\n\]', text, re.S)[1]
    return [estate if row.strip() == 'estate,' else read(row, estate if '...estate' in row else None) for row in rows.split('\n')]


def stances():
    """The axles and the wheels of the sculpted bodies."""
    rows = re.search(r'const stances.*?=\[\n(.*?)\n\]', SOURCE.read_text(), re.S)[1]
    return [dict(axles=[float(v) for v in a.split(',')], r=float(r)) for a, r in re.findall(r'axles:\[([^\]]*)\],r:([\d.]+)', rows)]


def mix(a, b, t):
    return a+(b-a)*t


def clamp(t):
    return min(1, max(0, t))


def smooth(t):
    t = clamp(t)
    return t*t*(3-2*t)


def crease(d, r):
    """The size of d, round within r of its edge."""
    return math.sqrt(d*d+r*r)-r


class Plan:
    """An outline seen from above, by metres `u` from the middle of the front over the right side to the middle of the rear."""
    def __init__(self, w, front, back, p, q, middle=None):
        self.w, self.m, self.p, self.q = w, (front+back)/2 if middle is None else middle, p, q
        self.a, self.b = self.m-front, back-self.m
        self.angles = [math.pi*i/1600 for i in range(1601)]
        points = [self.unit(a) for a in self.angles]
        self.far = [0.]
        for s, t in zip(points, points[1:]):
            size = self.a if s[1] < 0 else self.b
            self.far.append(self.far[-1]+math.hypot((t[0]-s[0])*w, (t[1]-s[1])*size))
        self.long = self.far[-1]

    def unit(self, angle):
        s, c = math.sin(angle), -math.cos(angle)
        long, p = (self.a, self.p) if c < 0 else (self.b, self.q)
        r = (abs(s/self.w)**p+abs(c/long)**p)**(-1/p)
        return s*r/self.w, c*r/long

    def at(self, u):
        """The place at u as shares of the half width and of the length of its end."""
        flip = 1
        if u < 0:
            u, flip = -u, -1
        if u > self.long:
            u, flip = 2*self.long-u, -flip
        i = min(1599, max(0, bisect(self.far, u)-1))
        t = (u-self.far[i])/(self.far[i+1]-self.far[i])
        x, z = self.unit(mix(self.angles[i], self.angles[i+1], t))
        return flip*x, z

    def u(self, z):
        """The u on the right side at a Z."""
        low, high = 0, self.long
        for _ in range(40):
            u = (low+high)/2
            s = self.at(u)[1]
            if self.m+s*(self.a if s < 0 else self.b) < z:
                low = u
            else:
                high = u
        return low

    def across(self, x, rear=False):
        """The u at the front, or at the rear, that is x to the right."""
        low, high = 0, self.long/2
        for _ in range(40):
            u = (low+high)/2
            if abs(self.at(self.long-u if rear else u)[0])*self.w < x:
                low = u
            else:
                high = u
        return self.long-low if rear else low


class Skin:
    """Both shapes of one car. `style` bends the plain sizes into a body with a character of its own."""
    def __init__(self, car, style):
        self.__dict__.update(car)
        self.style = style
        # Small steps away from the plain sizes, for the eye alone: traffic and parking keep the plain ones.
        for key, more in style.get('size', {}).items():
            setattr(self, key, getattr(self, key)+more)
        self.shoulder = style.get('shoulder', .055)
        if self.tail > self.l-.25:
            # A tailgate that rose above the waist would fold inwards under the window.
            self.deck = min(self.deck, self.belt+style.get('wedge', .03))
        self.low = Plan(self.w, -self.l, self.l, style.get('p', 4.2), style.get('q', 5.2))
        # The rear window stands within the shoulder of the tailgate.
        self.heel = min(self.tail+.07, self.l-style.get('hatch', .05)-.07)
        self.tall = bool(car.get('van'))
        # The load room of a van has the outline of the sides below it, so that both are one wall.
        self.top = Plan(self.w, self.foot-.1, self.l, 7, self.low.q, 0) if self.tall else Plan(self.w-.1, self.foot-.1, self.heel, 4.4, 5)
        self.arch = self.r+style.get('arch', .032)

    # The lower shape.

    def height(self, x, z):
        """The bonnet, the ledge under the windows and the lid of the boot, before the shoulder rolls down."""
        if z < self.foot:
            t = clamp((z+self.l)/(self.foot+self.l))
            line = mix(self.nose, self.belt, 1-(1-t)**self.style.get('bonnet', 1.7))
            swell = .035+.02*math.sin(math.pi*t)
        elif z > self.tail:
            t = clamp((self.l-z)/max(.05, self.l-self.tail))
            line, swell = mix(self.deck, self.belt+self.style.get('wedge', .03), t), .03
        else:
            t = (z-self.foot)/(self.tail-self.foot)
            line, swell = self.belt+self.style.get('wedge', .03)*smooth(t), .035
        k = clamp(abs(x)/self.w)
        # Over the rear wheel the shoulder rises like a muscle.
        haunch = self.style.get('haunch', 0)*math.exp(-((z-self.axles[1]+.05)/.42)**2)
        return line+haunch+swell*(1-k**2.4)-.012

    def creases(self, z):
        """The two lines of the side at a Z, as shares of its height: the sharp one under the windows, and the soft one over the sill."""
        style = self.style
        return style.get('line', .74)+style.get('rise', .05)*z/self.l, style.get('low', .2)+style.get('climb', .05)*z/self.l

    def crease_v(self, u, which):
        """The height of such a line at a u."""
        x, z = self.low.at(u)
        z = self.low.m+z*(self.low.a if z < 0 else self.low.b)
        return self.clear+self.creases(z)[which]*(self.rim(u)+self.bend(z)-self.clear)

    def tuck(self, y, z, top):
        """How far the side lies inside its widest line."""
        k = clamp((y-self.clear)/(top-self.clear))
        style = self.style
        under = .034*clamp(1-k/.17)**2
        line, foot = self.creases(z)
        # Over the sharp line the side leans in. Under it lies a shallow plane that darkens, and the door runs flat to the soft line.
        lean = style.get('lean', .05)*(crease((k-line)/.26, style.get('soft', .02))+(k-line)/.26)/2
        plane = style.get('groove', .02)*smooth((line-k)/.05)*smooth((k-line+.44)/.4)
        plane += style.get('groove', .02)*.8*smooth((k-foot)/.06)*smooth((foot+.42-k)/.36)
        # Right over each line lies a narrow ledge that looks up, so that the sky draws both of them on any paint.
        plane += style.get('ledge_', .013)*smooth((k-line)/.032)+style.get('sill', .011)*smooth((k-foot)/.034)
        # Nose and tail are smooth.
        plane *= smooth((self.l-abs(z)-.12)/.4)
        if self.tall:
            # The side of a van is one sheet: nearly flat, with a soft bow under its crease. Hollows would bend the street it shows.
            plane = style.get('bow', .012)*clamp((line-k)/line)**2
        flare, wide = style.get('flare', .034), style.get('lip', .075)
        out = 0
        for a, flare in zip(self.axles, (flare, flare+style.get('hips', 0))):
            d = math.hypot(z-a, y-self.r)
            out += flare*math.exp(-((d-self.arch)/wide)**2) if d > self.arch else flare
        return max(0, under+lean+plane+style.get('flare', .034)*.75-out)

    def end(self, y, top, rear):
        """How far the nose or the tail lies behind the tip of its bumper."""
        k = clamp((y-self.clear)/(top-self.clear))
        if rear:
            lip = self.style.get('ledge', .52)
            return .085*clamp(1-k/.24)**2+.028*smooth((k-lip)/.05)+self.style.get('hatch', .05)*clamp((k-lip)/(1-lip))**1.5
        lip = self.style.get('chin', .5)
        return .06*clamp(1-k/.2)**2+.016*smooth((k-lip)/.08)+self.style.get('rake', .07)*clamp((k-lip)/(1-lip))**1.7

    def plan(self, u, y, top):
        x, z = self.low.at(u)
        side = self.low.m+z*(self.low.a if z < 0 else self.low.b)
        return x*(self.w-self.tuck(y, side, top)), side-math.copysign(1, z)*abs(z)**9*self.end(y, top, z > 0)

    def rim(self, u):
        """The highest line of the side, where the shoulder begins to roll."""
        x, z = self.low.at(u)
        z = self.low.m+z*(self.low.a if z < 0 else self.low.b)
        return self.height(x*self.w, z)-self.bend(z)

    def bend(self, z):
        """How round the shoulder is. Beside the doors of a van there is none: the wall goes on up."""
        return mix(self.shoulder, .006, smooth((z-self.foot+.1)/.25)) if self.tall else self.shoulder

    def wall_at(self, x, z, y):
        """A place on the one wall of a van from the sill to the roof, by the shares x and z of its outline and the height."""
        side = self.low.m+z*(self.low.a if z < 0 else self.low.b)
        top = self.height(x*self.w, side)
        edge = top-self.bend(side)
        def inset(of, total):
            if y <= edge:
                return of(y)
            # It leaves the side below in the same direction, and leans in a little on its way to the roof.
            t, far = y-edge, self.roof_at(side)-.075-edge
            slope = (of(edge)-of(edge-.02))/.02
            return of(edge)+slope*t+(total-slope*far)*(t/far)**2
        across, along = inset(lambda v: self.tuck(v, side, top), .075), inset(lambda v: self.end(v, top, z > 0), .07)
        return x*(self.w-across), y, side-math.copysign(1, z)*abs(z)**9*along

    def wall(self, u, v):
        return self.wall_at(*self.low.at(u), v)

    def eaves(self, u):
        """The height at which the roof of a van begins."""
        z = self.low.at(u)[1]
        return self.roof_at(self.low.m+z*(self.low.a if z < 0 else self.low.b))-.075

    def lower(self, u, v):
        """`v` is the height, and past the shoulder the metres along the skin."""
        edge, r = self.rim(u), self.shoulder
        if self.tall:
            z = self.low.at(u)[1]
            r = self.bend(self.low.m+z*(self.low.a if z < 0 else self.low.b))
        if v <= edge:
            x, z = self.plan(u, v, edge+r)
            return x, v, z
        x, z = self.plan(u, edge, edge+r)
        e = 1e-3
        (x0, z0), (x1, z1) = self.plan(u-e, edge, self.rim(u-e)+r), self.plan(u+e, edge, self.rim(u+e)+r)
        dx, dz = x1-x0, z1-z0
        long = math.hypot(dx, dz)
        # To the inside is a quarter turn from the way round.
        nx, nz = -dz/long, dx/long
        a = v-edge
        if a < r*math.pi/2:
            d, drop = r*(1-math.cos(a/r)), r*(1-math.sin(a/r))
        else:
            d, drop = r+a-r*math.pi/2, 0
        x, z = x+nx*d, z+nz*d
        return x, self.height(x, z)-drop, z

    def lid(self, a, z):
        """The bonnet or the lid of the boot, by metres to the left and along the car."""
        return -a, self.height(a, z), z

    def over(self, u, d):
        """The v of a place d metres in from the edge of the shoulder."""
        z = self.low.at(u)[1]
        r = self.bend(self.low.m+z*(self.low.a if z < 0 else self.low.b))
        return self.rim(u)+r*math.pi/2+d-r

    # The upper shape. h is 0 at the foot of the windows and 1 where the roof begins.

    def roof_at(self, z):
        """The highest line of the roof. It falls towards the tail."""
        return self.roof-self.style.get('fall', .02)*clamp((z-self.front)/(self.back-self.front))**2

    def upper(self, u, h):
        x, z = self.top.at(u)
        if self.tall:
            front = mix(self.foot-.1, self.front-.1, max(0, h))-.03*math.sin(math.pi*clamp(h))
            along = -z*front if z < 0 else z*self.l
            y = mix(self.height(x*self.w, along)-.02, self.roof_at(along)-.075, h)
            if z >= 0:
                return self.wall_at(x, z, y)
            return x/max(.5, abs(self.low.at(self.low.u(along))[0]))*abs(self.wall_at(self.low.at(self.low.u(along))[0], along/self.l, y)[0]), y, along
        roof = self.w-self.style.get('narrow', .235)
        # The sides bow out a little on their way up.
        half = mix(self.w-.085, roof, clamp(h)**1.12)+.016*math.sin(math.pi*clamp(h))
        front, back = mix(self.foot-.1, self.front-.1, max(0, h))-.03*math.sin(math.pi*clamp(h)), mix(self.heel, min(self.heel, self.back+.07), max(0, h))+.04*math.sin(math.pi*clamp(h))
        middle = (front+back)/2
        along = middle+z*(middle-front if z < 0 else back-middle)
        foot = self.height(x*self.w, along)-.02
        return x*half, mix(foot, self.roof_at(along)-.075, h), along

    def crown(self, u, d):
        """The roof, by metres in from its edge."""
        r = .075
        x, y, z = self.upper(u, 1)
        e = 1e-3
        a, b = self.upper(u-e, 1), self.upper(u+e, 1)
        dx, dz = b[0]-a[0], b[2]-a[2]
        long = math.hypot(dx, dz)
        nx, nz = -dz/long, dx/long
        # The bend goes on from the lean of the windows, or the roof would sit on them like a hat.
        below = self.upper(u, .96)
        lean = min(1.25, max(.1, math.atan2((x-below[0])*nx+(z-below[2])*nz, y-below[1])))
        turn = 1.45-lean
        a = lean+min(turn, d/r)
        q, rise = r*(math.cos(lean)-math.cos(a)), r*(math.sin(a)-math.sin(lean))
        if d > r*turn:
            q, rise = q+(d-r*turn)*math.sin(a), rise+(d-r*turn)*math.cos(a)*.4
        return x+nx*q, y+rise, z+nz*q
