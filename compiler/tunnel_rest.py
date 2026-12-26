"""The rest of the path tunnels that `tunnel_mouths` opens from a street.

An underpass is often mapped in pieces: a main passage, side passages and ways up to the platforms. A mouth on a
street opens 18 m of one piece. Here the opening goes on, through to the other end, into the pieces that leave it and
up the stairs at their ends. The passages of a station count as open too, at the floor that the station has.
"""
import numpy as np
import shapely as sh
from shapely.ops import substring

from .geo import Feature, Layer, parts
from .layout import STONE, main_surface, width
from . import tunnel_mouths as mouths
from .underpasses import PATHS, kind

# Passages that a station draws up to an end where the map goes on: the height of the floor, and the width.
PASSAGES = {
    'w462166791': (15.1, 5.),    # Tikkurila, the northern passage, up to the square west of the tracks
}
BARE = 12.       # So much of a ramp lies open in front of its roof, where the survey shows it as a dip
LONG = 110.      # A longer tunnel keeps its dark end
STEEP = .2       # No floor climbs more than this
SLOPE = 2.9      # The ground beside a wall rises to its full height within this distance
DROP = 1.        # A fall like this within SLOPE is the edge of lower ground
SILL = 1.5       # A slope of the metre lattice is no longer than this
STAIR = 1.       # and no stair
STEP = .6        # Nobody needs a stair for less
WELL = 1.3       # Half the least width of a stairwell
BELOW = .1       # The ground lies this far below the steps
SHORT = 1.       # Nothing shorter than this is left to open


class Open:
    """A passage that people can walk through: its line, half its width with the wall, its floor and its roof."""
    def __init__(self, way, line, half, base, deck=None):
        self.way, self.line, self.half, self.base, self.deck = way, line, half, base, deck
        self.area = mouths.strip(line, 0, line.length, half)

    def level(self, p):
        return float(self.base(self.line.project(p)))


def stair(ways, tip):
    """The stair in the open that starts at a point, from there outward."""
    for w in ways.near(sh.Point(tip), .02):
        if (w.get('highway') == 'steps' and main_surface(w) and w.g.geom_type == 'LineString' and not w.g.is_ring and
                all(w.get(k) in (None, 'no') for k in ('indoor', 'covered', 'conveying'))):
            for g in (w.g, sh.reverse(w.g)):
                if np.hypot(*np.subtract(g.coords[0], tip)) < .02:
                    return w, g
    return None


def joined(f, passages):
    """The open passages that share a mapped point with a tunnel."""
    ends = [sh.Point(f.g.coords[n]) for n in (0, -1)]
    return [o for o in passages if o.way == f.id or any(o.line.distance(p) < .05 for p in ends) or
            any(f.g.distance(sh.Point(o.line.coords[n])) < .05 for n in (0, -1))]


def pieces(f, near):
    """The parts of a tunnel that are not open yet."""
    rest = f.g.difference(sh.union_all([o.area for o in near])) if near else f.g
    return [g for g in sh.get_parts(rest) if g.geom_type == 'LineString' and g.length >= SHORT]


class End:
    """What a piece of a tunnel meets at one end, seen from the piece outward."""
    def __init__(self, city, f, line, near):
        tip, back = np.array(line.coords[0]), np.array(line.coords[1])
        self.level = self.street = self.stair = self.wide = None
        point = sh.Point(tip)
        o = min(near, key=lambda o: o.area.distance(point), default=None)
        self.joins = o is not None and o.area.distance(point) < .05
        self.line = sh.LineString([tip, tip+SILL*(tip-back)/np.linalg.norm(tip-back)])
        self.modelled = self.joins and o.deck is None and o.way in PASSAGES
        if self.joins:
            self.level = o.level(point)
            at = o.line.project(point)
            u = np.subtract(o.line.interpolate(min(o.line.length, at+.5)).coords[0], o.line.interpolate(max(0, at-.5)).coords[0])
            # A piece that goes straight on is as wide as the passage before it.
            if abs(u@(tip-back)) > .7*np.linalg.norm(u)*np.linalg.norm(tip-back):
                self.wide = o.half-mouths.SHOULDER
        elif np.hypot(*(np.array(f.g.coords)[[0, -1]]-tip).T).min() > .05:
            pass
        elif (street := mouths.leads(city.ways, line)) is not None:
            self.street = self.line = street
            self.level = mouths.approach(city.land, street)[0]
        elif found := stair(city.ways, tip):
            self.stair, self.line = found

    @property
    def known(self):
        return self.level is not None or self.stair is not None


def climb(land, end, level, landing):
    """The floor of a stairwell from a tunnel up to the street, by distance. None where no stair fits.

    The floor of the tunnel goes on for `landing` metres before the first step."""
    top = float(land.height(np.array(end.line.coords[-1])[None])[0])
    if top-level < STEP:
        return None if top < level-STEP else lambda s: np.full(np.shape(s), max(top, level))
    size = end.line.length
    if top-level > STAIR*(size-landing):
        return None
    return lambda s: level+(top-level)*np.clip((np.asarray(s)-landing)/(size-landing), 0, 1)


def houses_near(city, area):
    houses = getattr(city, 'buildings', None)
    return [] if houses is None else houses.near(area)


def blocked(city, area, near, bare, own):
    """Whether something stands where a piece would open. `bare` is the part without a roof, `own` the ways that open."""
    decks = [o.deck for o in near if o.deck is not None]
    return (any(h.g.intersects(area) for h in houses_near(city, area)) or
            any(d.g.intersects(area) and not any(d is q for q in decks) for d in city.crossings.near(area)) or
            any(r.line.dwithin(area, 3) for r in city.land.routes) or
            any(w.get('bridge') not in (None, 'no') and w.get('highway') and
                w.g.dwithin(area, width(w, w.get('highway'))/2) for w in city.ways.near(area, 12)) or
            any((w.get('highway') or w.get('railway') in ('rail', 'subway', 'light_rail', 'tram')) and w.id not in own and
                main_surface(w) and w.g.geom_type == 'LineString' and w.g.intersection(bare).length > 1 and w.g.crosses(bare)
                for w in city.ways.near(bare)))


class Piece:
    """A closed part of a tunnel with its floor, and the stretch of it that gets a roof."""
    def __init__(self, city, f, line, near):
        land, self.f, self.line, self.near = city.land, f, line, near
        self.ends = a, b = End(city, f, line, near), End(city, f, sh.reverse(line), near)
        self.fits = False
        if not (a.known and b.known and (a.joins or b.joins)) or a.stair and b.stair:
            return
        first, last = (e.level if e.level is not None else other.level for e, other in ((a, b), (b, a)))
        size = line.length
        if abs(last-first) > STEEP*size or min(first, last) <= mouths.DRY:
            return
        self.base = lambda s: first+(last-first)*np.clip(np.asarray(s, float)/size, 0, 1)
        self.half = max(width(f, f.get('highway'))/2, a.wide or 0, b.wide or 0)
        s = np.linspace(0, size, max(3, int(np.ceil(size/.5))+1))
        # Beside a passage that is open already the ground slopes down to it.
        read = np.clip(s, min(mouths.BLUR, size/2) if a.joins else 0, size-(min(mouths.BLUR, size/2) if b.joins else 0))
        room = land.height(sh.get_coordinates(sh.line_interpolate_point(line, read)))-self.base(s)
        edge = np.flatnonzero(np.diff(np.r_[False, room >= mouths.LOW+mouths.SLAB, False]))
        if not len(edge):
            return
        n = np.argmax(edge[1::2]-edge[::2])
        self.span = start, stop = s[edge[2*n]], s[edge[2*n+1]-1]
        if (start > (0 if a.joins else BARE) or size-stop > (0 if b.joins else BARE) or stop-start < SHORT):
            return
        self.room = float(room[edge[2*n]:edge[2*n+1]].min())
        self.trench = mouths.strip(line, 0, size, self.half+mouths.SHOULDER+.2)
        self.wells = []
        bare = [mouths.strip(line, p, q, self.half+mouths.SHOULDER) for p, q in ((0, start), (stop, size)) if q-p > .1]
        for e, level in ((a, first), (b, last)):
            if e.stair is not None:
                floor = climb(land, e, level, self.half+mouths.SHOULDER+.2)
                if floor is None:
                    return
                half, tall = max(WELL, width(e.stair, 'steps')/2+.2), e.line.length
                well = mouths.strip(e.line, 0, tall, half)
                # A stair can climb close along a house, which keeps its ground.
                houses = [h.g for h in houses_near(city, well) if h.g.distance(e.line) > .5]
                self.wells.append((e, well.difference(sh.union_all(houses).buffer(.1)) if houses else well, floor, half))
                # At its head it meets the street.
                bare.append(mouths.strip(e.line, 0, max(tall-1, tall/2), half))
        whole = sh.union_all([self.trench, *(area for _, area, *_ in self.wells)])
        self.fits = not blocked(city, whole, near, sh.union_all(bare), {f.id, *(e.stair.id for e, *_ in self.wells)})


def cleared(land, area):
    """Lattice points to dig so that no slope of the ground reaches into an area: all corners of the cells that touch it."""
    k, i, p = mouths.cells(land, area.buffer(2))
    near = sh.intersects(area, sh.box(p[:, 0]-1, p[:, 1]-1, p[:, 0]+1, p[:, 1]+1))
    return k[near], i[near], p[near]


def door(deck, area):
    """Take the walls of a passage away where another one leaves it."""
    walls = []
    for a, b, foot in deck.get('walls'):
        line = sh.LineString([a[::2], b[::2]])
        if line.length < .01 or line.intersection(area).length < .05:
            walls.append([a, b, foot])
            continue
        for part in sh.get_parts(line.difference(area)):
            if part.is_empty:
                continue
            t = [line.project(sh.Point(p))/line.length for p in (part.coords[0], part.coords[-1])]
            if abs(t[1]-t[0])*line.length > .05:
                walls.append([[round(float(q), 3) for q in np.add(a, np.multiply(np.subtract(b, a), k))] for k in t]+[foot])
    deck.p['walls'] = walls


def surface(land, line, *shifted):
    """Height of the ground over a tunnel, read past the slope at its ends. At a stair the ground is whole to the end."""
    size = line.length
    low, high = (min(mouths.BLUR, size/2) if on else 0 for on in shifted)

    def height(points):
        points = np.atleast_2d(points)
        s = sh.line_locate_point(line, sh.points(points))
        at = np.clip(s, low, size-high)
        return land.height(points+sh.get_coordinates(sh.line_interpolate_point(line, at))-sh.get_coordinates(sh.line_interpolate_point(line, s)))
    return height


def drops(height, line, wall):
    """The area beside a tunnel from where the ground falls away, such as to a lower road. A roof ends before it."""
    s = np.linspace(.1, line.length-.1, max(2, int(line.length/.5)))
    p, q = (sh.get_coordinates(sh.line_interpolate_point(line, s+d)) for d in (.05, -.05))
    u = (p-q)/np.linalg.norm(p-q, axis=1)[:, None]
    out = []
    for side in (1, -1):
        def at(d, side=side):
            return height((p+q)/2+np.column_stack((-u[:, 1], u[:, 0]))*side*(wall+d))
        for d in np.arange(0, SLOPE+.3, .1):
            if (at(d) < height((p+q)/2)-DROP).any():
                # Shapely counts the left of a line as positive.
                beside = line.buffer(side*(wall+SLOPE+1), cap_style='flat', join_style='mitre', single_sided=True)
                out.append(beside.difference(line.buffer(max(wall, wall+d-.2), cap_style='flat', join_style='mitre')))
                break
    return out


def headroom(e, floor, soffit):
    """How far up a stair the roof of the tunnel can reach."""
    s = np.arange(0, e.line.length, .25)
    low = floor(s) > soffit-mouths.LOW
    return float(s[np.argmax(low)]) if low.any() else e.line.length


def past(e, start=0., half=9.):
    """The area beyond the head of a stair."""
    a, b = np.array(e.line.coords[-2]), np.array(e.line.coords[-1])
    return mouths.strip(sh.LineString([b, b+9*(b-a)/np.linalg.norm(b-a)]), start, 9, half)


def line_walls(deck, hollow, open_at, height, foot):
    """Walls around a stairwell and the foot of its stair, where the tunnel has none yet."""
    have = [sh.LineString([a[::2], b[::2]]).buffer(.005) for a, b, _ in deck.get('walls') if a[::2] != b[::2]]
    rest = hollow.exterior.difference(sh.union_all([*have, *open_at]))
    for part in sh.get_parts(sh.line_merge(rest) if rest.geom_type == 'MultiLineString' else rest):
        p = sh.get_coordinates(part.segmentize(3.))
        for a, b in zip(p, p[1:]):
            if np.hypot(*(b-a)) > .05:
                deck.p['walls'].append([[round(float(q), 3) for q in (c[0], y, c[1])] for c, y in zip((a, b), height(np.array([a, b])))]+
                                       [round(float(foot)-.3, 3)])


def dig(city, piece, name):
    """Open a piece: the ground, the roof with its walls, and the paving."""
    land, f, line, half = city.land, piece.f, piece.line, piece.half
    start, stop = piece.span
    a, b = piece.ends
    m = mouths.Mouth(name, substring(line, start, stop), dict(f.p, half=half, way=f.id))
    m.outside, m.far = a.line, b.line
    height, wide = surface(land, m.g, a.stair is None, b.stair is None), half+mouths.SHOULDER+SLOPE
    roofs = [o.deck.g for o in piece.near if o.deck is not None]
    # Beside a passage the roof fills the corner up to its slab.
    whole = sh.union_all([mouths.strip(m.g, 0, m.g.length, wide), *(mouths.strip(e.line, 0, SILL, wide) for e in (a, b) if e.modelled)])
    passage = mouths.strip(m.g, 0, m.g.length, half+mouths.SHOULDER)
    soffit = float(height(np.array(m.g.coords[-1:]))[0])-max(mouths.SLAB, piece.room-mouths.HIGH[False])
    hollows, houses = [], [h.g for e, well, *_ in piece.wells for h in houses_near(city, well.buffer(SLOPE))]
    for e, _, floor, wide_stair in piece.wells:
        shaft = mouths.strip(e.line, 0, e.line.length, wide_stair)
        hollows.append(sh.union_all([passage, shaft]))
        # A strip of slab beside the well covers the slope of the ground, also where it ends at the head of the stair.
        sky = mouths.strip(e.line, headroom(e, floor, soffit), e.line.length, wide_stair)
        whole = whole.union(shaft.buffer(SLOPE, join_style='mitre')).difference(sh.union_all([sky, past(e, SILL), past(e, 0, wide_stair), *houses]))
    whole = whole.difference(sh.union_all([*roofs, *drops(height, m.g, half+mouths.SHOULDER)]))
    # Slivers between two roofs are no roof.
    whole = whole.buffer(-.05, join_style='mitre').buffer(.05, join_style='mitre')
    area = max(parts(whole), key=lambda g: g.area, default=None)
    deck = None
    if area is not None and area.area > .5:
        deck = mouths.roof(city, m, height, round(max(mouths.SLAB, piece.room-mouths.HIGH[False]), 2), wide,
                           lambda s: piece.base(np.asarray(s)+start), area, (a.joins, b.joins), [e.stair.id for e, *_ in piece.wells])
        for (e, _, floor, wide_stair), hollow in zip(piece.wells, hollows):
            door(deck, hollow.buffer(-.02))
            start_line = m.g.interpolate(0 if e is b else m.g.length).buffer(half+mouths.SHOULDER+.02)
            line_walls(deck, hollow, [start_line, past(e).buffer(.03)], height, floor(0.))
        k, i, y = mouths.bank(city, m, area, height)
        p = sh.points(i+mouths.terrain.X0, k+mouths.terrain.Z0)
        free = ~sh.intersects(sh.union_all([o.area.buffer(1.5) for o in piece.near]), p) if len(k) else np.zeros(0, bool)
        land.put((k[free], i[free]), np.maximum(land.h[k[free], i[free]], y[free]))
    # Under a roof no ground may show inside the walls. The ground above the passage of a station slopes down inside it.
    sills = [mouths.strip(e.line, 0, SILL, half+mouths.SHOULDER) for e in (a, b) if e.modelled]
    rows = [cleared(land, mouths.strip(m.g, 0, m.g.length, half+mouths.SHOULDER)), mouths.cells(land, sh.union_all([piece.trench, *sills]))]
    k, i, p = (np.concatenate(q) for q in zip(*rows))
    land.put((k, i), np.minimum(land.h[k, i], piece.base(sh.line_locate_point(line, sh.points(p)))))
    mouths.record(land, m, piece.trench, lambda s: piece.base(np.asarray(s)+start), piece.room, half+mouths.SHOULDER+.2)
    outlines = {h.id: h.g.simplify(.105) for _, well, *_ in piece.wells for h in houses_near(city, well.buffer(SLOPE))}
    above = {n: mouths.ground_around(land, g) for n, g in outlines.items()}
    for (e, well, floor, _), hollow in zip(piece.wells, hollows):
        k, i, p = cleared(land, hollow.difference(passage.buffer(.05)))
        land.put((k, i), np.minimum(land.h[k, i], floor(sh.line_locate_point(e.line, sh.points(p)))-BELOW))
        if getattr(land, 'heights', None):
            land.heights.claim([(well, mouths.OPENING)])
    # A house beside a stairwell stays on the ground that was there, and is no taller for the pit along its wall.
    now = {n: mouths.ground_around(land, g) for n, g in outlines.items()}
    sunk = {n: y for n, y in above.items() if max((a-b).max() for a, b in zip(y, now[n])) > .5}
    city.footings = {**sunk, **getattr(city, 'footings', {})}
    way = mouths.Mouth(name, line, m.p)
    floors = [Feature(name+'-floor', piece.trench, dict(material=STONE, priority=19)), *mouths.paved(way, piece.trench, name+'-way')]
    for o in piece.near:
        if o.deck is not None:
            door(o.deck, mouths.strip(line, 0, line.length, half+mouths.SHOULDER).buffer(.15, join_style='mitre'))
    return deck, floors


def prepare(city, opened, done=()):
    """Go on from the openings in `opened`, rows of (mouth, floor, roof), until nothing more opens.

    The tunnels in `done` are open from end to end already."""
    passages = [Open(m.get('way'), m.g, m.get('half')+mouths.SHOULDER, base, deck) for m, base, deck in opened]
    for name, (level, wide) in PASSAGES.items():
        if (f := city.ways.by_id.get(name)) is not None:
            passages.append(Open(name, f.g, wide/2, lambda s, level=level: np.full(np.shape(s), level)))
    left = {f.id: f for f in city.ways if mouths.tunnel(f) and kind(f) in PATHS and f.g.length <= LONG and
            f.id not in mouths.MODELLED | mouths.SHUT and f.id not in done and mouths.BOUND.contains(f.g)}
    decks, count, more = [], {}, True
    while more:
        more = False
        # What goes straight on comes before what leaves at the side.
        found = [(piece, f) for f in left.values() if (near := joined(f, passages))
                 for piece in (Piece(city, f, line, near) for line in pieces(f, near)) if piece.fits]
        if not found:
            break
        piece, f = min(found, key=lambda q: (all(e.wide is None for e in q[0].ends), q[1].id, q[0].line.coords[0]))
        count[f.id] = count.get(f.id, 1)+1
        deck, floors = dig(city, piece, f'{f.id}-mouth-{count[f.id]}')
        passages.append(Open(f.id, piece.line, piece.half+mouths.SHOULDER, piece.base, deck))
        city.surfaces = Layer([*city.surfaces, *floors])
        if deck is not None:
            decks.append(deck)
            city.crossings = Layer([*city.crossings, deck])
            for name in deck.get('members'):
                city.shore.by_way.setdefault(name, deck)
        more = True
    city.counts['tunnel_rest'] = sum(count.values())-len(count)
    return decks
