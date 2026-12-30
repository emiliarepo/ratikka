"""Stairs that climb from the ground to a bridge.

A stair on a slope lies on the ground, which `graded_streets` shapes. Where a bridge ends in the air, only a stair goes
on from it, and it needs a flight of its own. `road_decks` asks here how high such a bridge is when no end of it lies
on the ground.
"""
import numpy as np
import shapely as sh
from shapely.ops import substring

from .crossings import grade, traversable, walkway_width
from .geo import Feature, Layer, parts
from .layout import PAVE

SOURCE = 'stair'
PITCH = .36    # Climb of a mapped stair to a bridge for each metre of its length, landings included
SURE = 1.5     # Metres. A bridge that is this much too low for its stair was read wrongly
LONG = 8.      # A shorter stair says little about the height
RISE = .165    # of one step
AIR = 1.5      # A bridge end this far above the ground needs a flight
GRADES = .12, .85
WIDTH = 2.2
DEPTH = .3
ONTO = .5      # The last step can lie this far from the bridge
LEVEL = .3     # Slabs of one bridge differ less than this where they meet
INSIDE = .1    # and it reaches this far over its edge
STATION = 40.  # Metres. Closer to a platform for trains, the model of the station has the stairs
TRACK = 6.


def key(p):
    return round(p[0], 2), round(p[1], 2)


def is_stair(w):
    return (w.get('highway') == 'steps' and w.get('tunnel') in (None, 'no') and w.get('indoor') in (None, 'no') and
            w.get('area') != 'yes' and not w.g.is_ring and w.g.length > 1)


def upstairs(w):
    """A passage inside a house above its ground floor. The ground says nothing about its height."""
    floor = w.get('level', '0')
    return ((w.get('highway') == 'corridor' or w.get('indoor') not in (None, 'no')) and
            floor.replace('.', '', 1).isdecimal() and float(floor) >= 1)


def upward(w, node):
    """A stair as a line that ends at this node, and whether its mapper said that it climbs there."""
    line = w.g if key(w.g.coords[-1]) == node else sh.reverse(w.g)
    return line, w.get('incline') == ('up' if line is w.g else 'down')


def from_ground(ways, stair, top):
    """The mapped ascent starts on an ordinary path below a bridge."""
    if not is_stair(stair) or top not in (key(stair.g.coords[0]), key(stair.g.coords[-1])):
        return False
    line, up = upward(stair, top)
    bottom = key(line.coords[0])
    return up and any(b.get('highway') in ('footway', 'pedestrian', 'cycleway', 'path') and not traversable(b)
                      and bottom in (key(b.g.coords[0]), key(b.g.coords[-1])) for b in ways.near(sh.Point(bottom), .02))


def foot(land, line):
    """The ground in front of the lowest step."""
    p, q = (np.array(line.interpolate(s).coords[0]) for s in (0, min(2., line.length)))
    u = (p-q)/max(np.linalg.norm(p-q), .01)
    return float(np.median(land.height(p+u*np.linspace(0, 1.5, 4)[:, None])))


def stair_top(land, ways, node):
    """How high the longest stair up to a bridge end leads, or None."""
    lines = [line for w in ways.near(sh.Point(node), .02) if is_stair(w) and node in map(key, (w.g.coords[0], w.g.coords[-1]))
             for line, up in [upward(w, node)] if up and line.length >= LONG]
    if lines:
        line = max(lines, key=lambda g: g.length)
        return foot(land, line)+PITCH*line.length


def aloft(ways, land, w):
    """Whether a stair climbs to a bridge through the air, because the ground below it does not rise with it."""
    if not is_stair(w) or w.g.length < LONG:
        return False
    for node in (key(w.g.coords[0]), key(w.g.coords[-1])):
        line, up = upward(w, node)
        if (up and any(traversable(b) and node in (key(b.g.coords[0]), key(b.g.coords[-1])) for b in ways.near(sh.Point(node), .02)) and
                float(land.height([node])[0])-foot(land, line) < PITCH*line.length/2):
            return True
    return False


def width(w):
    return max(walkway_width(w), WIDTH) if w.get('width') is None else walkway_width(w)


def flight(name, line, low, high, wide, members):
    """The record of a flight with level treads, from the ground to the bridge."""
    count = max(2, int(np.ceil((high-low)/RISE)))
    at = np.linspace(0, line.length, count+1)
    y = np.round(np.linspace(low, high, count+1), 3)
    sides = [np.array([place(line, s, d) for s in at]) for d in (wide/2, -wide/2)]
    # A stair that turns back beside itself can overlap on the map.
    shape = sh.union_all([sh.MultiPoint([*sides[0][n:n+2], *sides[1][n:n+2]]).convex_hull for n in range(count)]).buffer(.01)
    if shape.geom_type != 'Polygon':
        return None
    tri = []
    for n in range(count):
        (a, b), (c, d) = sides[0][n:n+2], sides[1][n:n+2]
        # The riser stands at the lower edge of its tread.
        foot_, tread = y[n], y[n+1]
        for p, q, r in (((*a, tread), (*b, tread), (*d, tread)), ((*a, tread), (*d, tread), (*c, tread)),
                        ((*a, foot_), (*a, tread), (*c, tread)), ((*a, foot_), (*c, tread), (*c, foot_))):
            tri += [v for x, z, h in (p, q, r) for v in (round(float(x), 2), float(h), round(float(z), 2))]
    ends = np.array([place(line, s, 0) for s in (0, line.length)])
    u = ends[1]-ends[0]
    run = float(np.linalg.norm(u))
    # The railing follows the front of the steps. Nothing stands across the two ends.
    ring = [[*p, h, 1.] for p, h in zip(sides[0], y)]+[[*p, h, 1.] for p, h in zip(sides[1][::-1], y[::-1])]
    ring[count][3] = 0.
    ring.append([*ring[0][:3], 0.])
    ring[-2][3] = 0.
    rim = [[round(float(x), 2), round(float(h), 2), round(float(z), 2), rail] for x, z, h, rail in ring]
    return Feature(name, shape, dict(
        way=name, name='', source=SOURCE, meshLevels=True, ties=False, depth=DEPTH,
        axis=[*ends[0].round(2).tolist(), *(u/run).round(6).tolist(), round(run, 3), round(low, 3), round(high, 3), 0.],
        outline=np.asarray(shape.exterior.coords)[:-1].round(2).tolist(), rim=rim, members=members, faces=[[PAVE, name, tri]], supports=[], kinds=[PAVE]))


def place(line, s, d):
    """A point beside a line. Corners are cut evenly, so the steps in a bend are wedges."""
    p = np.array(line.interpolate(s).coords[0])
    a, b = (np.array(line.interpolate(np.clip(s+o, 0, line.length)).coords[0]) for o in (-.6, .6))
    u = (b-a)/max(np.linalg.norm(b-a), 1e-6)
    return p+d*np.array([-u[1], u[0]])


def height(deck, p):
    """The top of a slab at a point. A slab with levels of its own is not as straight as its axis."""
    if deck.get('meshLevels'):
        tri = np.concatenate([np.reshape(f[2], (-1, 3, 3)) for f in deck.get('faces')])
        flat = tri[:, :, [0, 2]]
        a, u, v = flat[:, 0], flat[:, 1]-flat[:, 0], flat[:, 2]-flat[:, 0]
        det = u[:, 0]*v[:, 1]-u[:, 1]*v[:, 0]
        level = np.abs(det) > 1e-6
        # The triangle that holds the point, or the one it is least far out of.
        tri, a, u, v, det = tri[level], a[level], u[level], v[level], det[level]
        d = np.asarray(p)-a
        s, t = (d[:, 0]*v[:, 1]-d[:, 1]*v[:, 0])/det, (u[:, 0]*d[:, 1]-u[:, 1]*d[:, 0])/det
        out = np.maximum.reduce([-s, -t, s+t-1, np.zeros(len(s))])*np.sqrt(np.abs(det))
        n = int(np.lexsort((-tri[:, :, 1].max(axis=1), out.round(3)))[0])
        s, t = np.clip(s[n], 0, 1), np.clip(t[n], 0, 1)
        return float(tri[n, 0, 1]+s*(tri[n, 1, 1]-tri[n, 0, 1])+t*(tri[n, 2, 1]-tri[n, 0, 1]))
    return float(grade(np.asarray(deck.get('axis'), float), np.atleast_2d(p))[0])


def onto(line, slab):
    """A stair up to the place where it comes onto a slab for good, a hand's breadth inside. Some end a little before it."""
    if not line.intersects(slab):
        line = sh.LineString([*line.coords, sh.shortest_line(line, slab).coords[-1]])
    ends = [line.project(sh.Point(g.coords[-1])) for g in parts(line.difference(slab)) if g.geom_type == 'LineString']
    stop = max(ends, default=0)
    cut = substring(line, 0, stop)
    if cut.length < 1:
        return cut
    p, q = np.array(cut.interpolate(cut.length-.5).coords[0]), np.array(cut.coords[-1])
    return sh.LineString([*cut.coords, q+(q-p)/np.linalg.norm(q-p)*INSIDE])


def at_station(ways, g):
    """Whether a stair belongs to a railway or Metro station."""
    return any(w.get('railway') == 'platform' and any(r.get('railway') in ('rail', 'subway') for r in ways.near(w.g, TRACK))
               for w in ways.near(g, STATION))


def flights(ways, land, decks):
    """A flight for every stair to a bridge end in the air."""
    out, openings, landings = [], {}, set()
    for w in ways:
        if not is_stair(w):
            continue
        ends = [key(w.g.coords[0]), key(w.g.coords[-1])]
        found = []
        for node in ends:
            on = [d for d in decks.near(sh.Point(node), ONTO) if d.get('axis')]
            y = max((height(d, node) for d in on), default=None)
            found.append((y, on) if y is not None and y-float(land.height([node])[0]) > AIR else None)
        # A flight can start under the main bridge and rise to a landing beside it.
        # Only the landing shares a mapped end with the stair.
        landing = False
        if all(found) and w.get('incline') in ('up', 'down'):
            top = int(w.get('incline') == 'up')
            if from_ground(ways, w, ends[top]) and any(
                    traversable(b) and not is_stair(b) and ends[top] in (key(b.g.coords[0]), key(b.g.coords[-1]))
                    for b in ways.near(sh.Point(ends[top]), .02)):
                found[1-top] = None
                landing = True
        if found.count(None) != 1:
            continue
        node, (high, on) = next(q for q in zip(ends, found) if q[1] is not None)
        # The slab is wider than its line, so the last step lies at its edge and not below it.
        line = upward(w, node)[0]
        # A wide bridge has several slabs, and the stair may come onto another one first.
        on += [d for d in decks.near(line) if d.get('axis') and d not in on and line.intersects(d.g) and
               abs(height(d, sh.shortest_line(line, d.g).coords[0])-high) < LEVEL and any(d.g.dwithin(o.g, ONTO) for o in on)]
        line = onto(line, sh.union_all([d.g for d in on]))
        if line.length < 1:
            continue
        tip = sh.Point(line.coords[-1])
        met = [d for d in on if d.g.dwithin(tip, .1)]
        high = max((height(d, line.coords[-1]) for d in met), default=high)
        low = foot(land, line)
        if not GRADES[0] <= (high-low)/line.length <= GRADES[1]:
            continue
        # Another deck already carries most of the stair.
        if sum(w.g.intersection(d.g).length for d in decks.near(w.g)) > .5*w.g.length:
            continue
        if at_station(ways, w.g):
            continue
        if (deck := flight(f'{SOURCE}-{w.id}', line, low, high, width(w), [w.id])) is not None:
            out.append(deck)
            across = line_across(line, width(w)/2-.1)
            for d in met:
                openings.setdefault(d.id, []).append(across)
                if landing:
                    landings.add(d.id)
    for ident, gaps in openings.items():
        d = decks.by_id[ident]
        if ident in landings:
            d.p['rim'] = landing_rail(d, decks)
        for across in gaps:
            d.p['rim'] = without_rail(d.get('rim'), across)
            if d.get('flanks'):
                d.p['flanks'] = [without_rail(side, across) for side in d.get('flanks')]
    return out


def landing_rail(deck, decks):
    """The landing can turn through a right angle. Any side away from the bridge needs a rail."""
    if deck.get('source') != 'road' or deck.get('kinds') != [PAVE]:
        return deck.get('rim')
    # A fitted shoulder often leaves many tiny edges at the corner. Use one run around the turn.
    ring = sh.get_coordinates(deck.g.exterior.simplify(.04)).round(2)
    rim = [[float(x), round(height(deck, (x, z)), 3), float(z), 1.] for x, z in ring]
    rim[-1][3] = 0.
    for other in decks.near(deck.g, .3):
        if other.id == deck.id or not other.get('axis'):
            continue
        p = sh.shortest_line(deck.g, other.g).coords[0]
        if abs(height(deck, p)-height(other, p)) < LEVEL:
            rim = without_rail(rim, other.g.buffer(.3))
    return rim


def line_across(line, half):
    """The width of the last step, just past its end."""
    a, b = (place(line, line.length, d) for d in (-half, half))
    return sh.LineString([a, b]).buffer(ONTO, cap_style='flat')


def without_rail(rim, gap):
    """The rim of a slab with its railing open where a stair arrives."""
    out = []
    for a, b in zip(rim, rim[1:]):
        side = sh.LineString([(a[0], a[2]), (b[0], b[2])])
        if not a[3] or side.length < .01 or not side.intersects(gap):
            out.append(a)
            continue
        inside = [side.project(sh.Point(p)) for p in sh.get_coordinates(side.intersection(gap))]
        s, e = min(inside), max(inside)
        for at, end, rail in ((0., s, 1.), (s, e, 0.), (e, side.length, 1.)):
            if end-at > .01:
                t = at/side.length
                out.append([*(round(a[n]+(b[n]-a[n])*t, 3) for n in range(3)), rail if end-at > .3 else 0.])
    return out+rim[-1:]


# Station-built links to public decks, in world metres. The south stair at Malmi
# turns across the cycleway to meet it (north-main.ts, across 2.05, along -77.9 to -81.4).
STATION_LINKS = {
    'w34939389': ((3534.317, -8962.343), (3531.954, -8959.761), 2.6, 24.45),
}


def open_station_links(decks, links=STATION_LINKS):
    """Keep the guard beyond the actual width and length of a level station landing."""
    changed = False
    for deck in decks:
        if deck.get('source') != 'road':
            continue
        for member in deck.get('members', ()):
            if member not in links:
                continue
            start, end, width, height = links[member]
            landing = sh.LineString([start, end]).buffer(width/2, cap_style='flat')
            rim = deck['rim']
            out = []
            for a, b in zip(rim, rim[1:]):
                if a[3] and max(abs(p[1]-height) for p in (a, b)) <= LEVEL:
                    out.extend(without_rail([a, b], landing)[:-1])
                else:
                    out.append(a)
            if out != rim[:-1]:
                deck['rim'] = out+rim[-1:]
                changed = True
    return changed


def stair_ends(ways, decks, point):
    """Only slabs whose mapped paths actually join this end of a flight."""
    adjacent = {b.id: b for b in ways.near(point, .02) if traversable(b) and not is_stair(b)
                and any(key(p) == key(point.coords[0]) for p in b.g.coords)}
    return [(d, adjacent[m]) for d in decks.near(point, ONTO) if d.get('axis') and d.get('source') == 'road'
            for m in d.get('members') if m in adjacent]


def open_joint(decks, joined, gap):
    """The width of a stair can span two slabs of the same walk."""
    members = {m for d, _ in joined for m in d.get('members')}
    for d in decks.near(gap):
        if d.get('source') != 'road' or members.isdisjoint(d.get('members')):
            continue
        d.p['rim'] = without_rail(d.get('rim'), gap)
        if d.get('flanks'):
            d.p['flanks'] = [without_rail(side, gap) for side in d.get('flanks')]


def stair_links(ways, land, decks, built):
    """Connect short mapped flights between two bridge walks, or a walk and a bank."""
    before, more = {}, []
    for w in ways:
        if not is_stair(w) or not traversable(w) or w.id in built or at_station(ways, w.g):
            continue
        ends = [stair_ends(ways, decks, sh.Point(w.g.coords[i])) for i in (0, -1)]
        if not any(ends):
            continue
        first, last = ends
        line = w.g
        if not last or first and height(first[0][0], line.coords[0]) > height(last[0][0], line.coords[-1]):
            line, first, last = sh.reverse(line), last, first
        slab = sh.union_all([d.g for d, _ in last])
        if first and any(d.id == e.id for d, _ in first for e, _ in last):
            continue
        if not first:
            # The bank itself can carry the stair. Its bridge still needs an opening.
            end = line.coords[-1]
            if abs(height(last[0][0], end)-land.height([end])[0]) < LEVEL:
                approach = substring(line, max(0, line.length-width(w)), line.length)
                open_joint(decks, last, approach.buffer(width(w)/2+.15))
                continue
            # Above a boardwalk the terrain may rise gently for a long way. Treads only cover the last bank.
            if w.get('bridge') != 'boardwalk':
                continue
        line = onto(line, slab)
        if line.length < .3:
            continue
        high = height(last[0][0], line.coords[-1])
        if not first:
            # From the boardwalk, the steepest sightline to the bank meets the
            # ground where the treads can stop without being buried farther down.
            runs = np.arange(line.length, 1., -1.)
            if not len(runs):
                continue
            points = sh.get_coordinates(sh.line_interpolate_point(line, line.length-runs))
            slope = (land.height(points)-high)/runs
            line = substring(line, line.length-runs[slope.argmax()], line.length)
        low = height(first[0][0], line.coords[0]) if first else foot(land, line)
        if first and high-low > GRADES[1]*line.length:
            # The slab can cover most of a short stair. Borrow the last steps from its lower landing.
            path = first[0][1].g
            if key(path.coords[-1]) != key(line.coords[0]):
                path = sh.reverse(path)
            run = max(width(w), (high-low)/GRADES[1]-line.length)
            if key(path.coords[-1]) != key(line.coords[0]) or run > path.length-1 or run > 3:
                continue
            line = sh.LineString([*substring(path, path.length-run, path.length).coords[:-1], *line.coords])
            low = height(first[0][0], line.coords[0])
        if not GRADES[0] <= abs(high-low)/line.length <= GRADES[1]:
            continue
        if low > high:
            line, low, high = sh.reverse(line), high, low
        step = flight(f'{SOURCE}-{w.id}', line, low, high, width(w), [w.id])
        if step is None:
            continue
        opening = line.buffer(width(w)/2+.15)
        open_joint(decks, first+last, opening)
        if first:
            # A walker starting on the shared patch must find the treads above the lower slab.
            before.setdefault(first[0][0].id, []).append(step)
        else:
            more.append(step)
    return [part for d in decks for part in [*before.get(d.id, ()), d]]+more


def stair_house(buildings, stair, foot, top, tracks):
    """Match only a small, unmeasured station shell enclosing the whole flight."""
    along = np.array([top.x-foot.x, top.y-foot.y])/stair.length
    for house in buildings.near(stair):
        if house.get('tyyppi') != 'Asemarakennus' or house.get('mesh_count') or not house.g.covers(stair):
            continue
        if any(track.distance(house.g) < 2 for track in tracks):
            continue
        local = (sh.get_coordinates(house.g)-[foot.x, foot.y]) @ np.array([[-along[1], along[0]], along])
        left, start = local.min(axis=0)
        right, end = local.max(axis=0)
        width, depth = right-left, end-start
        if 2.4 < width < 4 and depth < stair.length+2 and house.g.area > .94*width*depth:
            return dict(id=house.id, bounds=np.round([left, right, start, end], 2).tolist())


def service_stairs(ways, ground, decks, buildings):
    """A closed stair from a sheltered Metro island carries the end of its service bridge.

    Keep it out of the walking mesh. Only the foot is needed in addition to the slab axis.
    """
    for deck in decks:
        if deck.get('source') != 'road' or len(deck.get('members', ())) != 1:
            continue
        bridge = ways.by_id.get(deck.get('members')[0])
        if not bridge or bridge.get('access') != 'no' or bridge.get('highway') != 'footway' or bridge.get('bridge') != 'yes':
            continue
        x, z, u, v, length, *_ = deck.get('axis')
        ends = [sh.Point(x, z), sh.Point(x+length*u, z+length*v)]
        # The roof follows a single straight span. Both end frames need
        # room for their posts clear of the tracks below.
        if any(w.get('railway') in ('rail', 'subway') for end in ends for w in ways.near(end, 3)):
            continue
        for stair in ways.near(deck.g, ONTO):
            if not is_stair(stair) or stair.get('access') != 'no' or len(stair.g.coords) != 2:
                continue
            top, foot = sorted(map(sh.Point, stair.g.coords), key=deck.g.distance)
            if min(end.distance(top) for end in ends) > ONTO or foot.distance(deck.g) < 1 or stair.g.length < 3:
                continue
            if not any(w.get('railway') == 'platform' and w.get('shelter') == 'yes' for w in ways.near(foot, .1)):
                continue
            tracks = [w.g for w in ways.near(stair.g, TRACK) if w.get('railway') == 'subway']
            if not tracks or any(track.distance(stair.g) < 3 for track in tracks):
                continue
            # The platform edge stands about 80 cm above the ground between the rails.
            base = float(ground([foot.coords[0]])[0])+.8
            if AIR < height(deck, top.coords[0])-base <= stair.g.length*1.25:
                deck.p['serviceStair'] = [round(foot.x, 2), round(base, 2), round(foot.y, 2)]
                if house := stair_house(buildings, stair.g, foot, top, tracks):
                    deck.p['serviceHouse'] = house
                break


def prepare(city):
    """Give the stairs their flights once every bridge has its height."""
    ways = getattr(city, 'bridge_ways', city.ways)
    out = flights(ways, city.land, city.crossings)
    base = len(city.crossings)
    decks = stair_links(ways, city.land, city.crossings, {m for d in out for m in d.get('members')})
    service_stairs(ways, city.land.height, decks, city.buildings)
    city.crossings = Layer([*decks, *out])
    city.counts['bridge_stairs'] = len(city.crossings)-base
