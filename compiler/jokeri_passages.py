"""Line 15 lower running levels and independent upper transport surfaces."""
import numpy as np
import shapely as sh
from shapely.ops import substring

from .crossings import grade, lanes, vector, walkway_width
from .geo import Feature, Layer
from .landings import Patch, ease
from .layout import GRASS, TRAM
from .road_decks import settle
from .terrain import project_rail
from .vallila import frame, span

# Design envelope above running level, including the contact and messenger.
CLEAR = 7.1
DEPTH = .65
ROOM = 4.6  # Under a bridge the wire hangs lower
HUMP = .02  # Rise of a bridge to its length. It starts to climb at four times this
WING = 4.5  # A mouth has a front wall this wide on both sides
BANK = np.arange(2., 7.1, .5)  # Metres past the end. Nearer, the survey smears the cut


def pairs(land):
    a, b = (land.jokeri.routes[k] for k in ('15-1', '15-0'))
    inv = land.jokeri_inventory
    for row in inv[a.key]:
        if row['kind'] not in ('tunnel', 'underpass'):
            continue
        mid = a.line.interpolate((row['start']+row['end'])/2)
        s = b.line.project(mid)
        other, = [r for r in inv[b.key] if r['kind'] == row['kind']
                  and r['start']-4 <= s <= r['end']+4]
        yield [(a, row), (b, other)]


def corridor(pair):
    """Sample both outer faces in common travel order, including boarding space."""
    (a, row), (b, back) = pair
    s = np.linspace(row['start'], row['end'], int(np.ceil((row['end']-row['start'])/3))+1)
    t = sh.line_locate_point(b.line, sh.points(a.pose(s)[:, [0, 2]]))
    t = np.interp(t, [t[-1], t[0]], [back['start'], back['end']])
    if np.any(np.diff(t) >= 0):
        raise ValueError(f"Unpaired section {row['ways']}")
    sides = []
    for (rail, _), stations in zip(pair, (s, t)):
        x, y, z, tx, tz = rail.pose(stations).T
        width = np.full(len(x), 3.45)
        for stop in rail.stops:
            edge = rail.jokeri_platforms[stop['code']]
            d = abs(stations-stop['s']-edge['midOffset'])-edge['length']/2
            width = np.maximum(width, (edge['width']+2.55)*ease((35-d)/22))
        sides.append(np.column_stack((x-tz*width, y, z+tx*width)))
    return sides


def floor(land, pair, area):
    patch = Patch(land, area.buffer(28).bounds)
    a, b = [project_rail(r, patch.pts) for r, _ in pair]
    level = np.where(a[0] < b[0], a[2], b[2])-.035
    # Keep the metre lattice flat through both portals and under the lining.
    weight = ease((4-patch.distance(area))/3)
    for (distance, s, _), (_, row) in zip((a, b), pair):
        gap = np.maximum(row['start']-s, s-row['end'])
        approach = ease((6-distance)/3)*ease((24-gap)/6)
        weight = np.maximum(weight, approach.reshape(weight.shape))
    patch.blend(level.reshape(patch.h.shape), weight)
    return Feature('bed-'+pair[0][1]['ways'][0], area, dict(material=TRAM, priority=20))


def front(land, sides):
    """Take the hillside away that comes through the front wall where a tunnel starts.

    One lattice cell behind the wall goes too, under the roof, or its slope would still end in front of it."""
    (left, right), inner = (side[0, ::2] for side in sides), sum(side[1, ::2] for side in sides)/2
    middle, reach = (left+right)/2, np.linalg.norm(left-right)/2+WING
    across = (left-right)/np.linalg.norm(left-right)
    out = np.array([across[1], -across[0]])
    out *= np.sign(out @ (middle-inner))
    patch = Patch(land, sh.Point(middle).buffer(reach+4).bounds)
    off = patch.pts-middle
    ahead, aside = off @ out, np.abs(off @ across)
    level = (sides[0][0, 1]+sides[1][0, 1])/2-.035+np.maximum(0, ahead-1.5)
    near = (ahead > -1.5) & (ahead < 5) & (aside < reach-.3)
    patch.blend(np.minimum(patch.h, level.reshape(patch.h.shape)), near.reshape(patch.h.shape))


def tunnel(city, pair, sides, area):
    from .jokeri_grade import terrain
    land = city.land
    if not hasattr(land, 'jokeri_cover'):
        land.jokeri_cover = terrain(land.jokeri)
    rail, row = pair[0]
    key = row['ways'][0]
    u = vector(substring(rail.line, row['start'], row['end']))

    def height(points):
        _, s, y = project_rail(rail, points)
        return np.maximum(y+CLEAR+DEPTH+.25, np.interp(s, rail.station, land.jokeri_cover[rail.key]))
    # Extend the cap beyond the wall to meet the uncut hillside.
    # A transverse apron would project a floating slab beyond each mouth.
    left, right = (side[:, ::2] for side in sides)
    spread = left-right
    margin = WING*spread/np.linalg.norm(spread, axis=1)[:, None]
    cap = sh.Polygon(np.vstack((left+margin, (right-margin)[::-1])))
    if not cap.is_valid or not cap.covers(area.buffer(-.05)):
        raise ValueError(f'Invalid cover over {key}')
    upper = [f for f in city.ways.near(cap) if not f.get('tunnel') and
             (f.get('railway') == 'rail' or f.get('highway') not in (None, 'platform'))
             and f.g.geom_type == 'LineString' and f.g.crosses(rail.line)]
    partitions = [(GRASS if source == 'infill' else kind, source, g)
                  for kind, source, g in lanes(cap, Layer([]), upper)]
    org, u, _, length = frame(cap, u)
    axis = [*org, *u, length, *height(np.array([org, org+u*length])), 0.]
    name = {'w687747591': 'Patterimäki', 'w1302561872': 'Huopalahti'}.get(key, key)
    model = span(key, name, cap, axis, DEPTH, partitions, upper, False, height)
    for vertex in model.p['rim']:
        vertex[3] = 0
    for side, offset in zip(sides, (margin, -margin)):
        # Seal the outside face where the design roof clears the hillside.
        outer = side[:, ::2]+offset
        ground = land.height(outer)
        crown = height(outer)
        for i in range(len(outer)-1):
            if np.max(crown[i:i+2]-ground[i:i+2]) > DEPTH:
                a, b = ([outer[j, 0], crown[j], outer[j, 1]] for j in (i, i+1))
                model.p['walls'].append([a, b, float(ground[i:i+2].min()-1)])
        top = side.copy()
        top[:, 1] = height(side[:, ::2])
        for a, b in zip(top, top[1:]):
            model.p['walls'].append([a.tolist(), b.tolist(), float(side[:, 1].min()-1)])
    for i in (0, -1):
        for edge, outer in ((left[i], left[i]+margin[i]), (right[i], right[i]-margin[i])):
            y = height(np.array([edge, outer]))
            model.p['walls'].append([[edge[0], y[0], edge[1]], [outer[0], y[1], outer[1]],
                                     float(sides[0][i, 1]-1)])
    front(land, sides)
    front(land, [side[::-1] for side in sides])
    model.p['lining'] = [np.column_stack((a[:,0], a[:,1]+CLEAR, a[:,2])).round(3).tolist()
                         for a in sides]
    return model


def banks(city, main, org, u, length):
    """Height of the ground past both ends of a bridge, on the street that goes on from it.

    Where another bridge goes on there is no ground to meet, so the other bank decides. Also tells which ends have a bank."""
    from .underpasses import ahead
    out = []
    for end, away in ((org, -1), (org+u*length, 1)):
        points = end+u*away*BANK[:, None]
        if not main.g.is_ring:
            k = int(np.hypot(*np.subtract(main.g.coords[-1], end)) < np.hypot(*np.subtract(main.g.coords[0], end)))
            tip = main.g.coords[-k]
            if any(f.id != main.id and f.get('highway') and f.get('bridge', 'no') != 'no' and
                   tip in (f.g.coords[0], f.g.coords[-1]) for f in city.ways.near(sh.Point(tip), .02)):
                out.append(None)
                continue
            way = ahead(city.ways, main, k)
            if way:
                line = sh.LineString([tip, *way])
                points = sh.get_coordinates(sh.line_interpolate_point(line, np.minimum(BANK, line.length)))
        out.append(float(np.median(city.land.height(points))))
    known = [y for y in out if y is not None] or [float(np.median(city.land.height(np.array([org, org+u*length]))))]
    return [known[0] if y is None else y for y in out], [y is not None for y in out]


def profile(ends, org, u, length, rails):
    """Axis of a bridge between its two banks. It rises, and then lifts its ends, only to clear the trams at `rails`,
    rows of (east, height, south)."""
    axis = [*org, *u, length, *ends, 0.]
    if len(rails):
        t = np.clip((rails[:, ::2]-org)@u/length, 0, 1)
        lack = rails[:, 1]+ROOM+DEPTH-grade(axis, rails[:, ::2])
        hump = 4*t*(1-t)
        axis[7] = float(np.clip((lack/np.maximum(hump, .05)).max(), 0, HUMP*length))
        rest = max(0., float((lack-hump*axis[7]).max()))
        axis[5] += rest
        axis[6] += rest
    return axis


def overhead(city, pair, area):
    refs = sorted({key for _, row in pair for key in row['ways']})
    ways = [city.ways.by_id[k] for k in refs]
    lines = [f for f in ways if f.get('area') != 'yes']
    shapes = [sh.Polygon(f.g) if f.get('area') == 'yes' else
              f.g.buffer(walkway_width(f)/2+.38, cap_style='flat', join_style='mitre')
              for f in ways]
    for poly in sh.get_parts(sh.union_all(shapes)):
        members = [f for f in lines if f.g.intersects(poly)]
        if not members:
            members = [f for f in ways if f.g.intersects(poly)]
        main = max(members, key=lambda f: f.g.length)
        direction = vector(main.g) if not main.g.is_ring else np.array([1., 0.])
        org, u, _, length = frame(poly, direction)
        rails = np.concatenate([np.column_stack((r.xy[:, 0], r.h, r.xy[:, 1]))[sh.contains_xy(poly.buffer(1.5), *r.xy.T)]
                                for r, _ in pair])
        dry = [False, False]
        if any(f.get('railway') in ('rail', 'subway') for f in members):
            # Trains and the metro have their own height, so their bridge stays level.
            level = float(np.median(city.land.height(np.array([org, org+u*length]))))
            level = max(rails[:, 1].max()+CLEAR+DEPTH if len(rails) else level, level)
            axis = [*org, *u, length, level, level, 0.]
        else:
            levels, dry = banks(city, main, org, u, length)
            axis = profile(levels, org, u, length, rails)
        model = span(main.id, main.get('name') or main.id, poly, axis, DEPTH,
                     lanes(poly, city.streets, members), members, True)
        model.p['wire'] = True  # The contact wire hangs below it
        # Keep the bearings outside both track and platform envelopes.
        for part in sh.get_parts(main.g.intersection(area.buffer(2.5))):
            if part.geom_type != 'LineString' or part.length < 5:
                continue
            for point in (part.coords[0], part.coords[-1]):
                if area.distance(sh.Point(point)) > 2.4:
                    model.p['supports'].append([point[0], float(grade(axis, np.array([point[:2]]))[0]), point[1], *u, True])
        yield model, dry


def ramp(city, member, k, area, level):
    """Raise a street that ends below the deck it leads to, at an even climb."""
    from .road_decks import CLIMB, RAMP, climb
    from .underpasses import ahead
    way = ahead(city.ways, member, k)
    if not way:
        return
    line = sh.LineString([member.g.coords[-k], *way])
    # Leave room for the bed and the cut beside it.
    if line.length < 6 or line.distance(area) < 2:
        return
    # The survey smears the last metres before the cut.
    bank = float(np.median(city.land.height(sh.get_coordinates(sh.line_interpolate_point(line, np.arange(4., 6.1, .5))))))
    if .05 < level-bank < RAMP:
        climb(city.land, substring(line, 0, (level-bank)/CLIMB+6), walkway_width(member), level)


def landings(city, model, area):
    """Tie an isolated upper road end to its mapped continuation on dry ground."""
    for key in model.get('members'):
        member = city.ways.by_id[key]
        kind = member.get('highway')
        if not kind or member.g.is_ring:
            continue
        for k in (0, 1):
            end = member.g.coords[-k]
            level = float(grade(model.get('axis'), np.array([end[:2]]))[0])
            point = sh.Point(end)
            links = [f for f in city.ways.near(point) if f.id != key and f.get('highway')
                     and end in (f.g.coords[0], f.g.coords[-1])]
            if len(links) != 1:
                ramp(city, member, k, area, level)
                continue
            link, = links
            if (link.get('highway') != kind or link.get('area') == 'yes'
                    or link.get('bridge') or link.get('tunnel') or link.g.length < 40):
                ramp(city, member, k, area, level)
                continue
            line = link.g if link.g.coords[0] == end else sh.reverse(link.g)
            approach = substring(line, 0, 40)
            radius = walkway_width(link)/2+1
            if approach.distance(area) < radius+5:
                ramp(city, member, k, area, level)
                continue
            # A large residual can indicate another level below a viaduct.
            xy = sh.get_coordinates(approach.segmentize(1))
            if np.max(abs(city.land.height(xy)-level)) > 2:
                continue
            patch = Patch(city.land, approach.buffer(radius+4).bounds)
            s = sh.line_locate_point(approach, sh.points(patch.pts)).reshape(patch.h.shape)
            weight = ease((40-s)/38)*ease((radius+4-patch.distance(approach))/4)
            patch.blend(level, weight)


def prepare(city):
    if not hasattr(city.land, 'jokeri'):
        return
    models, beds = [], []
    for pair in pairs(city.land):
        sides = corridor(pair)
        area = sh.Polygon(np.vstack((sides[0], sides[1][::-1]))[:, ::2])
        if not area.is_valid:
            raise ValueError(f"Invalid passage {pair[0][1]['ways']}")
        if pair[0][1]['kind'] == 'tunnel':
            models.append(tunnel(city, pair, sides, area))
        else:
            spans = list(overhead(city, pair, area))
            for model, dry in spans:
                landings(city, model, area)
                if any(dry):
                    # The survey smears the last metre of the bank into the cut.
                    settle(city.land, model, dry)
                models.append(model)
        beds.append(floor(city.land, pair, area))
    city.surfaces = Layer([*city.surfaces, *beds])
    city.crossings = Layer([*city.crossings, *models])
    # Space already rasterizes the shared Vallila wall and bearing schedule.
    city.vallila_blocks = list(getattr(city, 'vallila_blocks', ()))
    for model in models:
        for side in model.get('lining', []):
            city.vallila_blocks.append(sh.LineString(np.asarray(side)[:, ::2]).buffer(.45))
        for x, _, z, *_ in model.get('supports'):
            city.vallila_blocks.append(sh.Point(x, z).buffer(.8))
        city.shore.by_way.update(dict.fromkeys(model.get('members'), model))
