"""Continuous carriageways: joined ways, stable widths, smooth curves and packed lane data.

OSM splits one street wherever a tag changes. Buffering every piece on its own
steps the kerb at each split. This module joins the pieces first, then gives each
kerb one smooth profile. Survey carriageways still win wherever the city has them.
"""
from collections import defaultdict
import hashlib
import math

import numpy as np
import osmium
from pyproj import Transformer
from scipy.linalg import solveh_banded
import shapely as sh

from .geo import GEODATA, T, Feature, Layer, area_only, parts, read, xz
from .layout import (CAST_ROAD, CURB, FLOWERS, GRASS, QUAY, ROAD, ROAD_WIDTH, ROADSETTS, ROCK, SHRUB, STONE, WOOD,
                     carriageway, main_surface, metres, municipal, road_finish, width)
from .spread import spread

# Packed class codes. Append only: clients index them.
CLASSES = ('service', 'living_street', 'residential', 'unclassified', 'tertiary',
           'secondary', 'primary', 'trunk', 'motorway', 'busway')
RANK = {k: i for i, k in enumerate(CLASSES)} | {'busway': 3}
LINK, ONEWAY, FAST, LIT, UNMARKED, DECK = (1 << n for n in range(6))
CUT_LEFT, CUT_RIGHT, CUT_LANES = 1, 2, 4
SIGNAL, STOP, GIVE_WAY = range(3)
STEP = 3.
GREEN = (GRASS, WOOD, SHRUB, FLOWERS, ROCK)
ASTRAY = 2.   # A car this far from all surveyed paving has no wheel on it
NEW = 12.     # Metres that a street runs astray before the survey counts as older than the street
TURNS = {'left': 1, 'slight_left': 1, 'sharp_left': 1, 'through': 2, 'right': 4, 'slight_right': 4,
         'sharp_right': 4, 'merge_to_left': 8, 'merge_to_right': 16}


def split_class(kind):
    return kind.removesuffix('_link'), kind.endswith('_link')


def road(f):
    return (split_class(f.get('highway', ''))[0] in ROAD_WIDTH and f.get('area') != 'yes'
            and f.g.geom_type == 'LineString' and len(f.g.coords) > 1)


def oneway(f):
    return f.get('oneway') in ('yes', '1', 'true') or f.get('junction') in ('roundabout', 'circular')


def level(f):
    if f.get('layer', '0') != '0':
        return metres(f.get('layer').lstrip('-'), 0) * (-1 if f.get('layer').startswith('-') else 1)
    return -1 if f.get('tunnel', 'no') != 'no' else 1 if f.get('bridge', 'no') != 'no' else 0


def details(ways):
    """Lane tags and noise walls that the shared OSM extract leaves out."""
    source = GEODATA/'osm/Helsinki.osm.pbf'
    if not source.exists():
        return {}, []
    manifest = source.with_name('manifest.json')
    if manifest.exists():
        with source.open('rb') as stream:
            if hashlib.file_digest(stream, 'sha256').hexdigest() != read(manifest)['source']['sha256']:
                raise ValueError(f'OSM source changed: {source}')
    known = {f.id for f in ways if road(f)}
    keep = ('turn:lanes', 'placement', 'placement:start', 'placement:end', 'lanes:forward',
            'lanes:backward', 'lane_markings', 'destination', 'destination:ref')
    tags, walls = {}, []
    project = Transformer.from_crs(4326, 3879, always_xy=True)
    stream = osmium.FileProcessor(source).with_locations().with_filter(
        osmium.filter.EntityFilter(osmium.osm.WAY)).with_filter(osmium.filter.KeyFilter('highway', 'wall'))
    for way in stream:
        ident = f'w{way.id}'
        if ident in known:
            row = {k: way.tags[k] for k in keep if k in way.tags}
            if row:
                tags[ident] = row
        elif way.tags.get('wall') == 'noise_barrier':
            line = [(n.lon, n.lat) for n in way.nodes if n.location.valid()]
            if len(line) > 1:
                g = sh.LineString(xz(np.column_stack(project.transform(*np.array(line).T))))
                walls.append(Feature(ident, g, dict(way.tags)))
    return tags, walls


# --- Joining -----------------------------------------------------------------

def heading(points, first):
    """Unit vector out of a way at one end, over at least 4 m."""
    p = points if first else points[::-1]
    far = p[-1]
    for q in p[1:]:
        if np.hypot(*(q-p[0])) >= 4:
            far = q
            break
    d = far-p[0]
    return d/max(1e-9, np.hypot(*d))


def chains(roads):
    """Group way IDs into streets. Each end joins at most one straight continuation."""
    points = {f.id: sh.get_coordinates(f.g) for f in roads}
    tags = {f.id: f for f in roads}
    ends = defaultdict(list)
    for key, p in points.items():
        if np.hypot(*(p[0]-p[-1])) < .01:
            continue
        for first, q in ((True, p[0]), (False, p[-1])):
            ends[round(q[0]*100), round(q[1]*100)].append((key, first))
    partner = {}
    for group in ends.values():
        options = []
        for n, (a, fa) in enumerate(group):
            for b, fb in group[n+1:]:
                if a == b or tags[a].get('highway') != tags[b].get('highway'):
                    continue
                one = oneway(tags[a])
                if one != oneway(tags[b]) or (one and fa == fb):
                    continue
                names = {tags[a].get('name'), tags[b].get('name')}
                if len(names - {None}) > 1:
                    continue
                straight = -float(heading(points[a], fa) @ heading(points[b], fb))
                if straight > .77:
                    options.append((straight-.2*(len(names)-1), a, fa, b, fb))
        used = set()
        for _, a, fa, b, fb in sorted(options, reverse=True):
            if (a, fa) not in used and (b, fb) not in used:
                used |= {(a, fa), (b, fb)}
                partner[a, fa], partner[b, fb] = (b, fb), (a, fa)
    done = set()
    for key in points:
        if key in done:
            continue
        # Walk back to a free start, or once around a loop.
        at, first, seen = key, True, {key}
        while (at, first) in partner:
            at, first = partner[at, first]
            first = not first
            if at in seen:
                break
            seen.add(at)
        if not first and oneway(tags[at]):
            first = True
        out = []
        while at not in done:
            done.add(at)
            out.append((at, not first))
            if (at, not first) not in partner:
                break
            at, first = partner[at, not first]
        yield out


# --- Curves ------------------------------------------------------------------

def smooth(points, tolerance=.35, stiff=None):
    """A bending-energy spline through sparse vertices.

    It leaves no mapped vertex by more than the tolerance and no chord by more
    than twice that. Ends and sharp corners stay fixed.
    """
    points = np.asarray(points, float)
    keep = np.r_[True, np.hypot(*np.diff(points, axis=0).T) > .02]
    points = points[keep]
    if len(points) < 3:
        if len(points) < 2:
            return points
        n = max(1, math.ceil(np.hypot(*(points[1]-points[0]))/STEP))
        return points[0]+(points[1]-points[0])*np.linspace(0, 1, n+1)[:, None]
    d = np.diff(points, axis=0)
    u = d/np.hypot(*d.T)[:, None]
    corner = np.r_[True, (u[1:]*u[:-1]).sum(axis=1) < .6, True]
    counts = np.maximum(1, np.ceil(np.hypot(*d.T)/STEP).astype(int))
    index = np.r_[0, np.cumsum(counts)]
    start = np.concatenate([points[i]+d[i]*np.arange(n)[:, None]/n for i, n in enumerate(counts)]+[points[-1:]])
    weight = np.zeros(len(start))
    weight[index] = 1.
    if stiff is not None:
        weight[index[stiff(points)]] = 1e4
    fixed = index[corner]
    weight[fixed] = 1e7
    gap = np.hypot(*np.diff(start, axis=0).T)
    # Rows of (p[i+1]-p[i])/h - (p[i]-p[i-1])/h, broken at the corners.
    a, c = 1/gap[:-1], 1/gap[1:]
    scale = 60/(gap[:-1]+gap[1:])
    scale[fixed[1:-1]-1] = 0
    bands = np.zeros((3, len(start)))
    b = -(a+c)
    for (p, x), (q, y) in (((0, a), (0, a)), ((1, b), (1, b)), ((2, c), (2, c)),
                           ((0, a), (1, b)), ((1, b), (2, c)), ((0, a), (2, c))):
        bands[p-q+2, q:q+len(a)] += scale*x*y
    out = start
    for _ in range(9):
        system = bands.copy()
        system[2] += weight+1e-9
        out = solveh_banded(system, weight[:, None]*start+1e-9*start)
        off = np.hypot(*(out-start).T)
        limit = np.full(len(start), 2*tolerance)
        limit[index] = tolerance
        bad = off > limit
        if not bad.any():
            break
        weight[bad] = np.maximum(weight[bad], .05)*8
    else:
        out = np.where((off > limit)[:, None], start+(out-start)*(limit/np.maximum(off, 1e-9))[:, None], out)
    return out


def stations(p):
    return np.r_[0, np.cumsum(np.hypot(*np.diff(p, axis=0).T))]


def normals(p):
    """Unit vectors to the right of travel. x is east and z is south."""
    d = np.gradient(p, axis=0) if len(p) > 2 else np.repeat(np.diff(p, axis=0), len(p), axis=0)
    d /= np.maximum(np.hypot(*d.T), 1e-9)[:, None]
    return np.column_stack((-d[:, 1], d[:, 0]))


def taper(s, value, slope):
    """Widen ahead of each step instead of at it."""
    out = value.copy()
    fall = np.diff(s)*slope
    for i in range(1, len(out)):
        out[i] = max(out[i], out[i-1]-fall[i-1])
    for i in range(len(out)-2, -1, -1):
        out[i] = max(out[i], out[i+1]-fall[i])
    return out


# --- Streets -----------------------------------------------------------------

def lane_count(f):
    n = metres(f.get('lanes'), 0.)
    return n if n >= 1 else None


def placement(tag, lanes):
    """Lanes left of the drawn line, from the OSM placement scheme."""
    side, _, n = (tag or '').partition(':')
    if side not in ('left_of', 'middle_of', 'right_of') or not n.isdigit():
        return None
    p = int(n)-{'left_of': 1, 'middle_of': .5, 'right_of': 0}[side]
    return p if 0 <= p <= lanes else None


class Street:
    """One joined carriageway in its direction of travel."""
    def __init__(self, members, by_id, tags, stiff):
        self.ways = [by_id[k] for k, _ in members]
        self.flip = [f for _, f in members]
        self.id = self.ways[0].id
        self.kind, self.link = split_class(self.ways[0].get('highway'))
        self.rank = RANK[self.kind]
        self.oneway = oneway(self.ways[0])
        self.fast = max((metres(w.get('maxspeed'), 0) for w in self.ways), default=0) >= 70
        raw = [sh.get_coordinates(w.g)[::-1 if back else 1] for w, back in members_of(self.ways, self.flip)]
        self.ring = np.hypot(*(raw[0][0]-raw[-1][-1])) < .01
        line = np.concatenate([raw[0], *(p[1:] for p in raw[1:])])
        tolerance = .6 if self.kind in ('motorway', 'trunk') else .35
        if self.ring and len(line) > 3:
            # Close the bend as well as the line.
            n = len(line)-1
            wrapped = np.concatenate((line[:-1], line[:-1], line))
            p = smooth(wrapped, tolerance, stiff)
            a, b = (int(np.argmin(np.hypot(*(p[lo:hi]-line[0]).T)))+lo
                    for lo, hi in ((len(p)//3-n, len(p)//3+n), (2*len(p)//3-n, 2*len(p)//3+n)))
            p = p[a:b+1]
            p[-1] = p[0]
            self.p = p if len(p) > 3 else line
        else:
            self.p = smooth(line, tolerance, stiff)
        self.s = stations(self.p)
        self.length = float(self.s[-1])
        # Member boundaries by projection: the curve keeps to the mapped nodes.
        curve = sh.LineString(self.p)
        inner = [curve.project(sh.Point(p[-1])) for p in raw[:-1]]
        self.cuts = np.maximum.accumulate(np.r_[0, inner, self.length])
        self.line = curve
        self._lanes(tags)

    def _lanes(self, tags):
        n = [lane_count(w) for w in self.ways]
        size = np.diff(self.cuts)
        known = [i for i, v in enumerate(n) if v]
        default = 1. if self.oneway or self.link else 2.
        for i in range(len(n)):
            if not n[i]:
                near = min(known, key=lambda j: abs(self.cuts[j]+self.cuts[j+1]-self.cuts[i]-self.cuts[i+1]),
                           default=None)
                n[i] = lane_count(self.ways[near]) if near is not None else None
        for i in range(1, len(n)-1):
            if size[i] < 25 and n[i-1] == n[i+1]:
                n[i] = n[i-1]
        self.known = bool(known)
        self.lanes = [v or default for v in n]
        self.forward, self.turns, shift = [], [], []
        for i, (w, back) in enumerate(members_of(self.ways, self.flip)):
            extra = tags.get(w.id, {})
            m = self.lanes[i]
            if self.oneway:
                self.forward.append(m)
            else:
                f = metres(extra.get('lanes:backward' if back else 'lanes:forward'), 0)
                g = metres(extra.get('lanes:forward' if back else 'lanes:backward'), 0)
                self.forward.append(f if 0 < f < m else m-g if 0 < g < m else m-m//2)
            turn = extra.get('turn:lanes', '').split('|') if self.oneway else []
            self.turns.append([sum({TURNS.get(t, 0) for t in v.split(';')}) for v in turn]
                              if len(turn) == int(m) else [])
            at = [placement(extra.get(k) or extra.get('placement'), m) if self.oneway else None
                  for k in ('placement:start', 'placement:end')]
            pitch = (width_of(self, m)-.6)/m
            shift.append([(m/2-p)*pitch if p is not None else
                          None if extra.get('placement') == 'transition' else 0. for p in at])
        # A transition runs between the placements of its neighbours.
        for i, (a, b) in enumerate(shift):
            if a is None:
                shift[i][0] = shift[i-1][1] if i else 0.
            if b is None:
                shift[i][1] = next((v for v in (shift[i+1][0],) if v is not None), 0.) if i+1 < len(shift) else 0.
        wide = []
        for i, w in enumerate(self.ways):
            tagged = metres(w.get('width'), 0.)
            wide.append(tagged if max(2.5, 2.5*self.lanes[i]*bool(known)) <= tagged <= 30 else
                        width_of(self, self.lanes[i] if self.known else None))
        self.unmarked = [tags.get(w.id, {}).get('lane_markings') == 'no' for w in self.ways]
        member = self.member(self.s)
        t = np.clip((self.s-self.cuts[member])/np.maximum(size[member], .01), 0, 1)
        shift, wide = np.array(shift, float), np.array(wide)
        c = shift[member, 0]*(1-t)+shift[member, 1]*t
        self.left, self.right = wide[member]/2-c, wide[member]/2+c
        self.fitted = np.zeros(len(self.ways), bool)

    def member(self, s):
        return np.clip(np.searchsorted(self.cuts, s, 'right')-1, 0, len(self.ways)-1)

    def fit(self, survey):
        """Take each kerb from the surveyed carriageway where it covers a member."""
        if self.rank < RANK['tertiary'] or not survey.touches(self.line):
            return
        at = np.arange(4, self.length, 8.)
        if not len(at):
            return
        p = sh.get_coordinates(sh.line_interpolate_point(self.line, at))
        i = np.clip(np.searchsorted(self.s, at), 1, len(self.s)-1)
        n = normals(self.p)[i]
        rays = sh.linestrings(np.stack((p-n*24, p+n*24), axis=1))
        middle = sh.points(p)
        row, col = survey.index.query(rays, predicate='intersects')
        reach = np.full((len(at), 2), np.nan)
        for k in np.unique(row):
            shapes = [survey.features[j].g for j in col[row == k]]
            # One street can be inventoried as several touching areas.
            across = sh.union_all(sh.intersection(shapes, rays[k]))
            for piece in parts(across):
                if piece.length > 0 and piece.distance(middle[k]) < .05:
                    q = (sh.get_coordinates(piece)-p[k]) @ n[k]
                    reach[k] = -q.min(), q.max()
        member = self.member(at)
        vertex = self.member(self.s)
        for m in range(len(self.ways)):
            r = reach[member == m]
            r = r[np.isfinite(r[:, 0])]
            if len(r) < 2 or len(r) < .6*np.count_nonzero(member == m):
                continue
            left, right = np.percentile(r, 35, axis=0)
            here = vertex == m
            model = (self.left[here]+self.right[here]).mean()
            if .75 < (left+right)/model < 1.6 and min(left, right) > .25*(left+right):
                self.left[here], self.right[here] = left, right
                self.fitted[m] = True

    def finish(self):
        slope = 1/20 if self.fast else 1/10
        self.left, self.right = (taper(self.s, v, slope) for v in (self.left, self.right))
        self.n = normals(self.p)

    def at(self, s):
        """Centre, right normal, left and right kerb distances at stations."""
        p = np.column_stack([np.interp(s, self.s, self.p[:, i]) for i in (0, 1)])
        n = np.column_stack([np.interp(s, self.s, self.n[:, i]) for i in (0, 1)])
        n /= np.maximum(np.hypot(*n.T), 1e-9)[:, None]
        return p, n, np.interp(s, self.s, self.left), np.interp(s, self.s, self.right)

    def area(self, a, b):
        """Paved polygon between two stations with rounded ends."""
        s = np.r_[a, self.s[(self.s > a+.05) & (self.s < b-.05)], b]
        p, n, left, right = self.at(s)
        if len(p) < 2 or b-a < .05:
            return sh.Point(p[0]).buffer((left[0]+right[0])/2, quad_segs=3)
        if np.ptp(left) < .02 and np.ptp(right) < .02 and abs(left[0]-right[0]) < .02:
            return sh.LineString(p).simplify(.02).buffer(left[0], quad_segs=4)
        l, r = p-n*left[:, None], p+n*right[:, None]
        steps = sh.convex_hull(sh.multipoints(np.stack((l[:-1], r[:-1], r[1:], l[1:]), axis=1)))
        caps = sh.buffer(sh.points((l+r)/2), (left+right)/2, quad_segs=3)
        turn = np.r_[True, (n[1:-1]*n[:-2]).sum(axis=1) < .97, True]
        return sh.union_all([*steps, *caps[turn]]).simplify(.02)


def members_of(ways, flip):
    return zip(ways, flip)


def width_of(street, lanes):
    return carriageway(street.kind+('_link' if street.link else ''), lanes, street.oneway)


class Roads:
    """Every street of a city, and what the client needs to paint it."""
    def __init__(self, ways, tracks=None, platforms=None, survey=None, extra=None):
        roads = [f for f in ways if road(f)]
        by_id = {f.id: f for f in roads}
        tags, self.walls = extra if extra is not None else details(ways)

        def stiff(points):
            # Rails, platforms and streets share these alignments already.
            q = sh.points(points)
            out = np.zeros(len(points), bool)
            for layer, reach in ((tracks, 7.), (platforms, 9.)):
                if layer is not None and len(layer):
                    out[layer.index.query(q, predicate='dwithin', distance=reach)[0]] = True
            return out
        self.streets = [Street(m, by_id, tags, stiff) for m in chains(roads)]
        for street in self.streets:
            if survey is not None and len(survey):
                street.fit(survey)
        self._join_pairs()
        for street in self.streets:
            street.finish()
        self.of = {w.id: (street, i) for street in self.streets for i, w in enumerate(street.ways)}
        self.tags = tags

    def _join_pairs(self):
        """Keep the outer kerbs straight where a two-way street splits around a median."""
        nodes = defaultdict(list)
        for street in self.streets:
            if not street.ring and street.kind != 'service':
                for first in (True, False):
                    q = street.p[0 if first else -1]
                    nodes[round(q[0]*20), round(q[1]*20)].append((street, first))
        for group in nodes.values():
            for whole, end in group:
                if whole.oneway:
                    continue
                i = 0 if end else -1
                room = whole.left[i]+whole.right[i]
                out = heading(whole.p, end)
                for half, first in group:
                    if not half.oneway or half.kind != whole.kind:
                        continue
                    if float(heading(half.p, first) @ out) > -.8:
                        continue
                    j = 0 if first else -1
                    shift = (room-half.left[j]-half.right[j])/2
                    if shift < .1:
                        continue
                    run = min(max(12, 12*shift), .45*half.length)
                    t = np.clip((half.s if first else half.length-half.s)/run, 0, 1)
                    move = shift*(1-t*t*(3-2*t))
                    half.left, half.right = half.left-move, half.right+move

    def width(self, way):
        """Mean paved width of one way."""
        street, m = self.of[way]
        here = street.member(street.s) == m
        if not here.any():
            here = slice(None)
        return float((street.left[here]+street.right[here]).mean())

    def surfaces(self, obsolete=()):
        for street in self.streets:
            for i, w in enumerate(street.ways):
                if w.id in obsolete or not main_surface(w):
                    continue
                g = street.area(street.cuts[i], street.cuts[i+1])
                if not g.is_empty:
                    yield Feature(w.id, g, dict(material=road_finish(w), priority=8, road=True, path=False, source=w.id))
        yield from self.corners(obsolete)
        yield from self.medians(obsolete)

    def newer(self, registry, obsolete=()):
        """Streets built or moved after the city survey, which still has woods and lawns in their place.

        The survey is painted over the map, so these stretches need to lie above its greenery. They stay below its
        paving, kerbs and paths."""
        kinds = [municipal(f) for f in registry]
        green = sh.STRtree([f.g for f, k in zip(registry, kinds) if k in GREEN])
        paved = sh.STRtree([f.g for f, k in zip(registry, kinds) if k is not None and k not in (*GREEN, CURB, QUAY)])
        for street in self.streets:
            if not len(green.query(street.line, predicate='intersects')):
                continue
            for i, w in enumerate(street.ways):
                a, b = street.cuts[i], street.cuts[i+1]
                if w.id in obsolete or not main_surface(w) or w.get('covered', 'no') != 'no' or b-a < NEW:
                    continue
                s = np.linspace(a, b, max(2, math.ceil(b-a)+1))
                points = sh.points(street.at(s)[0])
                bare, astray = np.zeros(len(s), bool), np.ones(len(s), bool)
                bare[green.query(points, predicate='intersects')[0]] = True
                bare[paved.query(points, predicate='intersects')[0]] = False
                astray[paved.query(points, predicate='dwithin', distance=ASTRAY)[0]] = False
                for m, n in np.flatnonzero(np.diff(np.r_[0, bare, 0])).reshape(-1, 2):
                    ends = np.flatnonzero(np.diff(np.r_[0, astray[m:n], 0])).reshape(-1, 2)
                    if not len(ends) or np.diff(ends, axis=1).max() < NEW:
                        continue
                    # One step more at each end, to reach the paving there.
                    g = street.area(s[max(m-1, 0)], s[min(n, len(s)-1)])
                    yield Feature(f'newer:{w.id}:{m}', g, dict(material=road_finish(w), priority=12.5, road=True,
                                                               path=False, source=w.id))

    def corners(self, obsolete=()):
        """Round the kerbs where two streets meet."""
        nodes = defaultdict(list)
        for street in self.streets:
            if street.rank < RANK['residential'] or street.rank >= RANK['trunk']:
                continue
            for i, w in enumerate(street.ways):
                if w.id in obsolete or not main_surface(w):
                    continue
                for q in sh.get_coordinates(w.g):
                    nodes[round(q[0]*100), round(q[1]*100)].append((street, w))
        for (x, z), group in nodes.items():
            if len({s.id for s, _ in group}) < 2:
                continue
            p = np.array([x/100, z/100])
            arms = []
            for street in {s.id: s for s, _ in group}.values():
                s = street.line.project(sh.Point(p))
                for sign in (-1, 1):
                    end = s+sign*18
                    if 0 <= s+sign*6 <= street.length:
                        a, b = sorted((s, float(np.clip(end, 0, street.length))))
                        far = street.at(np.array([a if sign < 0 else b]))[0][0]
                        arms.append((math.atan2(*(far-p)[::-1]), street, a, b))
            arms.sort(key=lambda t: t[0])
            fills = []
            for k, (angle, one, a, b) in enumerate(arms):
                turn, two, c, d = arms[(k+1) % len(arms)]
                gap = (turn-angle) % (2*math.pi)
                if one is two or not .7 < gap < 2.5:
                    continue
                radius = 7. if min(one.rank, two.rank) >= RANK['tertiary'] else 4.5
                pair = sh.union_all([one.area(a, b), two.area(c, d)])
                closed = pair.buffer(radius, quad_segs=6).buffer(-radius, quad_segs=6)
                fills.extend(g for g in parts(area_only(closed.difference(pair.buffer(.01)))) if g.area > .3)
            if fills:
                finish = road_finish(max(group, key=lambda t: t[0].rank)[1])
                yield Feature(f'corner:{x}:{z}', area_only(sh.union_all(fills).buffer(.02)),
                              dict(material=finish, priority=8, road=True, path=False))

    def medians(self, obsolete=()):
        """Pave the narrow island between the two halves of an urban street."""
        halves = [s for s in self.streets if s.oneway and not s.link and not s.fast and not s.ring
                  and RANK['tertiary'] <= s.rank <= RANK['primary'] and s.length > 30]
        if not halves:
            return
        areas = []
        for s in halves:
            ground = [(s.cuts[i], s.cuts[i+1]) for i, w in enumerate(s.ways)
                      if main_surface(w) and w.id not in obsolete]
            areas.append(sh.union_all([s.area(a, b) for a, b in ground]) if ground else sh.Polygon())
        tree = sh.STRtree(areas)
        for i, s in enumerate(halves):
            for j in tree.query(areas[i], predicate='dwithin', distance=4.):
                other = halves[j]
                if j <= i or other.kind != s.kind or other.ways[0].get('name') != s.ways[0].get('name'):
                    continue
                near = areas[i].buffer(4.).intersection(areas[j].buffer(4.))
                pair = sh.union_all([areas[i], areas[j]])
                gap = pair.intersection(near.buffer(6)).buffer(2.1, quad_segs=2).buffer(-2.1, quad_segs=2)
                islands = [g for g in parts(area_only(gap.difference(pair).buffer(-.25, quad_segs=1)))
                           if g.area > 5]
                if islands:
                    yield Feature(f'median:{s.id}:{other.id}', sh.union_all(islands).buffer(.25, quad_segs=2),
                                  dict(material=STONE, priority=7.5, road=False, path=False))

    def tiles(self, city, props, workers=1):
        """Optional tile fields: lane data, guard rails and noise walls."""
        out = defaultdict(dict)
        painter = Painter(self, city, workers)
        lined = [street for street in self.streets if street.rank >= RANK['residential'] and street.kind != 'busway']
        fast = [street.line for street in lined if street.rank >= RANK['trunk']]
        for records in spread(lambda street: list(painter.records(street)), lined, workers, chunk=32):
            for key, record in records:
                out[key].setdefault('streets', []).append(record)
        for key, row in barrier_rows(city, self.walls):
            out[key].setdefault('barriers', []).append(row)
        # Tall columns light the fast roads.
        fast = sh.STRtree(fast)
        for rows in props.values():
            lamps = [p for p in rows if p[0] == 'light']
            if lamps and len(fast):
                tall = fast.query(sh.points([(p[1], p[3]) for p in lamps]), predicate='dwithin', distance=16)[0]
                for i in set(tall.tolist()):
                    lamps[i][5] = 1.5
        return out


# --- Packing -----------------------------------------------------------------

def carriageways(streets):
    """Surveyed road areas, without parking bays, islands or cycle lanes."""
    return Layer(f for f in streets if f.get('alatyyppi') == 'Ajorata' and
                 f.get('material') in (ROAD, ROADSETTS, CAST_ROAD))


def intervals(mask):
    edge = np.diff(np.r_[0, mask.astype(int), 0])
    return zip(np.flatnonzero(edge == 1), np.flatnonzero(edge == -1))


def on_top(decks, p):
    """Height of the surface of some slabs at points on them, or at the nearest corner beside them."""
    mesh = np.concatenate([np.reshape(f[2], (-1, 3, 3)) for d in decks for f in d.get('faces')])
    a, b, c = mesh[:, 0], mesh[:, 1], mesh[:, 2]
    size = (b[:, 0]-a[:, 0])*(c[:, 2]-a[:, 2])-(b[:, 2]-a[:, 2])*(c[:, 0]-a[:, 0])
    mesh, a, b, c, size = (v[np.abs(size) > 1e-6] for v in (mesh, a, b, c, size))
    out = []
    for x, z in p:
        v = ((x-a[:, 0])*(c[:, 2]-a[:, 2])-(z-a[:, 2])*(c[:, 0]-a[:, 0]))/size
        w = ((b[:, 0]-a[:, 0])*(z-a[:, 2])-(b[:, 2]-a[:, 2])*(x-a[:, 0]))/size
        inside = np.minimum(np.minimum(v, w), 1-v-w)
        n = int(inside.argmax())
        corners = mesh.reshape(-1, 3)
        out.append(a[n, 1]+v[n]*(b[n, 1]-a[n, 1])+w[n]*(c[n, 1]-a[n, 1]) if inside[n] > -1e-3 else
                   corners[np.hypot(corners[:, 0]-x, corners[:, 2]-z).argmin(), 1])
    return np.array(out)


class Painter:
    """Where each street's lines stop, start and turn, split into tiles."""
    PITCH = 1.5

    def __init__(self, roads, city, workers=1):
        self.roads, self.city = roads, city
        self.open_ways = getattr(city, 'open_ways', ())
        self.owners = [(street, i) for street in roads.streets for i, w in enumerate(street.ways)
                       if self.level(w) >= 0 and w.id not in city.land.obsolete]
        self.tree = sh.STRtree(list(spread(lambda owner: owner[0].area(*owner[0].cuts[owner[1]:owner[1]+2]),
                                           self.owners, workers, chunk=256)))
        self.crossings = Layer(n for n in city.nodes if n.get('highway') == 'crossing')
        self.signs = Layer(n for n in city.nodes if n.get('highway') in ('traffic_signals', 'stop', 'give_way'))

    def level(self, way):
        """A tunnel that lies open from end to end is a street on the ground. See `tunnel_mouths`."""
        return 0 if way.id in self.open_ways else level(way)

    def overlaps(self, street):
        """Bits at each station where another street takes over the pavement."""
        n = max(2, math.ceil(street.length/self.PITCH)+1)
        s = np.linspace(0, street.length, n)
        p, normal, left, right = street.at(s)
        out = np.zeros(n, 'u1')
        member = street.member(s)
        heads = np.gradient(p, axis=0)
        heads /= np.maximum(np.hypot(*heads.T), 1e-9)[:, None]
        reach = 7. if street.rank >= RANK['tertiary'] else 4.5
        for bit, points in ((CUT_LEFT, p-normal*(left-.1)[:, None]), (CUT_RIGHT, p+normal*(right-.1)[:, None]),
                            (CUT_LANES, p)):
            at, hit = self.tree.query(sh.points(points), predicate='intersects')
            for j in np.unique(hit):
                other, i = self.owners[j]
                if other is street:
                    continue
                rows = at[hit == j]
                rows = rows[[self.level(street.ways[m]) == self.level(other.ways[i]) for m in member[rows]]]
                if not len(rows):
                    continue
                q = p[rows[len(rows)//2]]
                k = int(np.clip(np.searchsorted(other.s, other.line.project(sh.Point(q))), 1, len(other.p)-1))
                d = other.p[k]-other.p[k-1]
                along = abs(float(d @ heads[rows[len(rows)//2]]))/max(1e-9, np.hypot(*d))
                if bit != CUT_LANES:
                    grow = 0 if along > .8 or other.kind == 'service' else round(reach/self.PITCH)
                    out[max(0, rows[0]-grow):rows[-1]+1+grow] |= bit
                elif along > .8:
                    # A slip lane or a split half yields to the street it joins.
                    if (street.link, -street.rank, street.id) > (other.link, -other.rank, other.id):
                        out[rows] |= bit
                elif other.kind != 'service' and (other.rank >= RANK['tertiary'] or other.rank >= street.rank):
                    out[rows] |= bit
        rails = self.city.tracks
        if len(rails):
            out[rails.index.query(sh.points(p), predicate='dwithin', distance=1.3)[0]] |= CUT_LANES
        return s, out

    def nodes(self, street, s, bits):
        """Break lines at zebra crossings, then place stop and give-way lines."""
        from .suojatie import veto
        zebras = []
        for n in self.crossings.near(street.line, .7):
            if veto(n):
                continue
            t = street.line.project(n.g)
            if min(t, street.length-t) > .5:
                zebras.append(t)
                bits[abs(s-t) < 2.4] |= CUT_LEFT | CUT_RIGHT | CUT_LANES
        marks = []
        for n in self.signs.near(street.line, .7):
            t = street.line.project(n.g)
            if min(t, street.length-t) < .5:
                continue
            m = int(street.member(t))
            way = street.ways[m]
            direction = n.get('direction')
            if street.oneway:
                sign = 1
            elif direction in ('forward', 'backward'):
                sign = 1 if (direction == 'forward') != street.flip[m] else -1
            else:
                continue
            if not any(np.hypot(*(q-(n.g.x, n.g.y))) < .02 for q in sh.get_coordinates(way.g)):
                continue
            for z in zebras:
                if abs(z-t) < 5:
                    t = z
                    t -= sign*3.4
                    break
            if 2 < t < street.length-2:
                kind = {'traffic_signals': SIGNAL, 'stop': STOP, 'give_way': GIVE_WAY}[n.get('highway')]
                marks.append((t, kind, sign))
        return sorted(marks)

    def deck(self, way, p):
        """Bridge deck heights in metres N2000, or None where the deck has its own shape."""
        near = [d for d in self.city.crossings.near(way.g) if way.id in (d.get('members') or ()) and
                d.get('source') == 'road']
        if near:
            from .road_decks import run
            return run(near, p)
        for d in self.city.crossings.near(way.g):
            if way.id not in (d.get('members') or ()) or not d.get('axis') or d.get('meshLevels'):
                continue
            from .crossings import grade
            return grade(d.get('axis'), p)
        return None

    def carried(self, street, i):
        """A mapped way at ground level, split where a slab carries it: from, to and the slabs or None.

        `underpasses` and `tunnel_mouths` lay slabs that the map does not have, and the ground below them is dug away."""
        w, a, b = street.ways[i], *street.cuts[i:i+2]
        slabs = [d for d in self.city.crossings.near(w.g)
                 if any(str(m).split('-over-')[0] == w.id for m in d.get('members') or ())]
        if not slabs or b-a < 1:
            return [(a, b, None)]
        s = np.linspace(a, b, max(2, math.ceil((b-a)/.5)+1))
        on = sh.dwithin(sh.union_all([d.g for d in slabs]), sh.points(street.at(s)[0]), .05)
        # Nothing shorter than a metre gets lines of its own, so a slab that only touches the street does not cut them.
        least = math.ceil(1/(s[1]-s[0]))
        for beside in (False, True):
            for u, v in list(intervals(on == beside)):
                if v-u <= least:
                    on[u:v] = not beside
        edge = [0, *(np.flatnonzero(np.diff(on))+1), len(s)-1]
        return [(s[u], s[v], slabs if on[u] else None) for u, v in zip(edge, edge[1:]) if v > u]

    def records(self, street):
        """One (tile, record) per run of constant lanes inside one tile."""
        s, bits = self.overlaps(street)
        marks = self.nodes(street, s, bits)
        runs = []
        for i, w in enumerate(street.ways):
            up = self.level(w)
            if up < 0 or w.id in self.city.land.obsolete or w.get('covered') == 'yes':
                continue
            speed = int(metres(w.get('maxspeed'), 0))
            flags = (LINK*street.link | ONEWAY*street.oneway | FAST*(speed >= 70) | LIT*(w.get('lit') == 'yes') |
                     UNMARKED*street.unmarked[i] | DECK*(up > 0))
            row = (flags, int(street.lanes[i]), int(street.forward[i]), speed)
            for a, b, slabs in [(*street.cuts[i:i+2], None)] if up > 0 else self.carried(street, i):
                deck = w if up > 0 else slabs
                if runs and runs[-1][0] == row and not deck and not runs[-1][3] and abs(runs[-1][2]-a) < .01:
                    runs[-1][2] = b
                else:
                    runs.append([row, a, b, deck])
        turns = [(street.cuts[i+1], street.cuts[i+1]-street.cuts[i], t) for i, t in enumerate(street.turns) if any(t)]
        for row, a, b, deck in runs:
            if b-a < 1:
                continue
            at = corners = self.corners(street, a, b)
            # A straight street can rise over several slabs. Keep the profile
            # within half a centimetre before rounding heights to centimetres.
            if deck is not None:
                at = np.r_[np.concatenate([np.linspace(u, v, math.ceil((v-u)/.5), endpoint=False)
                                           for u, v in zip(at, at[1:])]), b]
            p, _, left, right = street.at(at)
            y = None
            if isinstance(deck, list):
                y = on_top(deck, p)
                row = (row[0] | DECK, *row[1:])
            elif deck is not None:
                y = self.deck(deck, p)
                if y is None:
                    # A raised layer without a bridge is drawn on the ground.
                    if deck.get('bridge', 'no') != 'no':
                        continue
                    row = (row[0] & ~DECK, *row[1:])
            if deck is not None:
                keep = corners
                if y is not None:
                    profile = sh.LineString(np.column_stack((at, y))).simplify(.005)
                    keep = np.union1d(keep, sh.get_coordinates(profile)[:, 0])
                take = np.searchsorted(at, keep)
                at, p, left, right = at[take], p[take], left[take], right[take]
                if y is not None:
                    y = y[take]
            cell = np.floor((p[:-1]+p[1:])/2/T).astype(int)
            first = 0
            for j in range(1, len(cell)+1):
                if j < len(cell) and (cell[j] == cell[first]).all():
                    continue
                part = slice(first, j+1)
                key = tuple(int(v) for v in cell[first])
                rows = np.column_stack((p[part]-np.array(key)*T, left[part], right[part]))
                rows = np.rint(rows*100).astype(int)
                rows[1:] -= rows[:-1].copy()
                lo, hi = at[first], at[j]
                yield key, self.record(street, row, lo, hi, rows, s, bits, marks, turns,
                                       None if y is None else np.rint(y[part]*100).astype(int).tolist())
                first = j

    @staticmethod
    def corners(street, a, b):
        """Stations that keep the centre line and both kerbs within 5 cm, and all tile borders."""
        at = np.r_[a, street.s[(street.s > a+.05) & (street.s < b-.05)], b]
        p, _, left, right = street.at(at)
        keep = {0, len(at)-1}
        for line in (p, np.column_stack((at, left)), np.column_stack((at, right))):
            rest = sh.get_coordinates(sh.LineString(line).simplify(.05))
            tree = {tuple(v): i for i, v in enumerate(map(tuple, line))}
            keep |= {tree[tuple(v)] for v in rest}
        at = at[sorted(keep)]
        p = street.at(at)[0]
        extra = []
        for axis in (0, 1):
            u, v = p[:-1, axis], p[1:, axis]
            for i in np.flatnonzero(np.floor(u/T) != np.floor(v/T)):
                lo, hi = sorted((u[i], v[i]))
                for k in range(math.floor(lo/T)+1, math.floor(hi/T)+1):
                    extra.append(at[i]+(at[i+1]-at[i])*(k*T-u[i])/(v[i]-u[i]))
        return np.unique(np.r_[at, extra])

    def record(self, street, row, lo, hi, rows, s, bits, marks, turns, y):
        flags, lanes, forward, speed = row

        def dm(v):
            return int(round((min(max(v, lo), hi)-lo)*10))
        cuts = []
        inside = (s >= lo-self.PITCH) & (s <= hi+self.PITCH)
        for bit in (CUT_LEFT, CUT_RIGHT, CUT_LANES):
            for a, b in intervals((bits & bit > 0) & inside):
                u, v = dm(s[a]-.75), dm(s[b-1]+.75)
                if v > u:
                    cuts.append((u, v, bit))
        merged = {}
        for u, v, bit in cuts:
            merged[u, v] = merged.get((u, v), 0) | bit
        out = [CLASSES.index(street.kind), flags, lanes, forward, speed, int(round(lo*10)), rows.ravel().tolist(),
               [n for (u, v), bit in sorted(merged.items()) for n in (u, v, bit)],
               [n for t, kind, sign in marks if lo <= t < hi for n in (kind, dm(t), sign)],
               [[int(round((end-lo)*10)), int(round(length*10)), *t] for end, length, t in turns
                if lo < end and end-min(length, 60) < hi],
               y or []]
        while not out[-1]:
            out.pop()
        return out


def lane_guards(city):
    """Protect the open side of a bank carrying parallel lanes of one street."""
    for way in city.ways:
        name = way.get('name')
        if not name or way.get('oneway') != 'yes' or not road(way) or level(way) or way.g.length < 6:
            continue
        half = width(way, way.get('highway'))/2
        if half < 2.2:
            continue
        near = [f for f in city.ways.near(way.g, half+5) if f.id != way.id]
        lanes = [f.g for f in near if f.get('name') == name and f.get('oneway') == 'yes' and road(f) and not level(f)]
        if not lanes:
            continue
        p = sh.get_coordinates(sh.segmentize(way.g, 1))
        middle = city.land.height(p)
        for side in (-1, 1):
            out = normals(p)*side
            # Keep the posts on the high side of the last metre of sloping ground.
            edge = p+out*(half-.75)
            drop = middle-city.land.height(p+out*(half+1.5))
            on = (drop > 1.2) & (np.abs(middle-city.land.height(edge)) < .35)
            if not on.any():
                continue
            on &= sh.dwithin(sh.points(p-out*4), sh.MultiLineString(lanes), 1.2)
            points = sh.points(edge)
            for f in near:
                if main_surface(f) and (f.get('barrier') or f.get('highway') or f.get('railway')):
                    reach = max(2, width(f, f.get('highway'))/2+.5) if road(f) else 2
                    on &= ~sh.dwithin(points, f.g, reach)
            for layer in (city.tracks, city.crossings):
                on[layer.index.query(points, predicate='dwithin', distance=2)[0]] = False
            for a, b in np.flatnonzero(np.diff(np.r_[False, on, False])).reshape(-1, 2):
                if b-a > 1 and (line := sh.LineString(edge[a:b])).length >= 5:
                    yield Feature(way.id, line, {'barrier': 'guard_rail'})


def barrier_rows(city, walls):
    """Mapped guard rails and noise walls as packed polylines on the ground.

    scripts/bridge_rails.py gives the rails of bridges to their decks."""
    for f in [*(w for w in city.ways if w.get('barrier') == 'guard_rail'), *walls, *lane_guards(city)]:
        kind = 1 if f.get('wall') == 'noise_barrier' else 0
        if level(f) < 0 or f.g.length < 2:
            continue
        height = metres(f.get('height'), 3. if kind else .75)
        line = sh.segmentize(f.g.simplify(.08), 24)
        for i, k in {(math.floor(x/T), math.floor(z/T)) for x, z in sh.get_coordinates(sh.segmentize(line, 8))}:
            cell = sh.box(i*T, k*T, i*T+T, k*T+T)
            for g in parts(line.intersection(cell)):
                if g.geom_type != 'LineString' or g.length < .5:
                    continue
                p = sh.get_coordinates(g)
                q = np.rint((p-(i*T, k*T))*100).astype(int)
                q[1:] -= q[:-1].copy()
                yield (i, k), [kind, round(height*100), q.ravel().tolist()]
