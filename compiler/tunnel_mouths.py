"""Openings where a street or path enters a mapped tunnel.

The survey shows the hill or the square on top of a tunnel, so the street outside
ended at a wall of earth. Each mouth becomes a trench at the level of the street with
a roof at the level of the ground above. A short tunnel opens from end to end. A long
one ends at a dark wall, as far in as nobody needs to look.

`extend` finds the mouths before the streets get their levels. `prepare` opens them
when the streets and decks are done, so the floor and the roof meet finished ground.
"""
import numpy as np
import shapely as sh
from shapely.ops import substring

from .building_heights import ground_around
from .crossings import grade
from .geo import BOUND, Feature, Layer, area_only, parts, points_at
from .height_owners import OPENING, OWNERS
from .layout import GRASS, STONE, main_surface, municipal, osm_surface, width
from . import terrain
from .underpasses import PATHS, ROADS, kind, zebra
from .vallila import paths, span

DEEP = 18.       # A long tunnel opens this far
THROUGH = 60.    # A shorter one opens from end to end
LEAST = 5.       # Nothing shorter than this looks like a tunnel
BLUR = 4.        # The survey smears the face above a mouth this far over the street
LOW = 2.1        # Least headroom on paths and driveways. Garages are no higher
ROOM = 3.7       # and on streets
HIGH = {True: 4.8, False: 3.}    # A hill with more to spare gets a thicker head instead
SLAB = .35       # The thinnest roof
LIFT = .45       # The head of a mouth can stand this much above a hill that is a little too low
COVER = 1.2      # Lower ground than this is no roof
SLACK = 8.       # The map can put a mouth this far in front of the hill
SHOULDER = .5    # From the edge of the street to the side wall
SEAL = 1.9       # The roof reaches past the wall, over the slope of the metre lattice
GRADE = .08      # A street keeps its grade under the hill, up to this
MEET = 4.        # A street can cross a tunnel at a slant, so a roof reaches this far to meet its slab
THROUGHOUT = '-through'    # Ends the name of a tunnel that opens below a slab
STEP = .6        # A smaller rise in a tunnel stops nobody
HOUSE = 1.5      # A tunnel stays closed this far in front of a house
DRY = terrain.SEA_LEVEL+.14    # Lower ground counts as water, so streets are held at this level
SIDE = 1.        # The ground beside a roof is level with it this far out
FALL = 3.        # and from there drops this much a metre
REACH = 3.       # up to here

TRACKS = ('rail', 'subway', 'light_rail', 'tram')
ALONG = 45.      # A railway shows its own level this far to both sides of a trench below it
MISSING = 1.5    # Ground this far below a track does not carry it, so a bridge does
BARE = 3         # A floor with this priority covers lawn and rock only, not what the city paved
BESIDE = 6.      # Half the widest strip between two ways through one trench

# These have a model of their own from end to end, most of them in a station.
MODELLED = {
    'w753384651', 'w1304733511', 'w1304733512', 'w1148057148', 'w1148057152',    # Kaisantunneli, see kaisa.py
    'w1280100841', 'w1280100842', 'w1280100843',
    'w60082977', 'w1446302872', 'w28857616', 'w649127833',    # Pasila, the northern passage and the ways up from it
    'w464784091', 'w776058266',    # Leppävaara, Leppävaarankäytävä
    'w30620090',    # Tikkurila, the southern passage
    'w30619677', 'w462166793', 'w462166792', 'w462166791', 'w1109220410', 'w91325250', 'w91325242',    # and the northern one
    'w25595808',    # Huopalahti, the cycle tunnel at Angervotie
}
# Tunnels where the ground outside does not show how a way gets down to the mouth. People walk across the top.
SHUT = {
    'w28857338',     # Pasila, above the tracks
    'w316889337',    # Kvartsiraitti, where another bridge stands in the mouth
    'w1080848418',   # A driveway beside a slope that hangs over it
    'w770007393',    # Kivistö, where the ground rises over most of the roof
}


class Mouth(Feature):
    """The open part of a tunnel from its mouth inward, with the street outside from the mouth outward."""
    __slots__ = ('outside', 'far', 'opens')


def tunnel(f):
    return (f.get('tunnel') not in (None, 'no', 'building_passage') and kind(f) in (*ROADS, *PATHS) and
            f.get('indoor') in (None, 'no') and f.get('area') != 'yes' and
            f.g.geom_type == 'LineString' and not f.g.is_ring and f.g.length >= LEAST)


def onward(ways, f):
    """The street in the open that a tunnel continues at its first point, from there outward."""
    tip, u = np.array(f.coords[0]), np.subtract(f.coords[1], f.coords[0])
    best, found = .5, None
    for w in ways.near(sh.Point(tip), .02):
        # A way with a layer is another storey, and a bridge ends in the air.
        if (kind(w) not in (*ROADS, *PATHS) or not main_surface(w) or w.get('covered') not in (None, 'no') or
                w.g.geom_type != 'LineString' or w.g.is_ring or w.g.length < 2):
            continue
        for g in (w.g, sh.reverse(w.g)):
            v = np.subtract(g.coords[0], g.coords[1])
            turn = float(u@v)/max(np.linalg.norm(u)*np.linalg.norm(v), 1e-6)
            if np.hypot(*np.subtract(g.coords[0], tip)) < .02 and turn > best:
                best, found = turn, g
    return found


def leads(ways, f):
    """The part of that street before the hill of the next tunnel."""
    lead = onward(ways, f)
    return lead if lead is None or not near_tunnel(ways, lead) else substring(lead, 0, lead.length-BLUR)


def near_tunnel(ways, lead):
    """Whether a lead that is long enough to read ends at another tunnel."""
    end = sh.Point(lead.coords[-1])
    return lead.length > 2*BLUR and any(tunnel(w) and w.g.distance(end) < .02 for w in ways.near(end, .02))


def find(ways, houses, taken=()):
    """Every mouth on the map, one for each place. Tunnels in `taken` and MODELLED have an opening of their own."""
    rows, used = [], []
    # Where two tunnels start together, the widest and longest one is the entrance.
    for f in sorted((f for f in ways if tunnel(f) and f.id not in taken and f.id not in MODELLED | SHUT and BOUND.contains(f.g)),
                    key=lambda f: (kind(f) not in ROADS, -width(f, f.get('highway')), -f.g.length, f.id)):
        ends = [leads(ways, g) for g in (f.g, sh.reverse(f.g))]
        half = width(f, f.get('highway'))/2
        whole = f.g.length <= THROUGH and None not in ends
        for n, (line, out) in enumerate(zip((f.g, sh.reverse(f.g)), ends)):
            if out is None or whole and n:
                continue
            inner = line if whole else substring(line, 0, min(DEEP, line.length))
            for house in houses.near(inner, half+SHOULDER):
                if inner.length < LEAST:
                    break
                inner = substring(inner, 0, max(0, inner.project(sh.shortest_line(inner, house.g).interpolate(0))-HOUSE))
            if inner.length < LEAST:
                continue
            clear = inner.buffer(half+SHOULDER)
            if any(clear.intersects(q) for q in used):
                continue
            used.append(clear)
            m = Mouth(f'{f.id}-mouth-{n}', inner, dict(f.p, half=half, way=f.id))
            m.outside, m.far = out, ends[1] if whole and inner.length == line.length else None
            rows.append(m)
    return rows


def extend(city):
    houses = getattr(city, 'buildings', None)
    city.mouths = Layer(find(city.ways, Layer([]) if houses is None else houses, getattr(city, 'underpass_ways', ())))
    for m in city.mouths:
        m.opens = fitted(city.land, m) is not None and not taken(city, m)
    # A tunnel below a slab opens from end to end. The slabs come later, so read the streets where they will start.
    slabs = Layer([stand_in(city.land, f) for f in getattr(city, 'underpasses', ())])
    for f in below(city):
        if dug(city, f, slabs):
            m = Mouth(f.id+THROUGHOUT, f.g, dict(f.p, half=width(f, f.get('highway'))/2, way=f.id))
            # A short way between two tunnels keeps all its survey, or the hill above the next one would pull it up.
            m.outside, m.far = (None if lead is None or near_tunnel(city.ways, lead) else lead
                                for lead in (onward(city.ways, g) for g in (f.g, sh.reverse(f.g))))
            m.opens = True
            city.mouths = Layer([*city.mouths, m])


def below(city):
    """The tunnels that a slab of `underpasses` crosses."""
    return [f for f in city.ways if f.id in getattr(city, 'underpass_ways', ()) and tunnel(f) and f.id not in MODELLED | SHUT]


def stand_in(land, span):
    """A stand-in for the deck of a street over a tunnel."""
    a, b = np.array(span.g.coords[0]), np.array(span.g.coords[-1])
    size = max(np.linalg.norm(b-a), .01)
    axis = [*a, *(b-a)/size, size, *(float(land.height(p[None])[0]) for p in (a, b)), 0.]
    return Feature(span.id, span.g.buffer(width(span, span.get('highway'))/2+.3, cap_style='flat'), dict(axis=axis, depth=.55))


def blurred(mouths, points, u):
    """Sections of a street that the survey mixes with the face above a tunnel mouth."""
    out = np.zeros(len(points), bool)
    for m in mouths:
        if m.id.endswith(THROUGHOUT):
            out |= sh.distance(m.g, sh.points(points)) < .1
        for line in (m.outside, m.far):
            # Where the mouth stays shut, the street has to climb onto what is there.
            if line is None or not m.opens:
                continue
            face = substring(line, 0, min(BLUR, line.length/2))
            v = np.subtract(face.coords[-1], face.coords[0])
            out |= (sh.distance(face, sh.points(points)) < .1) & (np.abs(u@v) > .7*np.linalg.norm(v))
    return out


def approach(land, line):
    """Level and grade of a street where it meets a mouth, read outside the blur."""
    s = np.linspace(min(BLUR, line.length/2), min(BLUR+10, line.length), 8)
    y = land.height(sh.get_coordinates(sh.line_interpolate_point(line, s)))
    if s[-1]-s[0] < 4:
        return float(np.median(y)), 0.
    # Grade into the hill is against the direction of the line.
    slope, level = np.polyfit(s, y, 1)
    slope = float(np.clip(slope, -GRADE, GRADE))
    return float(np.median(y-slope*s)), -slope


def floor(land, m):
    """Height of the floor at a distance from the mouth."""
    a, slope = approach(land, m.outside)
    if m.far is not None:
        b = approach(land, m.far)[0]
        return lambda s: np.maximum(a+(b-a)*np.clip(s/m.g.length, 0, 1), DRY)
    return lambda s: np.maximum(a+slope*np.maximum(s, 0), DRY)


def strip(line, a, b, half):
    """A band along a line with square ends."""
    return area_only(substring(line, a, b).buffer(half, cap_style='flat', join_style='mitre'))


def aloft(city, w, m):
    """Whether a slab carries a street over a tunnel."""
    return any(d.g.intersects(w.g.intersection(m.g)) for d in city.crossings.near(m.g))


def crossed(city, m):
    """Whether a street on the ground crosses a tunnel. What a slab carries is not on the ground."""
    return any(f.get('highway') and main_surface(f) and f.g.crosses(m.g) and not aloft(city, f, m) for f in city.ways.near(m.g))


def bridged(land, track, m):
    """How far the ground beside a tunnel lets a track run above it. Zero where the track lies on the ground.

    The survey leaves a railway bridge out, so the track there hangs over the trench. A tunnel under a bank keeps its
    earth, and the track lies on it."""
    room = np.inf
    for p in sh.get_coordinates(track.g.intersection(m.g)):
        at = track.g.project(sh.Point(p))
        u = np.subtract(*points_at(track.g, [at+2, at-2]))
        u /= np.linalg.norm(u)
        # Straight on, because the map often cuts the track at both ends of the bridge.
        level = min(land.height(p+u*side*np.arange(4, ALONG, 2)[:, None]).max() for side in (-1, 1))
        if level-land.height(p+u*np.arange(-1, 1.1, .5)[:, None]).max() < MISSING:
            return 0.
        room = min(room, level-float(floor(land, m)(m.g.project(sh.Point(p)))))
    return room if np.isfinite(room) else 0.


def cutting(city, m):
    """The floor of a tunnel that is a trench below railway bridges, as a function of the distance. None for any other.

    The survey shows the trench, with heaps where it caught an edge of a bridge."""
    land = city.land
    if m.far is None or crossed(city, m):
        return None
    tracks = [w for w in city.ways.near(m.g) if w.get('railway') in TRACKS and w.get('tunnel') in (None, 'no') and
              w.g.geom_type == 'LineString' and w.g.crosses(m.g)]
    trench = strip(m.g, 0, m.g.length, m.get('half')+SHOULDER+.2)
    if (not tracks or any(r.line.dwithin(trench, 3) for r in land.routes) or
            getattr(city, 'buildings', None) is not None and city.buildings.touches(trench) or
            land.water[cells(land, trench)[:2]].any()):
        return None
    base = floor(land, m)
    need = ROOM if kind(m) in ROADS and kind(m) != 'service' else LOW
    s = np.arange(0, m.g.length+.01, .5)
    heap = (land.height(points_at(m.g, s))-base(s)).max()
    room = min(bridged(land, w, m) for w in tracks)
    return base if base(s).min() > DRY and room >= need+SLAB and room-heap >= MISSING else None


def between(city, trenches):
    """The narrow strips between tunnels that share one trench, as shape, lattice rows, columns and heights."""
    shapes = [strip(m.g, 0, m.g.length, m.get('half')+SHOULDER+.2) for m, _ in trenches]
    joined = sh.union_all(shapes)
    near = joined.buffer(BESIDE/2, join_style='mitre').buffer(-BESIDE/2, join_style='mitre').difference(joined.buffer(.01))
    index = sh.STRtree(shapes)
    for shape in sh.get_parts(near):
        beside = index.query(shape, predicate='dwithin', distance=.1)
        if shape.area < 1 or len(beside) < 2:
            continue
        # Another way in the strip keeps its ground.
        shape = area_only(shape.difference(sh.union_all([
            f.g.buffer(width(f, f.get('highway'))/2+.3) for f in city.ways.near(shape)
            if f.get('highway') and main_surface(f) and f.g.geom_type == 'LineString'])))
        k, i, p = cells(city.land, shape)
        p = sh.points(p)
        near = np.array([1/np.maximum(sh.distance(shapes[n], p), .1) for n in beside])
        level = np.array([trenches[n][1](sh.line_locate_point(trenches[n][0].g, p)) for n in beside])
        yield shape, k, i, (near*level).sum(axis=0)/near.sum(axis=0)


def lies_open(city, m):
    """Whether the survey shows a short tunnel as an open cutting, because it leaves out the bridge or railway above."""
    if m.far is None:
        return False
    s = np.arange(0, m.g.length+.01, .5)
    p = sh.get_coordinates(sh.line_interpolate_point(m.g, s))
    return np.abs(city.land.height(p)-floor(city.land, m)(s)).max() < COVER and not crossed(city, m)


def paved(m, shape, name):
    """The street or path of a tunnel as a surface like in the open."""
    way = Feature(m.get('way'), m.g, {a: b for a, b in m.p.items() if a not in ('tunnel', 'layer', 'level', 'half', 'way')})
    surface = osm_surface(way)
    return [] if surface is None else [Feature(name, area_only(shape.intersection(surface.g)), dict(surface.p, priority=20))]


def covered(land, m):
    """The part of an opening that has ground above it, from its mouth inward. The map can start a tunnel early."""
    base, size = floor(land, m), m.g.length
    s = np.arange(0, size+.01, .5)
    high = land.height(sh.get_coordinates(sh.line_interpolate_point(m.g, s)))-base(s) > COVER
    if not high.any():
        return None
    a, b = s[high][0], s[high][-1]
    if m.far is not None:
        # A tunnel from end to end can lie open for a part, such as between two railways. The longest cover counts.
        edge = np.flatnonzero(np.diff(np.r_[False, high, False]))
        n = np.argmax(edge[1::2]-edge[::2])
        a, b = s[edge[2*n]], s[edge[2*n+1]-1]
    # The face takes up to a metre of the lattice.
    a, b = max(0, a-1), min(size, b+1) if m.far is not None else size
    if m.far is None and a > SLACK or b-a < LEAST:
        return None
    if a == 0 and b == size:
        return m
    out = Mouth(m.id, substring(m.g, a, b), m.p)
    out.outside = sh.LineString([*substring(m.g, 0, a).coords[::-1], *m.outside.coords[1:]]) if a else m.outside
    out.far = m.far
    if b < size:
        out.far = sh.LineString([*substring(m.g, b, size).coords, *m.far.coords[1:]])
    return out


def cells(land, shape):
    """Lattice points inside a shape: rows and columns of land.h, and their positions."""
    x0, z0, x1, z1 = shape.bounds
    rows, cols = land.h.shape
    xx, zz = np.meshgrid(np.arange(max(int(x0)-1, terrain.X0), min(int(x1)+2, terrain.X0+cols)),
                         np.arange(max(int(z0)-1, terrain.Z0), min(int(z1)+2, terrain.Z0+rows)))
    on = sh.contains_xy(shape, xx, zz)
    return zz[on]-terrain.Z0, xx[on]-terrain.X0, np.column_stack((xx[on], zz[on])).astype(float)


def level(land, m):
    """Height of the ground over the tunnel, read past the blur at the open ends."""
    line, size = m.g, m.g.length
    last = size-BLUR if m.far is not None else size

    def height(points):
        points = np.atleast_2d(points)
        s = sh.line_locate_point(line, sh.points(points))
        at = np.clip(s, min(BLUR, size/2), max(last, size/2))
        shift = sh.get_coordinates(sh.line_interpolate_point(line, at))-sh.get_coordinates(sh.line_interpolate_point(line, s))
        return land.height(points+shift)
    return height


def beside(land, line, half):
    """Height of a roof over a trench that the streets have cut already, from the ground at both sides of it."""
    out = half+SEAL+.5

    def height(points):
        points = np.atleast_2d(points)
        s = np.clip(sh.line_locate_point(line, sh.points(points)), .05, line.length-.05)
        at = sh.get_coordinates(sh.line_interpolate_point(line, s))
        u = sh.get_coordinates(sh.line_interpolate_point(line, s+.05))-sh.get_coordinates(sh.line_interpolate_point(line, s-.05))
        n = np.column_stack((-u[:, 1], u[:, 0]))/np.linalg.norm(u, axis=1)[:, None]
        t = np.clip(((points-at)*n).sum(axis=1)/out, -1, 1)
        return (land.height(at-n*out)*(1-t)+land.height(at+n*out)*(1+t))/2
    return height


def reaching(city, f, m, start, half, meets):
    """The area of a roof that reaches the slabs at its ends, whatever their slant. None where it stands alone."""
    if not any(meets):
        return None
    line = substring(f.g, max(0, start-MEET*meets[0]), min(f.g.length, start+m.g.length+MEET*meets[1]))
    slabs = sh.union_all([d.g for d in city.crossings.near(line, 2*half)])
    whole = area_only(line.buffer(half, cap_style='flat', join_style='mitre').difference(slabs).buffer(-.02).buffer(.02, join_style='mitre'))
    return max(parts(whole), key=lambda g: g.intersection(m.g).length, default=None)


def upstairs(land, f, shape, height):
    """Whether a street runs over the opening at the level of the roof, not into it."""
    part = f.g.intersection(shape)
    if part.length < 1:
        return False
    p = sh.get_coordinates(part.segmentize(1.))
    return float(np.median(np.abs(land.height(p)-height(p)))) < .5


def roof(city, m, height, depth, wide, base=None, area=None, meets=(False, False), apart=()):
    """The slab over an opening as a crossing record, with the walls of the trench below it.

    `meets` tells at which ends another slab goes on, so that nothing stands between the two.
    The ways in `apart` lead down beside the slab, not over it."""
    line, half = m.g, m.get('half')+SHOULDER
    # Behind the end wall the ground slopes up over a metre, like beside the walls.
    a, b = np.array(line.coords[-2]), np.array(line.coords[-1])
    past = [b+(b-a)/np.linalg.norm(b-a)*(SEAL-SHOULDER)] if m.far is None else []
    shape = strip(sh.LineString([*line.coords, *past]), 0, line.length+9, half+SEAL-SHOULDER+.5)
    shape = area or shape
    over = [f for f in city.ways.near(shape) if f.get('highway') and f.id != m.get('way') and f.id not in apart and main_surface(f) and
            f.g.geom_type == 'LineString' and not f.g.is_ring and upstairs(city.land, f, shape, height)]
    # The register has no finish for the surface of a bridge.
    paving = [f.id[1:] for f in city.streets.near(shape) if municipal(f) is not None]
    u = np.subtract(line.coords[-1], line.coords[0])
    u = u/np.linalg.norm(u)
    ends = height(np.array([line.coords[0], line.coords[-1]]))
    axis = [*line.coords[0], *u, float(line.length), *ends.tolist(), 0.]
    # The surface has to reach the ends of the shape, which lie outside the straight axis.
    along = (sh.get_coordinates(shape)-line.coords[0])@u
    beyond = max(-along.min(), along.max()-line.length, 0)
    deck = span(m.id, m.get('name') or '', shape, axis, depth,
                paths(shape, city.streets, over, paving, grass=True), over, False, height, overhang=beyond)
    # Only the head above an open end needs a rail.
    head = line.interpolate(0), line.interpolate(line.length)
    for p in deck.p['rim']:
        p[3] = float(p[3] and (not meets[0] and sh.dwithin(head[0], sh.Point(p[0], p[2]), wide) or
                               m.far is not None and not meets[1] and sh.dwithin(head[1], sh.Point(p[0], p[2]), wide)))
    base = base or floor(city.land, m)

    def panel(a, b, s):
        y = height(np.array([a, b]))
        deck.p['walls'].append([[round(float(q), 3) for q in (p[0], h, p[1])] for p, h in zip((a, b), y)] +
                               [round(float(min(base(np.asarray(s, float))))-.3, 3)])
    s = np.linspace(0, line.length, max(2, int(np.ceil(line.length/3))+1))
    middle = sh.get_coordinates(sh.line_interpolate_point(line, s))
    along = np.gradient(middle, axis=0)
    out = np.column_stack((-along[:, 1], along[:, 0]))/np.linalg.norm(along, axis=1)[:, None]
    for side in (1, -1):
        edge = middle+out*side*half
        for i in range(len(s)-1):
            panel(edge[i], edge[i+1], s[i:i+2])
        # Beside an open end the head reaches down to the ground.
        for n in (0, -1) if m.far is not None else (0,):
            panel(edge[n], edge[n]+out[n]*side*(SEAL-SHOULDER), s[[n, n]])
    if m.far is None:
        panel(middle[-1]+out[-1]*half, middle[-1]-out[-1]*half, s[[-1, -1]])
    return deck


def taken(city, m):
    """Whether a tram or a mapped bridge stands where the mouth would open."""
    trench = strip(m.g, 0, m.g.length, m.get('half')+SHOULDER+.2)
    return (any(r.line.dwithin(trench, 3) for r in city.land.routes) or
            any(f.get('bridge') not in (None, 'no') and f.g.dwithin(trench, width(f, f.get('highway'))/2)
                for f in city.ways.near(trench, 12) if f.get('highway')))


def fitted(land, whole):
    """The mouth where the ground covers it, with its roof, floor and headroom. None without room for a tunnel."""
    m = covered(land, whole)
    if m is None:
        return None
    height, base = level(land, m), floor(land, m)
    s = np.arange(0, m.g.length+.1, 1.)
    room = float((height(sh.get_coordinates(sh.line_interpolate_point(m.g, s)))-base(s)).min())
    need = ROOM if kind(m) in ROADS and kind(m) != 'service' else LOW
    if room >= need+SLAB:
        return m, height, base, room
    if room < need+SLAB-LIFT:
        return None

    def head(points):
        s = np.clip(sh.line_locate_point(m.g, sh.points(np.atleast_2d(points))), 0, m.g.length)
        return np.maximum(height(points), base(s)+need+SLAB)
    return m, head, base, need+SLAB


def record(land, m, trench, base, room, half):
    """Keep the opening for the passes that come after the bake."""
    if not (heights := getattr(land, 'heights', None)):
        return
    tip = m.g.interpolate(min(1., m.g.length/2))
    row, col = round(tip.y)-terrain.Z0, round(tip.x)-terrain.X0
    end = m.g.length
    heights.openings.append(dict(
        id=m.id, way=m.get('way'), line=np.round(sh.get_coordinates(m.g), 2).tolist(), half=round(half, 2), room=round(float(room), 2),
        floor=np.round([float(base(0)), float(base(end))], 2).tolist(), above=OWNERS[heights.owner_at(row, col)],
        through=m.far is not None))
    heights.claim([(trench, OPENING)])


def bank(city, m, shape, height):
    """Ground that closes the gap beside a roof: rows, columns and heights.

    The survey lets a hill slope down beside a mouth, and a roof is level to its front. Ways, tracks and houses keep
    their ground."""
    area = shape.buffer(REACH)
    kept = [f.g.buffer(width(f, f.get('highway'))/2+.7) for f in city.ways.near(area)
            if f.get('highway') and f.id != m.get('way') and main_surface(f) and f.g.geom_type == 'LineString']
    kept += [line.buffer(m.get('half')+SHOULDER+.7) for line in (m.outside, m.far) if line is not None]
    kept += [f.g.buffer(3) for name in ('tracks', 'buildings') if getattr(city, name, None) is not None
             for f in getattr(city, name).near(area)]
    k, i, p = cells(city.land, area.difference(sh.union_all(kept)))
    if not len(k):
        return k, i, np.empty(0)
    y = height(p)-.05-FALL*np.maximum(0, sh.distance(shape, sh.points(p))-SIDE)
    free = (y > city.land.h[k, i]) & ~city.land.water[k, i]
    return k[free], i[free], y[free]


def dug(city, f, decks):
    """The trench of a short tunnel below a slab of `underpasses`, from mouth to mouth, where the survey shows only a dip.

    Returns the floor as a function of the distance, and the parts that need a roof of their own as mouths. None where
    the way is open already or has to stay shut."""
    land, half = city.land, width(f, f.get('highway'))/2
    ends = [leads(city.ways, g) for g in (f.g, sh.reverse(f.g))]
    trench = strip(f.g, 0, f.g.length, half+SHOULDER+.2)
    if (None in ends or f.g.length > THROUGH or any(r.line.dwithin(trench, 3) for r in land.routes) or
            getattr(city, 'buildings', None) is not None and city.buildings.touches(trench)):
        return None
    m = Mouth(f.id+THROUGHOUT, f.g, dict(f.p, half=half, way=f.id))
    m.outside, m.far = ends
    s = np.arange(0, f.g.length+.01, .5)
    p = sh.get_coordinates(sh.line_interpolate_point(f.g, s))
    high, base = land.height(p), floor(land, m)(s)
    if (high-base).max() < STEP or base.min() <= DRY:
        return None
    # The way dips below a slab that leaves too little room, no steeper than a street.
    slab, need, spots = np.zeros(len(s), bool), np.full(len(s), -np.inf), sh.points(p)
    for d in decks.near(trench):
        on = sh.dwithin(d.g, spots, .3)
        if not on.any():
            continue
        if not d.get('axis') or d.get('meshLevels'):
            return None
        need[on] = np.maximum(need[on], LOW-(grade(d.get('axis'), p[on])-d.get('depth')-base[on]))
        slab |= on
    # Whoever goes over the tunnel without a slab needs a roof. The rest can lie open.
    above = [w for w in city.ways.near(trench) if w.id != f.id and main_surface(w) and w.g.geom_type == 'LineString' and w.g.crosses(f.g)]
    if any(w.get('railway') in ('rail', 'subway', 'light_rail', 'tram') and not slab[np.argmin(sh.distance(w.g, spots))] for w in above):
        return None
    over = np.zeros(len(s), bool)
    for w in above:
        if w.get('highway'):
            # A roof cannot carry the stripes and islands of a crossing. See `underpasses.find`.
            at = np.argmin(sh.distance(w.g, spots))
            if not slab[at] and zebra(getattr(city, 'nodes', Layer([])), spots[at].buffer(width(w, w.get('highway'))/2)):
                return None
            over |= sh.dwithin(w.g, spots, width(w, w.get('highway'))/2) & ~slab
    need[over] = np.maximum(need[over], LOW+SLAB-(high-base)[over])
    dip = np.maximum(0, (need[:, None]-GRADE*np.abs(s[:, None]-s)).max(axis=0))
    if not slab.any() or max(dip[0], dip[-1]) > .1:
        return None
    base = base-dip
    roofs, edge = [], np.flatnonzero(np.diff(np.r_[False, ~slab & (high-base > COVER), False]))
    for a, b in zip(edge[::2], edge[1::2]-1):
        size, room = s[b]-s[a], float(np.median((high-base)[a:b+1]))
        crossed = over[a:b+1].sum() > 2
        if room >= LOW+SLAB and size >= (2 if crossed else LEAST):
            part = Mouth(f'{f.id}-mouth-{len(roofs)}', substring(f.g, s[a], s[b]), m.p)
            part.outside = sh.LineString([*substring(f.g, 0, s[a]).coords[::-1], *ends[0].coords[1:]]) if a else ends[0]
            part.far = sh.LineString([*substring(f.g, s[b], f.g.length).coords, *ends[1].coords[1:]]) if s[b] < f.g.length else ends[1]
            # The grading of the path opens a slit beside a slab. The roof closes it.
            near = int(MEET/.5)
            roofs.append((part, s[a], room, (bool(slab[max(0, a-near):a].any()), bool(slab[b+1:b+1+near].any()))))
        elif crossed:
            return None
    return (lambda at: np.interp(at, s, base)), roofs


def whole_way(city, f):
    """A tunnel as one opening from end to end. None without a street in the open at both ends."""
    m = Mouth(f.id, f.g, dict(f.p, half=width(f, f.get('highway'))/2, way=f.id))
    m.outside, m.far = (leads(city.ways, g) for g in (f.g, sh.reverse(f.g)))
    return None if m.outside is None or m.far is None else m


def prepare(city):
    """Open the mouths that the ground above leaves room for."""
    land, decks, floors, cuts, banks, trenches, opened, shut = city.land, [], [], [], [], [], [], 0
    for f in city.ways:
        # `find` keeps one of several tunnels side by side. A trench below a railway holds them all.
        if tunnel(f) and f.g.length <= THROUGH and f.id not in MODELLED | SHUT and BOUND.contains(f.g):
            m = whole_way(city, f)
            if m is not None and (base := cutting(city, m)):
                trenches.append((m, base))
    open_ways, through = {m.get('way') for m, _ in trenches}, set()
    for whole in city.mouths:
        if whole.id.endswith(THROUGHOUT) or whole.get('way') in open_ways:
            continue
        fit = fitted(land, whole)
        if fit is None:
            if lies_open(city, whole):
                floors += paved(whole, strip(whole.g, 0, whole.g.length, whole.get('half')+SHOULDER), whole.id+'-way')
            shut += 1
            continue
        m, height, base, room = fit
        half = m.get('half')
        trench = strip(m.g, 0, m.g.length, half+SHOULDER+.2)
        # The street in front of the wall belongs to the floor too.
        front = [strip(line, 0, 1.5, half+SHOULDER+.2) for line in (m.outside, m.far) if line is not None]
        k, i, p = cells(land, sh.union_all([trench, *front]))
        # Tram tunnels and authored places have models of their own.
        if (not len(k) or land.water[k, i].any() or city.crossings.touches(trench) or
                any(r.line.dwithin(trench, 3) for r in land.routes)):
            shut += 1
            continue
        deck = roof(city, m, height, round(max(SLAB, room-HIGH[kind(m) in ROADS]), 2), half+SEAL+.5)
        y = base(sh.line_locate_point(m.g, sh.points(p)))
        cuts.append((k, i, y))
        record(land, m, trench, base, room, half+SHOULDER+.2)
        banks.append(bank(city, m, deck.g, height))
        decks.append(deck)
        opened.append((m, base, deck))
        floors.append(Feature(m.id+'-floor', trench, dict(material=STONE, priority=19)))
        floors += paved(m, trench, m.id+'-way')
    for f in below(city):
        if f.id in open_ways:
            continue
        if not (found := dug(city, f, city.crossings)):
            m = whole_way(city, f)
            if m is not None and lies_open(city, m):
                floors += paved(m, strip(f.g, 0, f.g.length, m.get('half')+SHOULDER), f.id+'-way')
                open_ways.add(f.id)
            continue
        base, roofs = found
        half = width(f, f.get('highway'))/2
        trench = strip(f.g, 0, f.g.length, half+SHOULDER+.2)
        k, i, p = cells(land, trench)
        if not len(k) or land.water[k, i].any():
            continue
        cuts.append((k, i, base(sh.line_locate_point(f.g, sh.points(p)))))
        through.add(f.id)
        for m, start, room, meets in roofs:
            height = beside(land, m.g, half)
            deck = roof(city, m, height, round(max(SLAB, room-HIGH[kind(m) in ROADS]), 2), half+SEAL+.5, lambda s, start=start: base(s+start),
                        reaching(city, f, m, start, half+SEAL+.5, meets), meets)
            banks.append(bank(city, m, deck.g, height))
            decks.append(deck)
        floors.append(Feature(f.id+'-floor', trench, dict(material=STONE, priority=19)))
        floors += paved(Mouth(f.id, f.g, dict(f.p, way=f.id)), trench, f.id+'-way')
    for m, base in trenches:
        trench = strip(m.g, 0, m.g.length, m.get('half')+SHOULDER+.2)
        k, i, p = cells(land, trench)
        cuts.append((k, i, base(sh.line_locate_point(m.g, sh.points(p)))))
        # What the city paved beside the way stays.
        floors.append(Feature(m.id+'-floor', trench, dict(material=STONE, priority=BARE)))
        floors += paved(m, trench, m.id+'-way')
        if heights := getattr(land, 'heights', None):
            heights.claim([(trench, OPENING)])
    for n, (shape, k, i, y) in enumerate(between(city, trenches) if trenches else ()):
        cuts.append((k, i, y))
        floors.append(Feature(f'trench-{n}', shape, dict(material=STONE, priority=BARE)))
    houses = getattr(city, 'buildings', None)
    outlines = {f.id: f.g.simplify(.105) for floor in floors if houses is not None
                for f in houses.near(floor.g, 1.5)}
    above = {n: ground_around(land, g) for n, g in outlines.items()}
    # Only now, because a roof reads the ground above its neighbour too.
    for k, i, y in banks:
        land.put((k, i), np.maximum(land.h[k, i], y))
    for k, i, y in cuts:
        land.put((k, i), np.minimum(land.h[k, i], y))
    # A house with a corner over an opening stays on the ground that was there.
    city.open_ways = open_ways  # `roads.Painter` draws their lines like those of any street
    city.footings = {n: y for n, y in above.items() if (y[0]-ground_around(land, outlines[n])[0]).max() > .5}
    city.crossings = Layer([*city.crossings, *decks])
    city.surfaces = Layer([*city.surfaces, *floors])
    for deck in decks:
        for name in deck.get('members'):
            city.shore.by_way.setdefault(name, deck)
    # Imported here, because it builds on this module.
    from . import tunnel_rest
    more = tunnel_rest.prepare(city, opened, open_ways | through)
    city.counts['tunnel_mouths'], city.counts['tunnel_mouths_left'] = len(decks), shut
    return [*decks, *more]
