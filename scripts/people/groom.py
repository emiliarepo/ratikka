"""Hair, eyebrows and knit hat for the close passenger model."""
from math import cos, sin, pi

from sculpt import Mesh, SKULL, bell, lerp, ramp, section, skin


def scalp(s, theta, h, lift):
    h = min(h, 228)
    _, _, back, _ = section(SKULL, h)
    w, _, _ = skin(s, 70, h)
    x = w*sin(theta)
    d = (-back if cos(theta) < 0 else section(SKULL, h)[1])*cos(theta)
    if cos(theta) > 0:
        d += 6*sin(theta)**2*(1-sin(theta)**6)
    top = ramp(h, 159, 236)
    bulge = lift*(1-.64*top)
    return x+sin(theta)*bulge, d+cos(theta)*bulge, h+top*lift


def hair(s):
    mesh = Mesh()
    f = s.feminine

    def hairline(theta):
        r = abs(theta)
        temple = ramp(r, .58, 1.37)
        behind = ramp(r, 1.46, 1.98)
        line = 188+6*bell(theta, .42, .16)-29*bell(r, .86, .36)*(1-f)
        line -= f*18*bell(theta, -.74, .44)
        side = 117+25*bell(r, 1.57, .22)
        bob = (160+8*cos(3*theta))*ramp(r, .92, 1.45) + 6*temple
        return lerp(line, side, temple) - 42*behind - f*bob + 3*sin(9*theta)+2*cos(6*theta)

    # A continuous sweep avoids cracks between locks when the hair is
    # compressed by a hat. The last three rings curl back under the ends.
    mesh.mark('locks')
    rows = []
    for j, t in enumerate((0, .22, .39, .53, .65, .76, .86, .94, 1, 1)):
        row = []
        for i in range(40):
            angle = i*pi/20-pi
            wave = sin(9*angle+.8*sin(5*angle))
            sweep = (.42+.28*f)*(1-t)*cos(angle*.5)**2
            theta = angle + sweep + .035*sin(5*angle+5*t)*sin(pi*t)
            hem = hairline(angle)
            h = lerp(228, hem, t**1.53)
            turn = ramp(t, .88, 1)
            lift = 8+5*f + (2.1*wave + 1.4*cos(14*angle))*t
            lift += 6*bell(angle, -.4, .82)*sin(pi*t)
            lift -= 7*bell(angle, .1*pi, .095)*(1-turn*.6)
            theta -= .075*bell(angle, .1*pi, .38)*sin(pi*t)
            lift -= 4*turn + (12 if j == 9 else 0)
            x, d, z = scalp(s, theta, max(106, h), lift)
            if h < 106:
                fall = 106-h
                d -= fall*(.1*f-.38*(1-f))
                x *= 1+.067*sin(fall/32)-.12*f*ramp(fall, 76, 151)
                d += f*(9*sin(fall/29)-7*ramp(fall, 99, 164))
                z = h
            row.append(mesh.point(x, d, z + (9 if j == 9 else 0)))
        if rows:
            mesh.join(row, rows[-1], True)
        else:
            mesh.cap(row, mesh.point(0, -4, 239+4*f))
        rows.append(row)
    mesh.cap(rows[-1], mesh.point(0, -48, 129-139*f), flip=True)

    # Anchor both edges of the temple locks in the sweep. The centre
    # lifts away, then returns under the last ring, even on a short cut.
    mesh.mark('wisps')
    for side in (-1, 1):
        for k in (7, 9, 11):
            last = None
            for j in range(4, 10):
                row = []
                for u in (-1, 0, 1):
                    column = 20 + side*k + u
                    x, back, z = mesh.vertices[rows[j][column]]
                    lift = .995 if u or j in (4, 9) else 1+.055*sin(pi*(j-4)/5)
                    row.append(mesh.point(x*lift, -back*lift, z-(2 if not u and j == 8 else 0)))
                if last:
                    mesh.join(row, last)
                last = row
    return mesh


def brows(s):
    mesh = Mesh()
    mesh.mark('brow')
    hairs = []
    for side in (-1, 1):
        last = None
        for i in range(11):
            u = i/10
            a = (12+40*u)*side
            # A broad, nearly level inner third under the frontal ridge.
            # The tail thins and turns down past the outside of the eye.
            mid = 128.3+2.2*sin(3.6*u)-1.9*ramp(u, .7, 1)+.46*side*u+1.2*s.feminine
            radius = (3.15-.7*s.feminine+.67*s.age)*(1-.88*u**2)*(.51+.49*ramp(u, 0, .14))
            row = []
            for v in [-1, 0, 1]:
                r = radius*(1+.14*sin(23*u+side+v*3))
                x, d, z = skin(s, a+.78*v*side, mid+v*r)
                row.append(mesh.point(x, d+1.8-.58*abs(v), z))
            if last:
                mesh.join(last, row, flip=side > 0)
            last = row
            # Fan up at the bridge, then sweep out along the arch.
            for j in range(2 if i < 2 else 1):
                if i == 10:
                    continue
                x0 = a+side*(1.9*j-.4)
                start = mid-radius*(.81-.2*j)
                tip = mid+radius*(1.3-.94*u)+.65*sin(17*u+side+j)
                hairs.append((side, [(x0-.57*side, start), (x0+.57*side, start+.2),
                                     (x0+side*(.8+6*u+1.1*j), tip)]))
    mesh.mark('strays')
    for side, blade in hairs:
        face = []
        for a, h in blade:
            x, d, z = skin(s, a, h)
            face.append(mesh.point(x, d+2.45, z))
        mesh.faces.append(tuple(face if side > 0 else face[::-1]))
    return mesh


def beanie(s):
    mesh = Mesh()
    mesh.mark('knit')
    last = None
    # The turned-up cuff has a hollow return above the eyebrows. The crown
    # gathers into a few soft pleats and leans towards the back of the head.
    rows = [(141, 72, 81), (131, 82, 98), (132, 91, 107), (137, 95, 110),
            (167, 96, 110), (172, 94, 109), (174, 89, 104), (171, 83, 98),
            (183, 87, 100), (199, 86, 97), (211, 81, 93), (224, 80, 90),
            (243, 70, 76), (258, 52, 60), (264, 31, 41), (266, 14, 21)]
    for j, (height, width, depth) in enumerate(rows):
        row = []
        for i in range(40):
            a = i*pi/20
            drape = ramp(height, 180, 261)
            rib = (1.45 if i % 2 else -1.45) if 1 <= j <= 5 else 0
            fold = drape*(4*sin(6*a+height*.021)+2*sin(9*a)) + 2*sin(4*a+height*.054)
            x = sin(a)*(width+3*s.breadth+rib+fold)+17*drape
            d = cos(a)*(depth+rib+fold)-7-32*drape
            z = height+(17*cos(a)+5*sin(a)+1.6*cos(3*a))*(1-drape)
            row.append(mesh.point(x, d, z+3*drape*sin(4*a)))
        if last:
            mesh.join(last, row, True)
        last = row
    mesh.cap(last, mesh.point(17, -39, 266))
    return mesh
