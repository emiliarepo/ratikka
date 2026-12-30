"""Decks for mapped bridges over dry ground: interchanges, cuttings and paths.

The ground model shows the floor of the gap. Deck heights come from the banks:
each bridge way ends on a surveyed street or on another bridge, and the levels
between run straight, weighted by length. Ways that share a mapped outline or
touch side by side share one slab.
"""
from collections import Counter, defaultdict
import json
from pathlib import Path

import mapbox_earcut as earcut
import numpy as np
from scipy.ndimage import binary_dilation, distance_transform_edt, label, uniform_filter
import shapely as sh

from . import bridge_scan, bridge_stairs, crossings
from .crossings import OWNED, entrances, grade, lanes, roadclass, traversable, walkway_width
from .geo import BOUND, Feature, Layer, area_only, parts
from .graded_streets import shave
from .layout import PAVE, ROAD, main_surface
from .street_slabs import SOURCE as SLAB
from .terrain import smooth

DECKS = json.loads(Path(__file__).with_name('overrides').joinpath('drawn_decks.json').read_bytes())
DRAWN, LEFT_OUT = frozenset(DECKS['ways']), frozenset(DECKS['left_out'])
SURVEYED = {way: end['height'] for way, end in DECKS['last_node'].items()}
ROADS = ('motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'unclassified', 'residential', 'living_street',
         'service', 'busway')
PATHS = ('footway', 'cycleway', 'path', 'pedestrian', 'track', 'bridleway')
CREST = 24.  # Slab length where a bridge rises to clear what is below
PIERS = 34.
BEND = np.radians(11)
STEEP = {True: .12, False: .17}  # Beyond this for streets and paths, a bank was read wrongly
JOIN = .8  # Overlap with the bank
SEAT = .03  # Ground below the slab at a bank
# A survey that shows a deck instead of the ground stands this close below its top, or higher. Some bridges get
# a better height than that survey, so a second look goes deeper.
CROWN = 1.2, 3.5
VERGE = 5.  # What such a survey shows beside the slab
TRAIN = 5.6  # Room over a track, wire included
RAMP = 2.5  # A survey can miss an approach on stilts or between walls, at most this high
CLIMB = .08
TRAM_CLEAR = 4.6  # Under a deck a tram and its wire need this much
STOREY = 1.5  # Paths further apart in height than this at one end of a bridge are on two levels
ASTEP = .5  # Lanes on one slab differ less than this in height
FLIGHT = 2.5  # Slabs closer in height than this are one level
DOOR = 40.  # This close to a station door a level path can be part of the station
GAP = 2.  # A path there is a bridge when the ground falls this far below it
SQUARE = 4.  # A way that crosses a slab is on a square when the ground is level this far to both sides
SLIT = 2.  # Metres. A narrower hole in a slab is a gap between two mapped shapes
SCRAP = 6.  # Square metres of a slab that are only a corner
COVERED = .2  # A slab over a path tunnel stays out where another cover holds this much of its street


LEFT = []
RAMPS = []


def drawn(city):
    """Street bridges the client draws from their own rows. They are no crossing records."""
    for name in ('pasila_outline', 'junatie_outline'):
        outline = getattr(city, name, None)
        if outline is not None:
            yield Feature(name, outline, {})


def missing(city):
    """Decks for every bridge that no other module built."""
    from .corridor import entrances as stations
    taken = Layer([*city.crossings, *(b for b in city.bridges if b.id not in city.crossings.by_id), *drawn(city)])
    return build(getattr(city, 'bridge_ways', city.ways), city.streets, city.land, taken, list(stations().values()), buildings=city.buildings)


def prepare(city):
    RAMPS.clear()
    decks = missing(city)
    for ramp in RAMPS:
        climb(city.land, *ramp)
    for deck in decks:
        settle(city.land, deck, ways=city.ways)
    empty(city.land, decks)
    city.crossings = Layer([*city.crossings, *decks])
    city.shore.runs.update(by_way(decks))
    city.counts['road_decks'] = len(decks)
    city.counts['road_decks_left_out'] = len(LEFT)


def is_road(f):
    return (f.get('highway') or '').removesuffix('_link') in ROADS


def gap(land, line):
    """Whether the ground falls away below a straight run between the ends of a way."""
    s = np.linspace(0, 1, max(3, int(line.length/2)))
    h = land.height(sh.get_coordinates(sh.line_interpolate_point(line, s, normalized=True)))
    return bool((h[0]+(h[-1]-h[0])*s-h).max() > GAP)


def street_bridges(ways):
    """The mapped outlines of bridges that carry a street."""
    out = []
    for o in ways:
        if o.get('man_made') == 'bridge' and o.g.is_ring:
            shape = area_only(sh.Polygon(o.g)).buffer(1)
            if any(is_road(w) and wanted(w) and carried(w, [shape]) for w in ways.near(shape)):
                out.append(shape)
    return out


def carried(f, outlines):
    """Whether a mapped bridge carries a way."""
    return any(f.g.intersection(shape).length > .6*f.g.length for shape in outlines)


def on_station(ways, f):
    """Whether a path leads into a station: to its stairs, or to a way indoors."""
    return any(w.get('highway') in ('steps', 'corridor', 'elevator') or w.get('covered') not in (None, 'no') or
               w.get('indoor') not in (None, 'no') for p in (f.g.coords[0], f.g.coords[-1]) for w in ways.near(sh.Point(p), .02) if w.id != f.id)


def shown(land, f, stops):
    """Whether the survey shows the path itself all along, and no gap below it."""
    s = np.arange(0, f.g.length+.01, 1.)
    deep = np.interp(s, *zip(*stops))-land.height(sh.get_coordinates(sh.line_interpolate_point(f.g, s)))
    return deep.max() < GAP and (deep > 1).mean() < .1


def wanted(f, land=None):
    """A public street or path on a bridge. Indoor links and authored bridges keep their own models."""
    return (traversable(f) and (is_road(f) or f.get('highway') in PATHS) and f.id not in DRAWN and
            f.get('indoor') in (None, 'no') and
            f.get('tunnel') in (None, 'no') and
            not f.g.is_ring and f.g.length > 3 and BOUND.contains(f.g) and
            (f.get('covered') in (None, 'no') or
             land is not None and f.get('covered') == 'yes' and f.get('highway') == 'cycleway' and
             f.get('access') not in ('private', 'no') and level(f) > 0 and gap(land, f.g)))


def level(f):
    value = f.get('layer', '1' if traversable(f) else '0')
    return int(value) if value.lstrip('-').isdecimal() else 1


def key(p):
    return round(p[0], 2), round(p[1], 2)


def bank(land, line, node):
    """Level of a street as it leaves a bridge, past the abutment."""
    if key(line.coords[0]) != node:
        line = sh.reverse(line)
    s = np.linspace(min(2., line.length/2), min(9., line.length), 6)
    p = sh.get_coordinates(sh.line_interpolate_point(line, s))
    return float(np.median(land.height(p)))


def door_level(ways, bridge, door, land, bank_height, previous):
    """Keep the other walks through a courtyard open, including stairs to the bridge."""
    rise = 0.
    for way in ways.near(bridge.g, .02):
        if way.id == bridge.id or not way.get('highway'):
            continue
        if way.g.dwithin(sh.Point(door), .02) or way.get('highway') == 'steps':
            return previous
        if not way.g.crosses(bridge.g):
            continue
        if way.get('highway') not in PATHS or level(way) >= level(bridge):
            return previous
        for p in sh.get_parts(way.g.intersection(bridge.g)):
            # A footway needs 2.10 m under the slab. Allow two centimetres
            # for rounding the axis and ground samples in the packed city.
            if p.geom_type != 'Point':
                return previous
            distance = abs(bridge.g.project(p)-bridge.g.project(sh.Point(door)))
            run = bridge.g.length-distance
            if run < .5:
                return previous
            rise = max(rise, (land.at(p.x, p.y)+2.12+slab_depth(bridge.g.length)-bank_height)*bridge.g.length/run)
    return bank_height+rise if rise <= STEEP[False]*bridge.g.length else previous


def levels(ways, chosen, taken, land, *, buildings=None, openings=None):
    """Height of every bridge end and junction. Returns {node: metres}."""
    # Links often join a bridge at one of its middle vertices.
    seen = defaultdict(set)
    for f in chosen:
        for p in f.g.coords:
            seen[key(p)].add(f.id)
    fixed, choice, lengths, edges, stops = {}, {}, defaultdict(list), defaultdict(list), {}
    for f in chosen:
        pts = np.asarray(f.g.coords)
        s = np.r_[0, np.cumsum(np.hypot(*np.diff(pts, axis=0).T))]
        at = [i for i, p in enumerate(pts) if i in (0, len(pts)-1) or len(seen[key(p)]) > 1]
        stops[f.id] = [(float(s[i]), key(pts[i])) for i in at]
        # A link follows the street it leaves, so the street hardly feels it.
        rank = 1 if not is_road(f) or f.get('highway').endswith('_link') else 10
        for i, j in zip(at, at[1:]):
            for a, b in ((i, j), (j, i)):
                through = 10 if a not in (0, len(pts)-1) else 1
                edges[key(pts[a])].append((key(pts[b]), (s[j]-s[i])/rank/through))
                lengths[key(pts[a])].append((key(pts[b]), s[j]-s[i]))
    picked, weak = {f.id for f in chosen}, set()
    # Streets can part over a trench that `underpasses` found. The ground at the fork is the floor of the trench.
    sunk = {key(p) for f in chosen if f.get('over') for p in f.g.coords[1:-1]}
    for node in edges:
        if node in sunk:
            continue
        spot = sh.Point(node)
        deck = next((d for d in taken.near(spot, .5) if d.get('axis') and (not d.get('meshLevels') or d.get('source') == SLAB)), None)
        if deck is not None:
            fixed[node] = float(grade(deck.get('axis'), np.array([node]))[0])
            continue
        joined = [w for w in ways.near(spot, .02)
                  if w.id not in picked and w.get('highway') and not traversable(w) and
                  w.get('tunnel') in (None, 'no') and node in (key(w.g.coords[0]), key(w.g.coords[-1]))]
        # Stairs lead away from a bridge to another level, so they say little about its own. The ground below a bridge
        # that the client draws says nothing.
        if any(w.id in DRAWN or w.id in OWNED for w in ways.near(spot, .3)) or all(w.get('highway') == 'steps' for w in joined):
            weak.add(node)
            if len(edges[node]) > 1:
                continue
        found = [bank(land, w.g, node) for w in joined]
        if found:
            fixed[node] = float(np.median(found))
            if np.ptp(found) > STOREY:
                choice[node] = found
    for f in chosen:
        for s, node in (stops[f.id][0], stops[f.id][-1]):
            if node in fixed or len(edges[node]) > 1:
                continue
            if beside := passing(ways, node):
                fixed[node] = float(np.median([alongside(land, w.g, node) for w in beside]))
                continue
            # A mapper stopped here. Read the ground straight ahead.
            other = f.g.interpolate(min(5, f.g.length) if s == 0 else max(0, f.g.length-5))
            u = np.array(node)-(other.x, other.y)
            fixed[node] = float(np.median(land.height(np.array(node)+u/np.linalg.norm(u)*np.arange(2, 9)[:, None])))
    # Where an upper and a lower path meet the end of a bridge, the bridge is level with one of them, not halfway.
    for node, found in choice.items():
        pairs = [(a, abs(a-b) < .3+CLIMB*d) for m, d in lengths[node] if m in fixed for b in choice.get(m, [fixed[m]])
                 for a in found if abs(a-b) < STOREY]
        if pairs:
            fixed[node] = max(pairs, key=lambda q: (q[1], q[0]))[0]
    fixed.update({stops[f.id][-1][1]: SURVEYED[f.id] for f in chosen if f.id in SURVEYED})
    # A street can continue past a door bridge without ending at the junction.
    # In that case both ends look weak, but the pavement is a measured bank.
    if buildings is not None:
        for f in chosen:
            if f.id in SURVEYED or f.get('highway') != 'footway' or f.get('bridge') != 'yes' or len(stops[f.id]) != 2:
                continue
            ends = stops[f.id][0][1], stops[f.id][-1][1]
            if not all(n in weak and n in fixed and len(edges[n]) == 1 for n in ends):
                continue
            for door, bank_end in (ends, ends[::-1]):
                if fixed[bank_end]-fixed[door] <= STEEP[False]*f.g.length or not buildings.touches(sh.Point(door), .3):
                    continue
                walks = [w for w in passing(ways, bank_end) if w.get('footway') == 'sidewalk']
                if not walks:
                    continue
                height = door_level(ways, f, door, land, fixed[bank_end], fixed[door])
                if openings is not None and height != fixed[door]:
                    openings[f.id] = sh.union_all([w.g.buffer(walkway_width(w)/2+.18) for w in walks])
                fixed[door] = height
    # A bridge to a door or to the top of a stair is level when the ground there is too far below or above.
    for f in chosen:
        ends = stops[f.id][0][1], stops[f.id][-1][1]
        for node, other in (ends, ends[::-1]):
            if node in weak and len(edges[node]) == 1 and other in fixed and other not in weak and \
                    abs(fixed[node]-fixed[other]) > STEEP[is_road(f)]*max(f.g.length, 4):
                fixed[node] = fixed[other]
    fixed.update(floating(ways, chosen, stops, fixed, land))
    out = relax(land, edges, fixed)
    # The same for a short bridge that leaves the middle of another one for a stair.
    loose = [n for f in chosen for n, m in ((stops[f.id][0][1], stops[f.id][-1][1]), (stops[f.id][-1][1], stops[f.id][0][1]))
             if n in weak and n in fixed and len(edges[n]) == 1 and m not in fixed and
             abs(out[n]-out[m]) > STEEP[is_road(f)]*max(f.g.length, 4)]
    if loose:
        out = relax(land, edges, {n: y for n, y in fixed.items() if n not in loose})
    # A stair landing takes its height from the bridge. Its side junction must not split the
    # continuous footway across the bridge into two independently fitted slabs.
    landings = set()
    for f in chosen:
        if f.get('highway') != 'footway' or len(stops[f.id]) != 2:
            continue
        for (_, end), (_, joint) in (stops[f.id], stops[f.id][::-1]):
            if len(seen[joint]) == 2 and any(bridge_stairs.from_ground(ways, w, end) for w in ways.near(sh.Point(end), .02)):
                landings.add(joint)
    return {f.id: [(s, out[n]) for s, n in rows if n not in landings or s == 0 or s == rows[-1][0]]
            for f in chosen for rows in [stops[f.id]]}


def floating(ways, chosen, stops, fixed, land):
    """Heights for a bridge with no end on the ground: only stairs and upper floors of houses go on from it.

    The ground below its ends is another level. The stairs tell how high it is. A long one can have landings, so the lowest answer counts."""
    out, rest, users = {}, {f.id: f for f in chosen}, defaultdict(set)
    for f in chosen:
        for _, n in stops[f.id]:
            users[n].add(f.id)
    while rest:
        names, todo = set(), [next(iter(rest))]
        while todo:
            if (name := todo.pop()) in names:
                continue
            names.add(name)
            rest.pop(name)
            todo += [m for _, n in stops[name] for m in users[n] if m not in names]
        ends = {n for name in names for _, n in stops[name] if n in fixed}
        met = {n: [w for w in ways.near(sh.Point(n), .02) if w.get('highway') and not traversable(w) and n in map(key, w.g.coords)]
               for n in ends}
        if not ends or any(not on or any(w.get('highway') != 'steps' and not bridge_stairs.upstairs(w) for w in on) for on in met.values()):
            continue
        tops = [y for n in ends if (y := bridge_stairs.stair_top(land, ways, n)) is not None]
        if tops and min(tops)-max(fixed[n] for n in ends) > bridge_stairs.SURE:
            out.update(dict.fromkeys(ends, min(tops)))
    return out


def passing(ways, node):
    """The streets and paths on the ground that a bridge meets at their side."""
    return [w for w in ways.near(sh.Point(node), .02) if w.get('highway') and w.get('highway') != 'steps' and
            not traversable(w) and w.get('tunnel') in (None, 'no') and node in map(key, w.g.coords[1:-1])]


def alongside(land, g, node):
    """The level of a street where a bridge meets its side, past the hole that the survey can show there."""
    at = g.project(sh.Point(node))

    def level(d):
        return float(np.median(land.height(sh.get_coordinates(sh.line_interpolate_point(g, np.clip(at+d, 0, g.length))))))
    near, *sides = level(np.arange(-3, 4)), level(np.linspace(-9, -4, 6)), level(np.linspace(4, 9, 6))
    return near if min(sides)-near < STOREY else float(np.mean(sides))


def hangs(ways, land, members, line, end, y):
    """Whether a slab ends in the air: only stairs, upper floors or other bridges go on from there, and the ground ahead is far below."""
    node = key(line.coords[end])
    # A path beside the street can end a little before or after it.
    tips = [node, *(key(p) for f in members for p in (f.g.coords[0], f.g.coords[-1])
                    if abs(line.project(sh.Point(p))-(line.length if end else 0)) < PIERS/2)]
    for tip in tips:
        for w in ways.near(sh.Point(tip), .02):
            if (w.get('highway') not in (None, 'steps') and not traversable(w) and w.get('tunnel') in (None, 'no') and
                    not bridge_stairs.upstairs(w) and tip in map(key, w.g.coords)):
                return False
    other = line.interpolate(min(5, line.length) if end == 0 else max(0, line.length-5))
    u = np.array(node)-(other.x, other.y)
    ahead = land.height(np.array(node)+u/max(np.linalg.norm(u), .01)*np.arange(2, 9)[:, None])
    return float(np.median(ahead)) < y-RAMP


def relax(land, edges, fixed):
    """Straight grades between banks: each junction is the mean of its neighbours by nearness."""
    out = dict(fixed)
    free = [n for n in edges if n not in fixed]
    for n in free:
        out[n] = float(land.height([n])[0])
    for _ in range(400):
        move = 0.
        for n in free:
            w = [1/max(d, .01) for _, d in edges[n]]
            y = sum(out[m]*k for (m, _), k in zip(edges[n], w))/sum(w)
            move, out[n] = max(move, abs(y-out[n])), y
        if move < .002:
            break
    return out


def groups(ways, chosen, stops):
    """Ways on one slab: inside one mapped outline, or side by side on one layer, and level with each other."""
    index = {f.id: n for n, f in enumerate(chosen)}
    parent = list(range(len(chosen)))

    def root(n):
        while parent[n] != n:
            parent[n] = n = parent[parent[n]]
        return n

    def heading(f):
        d = np.subtract(f.g.coords[-1], f.g.coords[0])
        return d/max(np.linalg.norm(d), .01)

    def beside(a, b):
        return a.get('layer', '1') == b.get('layer', '1') and abs(heading(a)@heading(b)) > .94 and level_with(a, b)

    def level_with(a, b):
        # A slab is level from side to side, so a lower lane on it would end at a step.
        a, b = sorted((a, b), key=lambda f: f.g.length)
        # Over a railway the lanes rise together. Alone the lower one can stay in the way of the trains.
        if any(w.get('railway') in ('rail', 'subway', 'light_rail') and w.get('tunnel') in (None, 'no') and
               (w.g.crosses(a.g) or w.g.crosses(b.g)) for w in ways.near(sh.union(a.g, b.g))):
            return True
        s = np.linspace(0, a.g.length, 9)
        at = sh.line_locate_point(b.g, sh.line_interpolate_point(a.g, s))
        side = (at > 0) & (at < b.g.length)    # Not where one goes on from the other
        rows = [np.interp(q[side], *zip(*stops[f.id])) for q, f in ((s, a), (at, b))]
        return not side.any() or np.abs(rows[0]-rows[1]).max() < ASTEP
    layer, outlines = Layer(chosen), {}
    for o in ways:
        if o.get('man_made') != 'bridge' or not o.g.is_ring:
            continue
        shape = area_only(sh.Polygon(o.g))
        if shape.is_empty:
            continue
        inside = [f for f in layer.near(shape) if o.get('layer', '1') == f.get('layer', '1') and
                  f.g.intersection(shape.buffer(1)).length > .6*f.g.length]
        for f in inside:
            outlines.setdefault(f.id, shape)
            if beside(inside[0], f):
                parent[root(index[f.id])] = root(index[inside[0].id])
    for f in chosen:
        for g in layer.near(f.g, 14):
            reach = (walkway_width(f)+walkway_width(g))/2
            if f.id < g.id and beside(f, g):
                short, long = sorted((f, g), key=lambda w: w.g.length)
                if (sh.distance(short.g.interpolate([.25, .75], normalized=True), long.g) < reach+1).all():
                    parent[root(index[f.id])] = root(index[g.id])
    out = defaultdict(list)
    for n, f in enumerate(chosen):
        out[root(n)].append(f)
    return [(sorted(m, key=lambda f: f.id), {id(outlines[f.id]): outlines[f.id] for f in m if f.id in outlines})
            for m in out.values()]


def hairpin(line):
    """Whether a line turns back on itself at a point. A ramp and a street that part there are no single run."""
    d = np.diff(sh.get_coordinates(line), axis=0)
    d /= np.maximum(np.linalg.norm(d, axis=1), .01)[:, None]
    return bool(((d[:-1]*d[1:]).sum(axis=1) < -.5).any())


def spine(members):
    """The longest run through a group, streets first."""
    if (line := forked(members)) is not None:
        return line
    roads = [f for f in members if is_road(f)] or members
    merged = sh.line_merge(sh.union_all([f.g for f in roads]))
    runs = [g for g in parts(merged) if g.geom_type == 'LineString' and not hairpin(g)] or [f.g for f in roads]
    return max(runs, key=lambda g: g.length)


def profile(line, members, stops):
    """Chainage and height along the spine, from every member's ends and junctions."""
    rows = sorted((line.project(f.g.interpolate(s)), y) for f in members for s, y in stops[f.id])
    # A path of the group can dip to another level beside the street. Only the street tells how high its slab is there.
    street = sorted((line.project(f.g.interpolate(s)), y) for f in members if is_road(f) for s, y in stops[f.id])
    if street:
        rows = [(at, h) for at, h in rows if abs(h-np.interp(at, *zip(*street))) < ASTEP]
    s, y = [], []
    for at, h in rows:
        if s and at-s[-1][0] < 5:
            s[-1].append(at)
            y[-1].append(h)
        else:
            s.append([at])
            y.append([h])
    return np.array([np.mean(v) for v in s]), np.array([np.mean(v) for v in y])


def slope(s, y):
    return np.abs(np.diff(y))/np.maximum(np.diff(s), 4)


def even(s, y, limit):
    """Drop junctions between the two banks that would make the run dip. They read the ground below."""
    while len(s) > 2 and slope(s, y).max() > limit:
        line = np.interp(s[1:-1], np.delete(s, slice(1, -1)), np.delete(y, slice(1, -1)))
        n = 1+int(np.argmax(np.abs(y[1:-1]-line)))
        s, y = np.delete(s, n), np.delete(y, n)
    return s, y


def cuts(line, knots, subdivide):
    """Break a run where it bends, changes grade or climbs over something."""
    p, s = np.asarray(line.coords), 0.
    out, turned, last = [0.], 0., None
    for a, b in zip(p, p[1:]):
        d = b-a
        size = np.hypot(*d)
        angle = np.arctan2(d[1], d[0])
        if last is not None:
            turned += abs((angle-last+np.pi) % (2*np.pi)-np.pi)
        last = angle
        if turned > BEND and s-out[-1] > 4 and line.length-s > 4:
            out.append(s)
            turned = 0.
        s += size
    for k in knots:
        if min(abs(k-v) for v in [*out, line.length]) > 4:
            out.append(float(k))
    out = [*sorted(out), line.length]
    if not subdivide:
        return np.array(out)
    fine = [0.]
    for a, b in zip(out, out[1:]):
        n = max(1, int(np.ceil((b-a)/CREST)))
        fine += list(a+(b-a)*np.arange(1, n+1)/n)
    return np.array(fine)


def slices(line, at, reach):
    """One quadrilateral per chunk. Neighbours share the square cut between them."""
    q = sh.get_coordinates(sh.line_interpolate_point(line, at))
    chord = np.diff(q, axis=0)
    chord /= np.maximum(np.linalg.norm(chord, axis=1), .01)[:, None]
    t = np.vstack((chord[:1], chord[:-1]+chord[1:], chord[-1:]))
    t /= np.linalg.norm(t, axis=1)[:, None]
    n = t[:, ::-1]*(-1, 1)
    for i, u in enumerate(chord):
        a, b = q[i]-(u*reach if i == 0 else 0), q[i+1]+(u*reach if i == len(chord)-1 else 0)
        yield sh.Polygon([a+n[i]*reach, a-n[i]*reach, b-n[i+1]*reach, b+n[i+1]*reach]), q[i], q[i+1], u


def forked(members):
    """The longest street over a trench where two of them part above it. Merged lines would end at the fork."""
    spans = [f.g for f in members if f.get('over') and is_road(f)]
    if any(a.intersection(b).length > 1 for n, a in enumerate(spans) for b in spans[:n]):
        return max(spans, key=lambda g: g.length)


def triangles(shape, axis):
    if axis[7]:
        # A long triangle would cut straight through the measured crest.
        along = (sh.get_coordinates(shape)-axis[:2])@axis[2:4]
        overhang = max(0., -along.min(), along.max()-axis[4])
        return crossings.triangles(shape, axis, overhang=overhang)
    out = []
    for g in parts(shape):
        if g.geom_type != 'Polygon' or g.area < .05:
            continue
        rings = [np.asarray(r.coords)[:-1, :2] for r in (g.exterior, *g.interiors)]
        # A thin lip can fold over at centimetre precision. Choose the
        # diagonals while the polygon still has its original topology.
        xy = np.vstack(rings)
        ix = earcut.triangulate_float64(xy, np.cumsum([len(r) for r in rings], dtype=np.uint32)).reshape(-1, 3)
        xy = xy.round(2)
        if len(ix):
            out.append(np.column_stack((xy[:, 0], grade(axis, xy).round(2), xy[:, 1]))[ix[:, ::-1]])
    return np.concatenate(out).reshape(-1).tolist() if out else []


def beneath(ways, line, shape, layer, land):
    """What passes under a slab: a point on it, its ground height and the room it wants."""
    for w in ways.near(shape):
        train = w.get('railway') in ('rail', 'subway', 'light_rail', 'tram')
        # Track on the ground lies under a bridge whatever its layer tag says.
        if (level(w) >= layer and not (train and not traversable(w))) or w.get('tunnel') not in (None, 'no') or \
                not w.g.crosses(shape):
            continue
        clear = TRAIN if train else 4.6 if is_road(w) else 2.6
        if w.get('highway') or train:
            joints = onto(ways, line, w, layer)
            for g in parts(w.g.intersection(shape)):
                if g.geom_type == 'LineString' and all(g.distance(j) > .5 for j in joints):
                    p = g.interpolate(.5, normalized=True)
                    yield p, track_level(land, g, p) if train else land.at(p.x, p.y), clear


def onto(ways, line, w, layer):
    """Where a street or a track goes on along the bridge itself, or the bridge ends at its side. The slab lies on it there."""
    kind = 'highway' if w.get('highway') else 'railway'

    def along(g):
        d = np.subtract(g.coords[-1], g.coords[0])
        return d/max(np.linalg.norm(d), .01)
    ends = [sh.Point(p) for p in (line.coords[0], line.coords[-1]) if w in passing(ways, key(p))]
    return ends+[p for p in map(sh.Point, w.g.coords) if line.distance(p) < 14 and any(
        r.get(kind) and traversable(r) and level(r) == layer and abs(along(r.g)@along(line)) > .94 and
        key(p.coords[0]) in (key(r.g.coords[0]), key(r.g.coords[-1])) for r in ways.near(p, .02))]


def track_level(land, track, p):
    """Height of a track under a bridge. The survey there often shows the bridge, so look along the open track too."""
    ends = np.array([track.coords[0], track.coords[-1]])[:, :2]
    u = (ends[1]-ends[0])/max(np.linalg.norm(ends[1]-ends[0]), .01)
    away = np.linalg.norm(ends[1]-ends[0])/2+np.array([0, 8, 16, 24, 32, 40])
    away[0] = 0
    return float(land.height((p.x, p.y)+u*np.r_[-away, away][:, None]).min())


def over_trains(line, s, y, tracks, limit):
    """Raise a run whose banks were read too low for the trains below. None if it cannot clear them."""
    def room(s, y):
        return min((np.interp(line.project(p), s, y)-ground for p, ground, _ in tracks), default=np.inf)
    if room(s, y) >= TRAIN-.6:
        return s, y
    up_s, up_y = list(s), list(y)
    for p, ground, _ in sorted(tracks, key=lambda t: -t[1]):
        at, wanted = line.project(p), ground+TRAIN-.6
        if wanted > np.interp(at, up_s, up_y):
            near = [n for n, v in enumerate(up_s) if abs(v-at) < 5]
            if near:
                up_y[near[0]] = wanted
            else:
                n = int(np.searchsorted(up_s, at))
                up_s.insert(n, at)
                up_y.insert(n, wanted)
    up = np.array(up_s), np.array(up_y)
    if len(up[0]) < 2 or slope(*up).max() <= limit:
        return up
    # A train with its raised pantograph is this tall.
    return (s, y) if room(s, y) > 4.4 else None


def lifted(line, s, y, tracks, limit):
    """Raise the ends of a run that cannot climb over the trains in time. None if that takes a tall ramp."""
    need = [(line.project(p), ground+TRAIN-.6) for p, ground, _ in tracks]
    if not need or len(s) < 2:
        return None
    ends = [max(h, max(v-.97*limit*abs(at-e) for at, v in need)) for e, h in ((s[0], y[0]), (s[-1], y[-1]))]
    if max(ends[0]-y[0], ends[1]-y[-1]) > RAMP:
        return None
    return over_trains(line, np.array([s[0], s[-1]]), np.array(ends), tracks, limit)


def scanned_bank(ways, land, line, s, y, tracks, limit):
    """Where the ground survey follows the floor, look for a measured deck on both sides of the joint."""
    if len(s) < 2 or not tracks:
        return None
    scan = bridge_scan.survey()
    ends = y.copy()
    extensions = []
    for end in (0, -1):
        road = approach(ways, line, end)
        if not road:
            continue
        run, street = road
        if not is_road(street):
            continue
        width = walkway_width(street)
        # Require a full scan section on each side, away from adjacent walkways.
        if min(line.length, run.length) < 8:
            continue
        levels = []
        for g in (sh.reverse(line) if end else line, run):
            part = sh.LineString([g.coords[0], g.interpolate(8).coords[0]])
            points = scan.inside(part.buffer(min(3., width/2), cap_style='flat'))
            if len(points) < 4:
                break
            levels.append(np.median(points[:, 2]))
        if len(levels) != 2 or np.ptp(levels) > ASTEP or min(levels) <= y[end]+RAMP:
            continue
        top = min(levels)
        # A long approach can meet the measured deck without lifting the next junction.
        if abs(top-land.at(*run.coords[-1])) > CLIMB*run.length or any(
                (w.get('highway') or w.get('railway')) and w.g.crosses(run) for w in ways.near(run)):
            continue
        ends[end] = top
        extensions.append((end, run, street, land.at(*run.coords[-1])))
    if np.array_equal(ends, y) or slope(s, ends).max() > limit:
        return None
    cleared = over_trains(line, s, ends, tracks, limit)
    if cleared is not None:
        return cleared, extensions


def extend_span(ways, line, cleared, pieces, extensions, members):
    """Continue the slab over a low bank, leaving the ground beneath it open."""
    s, y = cleared
    shape = sh.union_all(pieces)
    members = list(members)
    scan = bridge_scan.survey()
    # Short walks to a stair or a concourse can lie outside the road outline.
    # Only follow them where the laser returns agree with the deck.
    for f in ways.near(shape, 1):
        if not traversable(f) or f.get('highway') not in PATHS or f.g.length > 12 or not shape.intersects(f.g):
            continue
        patch = f.g.buffer(walkway_width(f)/2+.3, cap_style='square')
        points = scan.inside(patch)
        if len(points) < 2 or abs(np.median(points[:, 2])-np.interp(line.project(f.g.centroid), s, y)) > ASTEP:
            continue
        shape = shape.union(patch)
        if f not in members:
            members.append(f)
    for end, run, street, bank in extensions:
        members.append(street)
        width = walkway_width(street)
        # The paths alongside the approach can share the same surveyed span.
        apron = run.buffer(width/2+.3, cap_style='flat')
        for f in ways.near(run, width*2):
            if (f.get('highway') not in PATHS or traversable(f) or f.get('tunnel') not in (None, 'no') or
                    not shape.intersects(f.g) or
                    f.g.hausdorff_distance(run) > width*2):
                continue
            points = scan.inside(driven([f]))
            if len(points) >= 4 and abs(np.median(points[:, 2])-y[end]) < ASTEP:
                apron = apron.union(driven([f])).convex_hull
                members.append(f)
        shape = shape.union(apron)
        if end:
            s, y = np.r_[s, line.length+run.length], np.r_[y, bank]
            line = sh.LineString([*line.coords, *list(run.coords)[1:]])
        else:
            s, y = np.r_[0., s+run.length], np.r_[bank, y]
            line = sh.LineString([*list(run.coords)[:0:-1], *line.coords])
    return line, (s, y), list(parts(area_only(shape))), members


def approach(ways, line, end):
    """The outward line and street that run straight past the end of a bridge."""
    if end:
        line = sh.reverse(line)
    tip, u = np.array(line.coords[0]), np.subtract(line.coords[0], line.coords[1])
    best, found = .7, None
    for f in ways.near(sh.Point(tip), .02):
        if not f.get('highway') or traversable(f) or f.get('tunnel') not in (None, 'no') or f.g.is_ring:
            continue
        for g in (f.g, sh.reverse(f.g)):
            v = np.subtract(g.coords[1], g.coords[0])
            turn = float(u@v)/max(np.linalg.norm(u)*np.linalg.norm(v), 1e-6)
            if np.hypot(*np.subtract(g.coords[0], tip)) < .02 and turn > best:
                best, found = turn, (g, f)
    return found


def climb(land, line, width, top):
    """Raise the ground below an approach to a ramp."""
    x0, z0, x1, z1 = line.bounds
    rows, cols = land.h.shape
    xx, zz = np.meshgrid(np.arange(max(int(x0-width), land.x0), min(int(x1+width)+2, land.x0+cols)),
                         np.arange(max(int(z0-width), land.z0), min(int(z1+width)+2, land.z0+rows)))
    p = sh.points(xx.ravel(), zz.ravel())
    on = sh.distance(line, p) < width/2+.6
    k, i = zz.ravel()[on]-land.z0, xx.ravel()[on]-land.x0
    want = top-CLIMB*sh.line_locate_point(line, p[on])
    land.put((k, i), np.where(land.water[k, i], land.h[k, i], np.maximum(land.h[k, i], want)))


def shares(outline, lines):
    """Divide a mapped bridge between the streets on it. Each part lies nearest to its own street."""
    if len(lines) == 1:
        return [outline]
    spots, owner = [], []
    for n, line in enumerate(lines):
        # Ends stay out, so streets that meet at a junction never claim the same spot.
        at = np.linspace(0, 1, max(2, int(line.length/2))+2)[1:-1]
        spots += list(sh.line_interpolate_point(line, at, normalized=True))
        owner += [n]*len(at)
    cells = sh.get_parts(sh.voronoi_polygons(sh.MultiPoint(spots), extend_to=outline))
    cell, spot = sh.STRtree(spots).query(cells, predicate='intersects')
    own = [[] for _ in lines]
    for c, n in zip(cell, spot):
        own[owner[n]].append(cells[c])
    return [area_only(outline.intersection(sh.union_all(g))) for g in own]


def carries_trains(ways, outline):
    """Whether a mapped bridge holds railway tracks too. Then the lanes beside them get only their own width."""
    return any(w.get('railway') in ('rail', 'light_rail', 'subway') and traversable(w) and
               w.g.intersection(outline).length > 10 for w in ways.near(outline))


def driven(members):
    """The ground that the streets of a bridge take, without the shoulders of its slab."""
    return sh.union_all([f.g.buffer(walkway_width(f)/2+.3, cap_style='flat', join_style='mitre', mitre_limit=2)
                         for f in members])


def roadways(shape, members):
    """The separate slabs of one bridge, each with its own streets. The halves of a wide road often lie apart.

    Another bridge that lies across can divide a slab. Then both sides carry the same streets."""
    pieces = sorted((g for g in parts(shape) if g.geom_type == 'Polygon'), key=lambda g: -g.area)
    own = [[] for _ in pieces]
    for f in members:
        own[int(np.argmax([f.g.intersection(g).length for g in pieces]))].append(f)
    out = [([g], m) for g, m in zip(pieces, own) if m]
    for g in (g for g, m in zip(pieces, own) if not m):
        held = [g.intersection(driven(m)).area for _, m in out]
        if max(held) > max(SCRAP, .5*g.area):
            out[int(np.argmax(held))][0].append(g)
    return out


def hollow(land, part, lanes_only, height):
    """Whether the ground beside the lanes lies below the deck. A survey that shows a plaza's own surface needs none."""
    x0, z0, x1, z1 = part.bounds if not part.is_empty else (0, 0, 0, 0)
    step = max(2, np.sqrt(max(part.area, 1)/400))
    xx, zz = np.meshgrid(np.arange(x0+step/2, x1, step), np.arange(z0+step/2, z1, step))
    p = sh.points(xx.ravel(), zz.ravel())
    p = p[sh.contains(part, p) & ~sh.intersects(lanes_only, p)]
    return not len(p) or np.median(height(p)-land.height(sh.get_coordinates(p))) > 1


def whole(piece):
    """A slab without the narrow slits that lie inside it. The outline that people stand on has no holes."""
    return sh.Polygon(piece.exterior, [r for r in piece.interiors if not sh.Polygon(r).buffer(-SLIT/2).is_empty])


def beside_built(taken, line, piece, s, y):
    """Whether a piece of a run lies along a finished bridge that is a little higher. Its street goes on over that bridge, and
    the piece would only end in a step."""
    for d in taken.near(piece, 1):
        if d.get('axis'):
            p = sh.shortest_line(piece, d.g).coords[0]
            if ASTEP < float(grade(d.get('axis'), np.array([p]))[0])-float(np.interp(line.project(sh.Point(p)), s, y)) < FLIGHT:
                return True
    return False


def apart(slabs):
    """Slabs at one height never overlap. The longer street keeps the shared ground."""
    def height(n, p):
        _, line, _, s, y, _ = slabs[n]
        return np.interp(line.project(p), s, y)

    def level_with(n, m):
        p = slabs[n][2].intersection(slabs[m][2]).representative_point()
        return p.is_empty or abs(height(n, p)-height(m, p)) < FLIGHT
    order = sorted(range(len(slabs)), key=lambda n: (-slabs[n][1].length, slabs[n][0][0].id))
    rank = {n: r for r, n in enumerate(order)}
    tree, out = sh.STRtree([s[2] for s in slabs]), []
    for n, (members, line, shape, *rest) in enumerate(slabs):
        first = [slabs[m][2] for m in tree.query(shape, predicate='intersects')
                 if rank[m] < rank[n] and level_with(n, m)]
        if first:
            shape = area_only(shape.difference(sh.union_all(first)).buffer(-.05).buffer(.05))
            if shape.is_empty:
                continue
            # A path that crosses a street at its level cuts it in two, and the street goes on past it.
            main, *others = sorted(parts(shape), key=lambda g: -g.area)
            lanes_only = driven(members)
            out += [(members, line, g, *rest) for g in (main, *(g for g in others if g.intersection(lanes_only).area > SCRAP))]
            continue
        out.append((members, line, shape, *rest))
    return out


class Deck(Feature):
    """A crossing record with its place in the whole bridge."""
    __slots__ = ('ends', 'extra', 'original_axis')


def build(ways, streets, land, taken, entrances_at=(), *, buildings=None):
    """Every missing deck, as crossing records in the format the client reads."""
    built = sh.union_all([f.g for f in taken]).buffer(.5)
    sh.prepare(built)
    doors = sh.MultiPoint(list(entrances_at)) if len(entrances_at) else sh.Point()
    streets_over = street_bridges(ways)
    chosen = sorted((f for f in ways if wanted(f, land) and f.id not in OWNED and f.id not in LEFT_OUT and
                     f.g.intersection(built).length < (COVERED if '-over-' in f.id else .5)*f.g.length and
                     (is_road(f) or doors.is_empty or f.g.distance(doors) > DOOR or gap(land, f.g) or
                      carried(f, streets_over) and not on_station(ways, f))), key=lambda f: f.id)
    if not chosen:
        return []
    openings = {}
    stops = levels(ways, chosen, taken, land, buildings=buildings, openings=openings)
    # A pavement on a wide bridge lies on the ground where the survey shows the bridge from above. A slab of its own
    # would stand in the way of people who cross it.
    ground = {f.id for f in chosen if not is_road(f) and carried(f, streets_over) and shown(land, f, stops[f.id])}
    chosen = [f for f in chosen if f.id not in ground]
    slabs, left_out = [], []
    found = [(members, shapes, spine(members)) for members, shapes in groups(ways, chosen, stops)]
    # One mapped outline can carry several streets that cross or meet on it.
    users = defaultdict(list)
    for n, (_, shapes, _) in enumerate(found):
        for key, outline in shapes.items():
            users[key].append((n, outline))
    share = {}
    for key, rows in users.items():
        for (n, _), part in zip(rows, shares(rows[0][1], [found[n][2] for n, _ in rows])):
            share[n, key] = part
    for n, (members, shapes, line) in enumerate(found):
        s, y = profile(line, members, stops)
        lanes_only = driven(members)
        shape = sh.union_all([lanes_only]+[g for key, outline in shapes.items() if not carries_trains(ways, outline) and hollow(
            land, g := share[n, key], lanes_only, lambda p, line=line, s=s, y=y: np.interp(line.project(p), s, y))])
        # Close the seams between lanes that touch.
        shape = area_only(shape.buffer(.6, join_style='mitre').buffer(-.6, join_style='mitre').difference(built))
        # What is left beside a bridge that already stands there is only its edge.
        if shape.is_empty or shape.intersection(lanes_only).area < .5*lanes_only.area:
            continue
        for pieces, members in roadways(shape.simplify(.05), members):
            line = spine(members)
            s, y = profile(line, members, stops)
            # Sea or land outside the city, or a quarry floor, is no bank.
            limit = STEEP[any(map(is_road, members))]
            s, y = even(s, y, limit*.6)
            below = [h-np.interp(line.project(p), s, y) for p, h, _ in
                     beneath(ways, line, driven(members), max(map(level, members)), land)]
            if min(below, default=-1) > -ASTEP:
                # Nothing passes below, so only the square decides the height. A square never lowers a slab: that would
                # pull whole bridges down to whatever the survey shows below them.
                s, y = meet(line, s, y, level_crossings(ways, driven(members), land, ground), limit*.6)
            if y.min() >= 0 and (len(s) < 2 or slope(s, y).max() <= limit):
                layer = max(map(level, members))
                tracks = [u for u in beneath(ways, line, driven(members), layer, land) if u[2] == TRAIN]
                cleared = over_trains(line, s, y, tracks, limit)
                if cleared is None:
                    cleared = lifted(line, s, y, tracks, limit)
                    if cleared is None and any(map(is_road, members)):
                        if bank := scanned_bank(ways, land, line, s, y, tracks, limit):
                            line, cleared, pieces, members = extend_span(ways, line, bank[0], pieces, bank[1], members)
                    elif cleared is not None:
                        for end in (0, -1):
                            if cleared[1][end] > y[end]+.05 and (way := approach(ways, line, end)):
                                RAMPS.append((way[0], walkway_width(way[1]), cleared[1][end]))
                if cleared is None:
                    left_out.append((members, s, y))
                    continue
                s, y = cleared
            if y.min() < 0 or len(s) > 1 and slope(s, y).max() > limit:
                left_out.append((members, s, y))
                continue
            if not any(map(is_road, members)):
                main = max(pieces, key=lambda g: g.area)
                pieces = [g for g in pieces if g is main or not beside_built(taken, line, g, s, y)]
            slabs += [(members, line, whole(g), s, y, sh.MultiPolygon(pieces)) for g in pieces]
    LEFT.extend(left_out)
    return unfenced(continued(list(models(apart(slabs), ways, streets, land, ground, openings)), chosen), chosen, ways, land)


def level_crossings(ways, shape, land, ground=()):
    """Paths and streets on the ground that cross a slab on a square, which the survey shows on both sides of it: a point
    on the slab, the height there, and the ground of the way."""
    for w in ways.near(shape):
        if (not w.get('highway') or w.get('tunnel') not in (None, 'no') or not w.g.crosses(shape) or
                w.id not in ground and (traversable(w) or level(w))):
            continue
        for g in parts(w.g.intersection(shape)):
            if g.geom_type != 'LineString' or g.length < 1:
                continue
            a, b = sorted(w.g.project(sh.Point(p)) for p in (g.coords[0], g.coords[-1]))
            h = land.height(sh.get_coordinates(sh.line_interpolate_point(w.g, [a-SQUARE, (a+b)/2, b+SQUARE])))
            if a > SQUARE and b < w.g.length-SQUARE and np.ptp(h) < ASTEP:
                yield w.g.interpolate((a+b)/2), float(h[1]), g.buffer(walkway_width(w)/2)


def meet(line, s, y, crossings, limit):
    """The run of a slab level with the ways that cross it on a square a little higher."""
    for p, ground, _ in crossings:
        at = line.project(p)
        if .2 < ground-np.interp(at, s, y) < STOREY and np.abs(s-at).min() > 5:
            n = int(np.searchsorted(s, at))
            up = np.insert(s, n, at), np.insert(y, n, ground)
            if 0 < n < len(s) and slope(*up).max() <= limit:
                s, y = up
    return s, y


def with_cuts(ring, areas):
    """A ring with a point wherever it enters or leaves one of the areas."""
    if not areas:
        return np.asarray(ring.coords)
    cuts = [p for a in areas for p in parts(ring.intersection(a.boundary)) if p.geom_type == 'Point']
    rows = [(ring.project(sh.Point(c)), c) for c in ring.coords[1:-1]]+[(ring.project(p), p.coords[0]) for p in cuts]
    rows = [c for _, c in sorted(rows)]
    return np.asarray([ring.coords[0], *rows, ring.coords[0]])


def above_rails(land, shape, height):
    """How far a deck stands above the seat of trams that cross it near its level. None without such trams."""
    out = None
    for r in getattr(land, 'routes', ()):
        for g in parts(r.line.intersection(shape)):
            if g.geom_type == 'LineString':
                for p in sh.line_interpolate_point(g, np.linspace(0, 1, 9), normalized=True):
                    gap = height(p)+SEAT-float(np.interp(r.line.project(p), r.station, r.h))
                    if abs(gap) < TRAM_CLEAR:
                        out = max(gap, gap if out is None else out)
    return out


def slab_depth(length):
    return round(float(np.clip(.03*length, .55, 1.1)), 2)


def profiles(slabs, ways, land, openings=None):
    spans, records = [], []
    for members, line, shape, s, y, both in slabs:
        layer = max(map(level, members))
        clearance = [(line.project(p), h+clear) for p, h, clear in beneath(ways, line, both, layer, land)]
        need = max((h+.7-np.interp(pos, s, y) for pos, h in clearance), default=0.)
        # Gentle crest between banks. A short bridge cannot climb far.
        crest = min(max(need, 0), .018*line.length) if len(s) == 2 else 0.
        over = above_rails(land, shape, lambda p: float(np.interp(line.project(p), s, y)))
        if over is not None:
            # The street stays level with rails on the same deck.
            crest, y = 0., y-np.clip(over, 0, .5)

        # Keep the survey sections when opening a walk below removes the crest.
        over_path = len(s) == 2 and any(m.id in getattr(land, 'path_bridges', ()) for m in members)
        at = cuts(line, s[1:-1], crest >= .05 or over_path)
        banked = [not hangs(ways, land, members, line, end, y[end]) for end in (0, -1)]
        # A door is supported by its building. Raising the courtyard to
        # support it would close the path underneath.
        if len(members) == 1 and openings and members[0].id in openings:
            pavement = openings[members[0].id]
            banked = [pavement.covers(sh.Point(line.coords[end])) for end in (0, -1)]
        depth = slab_depth(line.length)
        t = at/line.length
        baseline = np.interp(at, s, y)+4*t*(1-t)*crest
        limit = STEEP[any(map(is_road, members))]
        floors = [(pos, h+depth) for pos, h in clearance]
        spans.append(bridge_scan.Span(line, shape, at, baseline, limit, banked, floors, fixed=over is not None,
                                      shared=len(members) > 1))
        records.append((s, y, crest, depth))
    heights = bridge_scan.fit(spans, bridge_scan.survey())
    for span, measured, (s, y, crest, depth) in zip(spans, heights, records):
        change = abs(measured-span.original)
        if change.max() > .0005 or span.rise:
            s, y, crest = span.at, measured, span.rise
        extra = tuple((change[i]+SEAT)/span.limit if span.banks[i] and change[i] > .0005 else 0.
                      for i in (0, -1))
        yield s, y, crest, depth, span, extra


def models(slabs, ways, streets, land, ground=(), openings=None):
    whole = Layer(Feature(str(n), s[2], {}) for n, s in enumerate(slabs))
    ends = Counter(key(s[1].coords[i]) for s in slabs for i in (0, -1))
    names = set()
    for n, (slab, profile) in enumerate(zip(slabs, profiles(slabs, ways, land, openings))):
        members, line, shape, *_ = slab
        layer = max(map(level, members))
        s, y, crest, depth, span, extra = profile
        at, banked, rise = span.at, span.banks, span.rise
        forks = [sh.Point(p) for p in (key(line.coords[0]), key(line.coords[-1])) if ends[p] >= 3]

        def height(at):
            t = np.clip(at/line.length, 0, 1)
            return np.interp(at, s, y)+4*t*(1-t)*crest

        neighbours = sh.union_all([whole.features[int(f.id)].g for f in whole.near(shape, .8) if f.id != str(n)])
        open_ends = entrances(members, ways)
        pavements = [openings[f.id] for f in members if openings and f.id in openings]
        if pavements:
            open_ends = sh.union_all([open_ends, *pavements])
        # A long side can be a single edge all the way from one bank to the other.
        # Cut it at the entrances so that an opening never erases the entire guard.
        split_ends = not any(map(is_road, members)) or not all(map(traversable, members))
        mouths = [open_ends.buffer(.3)] if split_ends and not open_ends.is_empty else []
        # Nor does a railing stand across a path that crosses the slab at its level.
        paths = [area for p, y0, area in level_crossings(ways, shape, land, ground) if abs(y0-height(line.project(p))) < ASTEP]
        # Measured from the chords that the boxes follow, so that a gentle curve stays inside its box.
        chords = sh.LineString(sh.line_interpolate_point(line, at))
        reach = float(sh.distance(sh.points(sh.get_coordinates(shape)), chords).max())+1
        through = max(members, key=lambda f: (traversable(f), f.g.length))
        laid = []
        for i, (box, a, b, u) in enumerate(slices(line, at, reach)):
            piece = area_only(shape.intersection(area_only(box)))
            if piece.is_empty:
                continue
            # A tight ramp's cuts cross each other away from the street.
            mid = float(height((at[i]+at[i+1])/2))
            if below := [g for g, y in laid if abs(y-mid) < FLIGHT]:
                piece = area_only(piece.difference(sh.union_all(below)).buffer(-.02, join_style='mitre')
                                  .buffer(.02, join_style='mitre'))
                if piece.is_empty:
                    continue
            main, *others = sorted(parts(piece), key=lambda g: -g.area)
            # A box can hold both halves of a wide road, with a gap between them.
            split = [main, *(g for g in others if any(f.g.intersection(g).length > 2 for f in members))]
            laid += [(g, mid) for g in split]
            for k, piece in enumerate(split):
                first, last = i == 0, i == len(at)-2
                slab = [piece]
                # A continuous pavement already carries the landing. Extending
                # the deck past its centre would put paving into the street.
                if first and not any(g.covers(sh.Point(a)) for g in pavements):
                    slab.append(area_only(sh.affinity.translate(piece, *(-u*JOIN)).difference(neighbours)))
                if last and not any(g.covers(sh.Point(b)) for g in pavements):
                    slab.append(area_only(sh.affinity.translate(piece, *(u*JOIN)).difference(neighbours)))
                piece = max(parts(area_only(sh.union_all(slab))), key=lambda g: g.area)
                if piece.geom_type != 'Polygon' or piece.area < 2:
                    continue
                axis = [*a.round(2), *u.round(6), round(float(np.linalg.norm(b-a)), 3),
                        round(float(height(at[i])), 3), round(float(height(at[i+1])), 3), round(rise, 3)]
                on = [f for f in members if f.g.intersects(piece)] or [through]
                # What no lane covers is shoulder on a street bridge.
                rest = ROAD if any(map(is_road, on)) else PAVE
                faces = [[rest if src == 'infill' else kind, src, tri]
                         for kind, src, g in lanes(piece, streets, on) if (tri := triangles(g, axis))]
                # Beside the gap in a wide road another bridge often only touches the corner of a long side.
                touching = [neighbours.buffer(.3)] if len(split) > 1 and not neighbours.is_empty else []
                edge = piece.exterior.segmentize(2.4) if rise else piece.exterior
                ring = with_cuts(edge, paths+touching+mouths).round(2)
                # At a fork, rounding three edges separately can leave a slit
                # right on the shared node. Keep that vertex on each edge.
                for fork in forks:
                    ring = np.asarray(sh.snap(sh.LinearRing(ring), fork, .008).coords)
                sides = sh.linestrings(np.stack((ring[:-1], ring[1:]), axis=1))
                middles = sh.line_interpolate_point(sides, .5, normalized=True)
                d = np.diff(ring, axis=0)
                rail = np.abs(d@u) > .8*np.linalg.norm(d, axis=1)
                rail &= sh.distance(middles, shape.boundary) < .1
                for gap, at_side in ((neighbours, middles if touching else sides), (open_ends, middles if mouths else sides)):
                    if not gap.is_empty:
                        rail &= ~sh.dwithin(at_side, gap, .3)
                for area in paths:
                    rail &= ~sh.intersects(area, middles)
                rim = np.column_stack((ring[:, 0], grade(axis, ring).round(2), ring[:, 1], np.r_[rail, False]))
                # A second slab in the same box is w1/3+1. The part before the slash is always the street.
                name, half = f'{through.id}/{i}' if len(at) > 2 or k else through.id, k
                if k:
                    name += f'+{k}'
                while name in names:
                    half += 1
                    name = f'{through.id}/{i}+{half}'
                names.add(name)
                deck = Deck(name, piece, dict(
                    way=name, name=through.get('name') or '', source='road', axis=axis, ties=False,
                    depth=depth, outline=ring[:-1].tolist(),
                    rim=rim.tolist(), members=[f.id for f in on], faces=faces, supports=[],
                    kinds=sorted({roadclass(f) for f in on})))
                deck.original_axis = [*axis[:5], *span.original[i:i+2], 0.]
                deck.extra = extra
                deck.ends = first and banked[0], last and banked[1]
                deck.p['supports'] = [q for q in piers(ways, axis, piece, layer, first)
                                      if not k or piece.contains(sh.Point(q[0], q[2]))]
                yield deck


def piers(ways, axis, piece, layer, first):
    """Piers along a street bridge, clear of the streets and tracks below."""
    if piece.area < 60:
        return []
    length, u = axis[4], np.array(axis[2:4])
    count = int(length//PIERS)
    # A joint between two slabs always carries on a pier.
    at = [length*n/(count+1) for n in range(first, count+1)]
    out = []
    for s in at:
        p = axis[:2]+u*s
        spot = sh.Point(p)
        if any((w.get('highway') or w.get('railway')) and w.get('tunnel') in (None, 'no') and
               level(w) < layer and w.g.distance(spot) < 2+walkway_width(w)/2 for w in ways.near(spot, 14)):
            continue
        y = float(grade(axis, np.array([p]))[0])
        out.append([*np.round([p[0], y, p[1], *u], 3).tolist(), piece.area/length < 7])
    return out


def run(decks, points):
    """Heights along a bridge made of several slabs."""
    points = np.atleast_2d(points)
    past = []
    for d in decks:
        axis = d.get('axis')
        along = (points-axis[:2])@np.array(axis[2:4])
        past.append(np.maximum(0, np.maximum(-along, along-axis[4])))
    best = np.argmin(past, axis=0)
    return np.stack([grade(d.get('axis'), points) for d in decks])[best, np.arange(len(points))]


def continued(decks, chosen):
    """A street over a trench can go on in a way of its own. The slab carries that way too."""
    spans = {f.id: f for f in chosen if f.get('along')}
    for d in decks:
        names = d.p['members']
        known = {n.split('-over-')[0] for n in names}
        on = [spans[n] for n in names if n in spans]
        d.p['members'] = names+sorted({f'{w}-over-{f.get("over")}' for f in on for w in f.get('along') if w not in known})
    return decks


STEP = 6.  # Streets on one slab over a trench end at most this far apart
APART = 4.  # A median between them is no wider
WIDEST = 8.  # Half of the widest opening for a street
FALL = .8  # A railing guards at least this much


def unfenced(decks, chosen, ways, land):
    """Open the railing of a slab over a trench where people or cars go through it on the level.

    A street can join another one on the slab. Streets on one slab also end at different places, so its end has
    steps, and no railing stands between two streets where one of them has reached its bank already."""
    ends, tunnel = defaultdict(list), {f.id: f.get('over') for f in chosen if f.get('over')}
    for f in chosen:
        if f.get('over'):
            for line in (f.g, sh.reverse(f.g)):
                p, q = (np.array(line.interpolate(s).coords[0]) for s in (0, min(2, line.length)))
                ends[f.get('over')].append((p, (p-q)/max(np.linalg.norm(p-q), .01), walkway_width(f)/2))
    for d in decks:
        near = [e for t in {tunnel[n] for n in d.p['members'] if n in tunnel} for e in ends[t]]
        if near:
            rim = d.p['rim']
            d.p['rim'] = [q for a, b in zip(rim, rim[1:]) for q in opened(d, a, b, near, ways, land)]+rim[-1:]
    return decks


def opened(deck, a, b, ends, ways, land):
    """One side of a slab from corner a to corner b, split where its railing has a gap."""
    p, q = np.array([a[0], a[2]]), np.array([b[0], b[2]])
    length = np.linalg.norm(q-p)
    if not a[3] or length < .01:
        return [a]
    along = (q-p)/length
    out = np.array([along[1], -along[0]])
    if deck.g.contains(sh.Point((p+q)/2+out*.05)):
        out = -out

    def level(at):
        """Whether the ground outside is about as high as the slab."""
        spot = p+along*at
        return a[1]+(b[1]-a[1])*at/length-land.height(np.array([spot+out*.6, spot+out*1.2])).min() < FALL
    if any(abs(along@u) > .8 and -STEP < (v := e-(p+q)/2)@u < .6 and 0 < v@out < half+APART for e, u, half in ends) and all(
            map(level, np.linspace(0, length, max(2, int(length/.5)+1)))):
        return [[*a[:3], 0.]]
    # A street beside a corner or a joint takes a part of both sides there.
    side, gaps = sh.LineString([p-along*WIDEST, q+along*WIDEST]), []
    for w in ways.near(side):
        if not w.get('highway') or w.get('over') or w.get('tunnel', 'no') not in ('no', 'building_passage') or w.get('bridge', 'no') != 'no' or w.get('area') == 'yes':
            continue
        for x in parts(w.g.intersection(side)):
            if x.geom_type == 'Point' and level(at := side.project(x)-WIDEST):
                s = w.g.project(x)
                c, e = (np.array(w.g.interpolate(max(s+o, 0)).coords[0]) for o in (-1, 1))
                across = abs((e-c)@out)/max(np.linalg.norm(e-c), .01)
                half = (walkway_width(w)/2+.5)/max(across, .5)
                # The railing stays where the ground beside the street falls away.
                lo, hi = (max((o for o in np.arange(0, half, .25) if all(level(at+way*k) for k in np.arange(0, o+.1, .25))), default=0)
                          for way in (-1, 1))
                if at+hi+.25 > 0 and at-lo-.25 < length:
                    gaps.append((max(at-lo-.25, 0), min(at+hi+.25, length)))
    if not gaps:
        return [a]
    cuts = sorted({0., length, *(s for g in gaps for s in g)})
    row = lambda s, rail: [round(float(v), 2) for v in np.array(a[:3])+(np.array(b[:3])-a[:3])*s/length]+[float(rail)]
    # A post's width of railing beside a gap is no railing.
    return [row(s, e-s > .5 and not any(g <= (s+e)/2 <= h for g, h in gaps)) for s, e in zip(cuts, cuts[1:]) if e-s > .01]


def by_way(decks):
    """The slabs that carry each way, in order."""
    out = defaultdict(list)
    for d in decks:
        for way in d.get('members'):
            out[way].append(d)
    return dict(out)


def empty(land, decks):
    """Take away what a survey left of a deck between two streets below it. A bank reaches past the slab and stays."""
    whole = sh.union_all([d.g for d in decks])
    for shape in parts(whole):
        x0, z0, x1, z1 = shape.bounds
        rows, cols = land.h.shape
        a, b = max(int(z0-VERGE)-9, land.z0), min(int(z1+VERGE)+10, land.z0+rows)
        c, e = max(int(x0-VERGE)-9, land.x0), min(int(x1+VERGE)+10, land.x0+cols)
        if b-a < 3 or e-c < 3:
            continue
        xx, zz = np.meshgrid(np.arange(c, e), np.arange(a, b))
        d = sh.distance(shape, sh.points(xx, zz))
        area = np.s_[a-land.z0:b-land.z0, c-land.x0:e-land.x0]
        h, wet = land.h[area].copy(), land.water[area]
        near, on = d < VERGE, [q for q in decks if q.g.intersects(shape)]
        points = np.column_stack((xx[near], zz[near]))
        top = np.full(h.shape, np.inf)
        # Identify remnants in the terrain using the profile it came from.
        # Lowering a surveyed deck must not turn a bank into a false crown.
        original = [Feature(q.id, q.g, dict(axis=getattr(q, 'original_axis', q.get('axis')))) for q in on]
        top[near] = run(original, points)
        # Raised ground at an end of the bridge or well past its sides is a bank or another street.
        ends = np.zeros(h.shape, bool)
        for q in on:
            axis = q.get('axis')
            along = (points-axis[:2])@np.array(axis[2:4])
            ends[near] |= (q.ends[0] & (along < 2) | q.ends[1] & (along > axis[4]-2)) & (sh.distance(q.g, sh.points(points)) < 2)
        for crown in CROWN:
            high = near & (h > top-crown)
            spots, count = label(high)
            size = np.bincount(spots[high & (d > VERGE-1.5)], minlength=count+1)
            banks = np.union1d(np.unique(spots[high & ends]), np.nonzero(size >= 8)[0])
            left = high & ~np.isin(spots, banks)
            if not left.any():
                continue
            left = binary_dilation(left, iterations=3) & near & ~(high & ~left) & ~wet
            nearest = distance_transform_edt(left, return_distances=False, return_indices=True)
            fill = h[tuple(nearest)]
            was = h.copy()
            h[left] = np.minimum(h, uniform_filter(fill, 5))[left]
            shave(h, was, near & ~wet & ~(high & ~left))
        land.put(area, h)


def settle(land, deck, dry=None, *, ways=None):
    """Bring the ground up to a bridge end, and keep it out of the slab elsewhere. dry tells which ends have a bank."""
    x0, z0, x1, z1 = deck.g.bounds
    west, north = land.x0, land.z0
    rows, cols = land.h.shape
    extra = getattr(deck, 'extra', (0., 0.))
    margin = max(9, 3+int(np.ceil(max(extra))))
    xx, zz = np.meshgrid(np.arange(max(int(x0)-margin, west), min(int(x1)+margin+1, west+cols)),
                         np.arange(max(int(z0)-margin, north), min(int(z1)+margin+1, north+rows)))
    p = np.column_stack((xx.ravel(), zz.ravel()))
    if not len(p):
        return
    pts = sh.points(p)
    d = sh.distance(pts, deck.g)
    keep = d < max(8., 2+max(extra))
    for r in land.routes:
        if r.line.distance(deck.g) < 24:
            keep &= sh.distance(pts, r.line) > 4.85
    p, d = p[keep], d[keep]
    if not len(p):
        return
    axis = deck.get('axis')
    along = (p-axis[:2])@np.array(axis[2:4])
    k, i = p[:, 1]-north, p[:, 0]-west
    h, wet = land.h[k, i], land.water[k, i]
    top = grade(axis, p)-SEAT
    out = h.copy()
    banks = getattr(deck, 'original_axis', axis)[5:7]
    for on, past, extension, bank in zip(dry or deck.ends, (-along, along-axis[4]), extra, banks):
        if on:
            w = smooth((past+1.5)/1.5)*smooth((8-np.maximum(d, past))/6)
            # Straight ahead the bank always meets the slab. A terrace or another street beside it keeps its height.
            w = w*np.maximum(smooth(1.5-(d-past))*smooth((5-d)/3), smooth((1.2-np.abs(top-out))/.8))
            if extension:
                # The two fades above multiply. Along a surveyed approach that
                # would double its steepest grade. Use a single linear ramp.
                ramp = np.clip(1-(past-2)/max(6., extension), 0., 1.)
                ahead = smooth(1.5-(d-past))*smooth((past+1.5)/1.5)
                w += ahead*(ramp-w)
                # The ramp fans out past the bank. A separate lower way
                # already had its own level before the survey fit.
                low = np.flatnonzero((w > 0) & (h < bank-STOREY))
                if len(low) and ways is not None:
                    points = sh.points(p[low])
                    near = ways.near(deck.g, margin)
                    for f in near:
                        path = f.get('highway') in PATHS
                        if not (path or is_road(f)) or not main_surface(f) or f.g.is_ring or f.get('area') == 'yes':
                            continue
                        keep = sh.dwithin(points, f.g, walkway_width(f)/2+(1. if path else .5))
                        if not keep.any():
                            continue
                        if f.g.disjoint(deck.g):
                            # A parallel path has a bank of its own if it
                            # leads to a separate bridge beside this one.
                            if path and not any(b.get('bridge') not in (None, 'no') and b.get('highway') in PATHS
                                                and b.g.touches(f.g) for b in near):
                                continue
                            keep &= past[low] > 0
                        elif not path or not any(f.g.crosses(ways.by_id[m].g)
                                                 for m in deck.get('members', ()) if m in ways.by_id):
                            continue
                        w[low[keep]] = 0
            out += (top-out)*np.where(wet, 0, w)
    under = smooth((1.5-d)/1.)
    out = np.where(out > top, out+(top-out)*under, out)
    land.put((k, i), out)
