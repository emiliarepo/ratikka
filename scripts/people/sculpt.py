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


# Height, half width, depth of the front plane, depth of the occiput and underside.
# The underside of the jaw climbs towards the mastoid behind the ear.
SKULL = [
    (0, 23, 76, -12, 9), (4, 33, 82, -25, 10), (11, 42, 84, -38, 11),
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
     121, 126, 130, 135, 141, 149, 160, 174, 187, 199, 210, 219, 225, 228]
# Height, projection and half width from the columella to the glabella.
NOSE = [(62, 0, 5), (67, 1, 5), (70, 6, 4), (72.5, 12, 4.5), (75, 19, 7),
        (77, 23, 9.5), (80, 25, 10), (84, 24, 10), (89, 20, 9), (95, 16, 8.5),
        (106, 12, 8), (116, 7, 8), (126, 3, 10), (135, 0, 13)]
LIPS = [(33, -1), (37, 0), (40, 2.8), (43, 4.4), (45, 3), (46.5, 1),
        (47.5, -.8), (48.5, 2.3), (50, 4.2), (53, 4.8), (55, 3.3), (58, 1), (62, 0)]


def skin(s, x, h):
    """Front surface with the muscles and fat pads over the skull."""
    f, age, mass = s.feminine, s.age, s.weight
    width, front, _, rise = section(SKULL, h)
    t = abs(x) / 70
    a = abs(x)
    mandible = bell(h, 30, 34)
    # The jaw in plan is a curved V. The face is broader across the zygoma.
    width += (-3*f + 4*mass + 1.7*age)*mandible + 4*s.breadth + 3*mass*bell(h, 76, 34)
    width += (4.4-1.6*f)*ramp(h, 229, 199)-1.4*bell(h, 122, 18)
    width += (1.7 - 1.7*f)*bell(h, 33, 22)
    z = h + rise * t**3.8 + (3.2*f-1.5)*bell(h, 6, 25) + 1.8*t*t*bell(h, 32, 29)
    d = front * sqrt(max(0, 1-t*t)) + (8-4*mandible)*t*t*(1-t**6)
    d -= (4-2*f)*bell(a, 59, 12)*bell(h, 121, 22)
    d += (5 + 2*s.cheek)*bell(a, 46, 17)*bell(h, 92, 17)
    d += (4+4*f+5*mass-3*age)*bell(a, 37, 20)*bell(h, 78-10*age, 20)
    d -= (1.7-2*mass+2*age)*bell(a, 50, 12)*bell(h, 56, 23)
    d += (3-2*f)*bell(a, 16, 24)*bell(h, 18, 12)
    d -= 5.8*bell(h, 0, 7)*(1-t**2)
    d += (3.2-2*f)*bell(a, 36, 16)*bell(h, 37, 22)
    d -= 3*f*bell(h, 22, 38)
    d += 3.6*bell(a, 29, 16)*bell(h, 54, 17)
    d -= 1.7*bell(a, 28, 12)*bell(h, 26, 13)
    d += 3*bell(a, 50, 15)*bell(h, 42, 24)
    d -= 2.4*bell(a, 0, 20)*bell(h, 29, 5)
    d += 1.2*bell(a, 9, 8)*bell(h, 16, 11)
    d -= 1.3*bell(a, 22, 9)*bell(h, 28, 10)
    # Orbits, bridge and the arch of the brow.
    d -= (5-1.6*f)*bell(a, 30, 18)*bell(h, 112, 12)
    d += (6.2-2.7*f)*bell(a, 27, 24)*bell(h, 126+5*bell(a, 36, 14), 7.5)
    d += 2*bell(a, 11, 10)*bell(h, 122, 18)
    d -= (1.2+2.2*age)*bell(a, 31, 16)*bell(h, 100, 3.8)
    d += (1.4+age)*bell(a, 28, 18)*bell(h, 104, 3)
    d -= 2.2*bell(a, 46, 11)*bell(h, 117, 6)
    d += 1.8*bell(a, 47, 11)*bell(h, 126, 6)
    d -= 2*bell(a, 13, 6)*bell(h, 109, 13)
    if 62 <= h <= 135:
        length, radius = section(NOSE, h)
        d += length*(1.05-.15*f+.13*s.bridge)*bell(a, 0, radius+.8*s.bridge+.1*bell(h, 92, 14))
        wing = bell(a, 13.8, 4.8)*bell(h, 77, 5.4)
        d += (14-2*f)*wing
        d -= 6*bell(a, 10, 3.2)*bell(h, 72.5, 1.9)
        d -= 3*bell(a, 18, 2.5)*bell(h, 78, 6)
        z += 2.1*f*bell(a, 0, 10)*bell(h, 78, 11)
        z -= 1.9*bell(a, 0, 4.5)*bell(h, 71, 5)
    # Nasolabial fold, corners of the mouth and philtrum.
    d -= (1.2+2.8*age)*bell(a, 20+.4*(70-h), 3+age)*bell(h, 61, 17)
    d -= (2.5+age)*bell(a, 30, 4)*bell(h, 49, 3.5)
    d += 1.35*bell(a, 5, 2.5)*bell(h, 62, 7)-.9*bell(a, 0, 3)*bell(h, 62, 7)
    if 33 <= h <= 62:
        extent = 1-ramp(a, 16, 33)
        seam = 1*bell(a, 8, 7) - .42*bell(a, 0, 4) + (3.4-age*2.7+x*.016)*ramp(a, 16, 31)
        z += (seam + (.14*f-.22*age)*(h-47.5)*extent)*bell(h, 48, 10)*(1-ramp(a, 31, 40))
        d += section(LIPS, h)[0]*(.82+.32*f-.23*age)*extent
        d -= 1.5*bell(h, 47.5, 1.2)*bell(a, 23, 7)
    x *= width/70 + .032*bell(h, 48, 20)*bell(a, 31, 16)
    return x, d, z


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
            mastoid = 34*(1-ramp(h, 0, 123))
            rear.append(mesh.point(width*cos(angle), back*sin(angle), z+mastoid*sin(angle)**1.4))
        band = list(row.values())+rear
        if j == 0:
            # Continue the submental plane to the throat, behind the chin.
            under = []
            for index in band:
                x, y, z0 = mesh.vertices[index]
                under.append(mesh.point(x*.89, 29+(-y-29)*.65, z0-2.5+3*bell(y, -70, 24)))
            mesh.join(under, band, True)
            mesh.cap(under, mesh.point(0, 27, -4), flip=True)
        else:
            prev = front[-2]
            for i in range(-len(X)+1, len(X)-1):
                if low < j <= high and (inner <= i < outer or -outer <= i < -inner):
                    continue
                mesh.join([prev[i], prev[i+1]], [row[i], row[i+1]])
            mesh.join(last, [row[len(X)-1], *rear, row[1-len(X)]])
        last = [row[len(X)-1], *rear, row[1-len(X)]]
    mesh.landmarks['chin'] = front[0][0]
    mesh.landmarks['crown'] = mesh.point(0, -4, 229)
    mesh.cap(band, mesh.landmarks['crown'])
    for side in (-1, 1):
        mesh.landmarks[f'mouth{side}'] = front[Z.index(47.5)][side*X.index(31)]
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
    half = 15.4 + .4*f
    peak = 81.8 + .6*f
    height = 112.5 + .55*side
    mesh.mark(f'eye {side}')

    def contour(t, above):
        tilt = (1.15+f*.52)*t
        curve = max(0, 1-t*t)**.74
        aperture = (5.65+1.05*f-1.4*age)*(1-.31*t) if above else -(4.25+.8*f-.4*age)*(1+.25*t)
        return height + tilt + curve * aperture

    def globe(t, z):
        return peak - 5.2*t - 5.3*t*t - .028*(z-height)**2

    # From the lower brow and cheek into the crease, then over the tarsal
    # plate and inwards at the tear line. Keep the outside canthus higher.
    for layer in range(6):
        loop = []
        for i in range(n):
            angle = 2*pi*i/n
            t, u = cos(angle), sin(angle)
            top = i <= n//2
            edge = contour(t, top)
            dx, dz, depth = ([
                (4, 7.2, 1+age), (2.9, 4.4, 1.75), (2.2, 3.35, -.8),
                (1.3, 2.15, 1.25), (.35, .28, 1.22), (0, 0, -.2)
            ] if top else [
                (4, 8.3, -.7), (2.9, 5.8, -1), (2.2, 3.5, .6),
                (1.3, 1.65, .6), (.35, .38, .48), (0, 0, -.2)
            ])[layer]
            x = cx + (half+dx)*t
            z = edge + dz*u
            d = globe(t, edge) + depth*abs(u) - dx*.85*t
            if layer <= 2:
                skin_depth = skin(s, x*70/skin(s, 70, z)[0], z)[1]
                d = lerp(d, skin_depth, [.72, .29, .08][layer])
            loop.append(mesh.point(x*side, d, z))
        mesh.join(rim, loop, True, side < 0)
        rim = loop
    mesh.mark(f'globe {side}')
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
            mesh.join(last, loop, True, side < 0)
        else:
            mesh.cap(loop, mesh.point(side*61, -2, 100), side > 0)
        last = loop
    mesh.cap(last, mesh.point(side*63, 1, 98), side < 0)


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
        (-124, 166, -30, 91), (-115, 160, -30, 86), (-100, 141, -29, 80),
        (-92, 129, -29, 78), (-85, 115, -27, 73), (-78, 99, -25, 66), (-67, 79, -25, 60),
        (-55, 61, -22, 50), (-40, 54, -19, 47), (-25, 50, -16, 47),
        (-10, 49, -13, 47), (5, 48, -11, 48), (22, 50, -10, 50),
        (37, 53, -9, 51), (55, 55, -8, 54), (77, 54, -8, 51), (99, 47, -8, 42)
    ]:
        ring = []
        for i in range(48):
            angle = 2*pi*i/48
            a = abs((angle+pi) % (2*pi) - pi)
            muscle = bell(a, lerp(.19, 1.63, ramp(z, -113, 64)), .24)*bell(z, -23, 91)
            throat = bell(a, 0, .34)*bell(z, -29, 16)
            clavicle = 9*bell(z, -106+18*sin(2*a), 8)*ramp(a, .04, .52)*(1-ramp(a, 1.22, 1.8))
            swell = (8-1.4*s.feminine)*muscle + (4-3*s.feminine)*throat + clavicle
            size = 1 - .125*s.feminine + .12*s.weight
            x = sin(angle)*(width*size+swell)
            d = centre + cos(angle)*(depth*size+swell)
            d -= ramp(a, 1.6, 2.9)*(9+8*ramp(z, -50, 50))
            d += ramp(z, -60, 2)*bell(a, 0, .85)*7
            d -= 9*bell(a, .04, .18)*bell(z, -96, 14)
            d -= 6*bell(a, .75, .24)*bell(z, -78, 10)
            ring.append(mesh.point(x, d, z))
        if last:
            mesh.join(last, ring, True)
        last = ring
    return mesh
