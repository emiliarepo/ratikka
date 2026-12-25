"""Streets over a path tunnel, where the survey shows only the trench.

The height model removes bridges, small ones over a path too. Mappers tag the
path below as a tunnel and leave the street as it is, so nothing puts the
street back over the gap. Each gap becomes a bridge way for `road_decks`, with
one outline for the street, its pavements and the strips between them.

East Pasila is built the other way round. Squares and walkways a storey up cover
the street, and there the survey shows only the lid. A street never climbs two
metres and drops again within a few steps, so each such bump is a lid. The street
runs on below it, and the bridges on top share one slab as large as the lid.
"""
import numpy as np
import shapely as sh
from shapely import affinity
from shapely.ops import substring

from .geo import BOUND, Feature, Layer, area_only, parts
from .layout import STONE, main_surface, osm_surface, width
from .suojatie import marked, veto

ROADS = ('motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'unclassified', 'residential', 'living_street',
         'busway', 'service')
PATHS = ('cycleway', 'footway', 'pedestrian', 'path')
DIP = .6      # The street sags at least this much
LIP = .25     # and the gap ends where it is back this close to its line
REACH = 26.   # Read the street this far to both sides
GAP = 13.     # Widest half of a gap. Longer ones are cuttings with a history of their own
# How far to read, the widest half and the least depth. The banks of a deep or slanting trench reach further out.
LOOKS = (REACH, GAP, DIP), (45., 26., 2.4)
JUMP = 2.     # A lid starts and ends with a face this high
FACE = 3.     # over this many metres in the survey
LID = 60.     # and is no longer than this along the street
SIDE = 14.    # The walls of the street stand at most this far from its middle
ALSO = 6.     # Where one street over a tunnel has a gap, the next one gets a slab this far to both sides at least
ROOM = 2.2    # if it lies this much above the ground at both mouths
HILL = 6.     # and no more than this, for then it runs over a hill
SHORT = 60.   # A longer tunnel runs through a hill
TOGETHER = 9. # Two streets this close over one tunnel share a slab


def kind(f):
    return (f.get('highway') or '').removesuffix('_link')


def crossing(f):
    return ((kind(f) in ROADS or kind(f) in PATHS) and main_surface(f) and f.get('area') != 'yes' and
            f.get('layer', '0') == '0' and f.get('covered') in (None, 'no') and not f.get('indoor') and
            f.g.geom_type == 'LineString' and not f.g.is_ring)


def tunnel(f):
    """Ways for people on foot or bikes, and short streets, that pass under another street."""
    return (f.get('tunnel') not in (None, 'no', 'building_passage') and
            (kind(f) in ROADS or kind(f) in PATHS) and not f.get('indoor') and f.g.length < 90)


def ahead(ways, f, end, reach=REACH):
    """The street past one end of a way, about this many metres."""
    line, seen, out = f.g if end else sh.reverse(f.g), {f.id}, []
    size = 0.
    while size < reach:
        tip, u = np.array(line.coords[-1]), np.subtract(line.coords[-1], line.coords[-2])
        best = None
        for g in ways.near(sh.Point(tip), .02):
            if g.id in seen or not crossing(g) or (kind(g) in ROADS) != (kind(f) in ROADS):
                continue
            for q in (g.g, sh.reverse(g.g)):
                v = np.subtract(q.coords[1], q.coords[0])
                turn = float(u@v)/max(np.linalg.norm(u)*np.linalg.norm(v), 1e-6)
                if np.hypot(*np.subtract(q.coords[0], tip)) < .02 and turn > .8 and (best is None or turn > best[0]):
                    best = turn, g.id, q
        if best is None:
            break
        _, name, line = best
        seen.add(name)
        out += line.coords[1:]
        size += line.length
    return out


def gap(land, line, at, half, reach, widest, least):
    """Where the survey leaves the level of a street around a crossing: start, end and depth. None without a dip."""
    s = np.arange(max(0, at-reach), min(line.length, at+reach)+.01, .5)
    p = sh.get_coordinates(sh.line_interpolate_point(line, s))
    q = sh.get_coordinates(sh.line_interpolate_point(line, np.minimum(s+.5, line.length)))
    u = q-sh.get_coordinates(sh.line_interpolate_point(line, np.maximum(s-.5, 0)))
    n = np.column_stack((-u[:, 1], u[:, 0]))/np.maximum(np.hypot(*u.T), .01)[:, None]
    h = np.stack([land.height(p+n*o*half) for o in (-.7, 0, .7)])
    # The banks of a trench are smeared, so read the street from a few metres outside.
    out = np.abs(s-at) > 9
    if min((s[out] < at).sum(), (s[out] > at).sum()) < 8:
        return None
    y = np.median(h, axis=0)
    keep = out.copy()
    for _ in range(4):
        a = np.polyfit(s[keep]-at, y[keep], 1)
        off = y-np.polyval(a, s-at)
        # The street never lies below its own trench, so low points are the ones to leave out.
        keep = out & (off > -LIP) & (off < 3*LIP)
        if min((s[keep] < at).sum(), (s[keep] > at).sum()) < 6:
            return None
    drop = np.polyval(a, s-at)-h.min(axis=0)
    mid = np.abs(s-at) < 2.5
    if drop[mid].max() < least:
        return None
    low = int(np.flatnonzero(mid)[drop[mid].argmax()])
    ends = []
    for step in (-1, 1):
        i = low
        while 0 < i < len(s)-1 and drop[i] > LIP:
            i += step
        if drop[i] > LIP or abs(s[i]-at) > widest:
            return None
        ends.append(float(s[i]))
    return (*ends, float(drop[mid].max()))


def crossed(ways, f, p, reach):
    """A street with what it leads to at both ends, and where on it a point lies."""
    before, after = ahead(ways, f, 0, reach), ahead(ways, f, 1, reach)
    line = sh.LineString([*before[::-1], *f.g.coords, *after])
    return line, line.project(p)


def beside(ways, land, t, f, half, p, slant):
    """The gap of a street over a tunnel that another street crosses with a gap. None where it is not above the mouths."""
    line, at = crossed(ways, f, p, REACH)
    wide = ALSO/np.sqrt(1-slant*slant)
    if t.g.length > SHORT or wide > GAP or not wide+6 < at < line.length-wide-6:
        return None
    s = at+np.r_[-wide-np.arange(0, 6.), wide+np.arange(0, 6.)]
    street = np.median(land.height(sh.get_coordinates(sh.line_interpolate_point(line, s))).reshape(2, -1), axis=1)
    mouths = []
    for end in (0, -1):
        tip, back = np.array(t.g.coords[end]), np.array(t.g.coords[1 if end == 0 else -2])
        mouths.append(np.median(land.height(tip+(tip-back)/max(np.linalg.norm(tip-back), .01)*np.arange(4, 11)[:, None])))
    if not ROOM < street.min()-max(mouths) or street.max()-min(mouths) > HILL:
        return None
    return f, half, substring(line, at-wide, at+wide), float(street.min()-max(mouths))


def zebra(nodes, shape):
    """Whether people cross the street on a marked crossing here."""
    return any(n.get('highway') == 'crossing' and marked(n) and not veto(n) for n in nodes.near(shape))


def find(ways, land, nodes=Layer([])):
    """Bridge ways for every gap and the outlines that hold those over one tunnel together."""
    spans, outlines = [], []
    for t in ways:
        if not tunnel(t) or not BOUND.contains(t.g):
            continue
        rows, rest = [], []
        for f in ways.near(t.g):
            if not crossing(f) or not f.g.crosses(t.g):
                continue
            for p in parts(f.g.intersection(t.g)):
                if p.geom_type != 'Point':
                    continue
                half = width(f, f.get('highway'))/2
                line, at = crossed(ways, f, p, REACH)
                a, b = (np.array(g.interpolate(g.project(p)+o).coords[0]) for g in (t.g,) for o in (-1, 1))
                c, d = (np.array(line.interpolate(at+o).coords[0]) for o in (-1, 1))
                if abs((b-a)@(d-c))/max(np.linalg.norm(b-a)*np.linalg.norm(d-c), .01) > .75:
                    continue
                for look in LOOKS:
                    line, at = crossed(ways, f, p, look[0])
                    if found := gap(land, line, at, half, *look):
                        rows.append((f, half, substring(line, *found[:2]), found[2]))
                        break
                else:
                    rest.append((f, half, p, abs((b-a)@(d-c))/max(np.linalg.norm(b-a)*np.linalg.norm(d-c), .01)))
        if not rows:
            continue
        # The survey smears a trench, and only one of two carriageways may sag enough to show it. Both lie over it.
        more = [row for f, half, p, slant in rest if (row := beside(ways, land, t, f, half, p, slant))]
        # A slab is a plain strip as wide as the lanes, and at a crossing the street has islands, corners and stripes.
        # Without a gap in the survey it stays on the ground there, and `tunnel_mouths` leaves the tunnel shut.
        if not any(zebra(nodes, g.buffer(half+.4, cap_style='flat')) for _, half, g, _ in more):
            rows += more
        made = []
        for f, half, g, _ in rows:
            tags = {k: v for k, v in f.p.items() if k in ('highway', 'name', 'lanes', 'oneway', 'surface', 'width')}
            # A gap can reach into the next way of the same street.
            along = [w.id for w in ways.near(g) if w.id != f.id and crossing(w) and w.g.intersection(g.buffer(.05)).length > 1]
            made.append(Feature(f'{f.id}-over-{t.id}-{len(made)}', g, dict(tags, bridge='yes', layer='1', over=t.id, along=along)))
        spans += made
        area = sh.union_all([m.g.buffer(r[1]+.4, cap_style='flat', join_style='mitre') for m, r in zip(made, rows)])
        # Strips between a street and its pavements lie on the same slab.
        area = area.buffer(TOGETHER/2, join_style='mitre').buffer(-TOGETHER/2, join_style='mitre')
        u = np.subtract(t.g.coords[-1], t.g.coords[0])
        u = u/max(np.linalg.norm(u), .01)
        for n, g in enumerate(parts(area_only(area))):
            outlines.append(Feature(f'slab-{t.id}-{n}', sh.LinearRing(g.exterior.coords),
                                    dict(man_made='bridge', layer='1', below=u.tolist(), tunnel=t.id)))
    return spans, outlines


def bumps(y, step):
    """Stretches of a profile between a face up and the next face down, as (first, last) sample of the raised part."""
    n = round(FACE/step)
    if len(y) <= n:
        return
    rise = y[n:]-y[:-n]
    up, down = np.flatnonzero(rise > JUMP), np.flatnonzero(rise < -JUMP)

    def middle(i, face):
        """Where the profile crosses the middle of the face that starts at a sample, and where the face ends."""
        j = i
        while j+1 < len(rise) and rise[j+1]*face > JUMP:
            j += 1
        half = (y[i]+y[j+n])/2
        return i+int(np.flatnonzero((y[i:j+n+1]-half)*face >= 0)[0]), j
    end = -1
    for i in up:
        if i <= end:
            continue
        a, end = middle(i, 1)
        after = down[down > end]
        if len(after) and (after[0]-end)*step < LID:
            b, end = middle(after[0], -1)
            if b > a:
                yield a, b


def lids(ways, land):
    """Stretches of street below a lid, and an outline for every lid that a bridge crosses."""
    covered, outlines, step = [], [], .5
    for f in ways:
        if not crossing(f) or f.g.length < 1.6 or not BOUND.contains(f.g):
            continue
        # Most streets show no face at all.
        s = np.arange(0, f.g.length+step, step)
        rise = land.height(sh.get_coordinates(sh.line_interpolate_point(f.g, s)))
        n = min(round(FACE/step), len(rise)-1)
        if np.abs(rise[n:]-rise[:-n]).max() < JUMP*.8 and f.g.length > 12:
            continue
        before, after = ahead(ways, f, 0), ahead(ways, f, 1)
        line = sh.LineString([*before[::-1], *f.g.coords, *after])
        start = sh.LineString([*before[::-1], f.g.coords[0]]).length if before else 0.
        s = np.arange(0, line.length+step, step)
        p = sh.get_coordinates(sh.line_interpolate_point(line, s))
        if not BOUND.contains(line):
            continue
        for a, b in bumps(land.height(p), step):
            if not start <= (s[a]+s[b])/2 <= start+f.g.length:
                continue
            g = substring(line, s[a], s[b])
            covered.append(Feature(f'{f.id}-lid-{len(covered)}', g, dict(street=f.id)))
            if kind(f) in ROADS and (shape := lid(ways, land, line, s[a], s[b])) is not None:
                u = np.subtract(g.coords[-1], g.coords[0])
                outlines.append(Feature(f'slab-{f.id}-{len(covered)}', sh.LinearRing(shape.exterior.coords), dict(
                    man_made='bridge', layer='1', below=(u/max(np.linalg.norm(u), .01)).tolist(), tunnel=f.id, lid=True)))
    # A path along the edge of a cut can read like this too. It needs the street's lid or a bridge above it.
    tops = Layer(outlines)

    def roofed(f):
        return kind(ways.by_id[f.get('street')]) in ROADS or any(
            sh.Polygon(o.g).intersects(f.g) for o in tops.near(f.g.envelope, SIDE)) or any(
            o.get('bridge') not in (None, 'no') and o.g.crosses(f.g) for o in ways.near(f.g))
    return [f for f in covered if roofed(f)], outlines


def lid(ways, land, line, a, b):
    """The slab over a street between its two walls. None where no bridge crosses or no walls stand beside it."""
    over = [f for f in ways.near(substring(line, a, b)) if f.get('bridge') not in (None, 'no') and kind(f) and
            f.g.geom_type == 'LineString' and float(f.get('layer', '1').split(';')[0] or 1) > 0]
    if not over or any(o.get('man_made') == 'bridge' for f in over for o in ways.near(f.g)):
        return None
    out = np.arange(1, SIDE, .5)
    walls = []
    for at in (a-FACE, b+FACE):
        if not 0 < at < line.length:
            continue
        p, q = (np.array(line.interpolate(at+o).coords[0]) for o in (-.5, .5))
        n = (q-p)[::-1]*(-1, 1)/max(np.linalg.norm(q-p), .01)
        p = (p+q)/2
        y = float(land.height(p[None])[0])
        rows = []
        for side in (1, -1):
            wall = np.flatnonzero(land.height(p+n*side*out[:, None]) > y+JUMP)
            rows.append(out[wall[0]] if len(wall) else np.inf)
        walls.append(rows)
    left, right = np.min(walls, axis=0) if walls else (np.inf, np.inf)
    if not np.isfinite(left+right):
        return None
    g = substring(line, a, b)
    # Half a metre on the walls at both sides.
    shape = sh.union_all([g.buffer(side*(w+.5), cap_style='flat', join_style='mitre', single_sided=True)
                          for side, w in ((1, left), (-1, right))])
    shape = area_only(shape.buffer(.05, join_style='mitre'))
    shape = max(parts(shape), key=lambda q: q.area, default=None)
    return shape if shape is not None and shape.is_valid and shape.area > 4 else None


def hollow(slab):
    """The trench below a slab, open past both its long edges and closed at the two ends."""
    u, inner = np.array(slab.get('below')), slab.g.buffer(-.6, join_style='mitre')
    return sh.union_all([affinity.translate(inner, *(u*o)) for o in np.linspace(-2.2, 2.2, 5)])


def floors(city):
    """What lies below the slabs: the path itself, and paved slopes beside it."""
    # A bridge with an outline of its own is a large one, and the city's records describe the paving below it.
    known = Layer(Feature(w.id, sh.Polygon(w.g), {}) for w in city.ways if w.get('man_made') == 'bridge' and w.g.is_ring)

    def recorded(f):
        return any(k.g.intersection(f.g).area > f.g.area/2 for k in known.near(f.g))
    for f in city.underpass_slabs:
        shape, way = hollow(f), city.ways.by_id[f.get('tunnel')]
        if shape.is_empty or recorded(f):
            continue
        path = osm_surface(Feature(way.id, way.g, {k: v for k, v in way.p.items() if k not in ('tunnel', 'layer', 'level')}))
        yield Feature(f.id, shape, dict(material=STONE, priority=19))
        yield Feature(f'{f.id}-path', area_only(shape.intersection(path.g)), dict(path.p, priority=20))


def extend(city):
    """Keep the gaps of a city. `road_decks` lays the slabs and `graded_streets` carries the streets across."""
    spans, outlines = find(city.ways, city.land, getattr(city, 'nodes', Layer([])))
    covered, tops = lids(city.ways, city.land)
    city.covered = Layer(covered)
    paths = {f.get('tunnel') for f in outlines}
    outlines += tops
    city.underpasses = Layer(spans)
    city.underpass_slabs = Layer(Feature(f.id, sh.Polygon(f.g), f.p) for f in outlines)
    city.underpass_ways = paths
    city.counts['underpasses'] = len(outlines)-len(tops)
    city.counts['lids'] = len(tops)
    city.bridge_ways = Layer([*city.ways, *spans, *outlines]) if outlines else city.ways
