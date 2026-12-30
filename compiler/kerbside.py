"""Fill the kerbs of finished tiles from Helsinki's own registers: parked cars, litter bins and bollards.

Cars stand in registered bays or along mapped parking kerbs, where the packed
ground is paved. Every car, bin and bollard keeps clear of rails, platforms,
crossings, house walls, doors and the lines that people and traffic follow.
"""
import argparse
from collections import Counter
import gzip
import json
from math import atan2, cos, floor, pi, sin

import numpy as np
import shapely as sh
from shapely.affinity import rotate, translate

from .geo import CACHE, GEODATA, OUT, T, Layer, compact, digest, osm, pack, points_at, read, write, xz
from .layout import (ASPHALT_CYCLE, ASPHALT_WALK, CAST_ROAD, CONCRETE, CURB, CYCLE, PATH_WIDTH, PAVE, ROAD, ROADSETTS,
                     ROAD_WIDTH, SETT, STONE, TRAM, main_surface)
from . import parking_surface
from .sources.traffic.extract import lanes
from .spread import spread
from .streetlamps import City, Spots, closer, read_tile

SOURCE = CACHE/'kerbside/kerbside.json'
# Bays that a car may use. Scooter racks, bans and motorcycle bays stay empty.
CARS = {'', 'henkilöauto, pakettiauto'}
LENGTH, WIDTH = 4.86, 1.90      # Largest bumpers and body in vehicles/cars/coachwork.ts.
MIRRORS = 2.25                  # Full width at the mirrors for passing traffic.
PITCH = 5.6                     # Leave about 75 cm between the longest cars.
ACROSS = 2.5                    # One bay at a right angle to it.
FULL = 7                        # Candidate street bays out of eight, before clearance checks.
LOT_FULL = 3                    # Out of four along the edge of a surface car park.
RAIL = 1.95                     # From a track's centre line to paintwork.
ZEBRA = 5.                      # The law's distance before a crossing, from its middle.
CARRIAGEWAY = (ROAD, ROADSETTS, CAST_ROAD)
# Many marked bays are paved with setts or slabs beside the asphalt.
PARKING = (*CARRIAGEWAY, SETT, CONCRETE, PAVE, STONE, ASPHALT_WALK, CURB)
KEPT_FREE = (CYCLE, ASPHALT_CYCLE, TRAM)
PASSING = 2.3                   # Two cars can still meet, from the centre line of a street.
ONE_WAY = 1.5
LANE = 1.4                      # Half a bus, from the line that traffic follows.
CYCLING = .6                    # Half a cyclist and some air, likewise.
STOP_SIGN = 12.                 # The law's distance from the sign of a bus or tram stop.
PLATFORM = 2.
CROSSING = 6.5                  # From the point on the centre line where a mapped crossing is.
OURS = ('bay:', 'ylre-bin:', 'ylre-bollard:', 'ylre-cabinet:', 'ylre-cover:', 'ylre-gully:')
GUESSED = 'offroute-car:'
BINS = ('roska-astia',)
BOLLARDS = ('metallipollari', 'kivipollari')


def parking_tags(pbf):
    """The extent's reduced street records omit side restrictions. Join the same PBF by way ID."""
    import osmium
    from .sources.osm.extract import TO_GK
    result, doors, hydrants = {}, [], []
    stream = osmium.FileProcessor(pbf, osmium.osm.NODE | osmium.osm.WAY)
    for way in stream.with_filter(osmium.filter.KeyFilter('highway', 'amenity', 'entrance', 'railway', 'emergency')):
        if way.is_node():
            if way.tags.get('emergency') == 'fire_hydrant':
                hydrants.append(TO_GK.transform(way.location.lon, way.location.lat))
            if way.tags.get('entrance') not in (None, 'no') or way.tags.get('railway') == 'subway_entrance':
                doors.append(TO_GK.transform(way.location.lon, way.location.lat))
            continue
        if way.tags.get('amenity') == 'parking':
            result['w'+str(way.id)] = dict(way.tags)
        elif tags := {k: v for k, v in way.tags if k.startswith('parking:')}:
            result['w'+str(way.id)] = tags
    return result, xz(doors) if doors else [], xz(hydrants) if hydrants else []


def allowed(tags, side):
    """Only explicit parallel parking, with a veto for bans and conditional restrictions."""
    keys = ('parking:'+side, 'parking:both', 'parking:lane:'+side, 'parking:lane:both')
    value = next((tags[k] for k in keys if k in tags), None)
    if value not in ('yes', 'parallel', 'lane', 'street_side', 'inline', 'on_street'):
        return False
    return unrestricted(tags, side)


def unrestricted(tags, side):
    for key, v in tags.items():
        fields = key.split(':')
        if ('left' if side == 'right' else 'right') in fields:
            continue
        if ('orientation' in fields and v != 'parallel' or 'restriction' in fields or 'conditional' in fields
                or v in ('no', 'no_stopping', 'no_parking', 'private', 'loading_only', 'disabled', 'customers', 'residents', 'permit')):
            return False
    return True


def lane_places(way, tags):
    """Sample both kerbs separately, leaving the ends of the street open."""
    for side, sign in (('right', 1), ('left', -1)):
        if not allowed(tags, side):
            continue
        for n, at in enumerate(np.arange(7.5, way.g.length-7., PITCH)):
            key = f'bay:{way.id}:{side}:{n}'
            if digest(key) % 8 >= FULL:
                continue
            a, p, b = points_at(way.g, [at-2, at, at+2])
            if np.linalg.norm(b-a) < 3.95:
                continue
            yield p, atan2(b[1]-a[1], b[0]-a[0]), key, sign


def at_edge(street, p, heading, sign):
    """Find the first edge of the continuous carriageway in the finished tile."""
    normal = np.array([-sin(heading), cos(heading)])*sign
    along = np.array([cos(heading), sin(heading)])
    # At a bend or a stepped raster edge, the shallowest section limits the whole car.
    distance = 10.
    for offset in (0., -LENGTH/2, LENGTH/2):
        for d in np.arange(0., distance, .25):
            q = p+offset*along+d*normal
            block = street.block(q)
            if block is None:
                return
            if block.at(*q)[2] not in CARRIAGEWAY:
                if d < 3.25:
                    return
                distance = d
                break
    if distance < 10.:
        return p+(distance-WIDTH/2-.25)*normal


def parking_rows(way, tags):
    """Perpendicular rows along the straight kerbs of mapped surface car parks."""
    if (tags.get('parking') != 'surface' or tags.get('access') not in (None, 'yes', 'permissive')
            or any(tags.get(k) not in (None, 'yes', 'permissive') for k in ('motor_vehicle', 'motorcar', 'vehicle'))
            or any('conditional' in key for key in tags)
            or tags.get('location') in ('underground', 'rooftop') or not way.g.is_ring or not main_surface(way)):
        return
    area = sh.Polygon(way.g)
    if not area.is_valid or area.is_empty:
        return
    sh.prepare(area)
    edge = sh.orient_polygons(area).simplify(.25).exterior
    for j, (a, b) in enumerate(zip(edge.coords, edge.coords[1:])):
        d = np.subtract(b, a)
        length = np.linalg.norm(d)
        if length < 10:
            continue
        along = d/length
        inward = np.array([-along[1], along[0]])
        heading = atan2(inward[1], inward[0])
        for n, at in enumerate(np.arange(3., length-3., ACROSS)):
            key = f'bay:{way.id}:edge{j}:{n}'
            if digest(key) % 4 >= LOT_FULL:
                continue
            kerb = a+at*along
            # The whole bay and the manoeuvring aisle behind it must fit.
            if area.covers(footprint(kerb+5.25*inward, heading, 10., ACROSS)):
                yield kerb+2.7*inward, heading, key, None


def kind_of(material):
    """What a register row draws as. Ashtrays, recycling and movable barriers draw as nothing."""
    name = material.lower()
    if any(word in name for word in BINS):
        return 'bin'
    if any(word in name for word in BOLLARDS) and 'väliaikainen' not in name:
        return 'bollard'
    return None


def stalls(ident, setting, polygon):
    """The car places of one marked bay: middle, heading and a key that never changes."""
    box = polygon.minimum_rotated_rectangle
    if box.geom_type != 'Polygon' or box.area < 7:
        return
    a, b, c = (np.array(p) for p in list(box.exterior.coords)[:3])
    long, short = (b-a, c-b) if np.linalg.norm(b-a) >= np.linalg.norm(c-b) else (c-b, b-a)
    length, depth = np.linalg.norm(long), np.linalg.norm(short)
    middle = np.array(box.centroid.coords[0])
    along = long/length
    if along[0] < 0 or along[0] == 0 and along[1] < 0:
        along = -along          # The same bay is numbered the same way whatever corner it starts from.
    if setting.startswith('vino'):
        return
    right_angle = setting.startswith('kohtisuor') and depth >= LENGTH-.2
    # A single bay may be drawn as a short, deep box.
    if not right_angle and depth > 3.4:
        return
    pitch = ACROSS if right_angle else PITCH
    count = max(1, floor((length+.4)/pitch))
    if not right_angle and length < LENGTH+.3:
        return
    for n in range(count):
        p = middle+along*(n-(count-1)/2)*(length/count)
        heading = atan2(along[1], along[0])+(pi/2 if right_angle else 0)
        yield p, heading, f'bay:{ident}:{n}'


def along_street(roads, tags, p, heading):
    """Match the strip to the correct side of the nearest street."""
    if not roads:
        return False
    point = sh.Point(p)
    road = roads.nearest(point)
    if road.g.distance(point) > 10:
        return False
    at = road.g.project(point)
    a, b = points_at(road.g, [max(0., at-1), min(road.g.length, at+1)])
    dx, dz = b-a
    # A row across the street, or at a sharp bend, needs a marked direction.
    if abs(dx*cos(heading)+dz*sin(heading)) < .95*np.hypot(dx, dz):
        return False
    side = 'right' if (p[1]-a[1])*dx > (p[0]-a[0])*dz else 'left'
    return unrestricted(tags.get(road.id, {}), side)


def parking_strips(areas, register, hydrants):
    """Only long, narrow parking areas can stand in for parallel bays.

    An empty marked bay can be a loading place or a deliberate gap. Leave
    the entire marked register alone, including places without a car.
    """
    marked = sh.STRtree([sh.Polygon(xz(ring)).buffer(0) for *_, parts in register for ring in parts])
    hydrant_tree = sh.STRtree([sh.Point(p) for p in hydrants])
    for ident, material, ring in areas:
        if material not in parking_surface.SURFACES:
            continue
        polygon = sh.Polygon(xz(ring)).buffer(0)
        if polygon.is_empty:
            continue
        paint = polygon.buffer(.25)
        for p, heading, key in stalls(f'ylre-{ident}', '', polygon):
            if digest(key) % 8 >= FULL:
                continue
            shape = footprint(p, heading)
            if (paint.covers(shape) and not marked.query(shape, predicate='dwithin', distance=.5).size
                    and not hydrant_tree.query(shape, predicate='dwithin', distance=3.).size):
                yield p, heading, key, parking_surface.SURFACES[material]


def within_bay(lines, paint, p, heading):
    """Use the room on the kerb side of a wide bay when its centre crowds a moving lane."""
    spare = lines.spare(footprint(p, heading, width=MIRRORS))
    if -.9 < spare < 0:
        normal = np.array([-sin(heading), cos(heading)])
        # Leave room for centimetre packing and the rounded heading.
        for side in (1, -1):
            q = np.round(p+side*(.03-spare)*normal, 2)
            shape = footprint(q, round(heading, 3))
            if paint.covers(shape.buffer(.05)) and lines.spare(footprint(q, round(heading, 3), width=MIRRORS)) >= 0:
                return q
    return p


def footprint(p, heading, length=LENGTH, width=WIDTH):
    return translate(rotate(sh.box(-length/2, -width/2, length/2, width/2), heading, origin=(0, 0), use_radians=True), *p)


def followed(ways, modes):
    """The lines that street traffic of these kinds follows, by the rule of its own compiler."""
    for f in ways:
        if f.g.geom_type != 'LineString' or f.g.length < 1:
            continue
        for mode in modes:
            for sign, offset, *_ in lanes(f.p, mode):
                line = f.g if sign > 0 else f.g.reverse()
                # With z to the south, a positive offset is to the right.
                line = line.offset_curve(offset) if offset else line
                if not line.is_empty:
                    yield line


class Lines:
    """The lines that cars, buses and cyclists follow."""
    def __init__(self, ways):
        self.cars = sh.STRtree(list(followed(ways, ('car', 'bus'))))
        self.cycling = sh.STRtree(list(followed(ways, ('cycle',))))

    def spare(self, shape):
        """Metres that a thing here leaves beyond what traffic needs. Below zero it is in the way."""
        return min((d-need for tree, need in ((self.cars, LANE), (self.cycling, CYCLING))
                    for d in tree.query_nearest(shape, return_distance=True, all_matches=False)[1]), default=np.inf)


def by_the_kerb(lines, street, middle, survey):
    """Use the two surveyed kerbs separately. A narrow street may have room on only one side."""
    at = street.line.project(sh.Point(middle))
    (p,), (right,), (left_width,), (right_width,) = street.at([at])
    # Residential streets keep their class width in Roads. Use the actual asphalt for parking.
    ray = sh.LineString([p-10*right, p+10*right])
    road = survey.union(ray)
    if not road.is_empty:
        section = next((part for part in sh.get_parts(road.intersection(ray)) if part.distance(sh.Point(p)) < .01), None)
        if section is None:
            return
        edges = (sh.get_coordinates(section)-p) @ right
        left_width, right_width = -edges.min(), edges.max()
        if max(left_width, right_width) >= 10:
            return
    heading = atan2(-right[0], right[1])
    places = []
    for side, width in ((1, right_width), (-1, left_width)):
        if width < WIDTH:
            continue
        centre = np.round(p+side*right*(width-WIDTH/2), 2)
        yaw = round(heading+(pi if side < 0 and not street.oneway else 0.), 3)
        shape = footprint(centre, yaw)
        if not road.is_empty and not road.buffer(.02).covers(shape):
            continue
        spare = lines.spare(footprint(centre, yaw, width=MIRRORS))
        if spare >= 0:
            places.append((spare, centre, yaw))
    if places:
        return max(places, key=lambda spot: spot[0])[1:]


class Street:
    """What stands and moves around a place."""
    def __init__(self, city, ways, nodes):
        self.city = city
        self.lines = Lines(ways)
        self.platforms = sh.STRtree([f.g for f in ways if 'platform' in (
            f.get('public_transport'), f.get('highway'), f.get('railway'))])
        self.stops = sh.STRtree([f.g for f in nodes if f.get('highway') == 'bus_stop' or f.get('railway') == 'tram_stop'
                                 or f.get('public_transport') == 'platform'])
        self.crossings = sh.STRtree([f.g for f in nodes if f.get('highway') == 'crossing'])
        self.zebras = sh.STRtree([f.g for f in ways if 'crossing' in (f.get('footway'), f.get('cycleway'))])
        self.drives = sh.STRtree([f.g for f in ways if f.get('highway') == 'service' and main_surface(f)])
        self.road = Layer(f for f in ways if f.get('highway') in ROAD_WIDTH and main_surface(f))
        self.walk = Layer(f for f in ways if f.get('highway') in PATH_WIDTH and main_surface(f))
        self.cars, self.doors = Spots(), Spots()
        for f in nodes:
            if f.get('entrance') or f.get('railway') == 'subway_entrance':
                self.doors.add(f.g.x, f.g.y)

    def block(self, p):
        return self.city.block((floor(p[0]/T), floor(p[1]/T)))

    def things(self, p):
        """What else stands around, without what this pass puts there and the guesses it replaces."""
        return np.array([[q[1], q[3]] for b in self.blocks(p) for q in b.props
                         if q[0] != 'zebra' and not str(q[6]).startswith((*OURS, GUESSED))]).reshape(-1, 2)

    def blocks(self, p):
        i, k = floor(p[0]/T), floor(p[1]/T)
        near = (self.city.block((i+a, k+b)) for a in (-1, 0, 1) for b in (-1, 0, 1))
        return [b for b in near if b]

    def in_traffic(self, shape, p):
        """Whether anybody who passes on the road would touch it."""
        if any(lane.distance(shape) < LANE for b in self.blocks(p) for lane in b.lanes):
            return True
        if self.lines.spare(shape) < 0:
            return True
        return any(f.g.distance(shape) < (ONE_WAY if f.get('oneway') == 'yes' else PASSING)
                   for f in self.road.near(shape, PASSING) if f.get('highway') != 'service')

    def on_rails(self, shape, p, space):
        track = self.city.track
        reach = 6.
        rows = [self.city.tracks[track.query_ball_point(p, reach)][:, [0, 2]]] if track is not None else []
        rails = self.city.around((floor(p[0]/T), floor(p[1]/T))).rails
        rows.append(rails[np.abs(rails[:, [0, 2]]-p).max(axis=1) < reach][:, [0, 2]])
        near = np.concatenate(rows)
        return len(near) and sh.distance(sh.points(near), shape).min() < space

    def clear(self, shape, p, space):
        """Nothing built, planted or put up within `space`."""
        around = self.city.around((floor(p[0]/T), floor(p[1]/T)))
        if around.walls.query(shape, predicate='dwithin', distance=space).size:
            return False
        for points in (around.trees[:, :2], self.city.masts[:, [0, 2]], self.things(p)):
            near = points[np.abs(points-p).max(axis=1) < 5] if len(points) else points
            if len(near) and sh.distance(sh.points(near), shape).min() < space:
                return False
        return not (self.city.decks.query(shape, predicate='intersects').size
                    or self.city.platforms.query(shape, predicate='intersects').size)

    def car(self, p, heading, materials=PARKING):
        """Height of a car that may stand here, or why it may not."""
        shape = footprint(p, heading)
        c, s = cos(heading), sin(heading)
        heights = []
        for a in np.linspace(-LENGTH/2, LENGTH/2, 13):
            for b in np.linspace(-WIDTH/2, WIDTH/2, 6):
                q = p[0]+a*c-b*s, p[1]+a*s+b*c
                block = self.block(q)
                if block is None:
                    return 'outside the baked tiles'
                y, slope, material, blocked = block.at(*q)
                if material in (CYCLE, ASPHALT_CYCLE):
                    return 'on cycle paving'
                if blocked or y < .35 or slope > .13 or material not in materials:
                    return 'not on open street'
                heights.append(y)
        if max(heights)-min(heights) > .45:
            return 'not on open street'
        if self.doors.within(*p, 3.8):
            return 'by a door'
        if self.on_rails(shape, p, RAIL):
            return 'by the rails'
        if self.city.around((floor(p[0]/T), floor(p[1]/T))).zebras.query(
                shape, predicate='dwithin', distance=ZEBRA).size or self.crossings.query(
                shape, predicate='dwithin', distance=CROSSING).size or self.zebras.query(
                shape, predicate='dwithin', distance=ZEBRA).size:
            return 'by a crossing'
        if (self.platforms.query(shape, predicate='dwithin', distance=PLATFORM).size
                or self.stops.query(shape, predicate='dwithin', distance=STOP_SIGN).size):
            return 'by a stop'
        if self.in_traffic(footprint(p, heading, width=MIRRORS), p) or self.drives.query(
                shape, predicate='dwithin', distance=1.5).size:
            return 'in a traffic lane'
        if self.walk.touches(shape, .6):
            return 'on a walking route'
        if not self.clear(shape, p, .45):
            return 'against something'
        return float(np.mean(heights))

    def beside_cycleway(self, polygon, p, heading):
        """A raster edge can cut into a legal bay. Try only positions fully inside the marked polygon."""
        normal = np.array([-sin(heading), cos(heading)])
        for distance in (.1, .2, .3, .4):
            for side in (1, -1):
                q = np.round(p+side*distance*normal, 2)
                if polygon.covers(footprint(q, heading)):
                    y = self.car(q, heading)
                    if not isinstance(y, str):
                        return q, y
        return p, 'on cycle paving'

    def post(self, p, kind):
        """Height of a bin or a bollard that may stand here, or why it may not."""
        block = self.block(p)
        if block is None:
            return 'outside the baked tiles'
        y, slope, material, blocked = block.at(*p)
        if blocked or y < .35 or slope > .45 or material in KEPT_FREE or kind == 'bin' and material in CARRIAGEWAY:
            return 'not on open pavement'
        shape = sh.Point(p)
        if self.on_rails(shape, p, RAIL):
            return 'by the rails'
        if self.in_traffic(shape.buffer(.25), p):
            return 'in a traffic lane'
        # A bollard leaves a wheelchair half of the way on each side. A bin stands beside the way.
        if self.walk.touches(shape, .95 if kind == 'bin' else .6):
            return 'on a walking route'
        if self.doors.within(*p, 1.6):
            return 'by a door'
        if self.city.around((floor(p[0]/T), floor(p[1]/T))).walls.query(
                shape, predicate='dwithin', distance=.25).size or self.city.decks.query(
                shape, predicate='intersects').size:
            return 'against something'
        return y


def read_packed(path):
    with gzip.open(path) as stream:
        return json.load(stream)


def order(p):
    """Neighbours follow each other, so that few tiles stay open."""
    return floor(p[0]/T/4), floor(p[1]/T), floor(p[0]/T)


def utility_file(source):
    path = source.with_name('utilities.json')
    if not path.is_file():
        raise FileNotFoundError(f'{path} is missing. Run .venv/bin/python -m compiler.sources.kerbside.utilities')
    return path


def install(paths, cells, root, ways, nodes, source=SOURCE, workers=1, tags=None):
    """Rewrite the affected tiles in place and return what was placed or left out."""
    report, props, register = Counter(cover=0, gully=0, cabinet=0), {}, read(source)
    utilities = read(utility_file(source))
    city = City(root, cells, paths)
    street = Street(city, ways, nodes)

    def put(kind, p, y, yaw, ident):
        props.setdefault(f'{floor(p[0]/T)}_{floor(p[1]/T)}', []).append(
            [kind, round(float(p[0]), 2), round(float(y), 2), round(float(p[1]), 2), round(yaw, 3), 1., ident])
        report[kind] += 1

    hydrants = []
    if tags is None:
        pbf = GEODATA/'osm/Helsinki.osm.pbf'
        tags, doors, hydrants = parking_tags(pbf) if source == SOURCE and pbf.is_file() else ({}, [], [])
        for x, z in doors:
            street.doors.add(x, z)
    places, reserved, parallel = [], [], {}
    for ident, use, setting, polygons in register['bays']:
        if use not in CARS:
            reserved.extend(sh.Polygon(xz(ring)).buffer(0) for ring in polygons)
            report['bay for something else'] += 1
            continue
        for n, ring in enumerate(polygons):
            polygon = sh.Polygon(xz(ring)).buffer(0)
            if polygon.is_empty:
                continue
            paint = polygon.buffer(.35)
            for p, heading, key in stalls(f'{ident}.{n}', setting, polygon):
                # A bay that bends has corners of its box outside the paint.
                if paint.intersection(footprint(p, heading)).area < .97*LENGTH*WIDTH:
                    report['bay too bent or small'] += 1
                elif digest(key) % 8 >= FULL:
                    report['bay left free'] += 1
                else:
                    if not setting.startswith('kohtisuor'):
                        p = within_bay(street.lines, polygon, p, heading)
                        parallel[key] = polygon
                    places.append((p, heading, key, 0))
    reserved = sh.STRtree(reserved)
    for f in ways:
        if f.id not in tags or not main_surface(f):
            continue
        if f.get('highway') in ('residential', 'tertiary', 'secondary', 'unclassified') and not f.get('junction'):
            places.extend(lane_places(f, tags[f.id]))
        elif f.get('amenity') == 'parking':
            places.extend(parking_rows(f, tags[f.id]))
    # Existing bays and lanes have first pick. A strip must not move any of them.
    areas = source.with_name('parking.json')
    surfaces, strips = {}, {}
    if areas.is_file():
        # The area register is two-dimensional. Where a road bridge crosses
        # the bay it cannot tell us which level the space belongs to.
        bridges = sh.STRtree([f.g for f in ways if f.get('highway') in ROAD_WIDTH
                              and f.get('bridge') not in (None, 'no')])
        for p, heading, key, material in parking_strips(read(areas), register['bays'], hydrants):
            if bridges.query(footprint(p, heading, width=MIRRORS), predicate='intersects').size:
                continue
            if along_street(street.road, tags, p, heading):
                surfaces[key] = material
                places.append((p, heading, key, 0))
    places.sort(key=lambda r: (r[2] in surfaces, *order(r[0]), r[2]))
    occupied_bays = {}
    for p, heading, key, sign in places:
        if sign:
            p = at_edge(street, p, heading, sign)
            if p is None:
                continue
        p = np.round(p, 2)
        heading = round(heading, 3)
        y = None
        if key in parallel:
            y = street.car(p, heading)
            if y == 'on cycle paving':
                p, y = street.beside_cycleway(parallel[key], p, heading)
        shape = footprint(p, heading)
        if reserved.query(shape, predicate='intersects').size:
            continue
        i, k = floor(p[0]/6), floor(p[1]/6)
        # Keep a way out of each perpendicular bay, even on a narrow lot with two facing rows.
        aisle = None
        if sign is None:
            aisle = footprint(p+5*np.array([cos(heading), sin(heading)]), heading, 5., WIDTH)
        if any(shape.dwithin(other, .45) or gap is not None and shape.intersects(gap)
               or aisle is not None and aisle.intersects(other)
               for u in range(i-2, i+3) for v in range(k-2, k+3)
               for other, gap in occupied_bays.get((u, v), ())):
            report['bay marked twice'] += 1
            continue
        materials = CARRIAGEWAY if sign else PARKING
        if aisle is not None:
            materials = (*CARRIAGEWAY, CONCRETE, SETT)
        if y is None:
            y = street.car(p, heading, materials)
        if isinstance(y, str):
            report['car '+y] += 1
            continue
        if key in surfaces:
            patch = parking_surface.join(street, p, heading, PITCH, CARRIAGEWAY, PARKING)
            if patch is None:
                report['parking strip apart from road'] += 1
                continue
            strips.setdefault(key.rsplit(':', 1)[0], []).append((*patch, surfaces[key]))
        occupied_bays.setdefault((i, k), []).append((shape, aisle))
        street.cars.add(*p)
        # Most face the way that traffic on their side goes, and some do not.
        if not street.road:
            put('parked_car', p, y, heading, key)
            continue
        nearest = street.road.nearest(sh.Point(p))
        s = nearest.g.project(sh.Point(p))
        (ax, az), (bx, bz) = (nearest.g.interpolate(v).coords[0] for v in (max(0, s-1), s+1))
        dx, dz = bx-ax, bz-az
        if nearest.get('oneway') != 'yes' and (p[0]-ax)*-dz+(p[1]-az)*dx < 0:
            dx, dz = -dx, -dz
        if dx*cos(heading)+dz*sin(heading) < 0:
            heading += pi
        put('parked_car', p, y, heading, key)

    strips = parking_surface.finish(street, strips, CARRIAGEWAY, PARKING)
    posts = []
    for ident, material, e, n in register['points']:
        kind = kind_of(material)
        if kind:
            posts.append((tuple(map(float, xz([e, n]))), kind, f'ylre-{kind}:{ident}'))
    standing = dict(bin=Spots(), bollard=Spots())
    for p, kind, key in sorted(posts, key=lambda r: (*order(r[0]), r[2])):
        block = street.block(p)
        if block is None:
            report[f'{kind} outside the baked tiles'] += 1
            continue
        apart = 4. if kind == 'bin' else .9
        if closer(street.things(p), p, apart) or standing[kind].within(*p, apart) or street.cars.within(*p, 2.6):
            report[f'{kind} already there or in a bay'] += 1
            continue
        y = street.post(p, kind)
        if isinstance(y, str):
            report[f'{kind} {y}'] += 1
            continue
        standing[kind].add(*p)
        put(kind, p, y, 0., key)

    # Covers are flush with the road. Cabinets need the same free pavement as a bin,
    # plus a clear strip across the full width of their doors.
    occupied = Spots()
    for rows in props.values():
        for _, x, _, z, *_ in rows:
            occupied.add(x, z)
    for ident, kind, e, n in sorted(utilities, key=lambda row: (*order(xz(row[2:])), row[0])):
        p = tuple(map(float, xz([e, n])))
        block = street.block(p)
        if block is None or occupied.within(*p, 1.1 if kind == 'cabinet' else .7):
            continue
        y, slope, material, blocked = block.at(*p)
        if blocked or material not in PARKING or y < .35 or slope > .11:
            continue
        point = sh.Point(p)
        if city.decks.query(point, predicate='intersects').size or city.platforms.query(point, predicate='intersects').size:
            continue
        if not street.road.features:
            continue
        road = street.road.nearest(point)
        t = road.g.project(point)
        start, end = [road.g.interpolate(s) for s in (max(0, t-1), t+1)]
        yaw = atan2(end.y-start.y, end.x-start.x)
        if kind == 'cabinet':
            if isinstance(street.post(p, 'bin'), str) or street.cars.within(*p, 2.8):
                continue
            shape = footprint(p, yaw, .9, .4)
            if not street.clear(shape, p, .35) or street.walk.touches(shape, .9) or street.in_traffic(shape, p):
                continue
        elif street.on_rails(point, p, 1.35) or city.around(block.key).zebras.query(
                point, predicate='dwithin', distance=2).size:
            continue
        occupied.add(*p)
        put(kind, p, y, yaw, f'ylre-{kind}:{ident}')

    def rewrite(key):
        tile, count = read_tile(root, key), Counter()

        def keep(p):
            # A guessed car gives way where the city says where cars stand.
            if p[6].startswith(GUESSED) and street.cars.within(p[1], p[3], 25):
                count['guessed car replaced'] += 1
                return False
            return not p[6].startswith(OURS)
        kept = [p for p in tile['props'] if keep(p)]
        if len(kept) == len(tile['props']) and key not in props and key not in strips:
            return count
        if key in strips:
            parking_surface.surface(tile, strips[key], PARKING)
        tile['props'] = kept+sorted(props.get(key, []), key=lambda p: p[6])
        pack(root/'tiles'/f'{key}.rc', tile)
        count['tiles'] = 1
        return count
    for count in spread(rewrite, touched(cells, props), workers, chunk=16):
        report.update(count)
    return dict(sorted(report.items()))


def touched(cells, props):
    """Tiles that got something, and their neighbours, whose guessed cars may give way."""
    around = {f'{i+a}_{k+b}' for i, k in (map(int, key.split('_')) for key in props) for a in (-1, 0, 1) for b in (-1, 0, 1)}
    return [key for key in cells if key in around]


if __name__ == '__main__':
    argparse.ArgumentParser(description=__doc__).parse_args()
    meta = read(OUT/'city.json')
    result = install(read_packed(OUT/'paths.rc'), meta['cells'], OUT, *osm())
    meta['counts']['parked_car'] = meta['counts'].get('parked_car', 0)+result.get('parked_car', 0)
    write(OUT/'city.json', compact(meta))
    for name, count in result.items():
        print(f'{count:7} {name}')
