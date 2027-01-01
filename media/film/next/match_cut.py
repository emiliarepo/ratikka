"""The camera of a match cut: the lit line number of any tram at the same place and in the same size in the picture.

.venv/bin/python media/film/next/match_cut.py CITY find 8 [--reach 900]      where a landmark stands beside the tram behind it
.venv/bin/python media/film/next/match_cut.py CITY solve 8-0 1700 [--kind valmet]    eye, target and lens for one place
`camera` is what a shot list calls. CITY holds city/paths.rc and city/tiles.

The types carry the same print on signs of other sizes, so the number is aligned and the body is not: a Valmet has the
smaller number and comes a little closer. Kinds are those of `stock` in src/vehicles/stock.ts.
"""
import argparse
import gzip
import json
from functools import lru_cache
from math import asin, atan2, cos, degrees, hypot, pi, radians, sin, tan
from pathlib import Path

# The number in the first body: metres right of its middle, above the rail and before its middle, and its height.
# From cab.ts, valmet/ends.ts and x34/ends.ts. It is centred at .123 of the sign (matrix.ts).
NUMBERS = {'x54': (.634, 2.783, 3.696, .209), 'x34': (.591, 2.827, 4.037, .188), 'valmet': (.498, 3.01, 4.821, .176)}
LENGTHS = {'x54': (8.8, 5.15, 6.1, 5.15, 8.8), 'valmet': (10.06, 6.4, 10.06)}
LONG = {'4', '5', '11', '12', '13', '15'}
# Where the number stands, from the left and from the top, and its height, as shares of the picture. Then the lens, the
# angle between the track and the camera, and the height of the eye over the rail.
MATCH = dict(u=.36, v=.34, size=.05, fov=34, side=19, height=1.6)
WIDE = 16/9
LANDMARKS = {'Cathedral': (345.2, -56.2, 62), 'Kallio church': (190.4, -1575, 66), 'Uspenski': (773.2, 151.3, 50), 'Parliament': (-694.5, -308.2, 28)}


class City:
    def __init__(self, folder):
        self.folder = Path(folder)/'city'
        self.routes = json.loads(gzip.open(self.folder/'paths.rc').read())['routes']
        self.houses = lru_cache(600)(self.houses)

    def houses(self, i, k):
        tile = self.folder/f'tiles/{i}_{k}.rc'
        return json.loads(gzip.open(tile).read())['buildings'] if tile.exists() else []

    def rail(self, key, s):
        line = self.routes[key]
        p = line['points']
        t = max(0, min(len(p)-1.001, s*(len(p)-1)/line['length']))
        i = int(t)
        return [a+(b-a)*(t-i) for a, b in zip(p[i], p[i+1])]

    def head(self, key, s, kind):
        """The first body as the game sets it: a chord on the track. Its middle, yaw and pitch."""
        if kind == 'x34':
            # Its pin lies 4.65 m before the middle of the car, and its truck 5 m before the pin.
            a, b, c = self.rail(key, s+2.5), self.rail(key, s-2.5), self.rail(key, s+9.65)
            f = [(p-q)/5 for p, q in zip(a, b)]
            pin = [(p+q)/2+4.65*v for p, q, v in zip(a, b, f)]
            nose, tail, back = c, pin, 2.075
        else:
            half = sum(LENGTHS[kind])/2
            nose, tail, back = self.rail(key, s+half), self.rail(key, s+half-LENGTHS[kind][0]), 0
        d = [p-q for p, q in zip(nose, tail)]
        flat = hypot(d[0], d[2])
        middle = [(p+q)/2+back*v/hypot(flat, d[1]) for p, q, v in zip(nose, tail, d)]
        return middle, atan2(-d[0], -d[2]), atan2(d[1], flat)

    def number(self, key, s, kind):
        """The middle of the number in the world, its height, and the way the tram looks."""
        right, up, ahead, size = NUMBERS[kind]
        (x, y, z), yaw, pitch = self.head(key, s, kind)
        a = ahead*cos(pitch)
        return (x+right*cos(yaw)-a*sin(yaw), y+up+ahead*sin(pitch), z-right*sin(yaw)-a*cos(yaw)), size, (-sin(yaw), -cos(yaw)), y

    def inside(self, x, z, y):
        """The top of the house at a place whose walls reach the height."""
        i, k = int(x//192), int(z//192)
        for b in self.houses(i, k):
            if b['base']-1 < y < b['top']:
                for part in b.get('rings') or []:
                    odd = False
                    for ring in part:
                        for (ax, az), (bx, bz) in zip(ring, ring[1:]+ring[:1]):
                            odd ^= (az > z) != (bz > z) and x < ax+(z-az)/(bz-az)*(bx-ax)
                    if odd:
                        return b
        return None

    def clear(self, eye, aim, spare=45, step=5):
        """Whether houses leave the view free, up to `spare` metres before the aim."""
        far = hypot(aim[0]-eye[0], aim[2]-eye[2])
        for n in range(1, int((far-spare)/step)):
            q = n*step/far
            if self.inside(eye[0]+(aim[0]-eye[0])*q, eye[2]+(aim[2]-eye[2])*q, eye[1]+(aim[1]-eye[1])*q):
                return False
        return True


def project(eye, aim, fov, p):
    """Where a point falls in the picture, from the left and from the top."""
    f = [b-a for a, b in zip(eye, aim)]
    n = hypot(*f)
    f = [v/n for v in f]
    flat = hypot(f[0], f[2])
    r = (-f[2]/flat, 0, f[0]/flat)
    u = (-f[0]*f[1]/flat, flat, -f[2]*f[1]/flat)
    d = [b-a for a, b in zip(eye, p)]
    x, y, z = (sum(a*b for a, b in zip(d, axis)) for axis in (r, u, f))
    t = tan(radians(fov/2))
    return .5+x/z/t/WIDE/2, .5-y/z/t/2


def camera(city, key, s, kind=None, **match):
    """Eye, target and lens that bring the number to its place. A positive `side` stands on the left of the tram."""
    m = {**MATCH, **match}
    kind = kind or ('x54' if key.split('-')[0] in LONG else 'x34')
    (x, y, z), size, (fx, fz), rail = city.number(key, s, kind)
    t = tan(radians(m['fov']/2))
    # The size counts across the view, at the depth of the number.
    depth = size/(2*t*m['size'])
    away = hypot(1, (m['u']-.5)*2*t*WIDE, (.5-m['v'])*2*t)*depth
    eye_y = rail+m['height']
    flat = (away**2-(y-eye_y)**2)**.5
    a = radians(m['side'])
    dx, dz = fx*cos(a)+fz*sin(a), fz*cos(a)-fx*sin(a)
    eye = [x+dx*flat, eye_y, z+dz*flat]
    yaw, pitch = atan2(-dx, dz), asin((y-eye_y)/away)
    # Turn the camera until the number is where it belongs. Pitch bends the picture a little, so a few rounds.
    for _ in range(8):
        aim = [eye[0]+50*sin(yaw)*cos(pitch), eye[1]+50*sin(pitch), eye[2]-50*cos(yaw)*cos(pitch)]
        u, v = project(eye, aim, m['fov'], (x, y, z))
        yaw += (u-m['u'])*2*t*WIDE
        pitch -= (v-m['v'])*2*t
    return dict(eye=[round(v, 3) for v in eye], aim=[round(v, 3) for v in aim], fov=m['fov'])


def find(city, line, reach=900, every=12, sides=(19, 28, -19, -28)):
    """Places where a landmark stands free beside the tram, best first."""
    rows = []
    for key in (f'{line}-0', f'{line}-1'):
        for s in range(40, int(city.routes[key]['length'])-40, every):
            x, _, z = city.rail(key, s)
            near = [(name, *at) for name, at in LANDMARKS.items() if 70 < hypot(at[0]-x, at[1]-z) < reach]
            for side in sides if near else ():
                view = camera(city, key, s, side=side)
                eye, aim = view['eye'], view['aim']
                for name, lx, lz, tall in near:
                    if (lx-eye[0])*(aim[0]-eye[0])+(lz-eye[2])*(aim[2]-eye[2]) <= 0:
                        continue
                    u, v = project(eye, aim, view['fov'], (lx, eye[1]+tall*.75, lz))
                    # The tram fills the middle, more to the side on which the camera stands.
                    free = .58 < u < .97 or .03 < u < .22 if side > 0 else .5 < u < .97
                    if free and v < .47 and not city.inside(eye[0], eye[2], eye[1]) and city.clear(eye, (lx, eye[1]+tall*.65, lz)):
                        far = hypot(lx-x, lz-z)
                        rows.append((round(degrees(atan2(tall, far)), 1), key, s, side, name, round(far), round(u, 2), round(v, 2)))
    return sorted(rows, reverse=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('city')
    parser.add_argument('what', choices=['find', 'solve'])
    parser.add_argument('line')
    parser.add_argument('s', nargs='?', type=float)
    parser.add_argument('--kind', choices=NUMBERS)
    parser.add_argument('--reach', type=float, default=900)
    args = parser.parse_args()
    city = City(args.city)
    if args.what == 'solve':
        view = camera(city, args.line, args.s, args.kind)
        kind = args.kind or ('x54' if args.line.split('-')[0] in LONG else 'x34')
        print(json.dumps(view), 'number at', [round(v, 4) for v in project(view['eye'], view['aim'], view['fov'], city.number(args.line, args.s, kind)[0])])
        return
    seen = {}
    for row in find(city, args.line, args.reach):
        # The best place of each stretch of 100 m.
        seen.setdefault((row[1], row[4], row[2]//100), row)
    for row in list(seen.values())[:14]:
        print(*row)


if __name__ == '__main__':
    main()
