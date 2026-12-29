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
        temple = ramp(r, .65, 1.53)
        behind = ramp(r, 1.46, 1.98)
        line = 180+6*bell(theta, .42, .16)-22*bell(r, .91, .39)*(1-f)
        line -= f*18*bell(theta, -.74, .44)
        side = 117+25*bell(r, 1.57, .22)
        bob = (92+13*cos(3*theta))*ramp(r, 1.12, 1.43) + 22*temple
        return lerp(line, side, temple) - 42*behind - f*bob

    for layer, count in [(0, 40), (1, 49), (2, 28)]:
        for i in range(count):
            angle = 2*pi*(i+.22*layer+random.uniform(-.13, .13))/count-pi
            r = abs(angle)
            noise = random.uniform(-1, 1)
            turns = ramp(r, .65, 1.53)
            behind = ramp(r, 1.14, 1.59)
            mesh.mark(f'lock {layer} {i}')
            last = None
            for j, t in enumerate([0, .14, .32, .48, .64, .77, .87, .94, 1]):
                turn = (.52+f*.81)*(1-t)*cos(angle*.65)+.08*noise*sin(pi*t)
                turn += f*.33*bell(angle, -.65, .9)*sin(pi*t)
                width = (1.75-.48*layer)*(1-(.45+.26*layer)*ramp(t, .81, 1))*pi/count
                row = []
                for u in [-1, 0, 1]:
                    theta = angle + turn + u*width
                    hem = hairline(angle+u*width)+noise*(2+5*turns)+layer*(noise*5-2)
                    z = lerp(228, hem, t**1.65)
                    volume = (4+layer*2.35+f*5)*(1-.48*turns)+noise*1.25
                    volume += (6+3*f)*bell(r, .48, .67)*sin(pi*t) - .55*abs(u)
                    volume -= (7+3*layer+4*f)*ramp(t, .81, 1)*(1-f*behind)*(1-.66*behind)
                    limit = 100+14*f
                    x, d, y = scalp(s, theta, max(z, limit), volume)
                    x += 5*(1-t)**3
                    if z < limit:
                        d -= (limit-z)*.08
                        d += (1-f)*(limit-z)*.46
                        x *= 1+.08*sin((limit-z)/29)
                        y = z + u*(2+3*noise)
                    if j == 0:
                        x, d, y = x*.52+4, d*.51, 232+f*4+layer
                    row.append(mesh.point(x, d, y))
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
            mid = 128+5*sin(2.94*u+.03)-3.4*u+side*u+1.6*s.feminine + .5*sin(12*u+side)
            radius = (3.1-s.feminine*.92)*(1-.83*u**2)*(.6+.4*ramp(u, 0, .13))
            row = []
            for v in [-1, 0, 1]:
                x, d, z = skin(s, a, mid+v*radius)
                row.append(mesh.point(x, d+1.25-.35*abs(v), z))
            if last:
                mesh.join(last, row, flip=side > 0)
            last = row
    return mesh
