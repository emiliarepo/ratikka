"""Kuusitie turnback and Mannerheimintie as far as Nordenskiöldinkatu.

The YLRE edges belong to the street, independent of how many tram lines run
on it. See docs/track-evidence.md for the source records and inferred dimensions.
"""
from collections import defaultdict
from math import ceil, floor

import numpy as np
from scipy.ndimage import gaussian_filter
import shapely as sh
from shapely import LineString, Polygon
from shapely.ops import substring

from .geo import Feature, Layer, T, area_only, digest, parts, points_at
from .landings import Patch, ease
from .layout import (ASPHALT_CYCLE, CURB, GRASS, PAVE, SETT, SHRUB, SOIL,
                     TRAM, main_surface, width)
from .railcross import at_grade

# Surveyed strip IDs, in order from the loop. The short island at Jalavatie
# sits between the two stretches of grass pavers.
TURF = ('s48812', 's48811')
MEDIAN = ('s245559', *TURF, 's512414', 's48792', 's444465', 's48791')
GUARDS = {
    'H0137': ('w328733249',),
    'H0136': ('w328439987',),
    'H0135': ('w328439988',),
    'H0134': ('w328439984', 'w343439711'),
    'H0133': ('w328439985',),
}


def _grade(city):
    # Keep the little paved paths between the two islands continuous. Only
    # blend the footways in this triangle, leaving the nearby rock cuts alone.
    bounds = (-2447, -2836, -2409, -2796)
    p = Patch(city.land, bounds)
    region = sh.box(*bounds)
    cover = region.buffer(9)
    axis = sh.union_all([f.g.intersection(cover) for f in city.tracks.near(region,9)])
    stops = city.platforms.union(region, 6)
    pavement = sh.union_all([f.g for f in city.streets.near(region)
                             if f.get('paatyyppi') == 'Kevyt liikenne'])
    x, z = p.x, p.z
    edges = np.minimum.reduce([x-x.min(), x.max()-x, z-z.min(), z.max()-z])
    w = ease(edges/4) * ease((2.5-p.distance(pavement))/2.5)
    w *= ease((p.distance(axis)-6)/2) * ease((p.distance(stops)-2)/2)
    p.blend(gaussian_filter(p.h, 1.65), w)


def _trackway(city, add):
    """Keep the original reservation even when railcross has split its turf."""
    beds = [bed for bed in city.grass_beds if bed.id.removesuffix('-pavers') not in TURF]
    for key in (*TURF, 's512414'):
        f = city.streets.by_id[key]
        grass = key in TURF
        if f.get('materiaali') != ('Nurmikivi' if grass else 'Betonikivi'):
            raise ValueError(f'Recheck Mannerheimintie bed {key}')
        # Limit the paved exception to the paths across this particular bed.
        # Platform ways can extend beyond the ends of the compiled islands.
        cut = []
        for way in city.ways.near(f.g):
            kind = way.get('highway')
            if kind not in ('cycleway', 'footway', 'platform') or not at_grade(way):
                continue
            if way.g.intersection(f.g).length < .25:
                continue
            radius = 1.05 if kind == 'platform' else width(way, kind)/2
            g = way.g.buffer(radius).intersection(f.g)
            material = ASPHALT_CYCLE if kind == 'cycleway' and way.get('surface') != 'paving_stones' else PAVE
            cut.append(g)
            add(f'{key}/{way.id}', g, material, 16.8)
        islands = city.platforms.union(f.g, .35).buffer(.35).intersection(f.g)
        add(key+'/apron', islands, PAVE, 16.7)
        if not grass:
            add(key, f.g, PAVE, 16)
            continue
        g = f.g.difference(sh.union_all([islands, *cut]))
        # Clip Space.make_beds as well as both edge scans. Keep vegetation
        # off the whole reservation, including the centre of the double track.
        beds.append(Feature('meilahti/'+key, g, dict(material=GRASS)))
        add(key, g, GRASS, 16)
        add(key+'/sill', g.intersection(f.g.boundary.buffer(.35)), SETT, 16.1)
        # Seal beside the embedded rails, using one pair of physical axes
        # even where services 4 and 10 share the track.
        rails = sh.union_all([t.g for t in city.tracks.near(f.g)
                              if not t.get('operating') and at_grade(t)])
        collars = rails.buffer(.72).difference(rails.buffer(.34))
        add(key+'/channels', g.intersection(collars), TRAM, 16.2)
    city.grass_beds = Layer(beds)
    city.counts['grass_beds'] = len(beds)


def _frontages(city, window, streets, ways, add):
    walks = sh.union_all([f.g for f in streets if f.get('alueen_nimi') == 'Mannerheimintie'
                          and f.get('alatyyppi') == 'Erotettu jalkakäytävä'])
    # Close the missing toe of the pavement under the façades. Wider
    # residential setbacks get a lawn. Mapped gardens, drives, paths, parking
    # and road materials all have priority over both inferences.
    plots = sh.union_all([area_only(Polygon(f.g)) for f in ways
                          if f.get('landuse') == 'residential' and f.g.is_ring])
    verge = walks.buffer(7).intersection(window).intersection(plots)
    walls = city.buildings.union(verge, 3)
    add('verges', verge, GRASS, 1.2)
    add('footings', walks.buffer(3.2).intersection(walls.buffer(1.7)).intersection(window), PAVE, 1.5)

    # Surveyed lawn under the two poplars in the triangle. Retain the turf
    # right up to a flush stone edging, without putting shrubs on the ramps.
    for key in ('s90802', 's90803', 's90804'):
        lawn = city.streets.by_id[key].g
        add(key+'/rim', lawn.difference(lawn.buffer(-.24)), CURB, 13.2)
    # OSM records individual clumps within the municipal Suojavyöhyke lawn.
    lawn = sh.union_all([f.g for f in streets if f.get('alueen_nimi') == 'Suojavyöhyke'
                         and f.get('alatyyppi') == 'Nurmikko'])
    for f in ways:
        if f.get('natural') == 'scrub' and f.g.is_ring:
            add(f.id, lawn.intersection(area_only(Polygon(f.g))), SHRUB, 12.2)

    # Row plantings on the private side of the pavement. Leave the openings
    # for entrances and the municipal footway clear of the crowns.
    hard = sh.union_all([f.g for f in city.surfaces.near(window)
                         if f.get('road') or f.get('path')])
    avoid = hard.buffer(.57).union(walls.buffer(.75))
    for f in ways:
        if f.get('barrier') != 'hedge' or not main_surface(f):
            continue
        row = f.g.intersection(verge).difference(avoid)
        if row.length < 1:
            continue
        add(f.id, row.buffer(.42), SOIL, 3)
        for j, line in enumerate(parts(row)):
            if line.length < 1:
                continue
            pts = points_at(line, np.arange(.4, line.length-.25, 1.16))
            for k, ((x, z), y) in enumerate(zip(pts, city.land.height(pts))):
                seed = digest(f'{f.id}/{j}/{k}')
                city.meilahti_plants[floor(x/T), floor(z/T)].append(
                    [round(x, 2), round(float(y), 2), round(z, 2), .79 + .01*(seed % 18), 'bush', seed])


def _strips(city, window, streets, ways, add):
    """Emit short, single-owner strings. Every height is a ground contact."""
    def emit(kind, key, shape, spacing, minimum):
        for j, line in enumerate(parts(shape)):
            if line.geom_type != 'LineString' or line.length < minimum:
                continue
            line = line.simplify(.035)
            # Limit the reach of each tile's geometry; do not make a whole
            # block disappear when its midpoint tile leaves the near set.
            count = ceil(line.length/24)
            for k in range(count):
                run = substring(line, k/count, (k+1)/count, normalized=True)
                pts = sh.get_coordinates(run.segmentize(spacing))
                y = city.land.height(pts)
                coords = np.column_stack((pts[:, 0], y, pts[:, 1])).round(3).tolist()
                key2 = f'meilahti/{key}/{j}/{k}'
                x, z = run.centroid.coords[0]
                city.meilahti[floor(x/T), floor(z/T)].append([kind, key2, coords])
                if kind == 'guard':
                    g = run.buffer(.062, cap_style='flat')
                    wall = [key2, [np.asarray(g.exterior.coords)[:-1].round(3).tolist()]]
                    a, b, c, d = g.buffer(1).bounds
                    for i in range(floor(a/T), floor(c/T)+1):
                        for m in range(floor(b/T), floor(d/T)+1):
                            city.meilahti_walls[i, m].append(wall)

    road = sh.union_all([f.g for f in streets if f.get('alueen_nimi') == 'Mannerheimintie'
                         and f.get('alatyyppi') == 'Ajorata']).intersection(window)
    tracks = sh.union_all([f.g.intersection(window) for f in city.tracks.near(window)
                           if not f.get('operating') and at_grade(f)])
    islands = city.platforms.union(window)
    cross = sh.union_all([f.g.intersection(window) for f in ways if at_grade(f)
                          and (f.get('footway') == 'crossing' or f.get('cycleway') == 'crossing'
                               or f.get('highway') == 'footway' and f.g.intersects(tracks))])
    drives = sh.union_all([f.g for f in streets if f.get('alatyyppi') == 'Tonttiliittymä'])
    breaks = sh.union_all([cross.buffer(2.45), islands.buffer(.28), drives.buffer(.25)])
    openings = breaks.union(tracks.buffer(1.83))
    # The asphalt reservation runs flush with the road where a raised
    # kerb would foul the car body, notably on departure from H0132.
    flush = tracks.buffer(1.82).difference(tracks.buffer(1.03)).difference(breaks)
    # Use the edges where two actual YLRE areas meet. Never outline an
    # entire bounding box, a side street opening or a pedestrian crossing.
    margin = road.buffer(.055)
    for f in streets:
        if f.get('alueen_nimi') != 'Mannerheimintie':
            continue
        if f.id in MEDIAN or f.get('alatyyppi') in (
                'Erotusalue', 'Erotettu pyörätie', 'Erotettu jalkakäytävä', 'Koroke'):
            edge = f.g.boundary.intersection(margin)
            if f.id in MEDIAN:
                add(f.id+'/gutter', f.g.boundary.buffer(.35), SETT, 5)
                line = sh.line_merge(edge.intersection(flush))
                emit('line', f.id+'/edge', line, .8, 2.5)
            rim = sh.line_merge(edge.difference(openings))
            emit('kerb', f.id, rim, 1.45, 2.2)
            add(f.id+'/kerb', rim.buffer(.12, cap_style='flat'), CURB, 17)
        if f.get('alatyyppi') == 'Juuristoritilä' and .8 < f.g.area < 3:
            emit('grate', f.id, LineString(f.g.exterior), 2.1, 2)

    # Lane positions and dash spacing are estimates. Restrict them to the
    # actual paved lanes, avoiding junction boxes and crossing stripes.
    joins = sh.union_all([f.g for f in ways if at_grade(f) and
                          f.get('highway') in ('primary', 'secondary', 'residential')
                          and f.get('name') != 'Mannerheimintie'])
    safe = road.buffer(-1.28).difference(joins.buffer(6)).difference(cross.buffer(3))
    for f in ways:
        if (f.get('name') != 'Mannerheimintie' or f.get('highway') != 'primary'
                or f.get('lanes') not in ('2', '3') or f.get('oneway') != 'yes'
                or not at_grade(f)):
            continue
        for offset in ((0,) if f.get('lanes') == '2' else (-1.52, 1.52)):
            line = f.g.offset_curve(offset) if offset else f.g
            if line.geom_type != 'LineString':
                continue
            for i, start in enumerate(np.arange(2, line.length-3, 9)):
                dash = substring(line, start, start+3)
                if safe.covers(dash):
                    emit('dash', f'{f.id}/{offset}/{i}', dash, .76, 2.95)

    # OSM guards are sometimes drawn through the platform itself. Take the
    # length from OSM and follow the compiled back of the boarding island.
    clear = cross.buffer(2.3).union(tracks.buffer(2.1))
    for code, ids in GUARDS.items():
        platform = city.platforms.by_id[code]
        p = np.asarray(platform.get('points'))
        rim = LineString(p[:, [0, 2]] + p[:, [4, 3]]*[-1, 1] *
                         (1.51+platform.get('width'))*platform.get('side'))
        guard = sh.union_all([city.ways.by_id[key].g for key in ids])
        line = substring(rim, 2.6, rim.length-2.6).intersection(guard.buffer(1.05))
        emit('guard', code, line.difference(clear), 2.15, 1.4)
    for key in ('w328733249', 'w58577103'):
        # The long Kuusitie rail continues past the platform along the
        # return curve. Leave the crossing and the end ramps open.
        line = city.ways.by_id[key].g.difference(islands.buffer(2))
        emit('guard', key, line.difference(clear), 2.15, 1.4)


def prepare(city):
    routes = {route.key: route.line for route in city.routes if route.key in ('3-1', '3-0')}
    if not routes:
        return
    window = sh.union_all([substring(routes['3-1'], 0, 1085),
                           substring(routes['3-0'], -1270, routes['3-0'].length)]).buffer(43)
    streets, ways = city.streets.near(window), city.ways.near(window)
    city.meilahti = defaultdict(list)
    city.meilahti_walls = defaultdict(list)
    city.meilahti_plants = defaultdict(list)
    # A network-wide crossing pass can already have retained a partial
    # surface. Replace just these two remnants, including the edge scan.
    replaced = {key+'-pavers' for key in TURF}
    surfaces = [f for f in city.surfaces if f.id not in replaced]

    def add(key, g, material, priority):
        if g.area > .01:
            surfaces.append(Feature('meilahti/'+key, area_only(g), dict(
                priority=priority, material=material, path=material in (PAVE, ASPHALT_CYCLE))))

    _grade(city)
    _trackway(city, add)
    _frontages(city, window, streets, ways, add)
    _strips(city, window, streets, ways, add)
    city.surfaces = Layer(surfaces)
    city.counts['surfaces'] = len(surfaces)


def detail(city, raw):
    key = raw['i'], raw['k']
    if key in getattr(city, 'meilahti', {}):
        raw['meilahti'] = city.meilahti[key]
    if key in getattr(city, 'meilahti_walls', {}):
        raw['walls'] = [*raw['walls'], *city.meilahti_walls[key]]
    if key in getattr(city, 'meilahti_plants', {}):
        raw['plants'].extend(city.meilahti_plants[key])
