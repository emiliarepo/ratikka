"""Draw findings from above and from the side, to judge a sample of them without a browser.

    PYTHONPATH=. python -m qa.world.sheet CITY REPORT.json OUT.png --kind 'closed by wall' --count 9 [--seed 1] [--severity severe]

Left: 48 m from above, north up. Ground shaded by height and coloured by paint, houses pink, outlines red, walls black,
railings blue, road barriers orange, decks violet, mapped ways yellow, the finding a green ring.
Right: the ground (brown), decks (violet), and walls and railings along the way or line, 36 m, twice as high as wide.
"""
import argparse
from base64 import b64decode
import gzip
import json
import math
from pathlib import Path
import random

import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import map_coordinates
import shapely as sh

from qa.ground_scan import OSM
from .ways import load

T, SIDE, WIDE = 192, 24., 336
SOFT, HARD, ROAD, SEA = (150, 180, 120), (205, 200, 190), (165, 165, 172), (110, 160, 205)


def paint(g):
    out = np.empty(g.shape+(3,), float)
    out[:] = HARD
    out[np.isin(g, (0, 1, 2, 3, 5, 9, 14, 15))] = SOFT
    out[np.isin(g, (7, 11, 18, 22, 23))] = ROAD
    out[g == 255] = SEA
    return out


class Drawer:
    def __init__(self, city, source):
        self.city, self.tiles = Path(city), {}
        self.paths = json.loads(gzip.decompress((self.city/'paths.rc').read_bytes()))
        self.decks = [d for d in self.paths['crossings'] if d.get('faces')]
        spots = [np.concatenate([np.reshape(f[2], (-1, 3))[:, [0, 2]] for f in d['faces']]) for d in self.decks]
        self.deck = sh.STRtree([sh.box(*p.min(0), *p.max(0)) for p in spots])
        self.ways = load(source)
        self.lines = [sh.LineString(np.reshape(w[6], (-1, 2))) for w in self.ways]
        self.tree, self.named = sh.STRtree(self.lines), {}
        for n, w in enumerate(self.ways):
            self.named.setdefault(w[0], []).append(self.lines[n])
        rails = [np.asarray(r['points'], float)[::3, [0, 2]] for r in self.paths['routes'].values() if 'points' in r]
        self.rails = [sh.LineString(p) for p in rails if len(p) > 1]
        self.rail = sh.STRtree(self.rails)

    def tile(self, i, k):
        from scripts.compact_tiles import unpack_heights
        if (i, k) not in self.tiles:
            file = self.city/f'tiles/{i}_{k}.rc'
            t = None
            if file.exists():
                t = json.loads(gzip.decompress(file.read_bytes()))
                f, n = t['factor'], t['factor']*T+2
                t['h'] = unpack_heights(t['hPlanes'])/100.
                t['g'] = np.frombuffer(b64decode(t['ground']), 'u1').reshape(n, n)[1:-1, 1:-1]
            self.tiles[i, k] = t
        return self.tiles[i, k]

    def ground(self, x, z):
        """Heights and paint at any places."""
        x, z = np.broadcast_arrays(np.asarray(x, float), np.asarray(z, float))
        h, g = np.full(x.shape, np.nan), np.zeros(x.shape, 'u1')
        for i, k in set(zip((x//T).astype(int).ravel().tolist(), (z//T).astype(int).ravel().tolist())):
            t, own = self.tile(i, k), (x//T == i) & (z//T == k)
            if t:
                u, v = x[own]-i*T, z[own]-k*T
                h[own] = map_coordinates(t['h'], (v, u), order=1)
                g[own] = t['g'][(v*t['factor']).astype(int), (u*t['factor']).astype(int)]
        return h, g

    def near(self, x, z):
        for i in {int((x-SIDE)//T), int((x+SIDE)//T)}:
            for k in {int((z-SIDE)//T), int((z+SIDE)//T)}:
                if t := self.tile(i, k):
                    yield i*T, k*T, t

    def upright(self, x, z):
        """Colour, plan line and heights of thin things near a place."""
        for x0, z0, t in self.near(x, z):
            for row in t.get('retaining') or []:
                p = np.reshape(row[1], (-1, 4))
                yield (0, 0, 0), p[:, :2], p[:, 2], p[:, 3]
                if len(row) > 2 and row[2]:
                    yield (30, 60, 230), p[:, :2]+.25, p[:, 3], p[:, 3]+1
            for row in t.get('quays') or []:
                if len(row) > 4 and row[4]:
                    p = np.array(row[2:4], float)
                    yield (30, 60, 230), p[:, [0, 2]], p[:, 1], p[:, 1]+1
            for _, high, flat, *more in t.get('barriers') or []:
                p = np.cumsum(np.reshape(flat, (-1, 2)), axis=0)*.01+(x0, z0)
                y = np.array(more[0])*.01 if more and more[0] else self.ground(p[:, 0], p[:, 1])[0]
                yield (240, 130, 0), p, y, y+high*.01

    def draw(self, r):
        x, z, s = r['x'], r['z'], WIDE/(2*SIDE)
        c = (np.arange(WIDE)+.5)/s-SIDE
        h, g = self.ground(x+c[None, :].repeat(WIDE, 0), z+c[:, None].repeat(WIDE, 1))
        dz, dx = np.gradient(np.nan_to_num(h), 1/s)
        shade = np.clip(1-.55*(dx+dz)/np.sqrt(1+dx*dx+dz*dz), .35, 1.4)
        view = Image.fromarray(np.clip(paint(g)*shade[..., None], 0, 255).astype('u1'))
        d = ImageDraw.Draw(view)
        to = lambda p: [((a-x+SIDE)*s, (b-z+SIDE)*s) for a, b in np.asarray(p)[:, :2]]
        box = sh.box(x-SIDE, z-SIDE, x+SIDE, z+SIDE)
        for x0, z0, t in self.near(x, z):
            for b in t['buildings']:
                for ring in b['rings']:
                    if ring:
                        d.polygon(to(ring[0]), fill=(235, 190, 200))
            for w in t.get('walls') or []:
                d.line(to([*w[1][0], w[1][0][0]]), fill=(220, 0, 0), width=2)
            for px, _, pz, *_ in t['plants']:
                d.ellipse([*to([(px-.4, pz-.4)])[0], *to([(px+.4, pz+.4)])[0]], fill=(20, 110, 20))
            for _, px, _, pz, *_ in t['props']:
                d.rectangle([*to([(px-.3, pz-.3)])[0], *to([(px+.3, pz+.3)])[0]], fill=(90, 90, 90))
        decks = self.deck.query(box, 'intersects')
        for n in decks:
            for face in self.decks[n]['faces']:
                p = np.reshape(face[2], (-1, 3))[:, [0, 2]]
                d.line(to([*p, p[0]]), fill=(150, 0, 200), width=1)
        for n in self.tree.query(box, 'intersects'):
            d.line(to(self.lines[n].coords), fill=(250, 235, 0), width=1)
        for n in self.rail.query(box, 'intersects'):
            for q in sh.get_parts(sh.intersection(self.rails[n], box)):
                d.line(to(q.coords), fill=(60, 60, 60), width=1)
        for colour, p, *_ in self.upright(x, z):
            d.line(to(p), fill=colour, width=2)
        d.ellipse([WIDE/2-9, WIDE/2-9, WIDE/2+9, WIDE/2+9], outline=(0, 200, 0), width=3)
        out = Image.new('RGB', (2*WIDE+6, WIDE+40), 'white')
        out.paste(view, (0, 40))
        out.paste(self.side(r, decks), (WIDE+6, 40))
        d = ImageDraw.Draw(out)
        d.text((4, 2), f"{r['kind']} {r['size']} {r['unit']}", fill=0)
        d.text((4, 14), f"{r['what'][:80]} {r.get('by', '')}", fill=0)
        d.text((4, 26), f"at {x}, {r['y']}, {z}  seen {r.get('seen', '?')}", fill=0)
        return out

    def side(self, r, decks):
        at = sh.Point(r['x'], r['z'])
        # Ways are named in what a finding says. Rails are the nearest route.
        lines = self.named.get(r['what'].split(',')[0].split()[0]) or [self.rails[n] for n in self.rail.query_nearest(at, all_matches=False).ravel()]
        line = min(lines, key=lambda q: q.distance(at))
        m, reach = line.project(at), 18.
        a, b = (np.array(line.interpolate(np.clip(m+e, 0, line.length)).coords[0]) for e in (-1.5, 1.5))
        u = (b-a)/max(np.hypot(*(b-a)), 1e-6)
        s = np.linspace(-reach, reach, 145)
        p = np.array([line.interpolate(m+e).coords[0] if 0 <= m+e <= line.length else np.array(line.interpolate(np.clip(m+e, 0, line.length)).coords[0])+u*min(m+e, 0)
                      + u*max(m+e-line.length, 0) for e in s])
        p += np.array([r['x'], r['z']])-np.array(line.interpolate(m).coords[0])
        h, g = self.ground(p[:, 0], p[:, 1])
        view = Image.new('RGB', (WIDE, WIDE), (225, 238, 250))
        d, wide = ImageDraw.Draw(view), WIDE/(2*reach)
        base = r['y'] if r['y'] is not None else float(np.nanmedian(h))
        to = lambda e, y: ((e+reach)*wide, WIDE/2-(y-base)*2*wide)
        d.polygon([(0, WIDE), *[to(e, y) for e, y in zip(s, np.nan_to_num(h, nan=base-20))], (WIDE, WIDE)], fill=(170, 130, 90))
        d.line([to(e, y) for e, y in zip(s, np.nan_to_num(h, nan=base-20))], fill=(60, 40, 20), width=2)
        for n in decks:
            for face in self.decks[n]['faces']:
                q = np.reshape(face[2], (-1, 3))
                own = np.flatnonzero(sh.contains_xy(sh.Polygon(q[:, [0, 2]]), p[:, 0], p[:, 1])) if len(q) > 2 else []
                if len(own):
                    A = np.c_[q[:, [0, 2]]-q[0, [0, 2]], np.ones(len(q))]
                    f = np.linalg.lstsq(A, q[:, 1], rcond=None)[0]
                    d.line([to(s[e], np.r_[p[e]-q[0, [0, 2]], 1]@f) for e in own] or [(0, 0)], fill=(150, 0, 200), width=3)
        path = sh.LineString(p)
        for colour, q, low, high in self.upright(r['x'], r['z']):
            for n in range(len(q)-1):
                hit = sh.intersection(path, sh.LineString(q[n:n+2])) if not np.allclose(q[n], q[n+1]) else sh.Point()
                for c in sh.get_parts(hit):
                    if c.geom_type == 'Point' and not c.is_empty:
                        f = math.dist(c.coords[0], q[n])/max(math.dist(q[n+1], q[n]), 1e-6)
                        e = path.project(c)-reach
                        d.line([to(e, low[n]+(low[n+1]-low[n])*f), to(e, high[n]+(high[n+1]-high[n])*f)], fill=colour, width=3)
        for x0, z0, t in self.near(r['x'], r['z']):
            for w in t.get('walls') or []:
                own = sh.contains_xy(sh.Polygon(w[1][0]), p[:, 0], p[:, 1])
                for e in s[own]:
                    d.line([to(e, base-.1), to(e, base+.4)], fill=(220, 0, 0))
        d.ellipse([WIDE/2-6, WIDE/2-6, WIDE/2+6, WIDE/2+6], outline=(0, 200, 0), width=2)
        for y in range(-6, 7, 2):
            d.text((1, to(0, base+y)[1]-5), str(y), fill=(80, 80, 80))
        return view


def sheet(drawer, rows, out, across=2):
    cells = [drawer.draw(r) for r in rows]
    w, h = cells[0].size
    whole = Image.new('RGB', (across*(w+8), math.ceil(len(cells)/across)*(h+8)), 'white')
    for n, c in enumerate(cells):
        whole.paste(c, (n % across*(w+8), n//across*(h+8)))
    whole.save(out)


def main():
    ap = argparse.ArgumentParser(prog='qa.world.sheet', description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('city', type=Path)
    ap.add_argument('report', type=Path)
    ap.add_argument('out', type=Path)
    ap.add_argument('--kind', action='append', help='part of the name of a kind; may be given several times')
    ap.add_argument('--group')
    ap.add_argument('--severity')
    ap.add_argument('--count', type=int, default=8)
    ap.add_argument('--seed', type=int, default=1)
    ap.add_argument('--map', type=Path, default=OSM)
    args = ap.parse_args()
    rows = [r for r in json.loads(args.report.read_text())['findings']
            if (not args.kind or any(k in r['kind'] for k in args.kind)) and args.group in (None, r['group']) and args.severity in (None, r['severity'])]
    print(len(rows), 'match')
    sheet(Drawer(args.city, args.map), random.Random(args.seed).sample(rows, min(args.count, len(rows))), args.out)


if __name__ == '__main__':
    main()
