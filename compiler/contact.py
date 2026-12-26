"""Resolve overhead support footprints against the finished RC city."""
import base64
import gzip
import json
from math import cos, floor, hypot, sin

import numpy as np
import shapely as sh

from .geo import OUT, T, osm, pack, read, registry
from .layout import (ASPHALT_CYCLE, CAST_ROAD, CYCLE, ROAD, ROADSETTS, ROAD_WIDTH,
                     main_surface, municipal, width)


def line(points):
    return sh.LineString(np.asarray(points)[:, [0, 2]])


def island(d):
    p = np.asarray(d['points'])
    edge = p[:, [0, 2]]
    normal = p[:, [4, 3]] * [-d['side'], d['side']]
    return sh.Polygon(np.vstack((edge + normal*1.35,
                                 (edge + normal*(1.35+d['width']))[::-1]))).buffer(0)


def deck_section(b, s, x, z):
    """Match frame.js and the irregular profile rows. Measure from the deck axis."""
    p = b['points']
    t = np.clip((s-b['s0'])/(b['s1']-b['s0']), 0, 1)
    u = t*(len(p)-1)
    i = min(int(u), len(p)-2)
    a, y, c, tx, tz = np.array(p[i])*(1-u+i) + np.array(p[i+1])*(u-i)
    r = ((z-c)*tx - (x-a)*tz)/hypot(tx, tz)
    rows = b['surface']['rows']
    d = t*(b['b']-b['a'])
    j = min(len(rows)-1, max(1, np.searchsorted([v[0] for v in rows], d)))
    lo, hi = rows[j-1], rows[j]
    f = (d-lo[0])/(hi[0]-lo[0])
    bands = (np.array(lo[1:])*(1-f) + np.array(hi[1:])*f).reshape(-1, 4)
    if r < bands[0, 0]+.86 or r > bands[-1, 1]-.86:
        return 'rim', None
    h = None
    for (kind, *_), (l, right, low, high) in zip(b['surface']['bands'], bands):
        if kind in ('cycle', 'road', 'divider') and l-.35 <= r <= right+.35:
            return kind, None
        if l <= r <= right:
            h = y + low + (high-low)*(r-l)/(right-l)
    return None, float(h)


def chords(points):
    """Longest X54 section. Shorter chords lie between this sweep and the rail."""
    p = np.asarray(points)[:, [0, 2]]
    d = np.r_[0., np.linalg.norm(np.diff(p, axis=0), axis=1).cumsum()]
    s = np.arange(0, d[-1]-8.8, .5)
    def at(t):
        return np.column_stack([np.interp(t, d, a) for a in p.T])
    a = at(s)
    u = s+8.8
    for _ in range(3):
        u += 8.8-np.linalg.norm(at(u)-a, axis=1)
    return sh.linestrings(np.stack((a, at(u)), axis=1))


class Clearance:
    def __init__(self, paths, cells, ways, streets, *, load=None, region=None):
        self.tiles = {}
        self.layers = []
        routes = paths['routes']
        self.axes = [line(routes[k]['points']) for k in ('12-0', '12-1')]
        # A new deck can have the same station numbers as a legacy bridge.
        self.bridges = [b for b in paths['bridges'] if b.get('track','12-0')=='12-0'
                        and line(b['points']).distance(self.axes[0])<12]
        axes = [(key, line(r['points'])) for key, r in routes.items()]
        area = region if region is not None else sh.MultiLineString([g for _, g in axes]).simplify(2).buffer(36)
        if region is None:
            rails = axes.copy()
            for key, route in routes.items():
                rails.extend((key, g) for g in chords(route['points']))
        else:
            # Clip well outside all possible pole positions, retaining both ends of a tram chord.
            rails = []
            for key, axis in axes:
                for piece in sh.get_parts(axis.intersection(region)):
                    if piece.geom_type == 'LineString' and piece.length:
                        rails.append((key, piece))
                        points = np.insert(np.asarray(piece.coords), 1, 0., axis=1)
                        rails.extend((key, g) for g in chords(points))
        branches, lanes, zebras, obstacles = [], [], [], []
        for key in cells:
            if load:
                tile, grid = load(key)
            else:
                tile = json.load(gzip.open(OUT/'tiles'/f'{key}.rc'))
                grid = None
            branches.extend((ident, line(p)) for ident, p in tile['rails'])
            lanes.extend((ident, line(p)) for ident, p in tile['roads'])
            i, k = tile['i'], tile['k']
            if not area.intersects(sh.box(i*T, k*T, (i+1)*T, (k+1)*T)):
                continue
            def decode(name, dtype):
                return np.frombuffer(base64.b64decode(tile[name]), dtype=dtype)
            if grid is None:
                grid = decode('h', '<i2').reshape(T+1, T+1)
            self.tiles[i, k] = (grid*.01,
                                decode('ground', 'u1'), tile['factor'],
                                np.unpackbits(decode('blocked', 'u1'), bitorder='little'))
            for kind, x, _, z, yaw, size, ident in tile['props']:
                if kind == 'zebra':
                    r = size*.5+.25
                    zebras.append((ident, sh.LineString([(x-sin(yaw)*t, z+cos(yaw)*t)
                                                        for t in (-r, r)])))
                else:
                    obstacles.append((ident, sh.Point(x, z)))
            obstacles.extend((seed, sh.Point(x, z)) for x, _, z, h, _, seed, *_ in tile['plants'] if h>4)
        self.add('rail', rails, 1.56)
        # A turnout fragment can be shorter than a body. Reserve additional
        # chord clearance through the entire branch, including tile splits.
        self.add('rail', branches, 2.25)
        self.add('platform', [(d['code'], island(d)) for d in paths['platforms']], .4)
        self.add('crossing', zebras, 1.85)
        self.add('lane', lanes, 1.55)
        self.add('fixture', obstacles, .85)
        self.add('deck', [(d['way'], sh.Polygon(d['outline']).buffer(0))
                          for d in paths['crossings']], .4)
        roads, cycles, walks = [], [], []
        for w in ways.near(area):
            if not main_surface(w):
                continue
            kind = w.get('highway', '')
            if kind.removesuffix('_link') in ROAD_WIDTH:
                group = roads
            elif kind == 'cycleway' or (kind in ('path','footway') and w.get('bicycle') in ('yes','designated')):
                group = cycles
            elif w.get('footway') == 'crossing' or w.get('crossing'):
                group = walks
            else:
                continue
            group.append((w.id, w.g.buffer(width(w, kind)*.5)))
        for w in streets.near(area):
            if municipal(w) in (CYCLE, ASPHALT_CYCLE):
                cycles.append((w.id, w.g))
            elif w.get('paatyyppi') == 'Ajorata':
                roads.append((w.id, w.g))
        self.add('road', roads, .35)
        self.add('cycle', cycles, .35)
        self.add('crossing', walks, .35)
        self.legacy_layers = len(self.layers)
        if len(routes)>2:
            from .contactnet import exclusions
            self.add('structure', exclusions(routes), .4)
            self.structures = self.layers[-1][1]
            self.add('bridge', [(b['way'], line(b['points'])) for b in paths['bridges']], 12)

    def add(self, name, entries, distance):
        ids = [ident for ident, _ in entries]
        self.layers.append((name, sh.STRtree([g for _, g in entries]), ids, distance))

    def check(self, s, x, z, y, key='12-0'):
        p = sh.Point(x, z)
        bridge = key=='12-0' and next((b for b in self.bridges if b['s0'] <= s <= b['s1']), None)
        for name, tree, ids, distance in (self.layers[:self.legacy_layers] if key=='12-0' else self.layers):
            # At a grade separation the station profile owns the carriageway.
            if bridge and name not in ('rail', 'platform'):
                continue
            hits = tree.query(p, predicate='dwithin', distance=distance)
            if len(hits):
                return (name, ids[min(hits)]), None
        if bridge:
            reason, h = deck_section(bridge, s, x, z)
            return ((reason, bridge['way']) if reason else None), h
        key = floor(x/T), floor(z/T)
        if key not in self.tiles:
            return ('missing', key), None
        heights, ground, f, blocked = self.tiles[key]
        a, b = x-key[0]*T, z-key[1]*T
        if blocked[round(b)*(T+1)+round(a)]:
            return ('building', key), None
        material = ground[(1+int(b*f))*(T*f+2)+1+int(a*f)]
        if material in (ROAD, ROADSETTS, CAST_ROAD, CYCLE, ASPHALT_CYCLE):
            return ('surface', key), None
        i, j = int(a), int(b)
        u, v = a-i, b-j
        (p, q), (r, t) = heights[j:j+2, i:i+2]
        h = p+(q-p)*u+(r-p)*v if u+v<=1 else t+(r-t)*(1-u)+(q-t)*(1-v)
        if h<.3 or abs(h-y)>.65:
            return ('level', key), None
        return None, float(h)


def compile_contact(paths, clearance):
    """One support schedule for both routes. Station keys survive local shifts."""
    routes = paths['routes']
    _, back = clearance.axes
    points = np.asarray(routes['12-0']['points'])
    step = routes['12-0']['length']/(len(points)-1)
    records = []

    def station(nominal, s):
        i = int(s/step)
        u = s/step-i
        x, y, z = points[i]*(1-u)+points[i+1]*u
        tx, _, tz = points[i+1]-points[i]
        n = np.array([-tz, tx])/hypot(tx, tz)
        origin = np.array([x, z])
        cross = sh.LineString([origin-n*12, origin+n*12])
        meets = [p for p in sh.get_parts(cross.intersection(back)) if p.geom_type=='Point']
        other = min(meets, key=lambda p:p.distance(sh.Point(origin)), default=None)
        dx = np.dot(np.array(other.coords[0])-origin, n) if other else 0
        reverse = None if other is None else back.project(other)/back.length*routes['12-1']['length']
        row = dict(id=float(nominal), s=float(s), reverse=reverse, bases=[])
        bridge = next((b for b in clearance.bridges if b['s0']<=s<=b['s1']), None)
        if s<1530 and not bridge:
            return row

        def base(offset):
            a, b = np.round(origin+n*offset, 4)
            conflict, h = clearance.check(s, a, b, y)
            if not conflict:
                return [float(a), round(h, 4), float(b)]

        if 3.12<abs(dx)<7.4:
            pole = base(dx/2)
            if pole:
                return dict(row, bases=[pole], median=True)
        if bridge and bridge['kind']=='granite':
            return None
        sides = []
        for sign in (-1, 1):
            outer = max(0, sign*dx)
            for d in np.arange(2.25, 22, .25):
                pole = base(sign*(outer+d))
                if pole:
                    sides.append((d+abs(dx), pole))
                    break
        if not sides:
            return None
        reach, closest = min(sides)
        if len(sides)==2 and reach>7:
            row['bases'] = [pole for _, pole in sides]
        elif reach<=9:
            row['bases'] = [closest]
        else:
            return None
        return row

    # Pitkäsilta narrows northbound. Keep the two masts in the wider
    # southern median, then span to the bank. Both footways carry cycles
    # in the separate traffic model. Never put a base there.
    granite = next(b for b in clearance.bridges if b['way']=='w34140075')
    anchors = {822.5: granite['s0']+8, 857.5: granite['s0']+30, 892.5: granite['s1']+5}
    for nominal in np.arange(17.5, routes['12-0']['length'], 35):
        for delta in [0, *[sign*d for d in range(1, 17) for sign in (-1, 1)]]:
            s = anchors.get(nominal, nominal)+delta
            if s<0 or s>=routes['12-0']['length']:
                continue
            row = station(nominal, s)
            if row and (nominal not in (822.5, 857.5) or row.get('median')):
                records.append(row)
                break
        else:
            raise ValueError(f'No clear suspension site near line 12 at {nominal}')
    # At the city loop the streets separate. Fill only those gaps in the
    # inbound suspension that a transverse street span cannot reach.
    reverse = sorted(r['reverse'] for r in records if r['reverse'] is not None)
    for a, b in zip(reverse, reverse[1:]):
        if b-a>52:
            if a<7300:
                raise ValueError(f'Unsupported inbound section at {a}')
            for t in np.linspace(a, b, int(np.ceil((b-a)/35))+1)[1:-1]:
                records.append(dict(id=f'loop-{len(records)}', s=None, reverse=float(t), bases=[]))
    for field, key in [('s','12-0'), ('reverse','12-1')]:
        stops = sorted(r[field] for r in records if r[field] is not None)
        if max(np.diff([0, *stops, routes[key]['length']]))>52:
            raise ValueError(f'Check overhead span spacing on {key}')
    paths.pop('contactNetwork', None)
    if len(routes)>2:
        from .contactnet import network
        paths['contactNetwork'] = network(paths, clearance, records)
    return records


if __name__ == '__main__':
    data = json.load(gzip.open(OUT/'paths.rc'))
    index = Clearance(data, read(OUT/'city.json')['cells'], osm()[0], registry('streets'))
    data['contact'] = compile_contact(data, index)
    pack(OUT/'paths.rc', data)
