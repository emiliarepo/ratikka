"""Olympia passenger court above the South Harbour service road. See docs/track-evidence.md."""
import numpy as np
import shapely as sh

from .geo import Feature, Layer
from .landings import Patch, ease
from .layout import CONCRETE, CYCLE, PAVE, ROAD, SETT, STONE
from .suojatie import direction, stripes
from .vallila import frame, span

# Same axes as the municipal terminal model. u runs SE, v points inland.
ORIGIN = np.array([675.664, 990.428])
C, S = np.array([18.735, 25.411])/np.hypot(18.735, 25.411)
BASIS = np.array([[C, S], [-S, C]])
COURT = 'w327321393'
WEST = [(-106, 23.36), (-92.20, 29.30), (-87.65, 31.03), (-85.85, 31.16),
        (-84., 30.49), (-74.79, 24.02), (-61.02, 14.4), (-61.23, -.82)]
# Landing at the head of w128397983, two retaining walls either side of it.
HEAD = np.array([93.70, -4.97])
FOOT = np.array([98.07, -8.88])
RUN = np.linalg.norm(FOOT-HEAD)
DOWN = (FOOT-HEAD)/RUN
ACROSS = DOWN[::-1]*[-1, 1]
A, B = HEAD-4.65*ACROSS, HEAD+2.15*ACROSS
D, E = FOOT-4.65*ACROSS, FOOT+2.15*ACROSS
EAST = [B, (75, 14.85), (68.08, 19.56), (65.29, 20.94)]
RETURN = [(104.48, -9.86), (109, -16.8), (114, -21.5)]
KEYS = ('w314694002', 'w314694003', 'w155133647')


def world(points):
    return ORIGIN + np.asarray(points)@BASIS


def local(points):
    return (np.asarray(points)-ORIGIN)@BASIS.T


def line(points):
    return sh.LineString(world(points))


def area(points):
    return sh.Polygon(world(points))


def upper(points):
    u, v = local(points).T
    # Fall into the drain along the pickup lane. No step at a door or crossing.
    return np.interp(u, [-112, -94, -83, -64, -40, 48, 68, 96],
                     [7.82, 8.10, 8.33, 8.75, 8.78, 8.64, 8.59, 8.64])-.005*v


def middle(points):
    u, v = local(points).T
    # Follow the fall of Ehrenströmintie across the outer end of the slab.
    fall = .34*ease((u-68)/13)*ease((99-u)/19)*ease((v+4)/17)
    y = upper(points)
    road = 6.28-.041*(u-98)+.037*(v+9)-fall
    # Transition along the triangulation strips. A transverse crest would
    # poke through the cycle lane between independently sliced surfaces.
    return y+ease((u-65.3)/9)*(road-y)


def steps(points):
    t = np.clip((local(points)-HEAD)@DOWN/RUN, 0, 1)
    return upper(points)*(1-t)+middle(points)*t


def _span(key, poly, height, layers, guards, direction=BASIS[0]):
    a, u, _, length = frame(poly, direction)
    axis = [*a, *u, length, *height(np.array([a, a+length*u])), 0.]
    pieces = []
    rest = poly
    for kind, source, shape in layers:
        pieces.append((kind, source, rest.intersection(shape)))
        rest = rest.difference(shape)
    pieces.append((PAVE, key, rest))
    deck = span(key, 'Olympiaranta', poly, axis, .46, pieces, [], True, height)
    rim = deck.p['rim']
    for p, q in zip(rim, rim[1:]):
        mid = sh.Point((p[0]+q[0])/2, (p[2]+q[2])/2)
        p[3] = int(guards.distance(mid)<.003)
    return deck


def _zebra(ways, road, width):
    walk = ways['w86573683'].g
    axis = ways[road].g
    node = walk.intersection(axis)
    along = direction(walk, node)
    across = direction(axis, node)
    centre = np.asarray(node.coords[0])
    offset = width*along/abs(across[0]*along[1]-across[1]*along[0])
    a, b = centre-offset, centre+offset
    side = 1.5*across
    footprint = sh.Polygon([a-side, b-side, b+side, a+side])
    return sh.union_all(stripes(sh.LineString([a,b]), across, along, footprint))


def _cycle(ways):
    """One cycle ribbon on the slab and the landward bank, including the exit."""
    segments = [ways[key].g for key in ('w86573676','w86573674','w86573687','w26692568')]
    path = sh.line_merge(sh.union_all(segments))
    if path.geom_type != 'LineString':
        raise ValueError('Check the Olympiaranta cycleway joins')
    window = area([(-150,0),(-87,0),(121,-26),(121,0),(72,41),(-43,49),(-150,36)])
    return path.buffer(1.37,quad_segs=4).intersection(window)


def _ties(ways):
    lane = _cycle(ways)
    # At u=-140 meet YLRE s41193 and s41192. Widen both edges gradually
    # towards the court, following the bend at s336583 beside the quay.
    joint = line([(-106, 20), (-106, 33)])
    lo, hi = sorted(local(sh.get_coordinates(lane.intersection(joint)))[:, 1])
    taper = area([(-140,18.01),(-134,18.85),(-125,20.60),(-116,23.00),(-106,lo),
                  (-106,hi),(-116,25.85),(-125,23.07),(-134,21.07),(-140,19.85)])
    lane = lane.difference(area([(-160,0),(-106.01,0),(-106.01,40),(-160,40)])).union(taper)
    walkway = area([(-140,15.21),(-134,15.96),(-125,17.97),(-116,20.54),(-106,23.1),
                    (-104,23.8),(-86,31.5),(-82,38),(-85,39.6),(-106,31.4),
                    (-116,27.57),(-125,23.92),(-134,21.07),(-140,19.85)])
    return [Feature(COURT+'-tie',walkway,dict(material=PAVE,priority=36)),
            Feature(COURT+'-cycling',lane,dict(material=CYCLE,priority=37))]


def _structures(ways):
    # The apron mesh samples a square around the doors. Continue its plane
    # inside M1, where the model's own wall ring closes the vestibule.
    lip = [(-45.65, -.82), (-45.65, -10.65), (-.4, -10.65)]
    south = [(81, -10.65), (84.3, -9.9), A]
    back = [(58, 24.3), (45, 26.1), (31, 31.8), (18, 32.6), (-58, 30),
            (-84, 40.1), (-106, 31.4)]
    poly = area([*WEST, *lip, (1, -12), (80, -12), *south, *EAST, *back])
    guards = sh.union_all([line(WEST), line(lip[1:]), line(south[1:]), line(EAST)])
    pickup = sh.union_all([ways[k].g.buffer(3.43, quad_segs=3) for k in
                           ('w327321390', 'w327321385', 'w1585895307')])
    exit_lane = ways['w31243936'].g.buffer(3.15, quad_segs=3)
    parking = sh.Polygon(ways['w31243938'].g)
    cycle = _cycle(ways)
    walk = area([(-58, 5), (45, 5), (53, 10), (60, 21), (55, 24),
                 (45, 10.1), (-56, 10.1)])
    # The terrain zebra is below the deck. Carry the crossing bars in
    # the material partitions so there is no coplanar overlay.
    parking_lines = [line([(u, 17.75), (u-3.5, 21.84)]).buffer(.055, cap_style='flat')
                     for u in np.arange(-33, 27, 3.3)]
    court = _span(COURT, poly, upper, [
        (PAVE, 'n3340614834', _zebra(ways, 'w327321390', 3.43).intersection(pickup)),
        (PAVE, 'n1006156557', _zebra(ways, 'w31243936', 3.15).intersection(exit_lane)),
        (PAVE, 'w31243938-lines', sh.union_all(parking_lines).intersection(parking)),
        (STONE, 'w28588837', walk),
        (CYCLE, 'w86573676', cycle),
        (SETT, 'w86573682', ways['w86573682'].g.buffer(1.04, quad_segs=2)),
        (ROAD, 'w327321390', pickup), (ROAD, 'w31243936', exit_lane),
        (ROAD, 'w31243938', parking),
    ], guards)
    # Two millimetres of overlap at both shared edges covers independent
    # RC triangle rounding at cuts along different axes.
    overlap = DOWN*.002
    stair = _span('w128397983', area([A-overlap, B-overlap, E+overlap, D+overlap]), steps, [],
                  sh.union_all([line([A, D]), line([B, E])]), DOWN@BASIS)
    # The bike path descends past the top of the stairs. It never follows
    # the truck lane into the portal. Tie it into the road below the flight.
    curb = [D, *RETURN]
    path = area([*EAST[::-1], E, *curb, (114, -9), (76, 24.3), (65.29, 23.5)])
    lane = cycle
    cycleway = _span('w128397984', path, middle, [
        (CYCLE, 'w26692568', lane), (ROAD, 'w80326996', ways['w80326996'].g.buffer(3.45)),
    ], line(curb))
    # Visible treads on the continuous, walkable flight. Keep this short
    # stair's wire envelope far away from H0434 and H0435.
    rows = []
    for t in np.linspace(0, 1, 16):
        xy = world([A+t*(D-A), B+t*(E-B)])
        rows.append(np.column_stack((xy[:, 0], steps(xy), xy[:, 1])).round(3).tolist())
    stair.p.update(kansi=[], flanks=[], bankSteps=[rows])
    return court, stair, cycleway


def _walls(city, court, stair, cycleway):
    def panels(deck, points, sample, bottom=1.35, solid=True):
        for a, b in zip(points, points[1:]):
            endpoints = world([a, b])
            pair = np.column_stack((endpoints[:, 0], sample(endpoints), endpoints[:, 1]))
            deck.p['walls'].append([*pair.round(3).tolist(), bottom])
            if solid:
                city.kansi_blocks.append(sh.LineString(endpoints).buffer(.2, cap_style='square'))

    panels(court, [*WEST[:-1], (-61, 13.35)], upper)
    panels(court, [(-61, 6.25), WEST[-1]], upper)
    panels(court, [(-45.65, -10.65), (-.4, -10.65)], upper)
    panels(court, [(84, -9.9), A], upper)
    panels(court, [(-61, 13.35), (-36, 13.05), (0, 12.35), (77, 12),
                   B], upper)
    panels(court, EAST, upper, 5.65, False)
    panels(stair, [A, D], steps)
    panels(stair, [B, E], steps)
    # Recess the portal wall behind the cantilever at D to clear w155133647.
    panels(cycleway, [E, *RETURN], middle)
    # Columns on the seaward side, away from service traffic and both mouths.
    for u in range(-54, 76, 9):
        x, z = world([u, 3.8])
        y = upper(np.array([[x, z]]))[0]
        court.p['supports'].append([x, y, z, C, S, True])
        city.kansi_blocks.append(sh.Point(x, z).buffer(.69, quad_segs=4))


def _grade(land):
    p = Patch(land, (561, 856, 798, 1112))
    u, v = local(p.pts).T
    # Bank the subterranean shoulder *behind* the wall, below the slab.
    # A distance field keeps the metre lattice bounded at the mitres.
    bank = area([(-130, 16.4), *WEST[:-1], (-61, 13.35), (0, 12.35),
                 (77, 12), B, E, (104.48, -9.86), (130, -31.5), (130, -66), (-130, -66)])
    offset = np.maximum(0, p.distance(bank).ravel()-.48)
    quay = np.interp(u, [-125, -65, 0, 65, 115], [1.93, 2.08, 2.37, 2.46, 2.14])
    quay += np.clip((-v-10)/26, 0, 1)*(2.40-quay)
    quay += .009*np.clip(v+40, -7, 9)
    road = middle(p.pts)
    high = upper(p.pts)
    # Match the adjoining street at the landward edge.
    shoulder = np.where(u>64, road, high)
    # The cycleway comes off the slab at its NW end, above the lane.
    # Maintain a short, level bearing shelf behind each open joint. The
    # underside of the retaining walls encloses the remaining earth ramps.
    west = area([(-126, 19.5), (-108, 22.2), (-104, 22.2), (-90, 33), (-82, 34),
                 (-80, 43), (-126, 37)])
    east = area([(111, -12.1), (114, -15.85), (124, -22.1), (124, -14),
                 (110, 0), (108, -.5)])
    bearing = np.minimum(p.distance(west), p.distance(east)).ravel()
    # Extra clearance for the triangulated crest of the cycle lane.
    shelf = shoulder-.019-.032*ease((u-64)/4)*ease((77-u)/4)
    target = np.minimum(shelf, np.maximum(quay+.86*offset, shelf-.86*bearing))
    mask = ease((u+123)/15)*ease((122-u)/10)*ease((v+51)/9)
    inland = np.interp(u, [-115, -85, -69, -58, 42, 63, 76, 114, 122],
                       [33, 43, 44, 43, 35, 29, 26, -7, -13])
    mask *= ease((inland+4-v)/5)
    distance = np.minimum.reduce([route.tree.query(p.pts, distance_upper_bound=8)[0]
                                  for route in land.routes])
    mask *= ease((distance-6.)/1.65)
    p.blend(target.reshape(p.h.shape), mask.reshape(p.h.shape))
    # Ease the last few vertices where the surveyed eastern retaining
    # edge takes over. Never pull the seawall or an unedited street down.
    tie = ((u>113)&(v<-16)&(mask>0)).reshape(p.h.shape)&p.dry
    for _ in range(3):
        for axis in (0, 1):
            for step in (-1, 1):
                lower = np.roll(p.h, step, axis)
                high = tie & np.roll(p.dry, step, axis) & (p.h>lower+.94)
                p.put(np.where(high, lower+.94, p.h))


def prepare(city):
    """Call after ylitys and before rail protection, supports and tile compilation."""
    if not any(r.key == '2-0' for r in city.routes):
        return
    ways = city.ways.by_id
    if (ways[COURT].get('layer') != '1' or any(ways[k].get('tunnel') != 'yes' for k in KEYS)
            or ways['w39465623'].get('barrier') != 'retaining_wall'
            or ways['w128397983'].g.hausdorff_distance(line([HEAD, FOOT]))>.15):
        raise ValueError('Recheck Olympiaranta decks and service entrances')
    decks = _structures(ways)
    _walls(city, *decks)
    _grade(city.land)
    city.crossings = Layer([*city.crossings, *decks])
    floor = area([(-106, 22), (-87, 30), (-60, 14), (75, 13), (104, -10),
                  (115, -21), (109, -44), (-106, -44)])
    additions = [Feature(COURT+'-floor', floor, dict(material=CONCRETE, priority=22))]
    for key in (*KEYS, 'w155133654', 'w128604557', 'w1109235195', 'w128398077'):
        lane = ways[key].g.buffer(2.85, quad_segs=3).intersection(floor)
        additions.append(Feature(key+'-quay', lane, dict(material=ROAD, priority=23)))
    city.surfaces = Layer([*city.surfaces, *additions, *_ties(ways)])
    city.counts['surfaces'] = len(city.surfaces)
