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

from .geo import BOUND, Feature, Layer, area_only
from .layout import GRASS, STONE, main_surface, metres, municipal, osm_surface, width
from . import terrain
from .underpasses import PATHS, ROADS, kind
from .vallila import paths, span

DEEP = 18.       # A long tunnel opens this far
THROUGH = 60.    # A shorter one opens from end to end
LEAST = 5.       # Nothing shorter than this looks like a tunnel
BLUR = 4.        # The survey smears the face above a mouth this far over the street
LOW = 2.1        # Least headroom on paths and driveways. Garages are no higher
ROOM = 3.7       # and on streets
HIGH = {True: 4.8, False: 3.}    # A hill with more to spare gets a thicker head instead
SLAB = .35       # The thinnest roof
COVER = 1.2      # Lower ground than this is no roof
SLACK = 8.       # The map can put a mouth this far in front of the hill
SHOULDER = .5    # From the edge of the street to the side wall
SEAL = 1.9       # The roof reaches past the wall, over the slope of the metre lattice
GRADE = .08      # A street keeps its grade under the hill, up to this
HOUSE = 1.5      # A tunnel stays closed this far in front of a house


class Mouth(Feature):
    """The open part of a tunnel from its mouth inward, with the street outside from the mouth outward."""
    __slots__ = ('outside', 'far', 'opens')


def tunnel(f):
    return (f.get('tunnel') not in (None, 'no', 'building_passage') and kind(f) in (*ROADS, *PATHS) and
            f.get('indoor') in (None, 'no') and f.get('area') != 'yes' and
            f.g.geom_type == 'LineString' and not f.g.is_ring and f.g.length >= LEAST)


def leads(ways, f):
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


def find(ways, houses, taken=()):
    """Every mouth on the map, one for each place. Tunnels in `taken` have an opening of their own."""
    rows, used = [], []
    # Where two tunnels start together, the widest and longest one is the entrance.
    for f in sorted((f for f in ways if tunnel(f) and f.id not in taken and BOUND.contains(f.g)),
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


def blurred(mouths, points, u):
    """Sections of a street that the survey mixes with the face above a tunnel mouth."""
    out = np.zeros(len(points), bool)
    for m in mouths:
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
        return lambda s: a+(b-a)*np.clip(s/m.g.length, 0, 1)
    return lambda s: a+slope*np.maximum(s, 0)


def strip(line, a, b, half):
    """A band along a line with square ends."""
    return area_only(substring(line, a, b).buffer(half, cap_style='flat', join_style='mitre'))


def lies_open(city, m):
    """Whether the survey shows a short tunnel as an open cutting, because it leaves out the bridge or railway above."""
    if m.far is None:
        return False
    s = np.arange(0, m.g.length+.01, .5)
    p = sh.get_coordinates(sh.line_interpolate_point(m.g, s))
    return (np.abs(city.land.height(p)-floor(city.land, m)(s)).max() < COVER and
            not any(f.get('highway') and main_surface(f) and f.g.crosses(m.g) for f in city.ways.near(m.g)))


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


def lower(f):
    """A way that the map puts in a tunnel or a storey down, so the ground is drawn without it."""
    return (not main_surface(f) and f.get('bridge') in (None, 'no') and f.get('tunnel') != 'building_passage' and
            kind(f) in (*ROADS, *PATHS) and kind(f) != 'steps' and f.get('indoor') in (None, 'no') and
            f.get('area') != 'yes' and f.g.geom_type == 'LineString' and not f.g.is_ring and f.g.length > 2)


def exposed(city, done=()):
    """Other short streets that lie in the open, such as one with a path on the railway bridge above it.

    A street that goes on at both ends, with the ground no higher between them, has nothing on top of it. Ground that
    carries a street of its own is no floor of the one below."""
    land = city.land
    for f in city.ways:
        if (not lower(f) or f.id in done or f.id in getattr(city, 'underpass_ways', ()) or f.g.length > THROUGH or
                not BOUND.contains(f.g)):
            continue
        ends = [leads(city.ways, g) for g in (f.g, sh.reverse(f.g))]
        if None in ends or any(over(w, f) for w in city.ways.near(f.g)):
            continue
        m = Mouth(f.id+'-open', f.g, dict(f.p, way=f.id))
        m.outside, m.far = ends
        s = np.linspace(0, f.g.length, max(3, int(f.g.length)+1))
        if (land.height(sh.get_coordinates(sh.line_interpolate_point(f.g, s)))-floor(land, m)(s)).max() < COVER:
            half = width(f, f.get('highway'))/2+SHOULDER
            # Above the greenery of the city survey, and below its paving.
            yield from (Feature(q.id, q.g, dict(q.p, priority=12.5)) for q in paved(m, f.g.buffer(half), m.id))


def over(w, f):
    """Whether the ground belongs to a street that crosses above. A path gives way to a road below it."""
    return (kind(w) in (ROADS if kind(f) in ROADS else (*ROADS, *PATHS)) and main_surface(w) and
            not metres(w.get('layer'), 0) > 0 and w.g.crosses(f.g))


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


def upstairs(land, f, shape, height):
    """Whether a street runs over the opening at the level of the roof, not into it."""
    part = f.g.intersection(shape)
    if part.length < 1:
        return False
    p = sh.get_coordinates(part.segmentize(1.))
    return float(np.median(np.abs(land.height(p)-height(p)))) < .5


def roof(city, m, height, depth, wide):
    """The slab over an opening as a crossing record, with the walls of the trench below it."""
    line, half = m.g, m.get('half')+SHOULDER
    # Behind the end wall the ground slopes up over a metre, like beside the walls.
    a, b = np.array(line.coords[-2]), np.array(line.coords[-1])
    past = [b+(b-a)/np.linalg.norm(b-a)*(SEAL-SHOULDER)] if m.far is None else []
    shape = strip(sh.LineString([*line.coords, *past]), 0, line.length+9, half+SEAL-SHOULDER+.5)
    over = [f for f in city.ways.near(shape) if f.get('highway') and f.id != m.get('way') and main_surface(f) and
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
        p[3] = float(p[3] and (sh.dwithin(head[0], sh.Point(p[0], p[2]), wide) or
                               m.far is not None and sh.dwithin(head[1], sh.Point(p[0], p[2]), wide)))
    base = floor(city.land, m)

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
    return (m, height, base, room) if room >= need+SLAB else None


def prepare(city):
    """Open the mouths that the ground above leaves room for."""
    land, decks, floors, shut = city.land, [], [], 0
    for whole in city.mouths:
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
        land.h[k, i] = np.minimum(land.h[k, i], y)
        decks.append(deck)
        floors.append(Feature(m.id+'-floor', trench, dict(material=STONE, priority=19)))
        floors += paved(m, trench, m.id+'-way')
    city.crossings = Layer([*city.crossings, *decks])
    done = {f.id.rsplit('-mouth-', 1)[0] for f in floors}
    city.surfaces = Layer([*city.surfaces, *floors, *exposed(city, done)])
    for deck in decks:
        for name in deck.get('members'):
            city.shore.by_way.setdefault(name, deck)
    city.counts['tunnel_mouths'], city.counts['tunnel_mouths_left'] = len(decks), shut
    return decks
