"""Take the ground out of the way of a street or path that passes below a bridge.

The bank of a bridge end, or a survey that shows the bridge itself, can leave a hump across the way below. The way
gets the straight line between the ground on both sides of the bridge. A bridge that the client draws by itself has no
record, so there the ridge that the survey shows goes. The bridges of trains and the Metro have no record either. The
map says where they are and the rails how high, and a track gets a slab over the ground that went. Runs before
scripts/ramp_ground.py.

    python scripts/under_decks.py STAGE
"""
import hashlib
import json
import math
import os
from pathlib import Path
import sys

import numpy as np
from scipy.ndimage import grey_opening
from scipy.spatial import cKDTree
import shapely as sh
from shapely.ops import substring

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
os.environ.setdefault('RATIKKA_LINES', '12,13,11,2,3,5,7,9,1,1T,5T,4,10,6,8,15')

from compiler.bridge_scan import survey  # noqa: E402
from compiler.bridge_stairs import DEPTH, flight, without_rail  # noqa: E402
from compiler.crossings import grade, triangles  # noqa: E402
from compiler.geo import GEODATA  # noqa: E402
from compiler.layout import PATH_WIDTH, PAVE, ROAD, ROAD_WIDTH, width  # noqa: E402
from compiler.road_decks import DRAWN, SEAT  # noqa: E402
from compiler.regional_ground import move  # noqa: E402
from compiler.regional_rail import decks as slabs_below  # noqa: E402
from compiler.tunnel_mouths import SHUT  # noqa: E402
from scripts import metro_room  # noqa: E402
from scripts.city_release_v3 import marker  # noqa: E402
from scripts.compact_tiles import unpack_heights  # noqa: E402
from scripts.ramp_ground import STEP, beds, rails  # noqa: E402
from scripts.retaining_walls import TRACKSIDE, packed, read, write  # noqa: E402

T = 192
OUT = 10.     # Metres of the way read on both sides of a bridge
PAST = 3.     # The bank of a bridge reaches this far out from below it
HUMP = .4     # A smaller rise stops nobody
ROOM = 1.6    # Headroom above the ground of both sides, or the way does not pass below
BANK = .25    # Ground that falls more than this in a metre is a bank
SIDE = .4     # Beside the way the ground is level with it this far
SHOULDER = .8 # A way on the ground needs its bank this far beside it
STAND = 1.     # and is another level where it lies this much higher
LAP = 1.      # The bank carries a street or a track this far in below the end of a bridge
GAP = 3.      # Two bridges this close to each other, on each side, leave no bank between them
RISE = 1.     # and then climbs this much a metre
EASY = .25    # A way that meets the cleared one climbs this much a metre
FAR = 20.     # over this length at most
SEA = -1.     # Water lies below this
EDGE = .5     # From the edge of a kept tile the ground can fall this much a metre
RIDGE = 3     # Half the width of what a survey shows of a bridge that is not in its record
TOP = 1.5     # A way that ends goes on as level ground this far
NOTCH = .6    # A bank that lies this far below the end of its bridge is a step
STAIR = .15, .8  # Metres that a stair climbs in one
REST = 16.    # The street behind it is up again within this length, or it leads down
TRACK = 2.16  # Half the width of the slab below one track
SLAB = 1.45   # Its underside lies this far below the rails
END = 3.       # The bridge may go on this far past its end on the map
BESIDE = 12.  # Tracks this near each other cross on one bridge
RAILWAYS = 'rail', 'subway', 'light_rail', 'abandoned', 'disused'
FOOT = .04    # The way up to a filled bridge climbs this much a metre
LONG = 50.    # and is this long at most
LEVEL = 8     # Half metres that it can be level in between
GRADE = .12   # The two sides lie further apart in height than this only where the way is no way through


def mapped(source, driveways=None):
    """Streets and paths that lie on the ground or below it, with half their width, the bridges that a client model
    draws as areas, and the ground of every way that lies on it, stairs too."""
    lines, half, ids, drawn, standing = [], [], [], [], []
    with source.open() as rows:
        for row in rows:
            if row[2] != 'w' or '"highway"' not in row:
                continue
            ident, tags, points = json.loads(row)
            kind = tags.get('highway', '').removesuffix('_link')
            if ident in DRAWN and kind != 'steps' and kind in PATH_WIDTH:
                line = sh.LineString((np.asarray(points)-(25497000, 6673000))*(1, -1))
                drawn.append(line.buffer(width(tags, kind)/2+RIDGE))
            if (len(points) > 1 and (kind in PATH_WIDTH or kind in ROAD_WIDTH) and tags.get('area') != 'yes' and
                    all(tags.get(k, 'no') == 'no' for k in ('tunnel', 'indoor')) and tags.get('layer', '0') in ('0', '1')):
                line = sh.LineString((np.asarray(points)-(25497000, 6673000))*(1, -1))
                if driveways is not None and kind == 'service' and tags.get('bridge', 'no') == 'no':
                    driveways.add(ident)
                standing.append((line, width(tags, kind)/2+SHOULDER, kind == 'steps', tags.get('bridge', 'no') != 'no', ident))
            if (len(points) < 2 or kind not in PATH_WIDTH and kind not in ROAD_WIDTH or kind == 'steps' or tags.get('area') == 'yes' or
                    tags.get('bridge', 'no') != 'no' or tags.get('indoor', 'no') != 'no' or
                    tags.get('layer', '0') not in ('0', '-1')):
                continue
            lines.append(sh.LineString((np.asarray(points)-(25497000, 6673000))*(1, -1)))
            half.append(width(tags, kind)/2)
            ids.append(ident)
    return lines, half, ids, drawn, standing


def onward(line, by):
    """A line that goes straight on past both ends."""
    p = np.asarray(line.coords)
    a, b = p[0]-p[1], p[-1]-p[-2]
    return sh.LineString([p[0]+a*by/np.linalg.norm(a), *p, p[-1]+b*by/np.linalg.norm(b)])


def railway_bridges(source, paths, metro=()):
    """The mapped bridges of trains and the Metro that have no record, joined where tracks run side by side. Each has
    its `outline` and `soffit`, the height of its underside at some points."""
    # Extending and joining mapped tracks first would fill the gaps between
    # individual recorded decks and invent another crossing through those gaps.
    recorded = {way for d in paths['crossings'] if d.get('source') == 'outline' and d.get('outline')
                for way in d.get('members') or ()}
    lines = []
    with source.open() as rows:
        for row in rows:
            if row[2] == 'w' and '"railway"' in row and '"bridge"' in row:
                ident, tags, points = json.loads(row)
                if ident not in recorded and tags.get('railway') in RAILWAYS and tags.get('bridge', 'no') != 'no' and len(points) > 1:
                    lines.append((ident, sh.LineString((np.asarray(points)-(25497000, 6673000))*(1, -1))))
    tracks = [np.asarray(q['points'], float)[:, :3] for q in paths.get('rata', {}).get('lines', ())]
    tracks = [*(p for p in tracks if len(p) > 1), *(p for p in metro if len(p) > 1)]
    if not lines or not tracks:
        return []
    rail = []
    for p in tracks:
        s = np.r_[0, np.cumsum(np.hypot(*np.diff(p[:, [0, 2]], axis=0).T))]
        at = np.arange(0, s[-1]+1, 1.)
        rail.append(np.column_stack([np.interp(at, s, c) for c in p.T]))
    rail = np.concatenate(rail)
    tree = cKDTree(rail[:, [0, 2]])

    def soffit(p):
        """Under the lowest track that crosses near a point."""
        p = np.atleast_2d(p)
        far, near = tree.query(p, k=8, distance_upper_bound=BESIDE)
        y = np.where(np.isfinite(far) & (far < far[:, :1]+TRACK), np.r_[rail[:, 1], np.inf][near], np.inf).min(axis=1)
        return np.where(np.isfinite(y), y, -np.inf)-SLAB
    decks = [d for d in paths['crossings'] if len(d.get('outline') or ()) > 2 and d.get('axis')]
    has = sh.STRtree([sh.Polygon(d['outline']).buffer(0) for d in decks])

    def carries(deck, shape):
        """Whether a deck has the tracks on it. One for a street can cross higher up."""
        p = sh.get_coordinates(shape.representative_point())
        return abs(float((grade(np.asarray(deck['axis'], float), p)-soffit(p))[0])-SLAB) < ROOM
    # The wall below the end of a bridge stands a little behind the end on the map.
    out, shape = [], sh.union_all([onward(g, END).buffer(TRACK, cap_style='flat') for _, g in lines])
    for part in sh.get_parts(shape.buffer(BESIDE/2, join_style='mitre').buffer(-BESIDE/2, join_style='mitre')):
        known = [has.geometries[n] for n in has.query(part, predicate='intersects')
                 if carries(decks[n], has.geometries[n].intersection(part))]
        for piece in sh.get_parts(part.difference(sh.union_all(known))):
            if piece.geom_type == 'Polygon' and piece.area > 1:
                ident = min(lines, key=lambda q: q[1].distance(piece.representative_point()))[0]
                out.append(dict(way=ident, outline=np.asarray(piece.exterior.coords)[:-1].tolist(), soffit=soffit))
    return out


def relaid(paths, ground, areas):
    """Slabs for the train tracks over ground that is gone. One that ended at the old bank goes on. Returns how many."""
    spans, count = paths['rata']['spans'], 0
    for line in paths['rata']['lines']:
        points = np.asarray(line['points'], float)
        if len(points) < 2 or not sh.intersects(axis := sh.LineString(points[:, [0, 2]]), areas):
            continue
        for new in slabs_below([dict(line, bridge=True)], lambda x, z: ground.at([(x, z)])[0]):
            shape, own = sh.Polygon(np.asarray(new['points'])[:, [0, 2]]), axis.buffer(TRACK+.1)
            if not shape.intersects(areas):
                continue
            old = [(s, sh.Polygon(np.asarray(s['points'])[:, [0, 2]]).buffer(0)) for s in spans]
            if sh.union_all([g for s, g in old if not s.get('viaduct')]).buffer(.5).covers(shape):
                continue
            gone = [id(s) for s, g in old if s.get('viaduct') and g.intersects(shape) and own.covers(g)]
            spans[:] = [*(s for s in spans if id(s) not in gone), new]
            count += 1
    return count


class Ways:
    """The ways of the map, each with what it goes on to at its ends."""
    def __init__(self, lines, half, ids):
        self.lines, self.half, self.ids, self.tree, self.ends = lines, half, ids, sh.STRtree(lines), {}
        for n, line in enumerate(lines):
            for end in (0, -1):
                self.ends.setdefault(self.key(line.coords[end]), []).append((n, end))

    @staticmethod
    def key(point):
        return round(point[0], 1), round(point[1], 1)

    def onward(self, n, end, out_to=OUT):
        """Points of the straightest way on from one end, up to `out_to` metres and more."""
        line, seen, out, size = self.lines[n], {n}, [], 0.
        while size < out_to+PAST:
            tip, back = line.coords[end], line.coords[1 if end == 0 else -2]
            u, best = np.subtract(tip, back), None
            for m, e in self.ends[self.key(tip)]:
                if m in seen:
                    continue
                v = np.subtract(self.lines[m].coords[1 if e == 0 else -2], self.lines[m].coords[e])
                turn = float(u@v)/max(np.linalg.norm(u)*np.linalg.norm(v), 1e-6)
                if turn > .3 and (best is None or turn > best[0]):
                    best = turn, m, e
            if best is None:
                break
            _, m, e = best
            seen.add(m)
            line, end = self.lines[m], -1 if e == 0 else 0
            out += line.coords[1:] if e == 0 else line.coords[-2::-1]
            size += line.length
        return out

    def whole(self, n, out=OUT):
        return sh.LineString([*self.onward(n, 0, out)[::-1], *self.lines[n].coords, *self.onward(n, -1, out)])


class Standing:
    """The ways that lie on the ground, as (line, half width, stairs, bridge, id). Where one ends at a bridge,
    its bank carries it. What a deck carries does not lie on the ground."""
    def __init__(self, rows, decks=()):
        decks = [d for d in decks if len(d.get('outline') or ()) > 2]
        slabs = sh.STRtree([sh.Polygon(d['outline']).buffer(-LAP) for d in decks])
        owners = [{str(m).split('-over-')[0] for m in (d['way'], *(d.get('members') or ()))} for d in decks]
        self.lines, self.half, self.stairs, self.bridge = [], [], [], []
        for line, half, stairs, bridge, ident in rows:
            on = [n for n in slabs.query(line, predicate='intersects') if bridge or ident in owners[n]]
            line = line.difference(sh.union_all(slabs.geometries[on]))
            for part in sh.get_parts(line):
                self.lines.append(part)
                self.half.append(half)
                self.stairs.append(stairs)
                self.bridge.append(bridge)
        self.tree = sh.STRtree(self.lines)

    def climb(self, area):
        """The ground of the stairs in an area."""
        near = [n for n in self.tree.query(area, predicate='intersects') if self.stairs[n]]
        return sh.union_all([self.lines[n].buffer(self.half[n], cap_style='flat') for n in near])

    def joined(self, line, first, last):
        """The ways that meet a line between two places on it, as {number: where on the way}. They are as high there."""
        out = {}
        for n in self.tree.query(substring(line, first, last), predicate='dwithin', distance=.05):
            if line.buffer(.5).covers(self.lines[n]) and not self.lines[n].is_closed:
                continue
            nodes = sh.points(self.lines[n].coords)
            at, s = sh.distance(line, nodes), sh.line_locate_point(line, nodes)
            on = np.flatnonzero((at < .05) & (s > first) & (s < last) & sh.dwithin(sh.MultiPoint(line.coords), nodes, .05))
            if len(on):
                out[int(n)] = self.lines[n].project(nodes[on[0]])
        return out

    def over(self, area, line, deck, joined=()):
        """The ground of other ways in an area, up to a step in below a bridge."""
        # A cell can straddle the cut even when the centre line misses it.
        below, rows, edge = line.buffer(.5), [], area.buffer(1)
        for n in self.tree.query(edge, predicate='intersects'):
            part = self.lines[n].intersection(edge).difference(deck.buffer(-LAP))
            if part.length and n not in joined and not below.covers(part):
                part = part.buffer(self.half[n], cap_style='flat')
                # Beside its middle line too, a deck carries what is on a bridge.
                rows.append(part.difference(deck.buffer(-LAP)) if self.bridge[n] else part)
        return sh.union_all(rows)


class Ground:
    """Heights of a stage in metres, read and changed by position."""
    def __init__(self, city, keep=()):
        self.city, self.tiles, self.fresh = city, {}, {}
        self.kept = sh.union_all([sh.box(i*T, k*T, i*T+T, k*T+T) for i, k in keep]) if keep else None

    def tile(self, i, k):
        if (i, k) not in self.tiles:
            path = self.city/f'tiles/{i}_{k}.rc'
            self.tiles[i, k] = unpack_heights(read(path)['hPlanes'])/100 if path.exists() else np.full((T+1, T+1), np.nan)
        return self.tiles[i, k]

    def at(self, points):
        out = np.empty(len(points))
        for n, (x, z) in enumerate(points):
            i, k = int(x//T), int(z//T)
            h, a, b = self.tile(i, k), x-i*T, z-k*T
            c, d = min(int(a), T-1), min(int(b), T-1)
            u, v = a-c, b-d
            out[n] = (h[d, c]*(1-u)+h[d, c+1]*u)*(1-v)+(h[d+1, c]*(1-u)+h[d+1, c+1]*u)*v
        return out

    def lower(self, area, level, standing=None):
        """Bring the points of an area down to a level given by position. What stands higher than a step stays."""
        x0, z0, x1, z1 = area.bounds
        x, z = np.meshgrid(np.arange(np.ceil(x0), x1+1), np.arange(np.ceil(z0), z1+1))
        on = sh.contains_xy(area, x, z)
        x, z = x[on].astype(int), z[on].astype(int)
        y = level(np.column_stack((x, z)))
        # Next to a kept tile the ground falls from its edge, so that both share it.
        up = np.full(len(x), np.inf)
        if standing is not None and not standing.is_empty:
            up[sh.contains_xy(standing, x, z)] = STAND
        far = sh.distance(self.kept, sh.points(x, z)) if self.kept else np.full(len(x), np.inf)
        for i in range(int(x0//T)-1, int(x1//T)+1):
            for k in range(int(z0//T)-1, int(z1//T)+1):
                a, b = x-i*T, z-k*T
                own = (a >= 0) & (a <= T) & (b >= 0) & (b <= T)
                if not own.any():
                    continue
                h = self.fresh.setdefault((i, k), self.tile(i, k).copy())
                now = h[b[own], a[own]]
                h[b[own], a[own]] = np.where(now-y[own] > up[own], now, np.fmin(now, np.fmax(y[own], now-EDGE*far[own])))

    def lift(self, area, level, standing):
        """Bring the points of an area up to a level given by position. The ground of other ways and the water stay."""
        x0, z0, x1, z1 = area.bounds
        x, z = np.meshgrid(np.arange(np.ceil(x0), x1+1), np.arange(np.ceil(z0), z1+1))
        on = sh.contains_xy(area.difference(standing), x, z)
        x, z = x[on].astype(int), z[on].astype(int)
        y = level(np.column_stack((x, z)))
        far = sh.distance(self.kept, sh.points(x, z)) if self.kept else np.full(len(x), np.inf)
        for i, k in {(int(a//T)-n, int(b//T)-m) for a, b in zip(x, z) for n in (0, 1) for m in (0, 1)}:
            a, b = x-i*T, z-k*T
            own = (a >= 0) & (a <= T) & (b >= 0) & (b <= T)
            if own.any():
                h = self.fresh.setdefault((i, k), self.tile(i, k).copy())
                now = h[b[own], a[own]]
                h[b[own], a[own]] = np.where(now > SEA, np.fmax(now, np.fmin(y[own], now+EDGE*far[own])), now)

    def shave(self, area, standing=None):
        """Take narrow ridges in an area away."""
        x0, z0, x1, z1 = (int(v) for v in area.bounds)
        x, z = np.meshgrid(np.arange(x0-2*RIDGE, x1+2*RIDGE+2), np.arange(z0-2*RIDGE, z1+2*RIDGE+2))
        h = self.at(np.column_stack((x.ravel(), z.ravel()))).reshape(x.shape)
        if np.isfinite(h).all():
            b, a = np.mgrid[-RIDGE:RIDGE+1, -RIDGE:RIDGE+1]
            flat = grey_opening(h, footprint=a*a+b*b <= RIDGE*RIDGE+1)
            self.lower(area, lambda p: flat[p[:, 1]-z[0, 0], p[:, 0]-x[0, 0]], standing)


def underside(deck, p):
    """The height of the underside of a bridge at some points."""
    return deck['soffit'](p) if 'soffit' in deck else grade(np.asarray(deck['axis'], float), p)-deck.get('depth', .6)


def foot(s, h, at, step):
    """The place where the climb to a filled bridge starts, seen from a place beside the bridge."""
    n = at
    while True:
        # A short level piece does not end the climb.
        further = [m for m in range(n+step, n+step*(LEVEL+1), step) if 0 <= m < len(s) and abs(s[m]-s[at]) <= LONG and
                   h[n]-h[m] > FOOT*abs(s[m]-s[n])]
        if not further:
            break
        n = further[-1]
    return n


def humps(ground, ways, deck):
    """Ways below a bridge whose ground rises into it, as (way, its line, start, end, level at the start,
    level at the end, hump)."""
    shape, out = sh.Polygon(deck['outline']).buffer(0), OUT+LONG*('soffit' in deck)
    owners = set(str(m).split('-over-')[0] for m in deck.get('members') or ())
    for n in ways.tree.query(shape, predicate='intersects'):
        if ways.ids[n] in owners:
            continue
        line = ways.whole(n, out)
        for part in sh.get_parts(line.intersection(shape)):
            if part.geom_type != 'LineString' or part.length < 1:
                continue
            a, b = sorted(line.project(sh.Point(part.coords[e])) for e in (0, -1))
            # A tunnel can come back to its own mouth, and then the ends of a part say little.
            if b-a > part.length+1:
                continue
            s = np.arange(max(0, a-out), min(line.length, b+out)+.01, .5)
            before, after = s < a-PAST, s > b+PAST
            # A path may end under a wide railway bridge. Require one open approach
            # so that a passage entirely inside a station keeps its own floor.
            if 'soffit' in deck and (before.any() or after.any()):
                before[0], after[-1] = True, True
            if not before.any() or not after.any():
                continue
            p = sh.get_coordinates(sh.line_interpolate_point(line, s))
            h = ground.at(p)
            if not np.isfinite(h).all():
                continue
            at, to = np.flatnonzero(before)[-1], np.flatnonzero(after)[0]
            # Out to the foot of the last bank.
            bank = np.diff(h) > BANK/2, np.diff(h) < -BANK/2
            near, far = min([at, *np.flatnonzero(bank[0][:at])]), max([to, *(to+1+np.flatnonzero(bank[1][to:]))])
            if 'soffit' in deck:
                near, far = foot(s, h, at, -1), foot(s, h, to, 1)
            under = underside(deck, p)
            within = (s >= a) & (s <= b)

            def through(ends):
                """Whether the way passes below the bridge between two places."""
                low, high = h[list(ends)]
                return min((under-low)[within].min(), (under-high)[within].min()) >= ROOM and \
                    abs(high-low) <= GRADE*(s[ends[1]]-s[ends[0]])+.2
            # The uneven floor of a tunnel can look like a bank. Then the ground close by tells.
            ends = next((q for q in ((near, far), (at, far), (near, to), (at, to)) if through(q)), None)
            if ends is None:
                continue
            first, last, low, high = *s[list(ends)], *h[list(ends)]
            rise = h-np.interp(s, [first, last], [low, high])
            peak = float(rise[(s > first) & (s < last)].max())
            # On an inferred bridge only remove a bank that takes at least a metre of headroom.
            if peak > (1. if 'soffit' in deck else HUMP):
                yield n, line, first, last, low, high, peak


class Tracks:
    """The beds of trams and trains. The ground carries them up to a step in below the end of a bridge, and only what
    lies further in below the bridge can go."""
    def __init__(self, paths, decks):
        self.beds, _ = beds(paths, TRACKSIDE)
        lines = list(rails(paths, TRACKSIDE))
        self.owner = np.repeat(np.arange(len(lines)), [len(range(0, len(at)-1, STEP)) for at, _ in lines])
        slabs = sh.STRtree([sh.Polygon(d['outline']).buffer(GAP) for d in decks if len(d.get('outline') or ()) > 2])
        spans, self.level, self.track = [], [], []
        for n, (at, reach) in enumerate(lines):
            line = sh.LineString(at[:, [0, 2]])
            s = np.r_[0, np.cumsum(np.hypot(*np.diff(at[:, [0, 2]], axis=0).T))]
            near = slabs.geometries[slabs.query(line, predicate='intersects')]
            # Closing the gaps leaves the outline of a bridge on its own as it is.
            for part in sh.get_parts(line.intersection(sh.union_all(near).buffer(-GAP))):
                a, b = sorted(line.project(sh.Point(part.coords[e])) for e in (0, -1)) if part.length else (0, 0)
                # A track that starts or ends on a bridge has no bank there.
                a, b = a+LAP*(a > 0), b-LAP*(b < line.length)
                if b-a < .1 or b-a > part.length:
                    continue
                spans.append(substring(line, a, b).buffer(reach+.1, cap_style='flat'))
                self.level.append(np.interp([a, b], s, at[:, 1]).min())
                self.track.append(n)
        self.spans = sh.STRtree(spans)

    def beside(self, area, top=np.inf):
        """An area without the beds on it. A track above the top hangs in the air below the decks."""
        air = {}
        for n in self.spans.query(area, predicate='intersects'):
            if self.level[n] > top:
                air.setdefault(self.track[n], []).append(self.spans.geometries[n])
        near = self.beds.query(area, predicate='intersects')
        return area.difference(sh.union_all([self.beds.geometries[n].difference(sh.union_all(air.get(self.owner[n], []))) for n in near]))


def clear(ground, ways, rails, decks, standing, areas=None):
    """Clear the ways below some bridges once. Returns the places, and adds the ground that went to `areas`."""
    places = []
    for deck in decks:
        if len(deck.get('outline') or ()) < 3 or not (deck.get('axis') or 'soffit' in deck):
            continue
        for n, line, first, last, low, high, rise in humps(ground, ways, deck):
            reach = ways.half[n]+SIDE

            def level(p):
                q = sh.points(p)
                s = np.interp(sh.line_locate_point(line, q), [first, last], [low, high])
                return s+RISE*np.maximum(0, sh.distance(line, q)-reach)
            part = substring(line, first, last)
            area = part.buffer(reach+3, cap_style='flat')
            slab, joined = sh.Polygon(deck['outline']).buffer(0), standing.joined(line, first, last)
            ground.lower(rails.beside(area, max(low, high)+ROOM), level, standing.over(area, line, slab, joined))
            for m, on in joined.items():
                way = standing.lines[m]
                foot = level(sh.get_coordinates(way.interpolate(on)))[0]
                start = end = on
                if way.is_closed:
                    # Follow both arms of a loop from the edge of the lowered road.
                    length = way.length
                    way = sh.LineString([*way.coords, *way.coords[1:], *way.coords[1:]])
                    on += length
                    way = substring(way, on-length/2, on+length/2)
                    start = end = length/2
                    for segment in sh.get_parts(way.intersection(area)):
                        if segment.distance(way.interpolate(start)) < .05 and segment.length:
                            start, end = sorted(way.project(sh.Point(segment.coords[i])) for i in (0, -1))
                            break
                climb = substring(way, max(0, start-FAR), min(way.length, end+FAR)).buffer(standing.half[m], cap_style='flat')

                def bank(p):
                    along = sh.line_locate_point(way, sh.points(p))
                    return foot+EASY*np.abs(along-np.clip(along, start, end))
                ground.lower(rails.beside(climb, foot+ROOM), bank, standing.over(climb, way, slab, (*joined, m)))
            if areas is not None:
                areas.append(area.intersection(slab))
            at = part.interpolate(.5, normalized=True)
            places.append((round(at.x), round(at.y), round(rise, 1), ways.ids[n], deck['way']))
    ground.tiles.update({cell: h.copy() for cell, h in ground.fresh.items()})
    return places


def landings(ways, standing):
    """The ways that a bridge can end at: those on the ground, and those that the map puts a layer up but on no bridge."""
    known = set(ways.ids)
    up = [(line, half-SHOULDER, ident) for line, half, stairs, bridge, ident in standing if not (stairs or bridge or ident in known)]
    return Ways([*ways.lines, *(u[0] for u in up)], [*ways.half, *(u[1] for u in up)], [*ways.ids, *(u[2] for u in up)])


def corner(ground, deck, way, half, line, top):
    """Continue the road over an oblique cut until both outer lanes reach the bank."""
    if deck.get('source') != 'road' or ROAD not in deck.get('kinds', ()) or line.length < 2:
        return
    s = np.arange(0., min(line.length, 2*REST)+.01, .5)
    p = sh.get_coordinates(sh.line_interpolate_point(line, s))
    axis = np.asarray(deck['axis'])
    u = np.gradient(p, axis=0)
    u /= np.maximum(np.linalg.norm(u, axis=1), .01)[:, None]
    sign = np.sign(u[0]@axis[2:4])
    if abs(u[0]@axis[2:4]) < .9:
        return
    across = u[:, ::-1]*(-1, 1)
    lanes = np.array([ground.at(p+t*half*across) for t in (-.9, -.65, 0, .65, .9)])
    centre = lanes[2]
    # A missing outer lane has good ground through the middle. If the
    # whole road is low, the ordinary bank or the railway ramp carries it.
    low = np.flatnonzero((s >= LAP) & (s <= REST) & (centre-lanes.min(axis=0) > ROOM))
    if not len(low) or s[low[0]] > half or abs(centre[low[0]]-top) > NOTCH:
        return
    back = np.flatnonzero((s > s[low[-1]]) & (np.max(np.abs(lanes-centre), axis=0) < BANK) &
                          (np.minimum.accumulate(u@u[0]) > .95))
    if not len(back) or s[back[0]] > REST:
        return
    # A full width of ground can still lie under the road. Follow the
    # continuous run of deck returns before meeting the bank.
    slope = (sign*(axis[6]-axis[5])-4*axis[7])/axis[4]
    road = sh.LineString(p[:back[-1]+1])
    scan = survey().inside(road.buffer(half, cap_style='flat'))
    at = road.project(sh.points(scan[:, :2]))
    measured = np.sort(at[np.abs(scan[:, 2]-(top+slope*at)) < ROOM])
    stop = np.flatnonzero(np.diff(measured, prepend=0.) > 8.)
    if len(stop):
        measured = measured[:stop[0]]
    j = back[np.searchsorted(s[back], min(measured[-1], s[back[-1]]))] if len(measured) >= 4 else back[0]
    length = np.linalg.norm(p[j]-p[0])
    if not np.isfinite(lanes[:, :j+1]).all() or abs(centre[j]-top) > length*.15:
        return
    along = (p[j]-p[0])/length
    # Match the tangent at the deck and the road height across the far end.
    rise = (top+length*slope-centre[j])/4
    profile = [*p[0], *along, length, top, centre[j], rise]
    # Turn the road edge gradually from the deck normal to the approach.
    across += (sign*axis[2:4][::-1]*(-1, 1)-across[0])*np.maximum(0., 1-s[:, None]/min(half, length))
    left, right = (p[:j+1]+side*half*across[:j+1] for side in (-1, 1))
    shape = sh.Polygon(np.vstack((left, right[::-1]))).buffer(0).simplify(.05)
    if shape.geom_type != 'Polygon' or shape.is_empty:
        return
    ring = sh.get_coordinates(shape.segmentize(2.)).round(2)
    edges = np.diff(ring, axis=0)
    rail = np.abs(edges@along) > .8*np.linalg.norm(edges, axis=1)
    rim = np.column_stack((ring[:, 0], grade(profile, ring).round(2), ring[:, 1], np.r_[rail, False]))
    face = triangles(shape, profile, sample=lambda v: grade(profile, v), overhang=half)
    return dict(way=f"{deck['way']}/bank-{way}", name=deck.get('name', ''), source='road', ties=False, depth=.45,
                axis=profile, outline=ring[:-1].tolist(), rim=rim.tolist(), members=[way], kinds=[ROAD],
                faces=[[ROAD, way, face]], supports=[])


def banks(ground, ways, rails, decks, standing, bridges, cleared):
    """Close the notch between the end of a bridge and the street behind it. `bridges` gives the ways on bridges that
    end at a point. Return the raised banks and the road corners that span a lower way."""
    places = []
    ramps, corners = {}, []
    for deck in decks:
        way, ramp, _ = deck['way'].partition('/ramp')
        if ramp:
            ramps.setdefault(way, []).append(sh.Polygon(deck['outline']))
    for deck in decks:
        if len(deck.get('outline') or ()) < 3 or not deck.get('axis'):
            continue
        slab, axis = sh.Polygon(deck['outline']).buffer(0), np.asarray(deck['axis'], float)
        owners = {str(m).split('-over-')[0] for m in (deck['way'].split('/')[0], *(deck.get('members') or ()))}
        for n in ways.tree.query(slab, predicate='dwithin', distance=1.):
            for end in (0, -1):
                tip = ways.lines[n].coords[end]
                past = float((np.subtract(tip, axis[:2]))@axis[2:4])
                if not owners & bridges.get(ways.key(tip), set()) or min(abs(past), abs(past-axis[4])) > 1.5:
                    continue
                points = [tip, *(ways.lines[n].coords[1:] if end == 0 else ways.lines[n].coords[-2::-1])]
                on = ways.onward(n, -1-end)
                if not on:
                    # The top of a stair or a square is as wide as the way that ends there.
                    u = np.subtract(points[-1], points[-2])
                    on = [np.add(points[-1], TOP*u/max(np.linalg.norm(u), .01))]
                line = sh.LineString([*points, *on])
                s = np.arange(0, min(REST, line.length)+.01, .5)
                p, top = sh.get_coordinates(sh.line_interpolate_point(line, s)), float(grade(axis, np.array([tip]))[0])-SEAT
                if deck['way'].split('/')[0] in cleared:
                    cap = corner(ground, deck, ways.ids[n], ways.half[n], sh.LineString(points), top+SEAT)
                    if cap:
                        corners.append(cap)
                        continue
                # A railway clearance ramp carries the approach past the mapped
                # end too. Filling the gap there buries the descending ramp.
                carried = sh.contains_xy(slab, *p.T)
                for ramp in ramps.get(deck['way'].split('/')[0], ()):
                    carried |= sh.intersects_xy(ramp, *p.T)
                h = np.where(carried, np.fmax(ground.at(p), top), ground.at(p))
                rest = np.flatnonzero((s >= 1) & (np.abs(h-top) <= np.maximum(GRADE*s, .1)))
                if not np.isfinite(h).all() or not len(rest) or (top-h)[(s >= .5) & (s <= 2)].max() < NOTCH:
                    continue
                last = rest[-1] if h[rest[0]:rest[-1]+1].min() < min(top, h[rest[-1]])-NOTCH else rest[0]
                deep, reach = float((top-h[:last+1]).max()), ways.half[n]+SIDE
                # One cell of the ground reaches in below the slab, or its edge hangs down into the gap.
                back = np.subtract(tip, line.interpolate(1.).coords[0])
                whole = sh.LineString([np.add(tip, 1.5*back/max(np.linalg.norm(back), .01)), *substring(line, 0, s[last]).coords])

                def level(p):
                    q = sh.points(p)
                    along = np.interp(sh.line_locate_point(line, q), [0, s[last]], [top, h[last]])
                    return along-RISE*np.maximum(0, sh.distance(whole, q)-reach)
                area = whole.buffer(reach+deep/RISE, cap_style='flat')
                others = standing.over(area, whole, slab, standing.joined(whole, 1., 1.5+s[last]))
                # A way that crosses without a common point lies below, whatever its layer says.
                below = [m for m in ways.tree.query(whole, predicate='crosses')
                         if m != n and sh.distance(whole, sh.points(ways.lines[m].coords)).min() > .05]
                others = sh.union_all([others, *(ways.lines[m].buffer(ways.half[m]+SHOULDER) for m in below)])
                ground.lift(rails.beside(area).difference(slab.buffer(-1.5)), level, others)
                places.append((round(tip[0]), round(tip[1]), round(deep, 1), ways.ids[n], deck['way']))
    ground.tiles.update({cell: h.copy() for cell, h in ground.fresh.items()})
    return places, corners


def landing_deck(name, cap, half, high, gap):
    """Level top of a return flight, guarded across its outer end and open at the street."""
    tip, road = np.asarray(cap.coords)
    axis = [*tip, *(road-tip)/cap.length, cap.length, high, high, 0.]
    shape = cap.buffer(half, cap_style='flat')
    outline = sh.get_coordinates(shape).round(2)
    rim = [[x, high, z, 1] for x, z in outline]
    # Cut the two openings separately so the guard between them stays.
    rim = without_rail(rim, sh.Point(road).buffer(half+SHOULDER))
    return dict(way=f'stair-{name}', name='', source='stair', ties=False, depth=DEPTH,
                axis=axis, outline=outline[:-1].tolist(), rim=without_rail(rim, gap),
                members=[name], faces=[[PAVE, name, triangles(shape, axis)]], supports=[], kinds=[PAVE])


def switchbacks(ground, ways, rails, decks, rows):
    """Carry a stair that doubles back beside itself to the street above a short, buried landing."""
    built = {m for d in decks for m in d.get('members', ())}
    places = []
    for line, reach, stair, bridge, member in rows:
        if not stair or bridge or member in built or len(line.coords) != 4:
            continue
        a, b, c, d = np.asarray(line.coords)
        # Two long, opposing flights with a short turn in between.
        if np.linalg.norm(d-a) > line.length/3 or np.linalg.norm(c-b) > line.length/4:
            continue
        if (b-a)@(d-c) > -.9*np.linalg.norm(b-a)*np.linalg.norm(d-c):
            continue
        for up in (line, sh.reverse(line)):
            first, last = (Ways.key(up.coords[e]) for e in (0, -1))
            if first not in ways.ends or len(ways.ends.get(last, ())) != 1:
                continue
            n, end = ways.ends[last][0]
            landing = ways.lines[n] if end == 0 else sh.reverse(ways.lines[n])
            half = min(reach-SHOULDER, ways.half[n])
            if len(landing.coords) != 2 or not 2*half < landing.length < REST/2 or ways.ids[n] in built:
                continue
            tip, road = np.asarray(landing.coords)
            # A path that ends on the slope has no upper street to set its level.
            if not any(m != n for m in ways.tree.query(sh.Point(road), predicate='dwithin', distance=.05)):
                continue
            out = (tip-road)/landing.length
            along = tip-up.coords[-2]
            if abs(out@along) > .4*np.linalg.norm(along):
                continue
            low, head, high = ground.at([up.coords[0], tip, road])
            # Leave a walkable ramp alone. A rise steeper than 1:1 here belongs to the stair.
            if not np.isfinite(head) or high-head <= landing.length or not STAIR[0] < (high-low)/up.length < STAIR[1]:
                continue
            cap = sh.LineString([tip+out*(half+SIDE), road])
            run = substring(up, 0, up.length-half+.1)
            steps = flight(f'stair-{member}', run, low, high, 2*half, [member])
            if steps is None or rails.beds.query(cap.buffer(half).union(steps.g), predicate='intersects').size:
                continue
            steps.p['rim'] = without_rail(steps.p['rim'], sh.Point(up.coords[0]).buffer(half+SHOULDER))
            gap = substring(up, -2*half, up.length).buffer(half+.1, cap_style='flat')
            decks.extend([landing_deck(ways.ids[n], cap, half, high, gap), steps.p])
            built.update((member, ways.ids[n]))
            places.append((round(tip[0]), round(tip[1]), round(float(high-head), 1), member))
            break
    return places


def spirals(ground, rails, decks, rows):
    """Fit a winding stair between two paths on different levels of a bank."""
    built = {m for d in decks for m in d.get('members', ())}
    places = []
    for line, half, stair, bridge, ident in rows:
        if not (stair and bridge) or ident in DRAWN or ident in built or len(line.coords) < 8:
            continue
        p = np.array(line.coords)
        span = np.linalg.norm(p[-1]-p[0])
        if span < 1 or line.length < 3*span:
            continue
        low, high = ground.at(p[[0, -1]])
        if high < low:
            p, low, high = p[::-1], high, low
        if not ROOM < high-low < 2.5*ROOM:
            continue
        # The map winds in to the centre of the stair. Keep the outer turn where
        # two full turns would leave too little headroom over the lower path.
        radius = np.linalg.norm(p-p[0], axis=1)
        close = np.flatnonzero(radius < .5)
        if len(close) < 2 or radius[:close[-1]].max() < 1:
            continue
        run = sh.LineString([p[0], *p[close[-1]+1:]])
        if not STAIR[0] < (high-low)/run.length < STAIR[1] or run.length < 2*span:
            continue
        steps = flight(f'stair-{ident}', run, low, high, min(1.2, 2*(half-SHOULDER)), [ident])
        if steps is None or rails.beds.query(steps.g, predicate='intersects').size:
            continue
        # The path goes on across the foot. Start the guards above the first two risers.
        for rail in steps.p['rim']:
            if rail[1]-low < HUMP:
                rail[3] = 0.
        decks.append(steps.p)
        places.append((round(p[0, 0]), round(p[0, 1]), round(float(high-low), 1), ident))
    return places


def flights(ground, ways, rails, decks, standing, rows):
    """Bring up the landing and the stair that lead down from the side of a bridge. The survey smears both into the
    bank. `rows` are the ways of `mapped`. Returns the places."""
    built = {way for d in decks if d.get('source') == 'stair' for way in d['members']}
    stairs, bridges, places = {}, {}, []
    for line, half, stair, bridge, ident in rows:
        for end in (0, -1) if stair and not bridge and ident not in built else ():
            stairs.setdefault(Ways.key(line.coords[end]), []).append((line if end == 0 else sh.reverse(line), half-SHOULDER, ident))
        for point in line.coords[1:-1] if bridge and not stair else ():
            bridges.setdefault(Ways.key(point), set()).add(ident)
    slabs = [(sh.Polygon(d['outline']).buffer(0), np.asarray(d['axis'], float), {str(m).split('-over-')[0] for m in d.get('members') or ()})
             for d in decks if len(d.get('outline') or ()) > 2 and d.get('axis')]
    tree = sh.STRtree([slab for slab, _, _ in slabs])
    for n, line in enumerate(ways.lines):
        for way in (line, sh.reverse(line)):
            tip, foot = Ways.key(way.coords[0]), Ways.key(way.coords[-1])
            if way.length > REST or tip not in bridges or len(stairs.get(foot, ())) != 1:
                continue
            on = [slabs[m] for m in tree.query(sh.Point(way.coords[0]), predicate='intersects') if slabs[m][2] & bridges[tip]]
            if not on:
                continue
            slab, axis, _ = on[0]
            stair, half, member = stairs[foot][0]
            top = float(grade(axis, np.array([way.coords[0]]))[0])-SEAT
            out = [ways.lines[m] if end == 0 else sh.reverse(ways.lines[m]) for m, end in ways.ends.get(Ways.key(stair.coords[-1]), ())]
            # The bank hides the foot of the stair too, so the way that goes on from it tells how low it is.
            head, *low = ground.at([way.coords[-1], stair.coords[-1], *(way_on.interpolate(PAST).coords[0] for way_on in out)])
            low = min(low)
            # A landing may already be level with the slab while its flight is still missing.
            if not np.isfinite((head, low)).all() or (top-head < NOTCH and abs(top-head) > .15) or not STAIR[0] < (top-low)/stair.length < STAIR[1]:
                continue
            steps = flight(f'stair-{member}', sh.reverse(stair), low, top+SEAT, 2*half, [member])
            if steps is None or member in built or rails.beds.query(steps.g, predicate='intersects').size:
                continue
            # The ground below is shaped for these treads. Later walls must leave that slope open.
            steps.p['onBank'] = True
            decks.append(steps.p)
            built.add(member)
            whole = sh.LineString([*way.coords, *stair.coords[1:]])
            reach = max(ways.half[n], half)+SIDE

            def level(p):
                q = sh.points(p)
                along = np.interp(sh.line_locate_point(whole, q), [0, way.length, whole.length], [top, top, low])
                return along-RISE*np.maximum(0, sh.distance(whole, q)-reach)
            area = whole.buffer(reach+(top-low)/RISE, cap_style='flat')
            others = standing.over(area, whole, slab, standing.joined(whole, 0., whole.length+.1))
            ground.lift(rails.beside(area).difference(slab.buffer(-1.5)), level, others)
            ground.lower(rails.beside(stair.buffer(half+SIDE)).difference(slab), level, others)
            places.append((round(way.coords[-1][0]), round(way.coords[-1][1]), round(top-float(head), 1), ways.ids[n]))
    ground.tiles.update({cell: h.copy() for cell, h in ground.fresh.items()})
    return places


def driveway_ends(ground, ways, tracks, surface):
    """Continue a level driveway to the foot of a closed tunnel bank. The roof and the track bed stay."""
    for n, name in enumerate(ways.ids):
        if name not in SHUT:
            continue
        for end in (0, -1):
            tip = ways.lines[n].coords[end]
            for m, first in ways.ends[ways.key(tip)]:
                if m == n or ways.ids[m] not in surface:
                    continue
                line = ways.lines[m] if first == 0 else sh.reverse(ways.lines[m])
                if line.length < OUT:
                    continue
                approach = sh.get_coordinates(sh.line_interpolate_point(line, [0, OUT/2, OUT*.75, OUT]))
                head, *street = ground.at(approach)
                level = max(street)
                if not np.isfinite([head, *street]).all() or head-level < ROOM or np.ptp(street) > EASY:
                    continue
                # A bank at an entrance can be a real crest on another road.
                apron = substring(line, TOP, OUT/2).buffer(ways.half[m]+SIDE, cap_style='flat')
                if any(j not in (n, m) for j in ways.tree.query(apron, predicate='intersects')):
                    continue
                area = tracks.beside(apron)
                if not area.is_empty:
                    # Keep a bank against the closed end, tapering down to the
                    # driveway instead of leaving a vertical cut at its head.
                    def bank(points):
                        along = sh.line_locate_point(line, sh.points(points))
                        return np.interp(along, [TOP, 2*TOP], [head, level])
                    ground.lower(area, bank)


def close_cracks(decks):
    """Fill triangular cracks between street surfaces rounded to centimetres."""
    changed = 0
    for deck in decks:
        if deck.get('source') != 'slab' or not deck.get('meshLevels'):
            continue
        faces = deck['faces']
        if not any(src == 'infill' for _, src, _ in faces):
            continue
        points = np.asarray([v for _, _, face in faces for v in face]).reshape(-1, 3)
        triangles = sh.polygons(points[:, [0, 2]].reshape(-1, 3, 2))
        heights = {(x, z): y for x, y, z in points}
        for part in sh.get_parts(sh.union_all(triangles)):
            for ring in part.interiors:
                if len(ring.coords) != 4:
                    continue
                corners = list(ring.coords)[:-1]
                if not all(p in heights for p in corners):
                    continue
                longest = max(math.dist(a, b) for a, b in zip(corners, corners[1:]+corners[:1]))
                if 2*sh.Polygon(ring).area > .01*longest:
                    continue
                face = [v for x, z in (reversed(corners) if ring.is_ccw else corners) for v in (x, heights[x, z], z)]
                faces.append([PAVE, 'infill', face])
                changed += 1
    return changed


def join_roofs(decks):
    """Lift low vertices along a shared way where two tunnel roofs overlap."""
    roofs = [d for d in decks if '-mouth-' in str(d.get('way')) and d.get('members')]
    tree = sh.STRtree([sh.Polygon(d['outline']).buffer(0) for d in roofs])
    changed = 0
    for i, a in enumerate(roofs):
        shape = tree.geometries[i]
        for j in sorted(tree.query(shape, predicate='intersects')):
            if j <= i:
                continue
            b = roofs[j]
            seam = shape.intersection(tree.geometries[j])
            if not seam.area:
                continue
            for key in sorted(set(a['members']).intersection(b['members'])):
                sides = []
                for deck in (a, b):
                    points = np.asarray([v for _, name, face in deck['faces'] if name == key for v in face]).reshape(-1, 3)
                    near = sh.dwithin(seam, sh.points(points[:, [0, 2]]), TOP)
                    sides.append(np.unique(points[near], axis=0))
                if min(map(len, sides)) < 2:
                    continue
                vertices = np.vstack(sides)
                level = float(np.median(vertices[:, 1]))
                # A sloping way or a different storey is not a dip in the seam.
                if any(abs(np.median(side[:, 1])-level) > EASY for side in sides) or np.ptp(vertices[:, 1]) > STAND:
                    continue
                low = {(x, z) for x, y, z in vertices if level-y > EASY}
                if not low:
                    continue
                for deck in (a, b):
                    for _, _, face in deck['faces']:
                        for k in range(0, len(face), 3):
                            if (face[k], face[k+2]) in low:
                                face[k+1] = max(face[k+1], level)
                    for point in deck.get('rim', ()):
                        if (point[0], point[2]) in low:
                            point[1] = max(point[1], level)
                changed += 1
    return changed


def apply(stage, keep=(), source=GEODATA/'osm/features.jsonl'):
    """Clear the ways below the bridges of a stage. Returns the places as (x, z, metres of hump, way, bridge)."""
    stage = Path(stage)
    driveways = set()
    *found, drawn, standing = mapped(source, driveways)
    ways, ground, places = Ways(*found), Ground(stage/'city', keep), []
    paths = read(stage/'city/paths.rc')
    bridges = {}
    for line, _, _, bridge, ident in standing:
        for end in (0, -1) if bridge else ():
            bridges.setdefault(Ways.key(line.coords[end]), set()).add(ident)
    ends = landings(ways, standing)
    rows, standing = standing, Standing(standing, paths['crossings'])
    rails = Tracks(paths, paths['crossings'])
    # Bridges of trains have no record. The city lacks a slab where the old bank carried the track.
    railways, areas = railway_bridges(source, paths, metro_room.pieces(stage/'city')), []
    # What one bridge leaves beside the next one shows on another look.
    for decks, under, found in ((paths['crossings'], rails, None), (railways, Tracks(paths, railways), areas)):
        for _ in range(3):
            more = clear(ground, ways, under, decks, standing, found)
            places += more
            if not more:
                break
    driveway_ends(ground, ways, rails, driveways)
    for area in drawn:
        ground.shave(rails.beside(area), standing.climb(area))
    ground.tiles.update({cell: h.copy() for cell, h in ground.fresh.items()})
    cleared = {name.split('/')[0] for *_, name in places}
    closed, corners = banks(ground, ends, rails, paths['crossings'], standing, bridges, cleared)
    print(len(closed), 'banks closed at bridge ends,', len(corners), 'corners over lower ways')
    paths['crossings'].extend(corners)
    stairs = flights(ground, ways, rails, paths['crossings'], standing, rows)
    stairs += switchbacks(ground, ways, rails, paths['crossings'], rows)
    stairs += spirals(ground, rails, paths['crossings'], rows)
    print(len(stairs), 'stairs built beside bridges and banks')
    release = json.loads((stage/'release.json').read_bytes())
    if areas:
        print(relaid(paths, ground, sh.union_all(areas)), 'slabs laid for train tracks over cleared ways')
    joined = join_roofs(paths['crossings'])
    cracks = close_cracks(paths['crossings'])
    if areas or stairs or joined or cracks or corners:
        data = packed(paths)
        write(stage/'city/paths.rc', data)
        release['files']['paths.rc'] = hashlib.sha256(data).hexdigest()
    for (i, k), h in ground.fresh.items():
        path = stage/f'city/tiles/{i}_{k}.rc'
        if (i, k) in keep or not path.exists():
            continue
        tile = read(path)
        before = unpack_heights(tile['hPlanes'])
        after = np.rint(h*100).astype('<i2')
        if np.array_equal(before, after):
            continue
        move(tile, after)
        data = packed(tile)
        write(path, data)
        release['files'][f'tiles/{i}_{k}.rc'] = hashlib.sha256(data).hexdigest()
    part = stage/'release.part'
    part.write_bytes(marker(release['files']))
    os.replace(part, stage/'release.json')
    return places


if __name__ == '__main__':
    found = apply(Path(sys.argv[1]))
    for place in sorted(found, key=lambda q: -q[2]):
        print(*place)
    print(len(found), 'ways cleared below bridges')
