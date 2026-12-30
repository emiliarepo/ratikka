"""Hair cards for the two studies. Part and hairline follow the shape keys."""
from math import cos, sin, pi
from random import Random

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
    random = Random(29)
    f = s.feminine
    def hairline(theta):
        r = abs(theta)
        temple = ramp(r, .58, 1.37)
        behind = ramp(r, 1.46, 1.98)
        line = 188+6*bell(theta, .42, .16)-29*bell(r, .86, .36)*(1-f)
        line -= f*18*bell(theta, -.74, .44)
        side = 117+25*bell(r, 1.57, .22)
        bob = (169+7*cos(3*theta))*ramp(r, .98, 1.32) + 6*temple
        return lerp(line, side, temple) - 42*behind - f*bob + 2*sin(13*theta)+1.4*cos(21*theta)

    mesh.mark('roots')
    last = None
    for t in (0, .23, .42, .54, .62, .73, .83, .91, 1, 1.02):
        row = []
        for i in range(40):
            angle = i*pi/20-pi
            h = lerp(228, hairline(angle)+3, t**1.6)
            lift = 5+3*f if t <= 1 else -6
            x, d, z = scalp(s, angle, max(106, h), lift)
            if h < 106:
                fall = 106-h
                d -= fall*(.1*f-.38*(1-f))
                x *= 1+.067*sin(fall/32)-.12*f*ramp(fall, 76, 151)
                d += f*(9*sin(fall/29)-7*ramp(fall, 99, 164))
                z = h
            row.append(mesh.point(x, d, z))
        if last:
            mesh.join(row, last, True)
        else:
            mesh.cap(row, mesh.point(0, -4, 234))
        last = row
    mesh.cap(last, mesh.point(0, -48, 129-139*f), flip=True)
    mesh.mark('locks')
    for layer, count in [(0, 32), (1, 23)]:
        for i in range(count):
            angle = 2*pi*(i+.22*layer+random.uniform(-.13, .13))/count-pi
            r = abs(angle)
            noise = random.uniform(-1, 1)
            turns = ramp(r, .65, 1.53)
            behind = ramp(r, 1.14, 1.59)

            last = None
            for j, t in enumerate([0, .14, .32, .48, .64, .77, .87, .94, 1]):
                turn = (.92+f*.56)*(1-t)*cos(angle*.65)+.08*noise*sin(pi*t)
                turn += f*.33*bell(angle, -.65, .9)*sin(pi*t)
                width = (1.44-.43*layer)*(1-(.68+.21*layer)*ramp(t, .81, 1))*pi/count
                row = []
                for u in [-1, 0, 1]:
                    theta = angle + turn + u*width
                    hem = hairline(angle+u*width)+noise*(4+9*turns)+layer*(noise*8-2)
                    z = lerp(228, hem, t**1.65)
                    volume = (6+layer*2.35+f*5)*(1-.48*turns)+noise*1.25
                    volume += (6+3*f)*bell(r, .48, .67)*sin(pi*t) - .24*abs(u)
                    volume -= (7+3*layer+4*f)*ramp(t, .81, 1)*(1-f*behind)*(1-.66*behind)
                    limit = 100+14*f
                    x, d, y = scalp(s, theta, max(z, limit), volume)
                    x += 5*(1-t)**3
                    if z < limit:
                        d -= (limit-z)*.08
                        d += (1-f)*(limit-z)*.46
                        x *= 1+.08*sin((limit-z)/29)-.1*f*ramp(limit-z, 80, 148)
                        d += f*(10*sin((limit-z)/30)+noise*5)
                        y = z + u*(2+3*noise)
                    if j == 0:
                        x, d, y = x*.52+4, d*.51, 232+f*4+layer
                    row.append(mesh.point(x, d, y))
                if last:
                    mesh.join(row, last)
                last = row
    # Narrow flyaways turn in front of the side locks and taper to a point.
    mesh.mark('wisps')
    for side in (-1, 1):
        for k in range(3):
            last = None
            for j in range(7):
                t = j/6
                z = 160-(65+k*12+f*(48+16*k))*t
                a = .84+.091*k+.31*t+.11*sin(t*5+k*.47)
                x, d, _ = scalp(s, a, max(z, 115), 7+4*sin(t*3))
                half = (1.6-.42*k)*(1-.96*t)
                d += (9+k*2)*sin(t*3.2)
                row = [mesh.point(side*x+u*half, d-u*side*half, z) for u in (-1, 1)]
                if last:
                    mesh.join(row, last)
                last = row
    return mesh


def brows(s):
    mesh = Mesh()
    for side in (-1, 1):
        last = None
        for i in range(14):
            u = i/13
            a = (12+40*u)*side
            mid = 125.8+5*sin(2.94*u+.03)-3.4*u+side*u+1.6*s.feminine + .5*sin(12*u+side)
            radius = (2.7-s.feminine*.56+.34*bell(u, .45, .22))*(1-.96*u**1.6)*(.32+.68*ramp(u, 0, .15))
            row = []
            for v in [-1, 0, 1]:
                x, d, z = skin(s, a, mid+v*radius)
                row.append(mesh.point(x, d+1.25-.35*abs(v), z))
            if last:
                mesh.join(last, row, flip=side > 0)
            last = row
    return mesh


def beanie(s):
    mesh = Mesh()
    mesh.mark('knit')
    last = None
    # Double layer at the folded edge. The hem comes down behind the ears.
    for height, width, depth in [(138, 72, 81), (134, 83, 99), (136, 88, 104),
                                 (141, 90, 106), (164, 91, 107), (169, 90, 106),
                                 (171, 87, 103), (171, 83, 100), (187, 83, 98),
                                 (208, 77, 89), (226, 66, 75), (242, 48, 57),
                                 (249, 30, 39), (252, 14, 21)]:
        row = []
        for i in range(36):
            a = i*pi/18
            drape = ramp(height, 180, 254)
            width0 = width+3*s.breadth+1.6*sin(8*a+height*.03)*drape
            d = cos(a)*depth-7-17*drape
            z = height+(17*cos(a)+4*sin(a))*(1-drape)
            row.append(mesh.point(sin(a)*width0+10*drape, d, z))
        if last:
            mesh.join(last, row, True)
        last = row
    mesh.cap(last, mesh.point(10, -24, 253))
    return mesh
