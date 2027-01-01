"""Shots on a beat grid. Every camera move is written in beats."""
from math import atan2, cos, exp, hypot, pi, radians, sin

FPS = 60
BEAT = 28
WORLD = {'in': 'world'}
SUN = dict(season='summer', weather='clear')


def shot(name, beats, key='12-0', s=0, speed=0, hour=12, fov=50, **kw):
    """Station and speed place the filmed tram. The camera follows keys of (beat, *values)."""
    frames = round(beats*BEAT)
    return dict(name=name, kind='stage', frames=frames, fps=FPS, seconds=frames/FPS, key=key, s=s, speed=speed,
                hour=hour, fov=fov, **{'seed': 7, 'sky': SUN, 'warm': 3, **kw})


def gag(name, ride, index, phases, **kw):
    """The inspectors at work. Phases of (event, beats, rate), and a stunt fills its beats exactly."""
    return dict(name=name, kind='gag', ride=ride, index=index, phases=phases, frames=round(sum(p[1] for p in phases)*BEAT), fps=FPS, **{'seed': 7, **kw})


def station(name, beats, stop, eye, look, hour=12, fov=66, **kw):
    """Fly through a Metro station while a train stands there. Keys are metres ahead, right and up from the train."""
    return shot(name, beats, '15-0', 11600, 12, hour, fov, **{'warm': 1, 'meet': dict(direction=0, station=stop, lead=1), **kw},
                cam={'in': 'metro', 'eye': eye, 'look': look})


def platform(name, beats, s, speed, eye, look, hour=12.5, fov=66, cam={}, line='P-0', **kw):
    """Let a train run in while the camera moves over the tracks. Keys are metres past its first place, right and up."""
    return shot(name, beats, line, s, speed, hour, fov, cam={'in': 'track', 'eye': eye, 'look': look, **cam}, **kw)


def beside(name, beats, key, s, eye, look, hour, fov=60, cam={}, **kw):
    """Stand by any line while the timetable runs. Keys are metres along it, right and up."""
    return shot(name, beats, '15-0', 11600, 12, hour, fov, path=[key, s], cam={'in': 'path', 'eye': eye, 'look': look, **cam}, **kw)


def person(name, beats, aid, key, s, eye, look, hour=14.5, fov=40, **kw):
    """Walk beside somebody on the pavement. Keys are metres ahead, right and up from them."""
    return shot(name, beats, key, s, 0, hour, fov, scene='person', aid=aid, cam={'in': 'person', 'eye': eye, 'look': look}, **kw)


def rings(start, radii, q=.5):
    """A front that jumps out one ring on each beat."""
    keys = [start, 0]
    for i, r in enumerate(radii):
        keys += [start+i+q, r, start+i+1, r]
    return keys


def between(keys, t):
    """Smooth through unevenly spaced keys without swinging past them, like the camera in live.ts."""
    if t <= keys[0][0] or t >= keys[-1][0]:
        return keys[0 if t <= keys[0][0] else -1][1:]
    i = next(k for k, key in enumerate(keys) if key[0] > t)-1
    a, b = keys[i], keys[i+1]
    h = b[0]-a[0]
    q = (t-a[0])/h

    def slope(k, c):
        if not 0 < k < len(keys)-1:
            return 0
        l, r = ((keys[j+1][c]-keys[j][c])/(keys[j+1][0]-keys[j][0]) for j in (k-1, k))
        return 0 if l*r <= 0 else 2*l*r/(l+r)
    return [(2*q**3-3*q*q+1)*a[c]+(3*q*q-2*q**3)*b[c]+h*((q**3-2*q*q+q)*slope(i, c)+(q**3-q*q)*slope(i+1, c)) for c in range(1, len(a))]


def soften(rows, width):
    """Mean over the neighbours, `width` rows wide on either side."""
    out = []
    for i in range(len(rows)):
        near = [(exp(-.5*(k/width)**2), rows[min(max(i+k, 0), len(rows)-1)]) for k in range(-int(4*width), int(4*width)+1)]
        out.append([sum(w*row[c] for w, row in near)/sum(w for w, _ in near) for c in range(len(rows[0]))])
    return out


def glide(keys, pace, corner=.13, turn=.7, reach=.6, rate=20):
    """Fly along `keys` in one sweep. `pace` pairs beats of the shot with beats of the keys. The path cuts its corners
    over `corner` beats, and the view goes from one direction to the next over `turn`, so it starts before the bend."""
    beats = [i/rate for i in range(round(pace[-1][0]*rate)+1)]
    path = soften([between(keys, between(pace, t)[0]) for t in beats], corner*rate)
    view, way, last = round(reach*rate), [], 0
    for i in range(len(path)):
        a, b = path[max(0, min(i, len(path)-1-view))], path[min(i+view, len(path)-1)]
        x, y, z = (q-p for p, q in zip(a, b))
        yaw = atan2(x, -z)
        last = yaw+2*pi*round((last-yaw)/(2*pi))
        way.append([last, atan2(y, hypot(x, z))])
    way = soften(way, turn*rate)
    eye = [[t, *(round(v, 3) for v in p)] for t, p in zip(beats, path)]
    look = [[t, round(p[0]+10*cos(b)*sin(a), 3), round(p[1]+10*sin(b), 3), round(p[2]-10*cos(b)*cos(a), 3)] for t, p, (a, b) in zip(beats, path, way)]
    return dict(eye=eye[::2], look=look[::2])


def lux(name, beats, x, z, y, yaw, near=9):
    """A work of light with its audience in front, from the side it faces."""
    def at(ahead, right, up):
        return [round(x+sin(yaw)*ahead+cos(yaw)*right, 2), round(y+up, 2), round(z+cos(yaw)*ahead-sin(yaw)*right, 2)]
    return shot(name, beats, '15-0', 11600, 12, 19.5, 50, sky=dict(season='winter', weather='clouds'), warm=6,
                cam=dict(**WORLD, eye=[[0, *at(near+1.5, 3, 1.9)], [beats, *at(near, 1.6, 2)]], look=[[0, *at(0, 0, 2.9)]]))
