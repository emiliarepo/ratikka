"""Original meshes in millimetres. Forward is -Y, up is Z and the chin is at zero."""
from dataclasses import dataclass
from math import exp, pi, sin, cos, sqrt


def bell(t, centre, radius):
    return exp(-((t - centre) / radius) ** 2)


def ramp(t, low, high):
    q = min(1, max(0, (t - low) / (high - low)))
    return q*q*(3-2*q)


def lerp(a, b, t):
    return a + (b - a) * t


def section(profile, height):
    for (lo, *a), (hi, *b) in zip(profile, profile[1:]):
        if height <= hi:
            return [lerp(x, y, (height-lo)/(hi-lo)) for x, y in zip(a, b)]
    return profile[-1][1:]


class Mesh:
    def __init__(self):
        self.vertices = []
        self.faces = []
        self.parts = {}
        self.sclera = {}
        self.landmarks = {}

    def point(self, x, depth, z):
        self.vertices.append((x, -depth, z))
        return len(self.vertices)-1

    def join(self, lower, upper, close=False, flip=False):
        assert len(lower) == len(upper)
        for i in range(0 if close else 1, len(lower)):
            face = tuple(dict.fromkeys((lower[i-1], lower[i], upper[i], upper[i-1])))
            if len(face) > 2:
                self.faces.append(face[::-1] if flip else face)

    def cap(self, loop, centre, flip=False):
        self.join(loop, [centre] * len(loop), True, flip)

    def mark(self, name):
        self.parts[name] = len(self.vertices)


@dataclass(frozen=True)
class Shape:
    feminine: float = 0
    age: float = 0
    weight: float = 0
    breadth: float = 0
    bridge: float = 0
    cheek: float = 0
    child: float = 0


# Height, half width, depth of the front plane, depth of the occiput and underside.
# The underside of the jaw climbs towards the mastoid behind the ear.
SKULL = [
    (0, 26, 76, -12, 9), (4, 33, 82, -25, 10), (11, 42, 84, -38, 11),
    (20, 50, 84, -49, 12), (28, 55, 83, -57, 11), (37, 58, 85, -66, 9),
    (49, 60, 87, -75, 7), (67, 63, 86, -85, 4), (81, 67, 85, -93, 1),
    (95, 70, 85, -98, 0), (111, 70, 85, -103, 0), (123, 69, 88, -105, 0),
    (135, 70, 91, -106, 0), (149, 71, 90, -106, 0), (166, 72, 86, -101, 0),
    (182, 69, 79, -94, 0), (197, 62, 68, -82, 0), (210, 51, 53, -67, 0),
    (221, 34, 34, -45, 0), (227, 17, 15, -23, 0), (229, 0, -4, -4, 0)
]

# Positions in the reference head. Additional loops turn under the lower lip
# and over the edge of the nostril. Fewer are needed on the vault.
X = [0, 3.5, 7, 11, 14, 17, 21, 26, 31, 36, 41, 46, 51, 55, 60, 64, 67, 69, 70]
Z = [0, 4, 10, 17, 23, 28, 33, 37, 40, 43, 45, 46.5, 47.5, 48.5, 50, 53,
     55, 58, 62, 67, 70, 72.5, 75, 77, 80, 84, 89, 95, 101, 106, 111, 116,
     121, 126, 130, 135, 141, 144, 148, 152, 155, 160, 174, 187, 199, 210, 219, 225, 228]
# Projection above the mid-face. One section per row, sampled from
# the septum across the nostril and the outer wing into the cheek.
NOSE = [
    (62,    0,   0,   0,   0,   0,    0,    0),
    (67,  1.8, 1.5,  .6,  .3,  .4,    0,    0),
    (70,  4.5, 3.2,  .3, 1.5, 3.5,  1.8,  -.6),
    (72.5, 10, 7.8, 2.4, 4.9, 8.6,  5.3, -1.1),
    (75, 16.4,  14, 8.1, 7.2,  12,  7.1, -1.3),
    (77, 21.7,  20,  15,  10,  13,  7.3, -1.1),
    (80, 25.8,  25,  20,  13,  11,  5.8,  -.7),
    (84,   26,  25,  20,  12, 6.7,  3.6,  -.3),
    (89,   23,  22,  16, 8.8, 4.3,  2.1,   .1),
    (95,   20,  19,  14, 6.6, 2.8,  1.1,   .2),
    (101,  17,  16,  11, 4.5, 1.7,   .7,   .1),
    (106,  14,  13, 8.3, 3.3, 1.1,   .6,    0),
    (111,  11, 9.5, 5.8, 2.4,  .7,   .3,    0),
    (116, 8.2, 7.2, 4.4, 1.8,  .5,   .2,    0),
    (121, 5.5, 4.8,   3, 1.4,  .4,   .1,    0),
    (126, 3.5,   3,   2,   1,  .4,   .2,    0),
    (130, 1.5, 1.2,  .8,  .4,  .2,   0,    0),
    (135,   0,   0,   0,   0,   0,   0,    0)
]
LIPS = [(33, -1.6), (37, -.5), (40, 2.7), (43, 4.9), (45, 4.6), (46.5, 2.9),
        (47.5, .15), (48.5, 3), (50, 4.4), (53, 3.6), (55, 2.1), (58, .6), (62, 0)]


def young_face(x, h, width, front, rise):
    """A continuous round cheek from the lower lid to a short chin."""
    a, t = abs(x), abs(x)/70
    width += 3*bell(h, 83, 22)-3*bell(h, 22, 24)
    z = h + rise*t**3.8 + 4*t*t*bell(h, 32, 29) + 5*ramp(h, 44, 0)
    d = front*sqrt(max(0, 1-t*t)) + 7*t*t*(1-t**6)
    d += 2.4*bell(a, 0, 18)*bell(h, 15, 11)-5*bell(h, 0, 7)*(1-t*t)
    # One soft pad in place of the adult cheekbone and hollow. Neither
    # a ridge over the eye nor a fold from the nose to the mouth.
    d += 9*bell(a, 40, 22)*bell(h, 82, 27) + 3*bell(a, 29, 21)*bell(h, 53, 24)
    d -= 1.3*bell(a, 31, 19)*bell(h, 113, 12)
    d += 2*bell(a, 0, 10)*bell(h, 99, 16)
    d += 11*bell(a, 0, 10)*bell(h, 83, 9) + 4*bell(a, 10, 5)*bell(h, 77, 5)
    d -= 1.8*bell(a, 7, 3)*bell(h, 74, 2.4)
    d += .7*bell(a, 4, 3)*bell(h, 62, 7)
    if 33 <= h <= 62:
        d += section(LIPS, h)[0]*(1-ramp(a, 7, 24))
        z += .7*bell(a, 5, 4)*bell(h, 54, 4)
    return t*width*(-1 if x < 0 else 1), d, z


def skin(s, x, h):
    """Sculpt one vertical section from the underside of the jaw to the vault."""
    f, age, mass = s.feminine, s.age, s.weight
    width, front, _, rise = section(SKULL, h)
    if s.child and h < 149:
        return young_face(x, h, width, front, rise)
    t, a = abs(x)/70, abs(x)
    # The ramus rises behind the jowl. Keep the point of the chin forward
    # even where the loose skin beneath it runs back almost to the throat.
    jaw = bell(h, 32, 29)
    width += 6*s.breadth + 4*ramp(h, 229, 199)
    width += (3*mass-4.5*f+age)*jaw + (1.7*mass+1.6*s.cheek)*bell(h, 84, 23)
    width -= (1.7+1.5*f)*bell(h, 15, 19)
    width += age*(2.7*bell(h, 12, 14)-1.4*bell(h, 35, 14)*ramp(t, .35, .9))
    width += 1.2*bell(h, 99, 24)
    z = h + rise*t**3.8 + (3.2*f-1.6)*bell(h, 6, 25)
    z += 4.5*t*t*jaw + (4+1.6*f)*ramp(h, 44, 0)
    z -= age*4.3*bell(a, 40, 16)*bell(h, 18, 19)
    d = front*sqrt(max(0, 1-t*t)) + (8-4*jaw)*t*t*(1-t**6)
    d += (6.2-2*f)*bell(a, 10, 22)*bell(h, 16, 12) - 6.4*bell(h, 0, 7)*(1-t*t)
    d -= 2.2*bell(h, 32, 6)*bell(a, 0, 19)
    d += (2.3+1.7*mass+2*age)*bell(a, 42, 16)*bell(h, 34, 24)
    d -= 1.2*age*bell(a, 25+.27*(44-h), 5)*bell(h, 34, 13)
    # Under the chin, carry the jowl into a second roll over the neck.
    z -= age*bell(a, 18, 26)*bell(h, 1, 10)*(3.1+2.3*t)
    d -= age*bell(a, 19, 26)*bell(h, 6, 3.3)*3.1
    # Cheekbone over the hollow of the cheek, then the descending fat pad.
    # Weight widens the lower face more than it fills the space by the nose.
    d += (5.5+3*s.cheek)*bell(a, 46, 22)*bell(h, 94, 19)
    d -= (2.1-.9*mass)*bell(a, 52, 15)*bell(h, 63, 22)
    d += (4+2.7*f+2.5*mass)*bell(a, 36, 16)*bell(h, 76-10*age, 23)
    d += (1.3+1.6*mass)*bell(a, 28, 16)*bell(h, 58, 24)
    d -= 3.4*bell(a, 60, 10)*bell(h, 122, 18)
    # The brow overhangs the whole orbit. The upper lid returns underneath
    # it. The tear trough swoops down and out towards the cheek.
    d -= (9.5-2*f)*bell(a, 31, 20)*bell(h, 112, 11)
    d += (7.3-2.5*f)*bell(a, 27, 25)*bell(h, 128+2.6*bell(a, 36, 18), 8)
    d += 2.9*bell(a, 10, 11)*bell(h, 126, 13)
    d -= 2.3*bell(a, 14, 6)*bell(h, 110, 10)
    d -= (1.2+2.4*age)*bell(a, 30, 18)*bell(h, 95+.012*(a-35)**2, 4.5)
    d += (.6+1.9*age)*bell(a, 30, 17)*bell(h, 102, 4.1)
    d -= 2.3*bell(a, 49, 9)*bell(h, 115, 6)
    d += 2.1*bell(a, 47, 11)*bell(h, 126, 6)
    d -= age*bell(a, 55, 9)*(1.2*bell(h, 106-.41*(a-55), 2.4)+bell(h, 111, 2.3))
    d -= age*bell(a, 6.5, 2.7)*bell(h, 132, 11)*1.25
    # Shallow interrupted folds. Vary their height across the two
    # frontal eminences, keeping their ends level with the temples.
    if 135 < h < 170:
        support = age*bell(a, 16, 29)
        z += support*(1.9*sin(.083*x)+1.2*cos(.19*x))
        d -= support*(1.3*bell(h, 144, 2)+.9*bell(h, 155, 2.4))
    if 62 <= h <= 135 and a < 26:
        row = section(NOSE, h)
        reach = section(list(zip(X, [*row, 0])), a*(1+.06*f))[0]
        d += reach*(.94-.13*f+.09*s.bridge+.1*age)
        d -= 1.8*bell(a, 8.5, 3.1)*bell(h, 73, 2.4)
        d -= 1.5*bell(a, 0, 9)*bell(h, 114, 12)
        z += (2.1*f-4.9*age)*bell(a, 0, 10)*bell(h, 80, 11)
        z += 1.3*bell(a, 9, 4.8)*bell(h, 73, 3.7)
        z -= 1.2*bell(a, 15, 3.9)*bell(h, 76, 4)
    # Nasolabial fold runs from the wing past the corner of the mouth,
    # leaving a narrow ridge on the cheek side and a recess at the corner.
    fold = 19+.38*(72-h)
    d -= (1+1.6*age)*bell(a, fold, 3.8)*bell(h, 59, 20)
    d += (.45+1.15*age)*bell(a, fold+5, 6)*bell(h, 61, 19)
    d -= (1.4+1.8*age)*bell(a, 25, 4.4)*bell(h, 47, 4.2)
    d += (.8-1.6*age)*bell(a, 0, 23)*bell(h, 52, 16)
    d += 1.35*bell(a, 5, 3.2)*bell(h, 62, 8)-1.2*bell(a, 0, 3.6)*bell(h, 62, 7)
    if 33 <= h <= 62:
        extent = 1-ramp(a, 9, 27)
        bow = 1.28*bell(a, 6, 4.5)-.48*bell(a, 0, 3.5)
        z += bow*bell(h, 54, 4)*extent
        z += ((.07*f-.16*age)*(h-47.5)-.55*bell(a, 0, 4))*extent*bell(h, 48, 8)
        d += section(LIPS, h)[0]*(.9+.18*f-.12*age)*extent
        d -= 1.2*bell(h, 47.5, 1.4)*bell(a, 19, 6)
        z += .24*ramp(a, 0, 25)*ramp(a, 42, 27)*bell(h, 48, 10)
    angle = 33-27*ramp(d, 1, 74)
    width += 1.1*bell(h+rise*t**3.8, angle+9, 18)*ramp(t, .5, 1)
    width -= 2*(1-ramp(h+rise*t**3.8, angle-18, angle+15))*ramp(t, .5, .99)
    d += x/70*1.1*bell(h, 79, 17)
    z += x/70*.85*bell(h, 134, 17) + .24*sin(x*.064)*bell(h, 48, 9)
    x = x*width/70 + .81*bell(h, 31, 25) - .48*bell(h, 87, 13) + x*(.027+.055*f)*bell(h, 48, 14)*bell(a, 24, 16)
    return x, d, z


def soften(mesh, front):
    """Blend neighbouring planes through the cheek and the wing of the nose.

    Only adjust depth. The lips have closely spaced loops, so use the
    distance between samples when averaging slopes on either side.
    """
    def depth(v, lo, hi, axis):
        a, b = points[lo], points[hi]
        return lerp(a[1], b[1], (points[v][axis]-a[axis])/(b[axis]-a[axis]))

    for _ in range(2):
        points = mesh.vertices.copy()
        for j, row in enumerate(front):
            h = Z[j]
            if not 17 <= h < 95:
                continue
            for i, v in row.items():
                x, y, z = points[v]
                if abs(i) > X.index(51):
                    continue
                across = depth(v, row[i-1], row[i+1], 0)
                vertical = depth(v, front[j-1][i], front[j+1][i], 2)
                weight = .52*ramp(abs(x), 54, 41)*ramp(h, 95, 83)*ramp(h, 12, 32)
                weight *= 1-.78*bell(x, 0, 30)*bell(h, 47, 8)-.84*bell(x, 0, 26)*bell(h, 77, 11)
                mesh.vertices[v] = x, lerp(y, .64*across+.36*vertical, weight), z


def skull(mesh, s):
    front, last = [], None
    inner, outer = X.index(11), X.index(55)
    low, high = Z.index(95), Z.index(126)
    for j, h in enumerate(Z):
        row = {}
        for i in range(-len(X)+1, len(X)):
            if low < j < high and inner < abs(i) < outer:
                continue
            row[i] = mesh.point(*skin(s, X[abs(i)]*(-1 if i < 0 else 1), h))
        front.append(row)
        _, _, back, rise = section(SKULL, h)
        width, _, z = skin(s, 70, h)
        rear = []
        for i in range(1, 14):
            angle = pi*i/14
            mastoid = 32*(1-ramp(h, 0, 123))
            x = width*cos(angle)
            x *= 1-.22*ramp(-back*sin(angle), 2, 36)*(1-ramp(h, 23, 74))
            height = z+mastoid*sin(angle)**1.4
            # Blend the occiput into the nape at the level of the earlobe.
            nape = section([(0, 42), (44, 58), (67, 69), (78, 76), (94, 88),
                            (109, 99), (124, 105), (140, 108)], height)[0]
            rear.append(mesh.point(x, max(back, -nape)*sin(angle), height))
        band = list(row.values())+rear
        if j == 0:
            # Continue the submental plane to the throat, behind the chin.
            under = []
            for index in band:
                x, y, z0 = mesh.vertices[index]
                under.append(mesh.point(x*.89, 29+(-y-29)*.65, z0+.5+1.6*bell(y, -70, 24)))
            mesh.join(under, band, True)
            mesh.cap(under, mesh.point(0, 28, -1.5), flip=True)
        else:
            prev = front[-2]
            for i in range(-len(X)+1, len(X)-1):
                if low < j <= high and (inner <= i < outer or -outer <= i < -inner):
                    continue
                mesh.join([prev[i], prev[i+1]], [row[i], row[i+1]])
            mesh.join(last, [row[len(X)-1], *rear, row[1-len(X)]])
        last = [row[len(X)-1], *rear, row[1-len(X)]]
    soften(mesh, front)
    mesh.landmarks['chin'] = front[0][0]
    mesh.landmarks['crown'] = mesh.point(0, -4, 229)
    mesh.cap(band, mesh.landmarks['crown'])
    for side in (-1, 1):
        mesh.landmarks[f'mouth{side}'] = front[Z.index(47.5)][side*X.index(26)]
        boundary = [(outer, j) for j in range((low+high)//2, high)]
        boundary += [(i, high) for i in range(outer, inner, -1)]
        boundary += [(inner, j) for j in range(high, low, -1)]
        boundary += [(i, low) for i in range(inner, outer)]
        boundary += [(outer, j) for j in range(low, (low+high)//2)]
        socket(mesh, s, side, [front[j][i*side] for i, j in boundary])
    return front


def socket(mesh, s, side, rim):
    """Build the eyelids into the face. The lid margin overlaps the cornea."""
    f, age = s.feminine, s.age
    n = len(rim)
    cx = 31.7 + 1.3*s.breadth - .9*f
    half = 15.3 + .52*f
    peak = 79.6 + .65*f - .55*age + 2.5*s.child
    height = 112.5 + .4*side
    mesh.mark(f'eye {side}')

    def contour(t, above):
        tilt = (.64+.55*f-.57*age)*t
        curve = max(0, 1-t*t)**.77
        if above:
            aperture = (4.65+.6*f-.8*age+1.05*s.child)*(1-.32*t) - .55*age*bell(t, .5, .28)
        else:
            aperture = -(3.95+.55*f+.12*age)*(1+.29*t)
        return height + tilt + curve * aperture

    def globe(t, z):
        return peak - 4.7*t - 4.6*t*t - .028*(z-height)**2

    # From the brow or cheek to the wet margin. The hood turns back on
    # itself at the crease. Below the lash line a narrow roll sits over
    # a second, wider one which grows more pronounced with age.
    upper = [(4.2, 7.6-1.6*s.child, 6+age), (3.4, 5.3, 4.4+age), (2.7, 3.8, -.3),
             (1.7, 2.45, 1.65), (.52, .55, 2.1), (0, 0, -.2)]
    lower = [(4.2, 10.1, -2.6), (3.4, 7.1, 1.4+3.8*age), (2.7, 4.1, -.65),
             (1.7, 2.1, 1.5), (.52, .5, 1.1), (0, 0, -.2)]
    for layer in range(len(upper)):
        loop = []
        for i in range(n):
            angle = 2*pi*i/n
            t, u = cos(angle), sin(angle)
            top = i <= n//2
            edge = contour(t, top)
            dx, dz, depth = (upper if top else lower)[layer]
            # Leave room between the tear duct and the bridge, even when
            # the widest eyelid lies inside the narrowest socket.
            dx *= 1-.52*ramp(-t, .52, .98)
            x = cx + (half+dx)*t
            z = edge + dz*u
            d = globe(t, edge) + depth*abs(u) - dx*.85*t + .5*side*u
            if layer <= 2:
                skin_depth = skin(s, x*70/skin(s, 70, z)[0], z)[1]
                d = lerp(d, skin_depth, ([.94, .78, .6] if s.child else [.78, .28, .08])[layer])
            loop.append(mesh.point(x*side, d, z))
        mesh.join(rim, loop, True, side < 0)
        rim = loop
    mesh.mark(f'globe {side}')
    first = len(mesh.faces)
    mesh.landmarks[f'inner{side}'] = rim[n//2]
    mesh.landmarks[f'outer{side}'] = rim[0]
    # A patch of a globe closes the opening from corner to corner.
    last = rim[:n//2+1]
    for j in range(1, 5):
        row = [rim[0]]
        for i in range(1, n//2):
            t = cos(i*2*pi/n)
            z = lerp(contour(t, True), contour(t, False), j/4)
            row.append(mesh.point(side*(cx+half*t), globe(t, z), z) if j < 4 else rim[-i])
        row.append(rim[n//2])
        if j == 2:
            mesh.landmarks[f'pupil{side}'] = row[n//4]
        mesh.join(last, row, flip=side < 0)
        last = row
    mesh.sclera[side] = range(first, len(mesh.faces))


def auricle(mesh, s, side):
    """Angled pinna. Roll the helix into the scapha and back over the antihelix."""
    mesh.mark(f'ear {side}')
    n = 20
    last = None
    scale = 1 - s.feminine*.08 + s.age*.065
    for radius, relief in [(1, -6), (1.02, 0), (.91, 2.6), (.79, .2), (.64, -1.6), (.52, 1), (.39, -.2), (.28, -5)]:
        loop = []
        for i in range(n):
            a = 2*pi*i/n
            v, u = radius*sin(a), radius*cos(a)
            width = (12+2*v)*u*scale
            x = 75-2.6*s.feminine+3*s.breadth + 5.8*v + relief - .43*width
            z = 99 + 28*v*scale
            d = -2 + width - 5*v + .34*relief
            loop.append(mesh.point(side*x, d, z))
        if last:
            mesh.join(last, loop, True, side > 0)
        else:
            mesh.cap(loop, mesh.point(side*61, -2, 100), side < 0)
        last = loop
    mesh.cap(last, mesh.point(side*63, 1, 98), side > 0)


def head(shape):
    mesh = Mesh()
    mesh.mark('skin')
    skull(mesh, shape)
    for side in (-1, 1):
        auricle(mesh, shape, side)
    return mesh


def neck(s):
    mesh = Mesh()
    mesh.mark('neck')
    last = None
    for z, width, centre, depth in [
        (-124, 168, -42, 94), (-115, 160, -41, 90), (-100, 146, -40, 85),
        (-92, 137, -38, 84), (-85, 125, -36, 78), (-78, 116, -34, 73), (-67, 97, -31, 69),
        (-55, 77, -28, 63), (-40, 63, -25, 56), (-25, 55, -22, 52),
        (-17, 53, -20, 50), (-10, 51, -19, 49), (-4, 49, -18, 48), (5, 48, -16, 48), (22, 47, -14, 48),
        (37, 53, -9, 51), (55, 55, -8, 50), (77, 54, -8, 49), (99, 47, -8, 42)
    ]:
        ring = []
        for i in range(48):
            angle = 2*pi*i/48
            a = abs((angle+pi) % (2*pi) - pi)
            muscle = bell(a, lerp(.16, 1.74, ramp(z, -91, 64)), .22)*bell(z, -16, 80)
            throat = bell(a, 0, .34)*bell(z, -29, 16)
            clavicle = 10*bell(z, -90+16*sin(2*a), 8)*ramp(a, .04, .52)*(1-ramp(a, 1.22, 1.8))
            swell = (6-1.4*s.feminine)*muscle + (2-s.feminine)*throat + clavicle
            size = 1 - .125*s.feminine + .12*s.weight
            x = sin(angle)*(width*size+swell)
            d = centre + cos(angle)*(depth*size+swell)
            d += s.age*bell(a, 0, 1.15)*(21*bell(z, -3, 23)-6.3*bell(z, -17, 5))
            d -= ramp(a, 1.6, 2.9)*(9+8*ramp(z, -50, 50))
            d += ramp(z, -64, 15)*bell(a, 0, .85)*6
            d -= 2*bell(a, .04, .18)*bell(z, -96, 14)
            d -= 6*bell(a, .75, .24)*bell(z, -60, 10)
            ring.append(mesh.point(x, d, z+15*(1-ramp(z, -84, 21))))
        if last:
            mesh.join(last, ring, True)
        last = ring
    return mesh
