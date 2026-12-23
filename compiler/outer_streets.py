"""OSM street margins outside the original municipal city build."""
import shapely as sh

from .geo import BOUND, T, Feature, Layer, area_only, parts, minus
from .layout import (ASPHALT_CYCLE, ASPHALT_WALK, GRASS, GRAVEL, SHRUB, WOOD,
                     main_surface, width)
from .robust import square
from .spread import spread

CORE = sh.box(-24*T, -29*T, 37*T, 13*T)
STREETS = {'residential', 'living_street', 'unclassified', 'tertiary', 'secondary'}
WALKS = {'footway', 'cycleway', 'path', 'pedestrian'}


def level(f):
    return (main_surface(f) and all(f.get(k, '0') in ('0', '0.0') for k in ('layer', 'level'))
            and all(f.get(k, 'no') == 'no' for k in ('indoor', 'covered', 'construction')))


def reserve(f):
    """Include infrastructure without a painted OSM footprint."""
    kind = f.get('highway', '')
    road = kind.removesuffix('_link')
    if f.get('railway') in ('rail', 'tram', 'light_rail', 'subway', 'narrow_gauge', 'platform'):
        return 4
    if road in ('motorway', 'trunk', 'primary') or kind.endswith('_link') or not level(f):
        return width(f, kind)/2 + 3
    if f.get('waterway'):
        return 2
    if f.get('natural') == 'cliff' or f.get('barrier') not in (None, 'hedge', 'kerb'):
        return .7
    return 0


def exclusions(ways):
    for f in ways:
        if f.g.is_ring and (f.get('natural') in ('water', 'wetland') or
                            f.get('landuse') in ('railway', 'construction', 'industrial') or
                            f.get('amenity') == 'parking' or f.get('building') or
                            f.get('leisure') in ('pitch', 'playground', 'sports_centre')):
            yield Feature(f.id, area_only(sh.Polygon(f.g)), {})
        elif margin := reserve(f):
            yield Feature(f.id, f.g.buffer(margin, quad_segs=3), {})


def sidewalk(f):
    # Local z increases southward, so negative offsets are geographic left.
    tag = f.get('sidewalk')
    radius = width(f, f.get('highway'))/2
    for side, sign in [('left', -1), ('right', 1)]:
        if f.get('sidewalk:'+side, f.get('sidewalk:both', 'yes' if tag in (side, 'both') else 'no')) == 'yes':
            yield f.g.buffer(sign*(radius+1.9), single_sided=True, quad_segs=3)


def finish(f):
    surface = f.get('surface')
    if surface in ('unpaved', 'ground', 'woodchips', 'pebblestone'):
        return GRAVEL
    if surface == 'asphalt':
        return ASPHALT_CYCLE if f.get('highway') == 'cycleway' else ASPHALT_WALK


def union(shapes):
    polygons = list(shapes)
    return sh.union_all(polygons) if polygons else sh.Polygon()


def between(a, b, radius):
    # Grow back from the common band to both banks. The intersection alone
    # would leave a floating strip in the middle of a wider gap.
    if a.is_empty or b.is_empty:
        return sh.Polygon()
    band = a.buffer(radius, quad_segs=3).intersection(b.buffer(radius, quad_segs=3))
    return band.buffer(radius, quad_segs=3).intersection(
        a.union(b).buffer(radius, quad_segs=3))


def patch(city, reserves, cell, key):
    # Work in a halo so a way split or tile border is not a verge end.
    halo = cell.envelope.buffer(12, join_style='mitre')
    roads, paths, walks, hedges, green, hard = [], [], [], [], [], []
    for f in city.surfaces.near(halo):
        w = city.ways.by_id.get(f.id)
        if f.get('material') in (GRASS, SHRUB, WOOD):
            green.append(f.g.intersection(halo))
        else:
            hard.append(f.g.intersection(halo))
        if not w or not level(w) or w.get('access') in ('private', 'no') or w.get('area') == 'yes':
            continue
        kind = w.get('highway')
        if kind in STREETS and f.get('road'):
            roads.append(f.g.intersection(halo))
            walks.extend(sidewalk(w))
        elif kind in WALKS and f.get('path') and w.get('footway') != 'crossing':
            paths.append(f.g.intersection(halo))
    for f in city.ways.near(halo):
        if level(f) and f.get('barrier') == 'hedge':
            hedges.append(f.g.buffer(.68, quad_segs=3))
    if not (roads or paths or hedges):
        return
    cuts = []
    for layer, margin in ((city.streets, 0), (city.buildings, .6), (city.land.sea, 1),
                          (city.bridges, 1), (city.crossings, 1), (city.tracks, 4),
                          (city.platforms, 1), (reserves, 0)):
        for f in layer.near(halo):
            g = f.g.intersection(halo)
            cuts.append(g.buffer(margin, quad_segs=3) if margin else g)
    free = minus(halo, union(cuts + hard))
    if free.is_empty:
        return
    road, path = union(roads), union(paths)
    walk = area_only(union(walks).intersection(free).difference(path.buffer(.55)))
    hedge = union(hedges).intersection(free).difference(walk)
    # Only bridge a narrow unclassified gap to planted land or between a
    # carriageway and a separate path. Never convert yards wholesale.
    planted = union(green)
    median = between(road, path, 4)
    shoulder = between(road.union(path), planted, 2.2)
    verge = minus(median.union(shoulder).intersection(free), union([planted, walk, hedge]))
    for name, g, material, priority, minimum in (
            ('walk', walk, ASPHALT_WALK, 5, 1),
            ('hedge', hedge, SHRUB, 3, 1),
            ('verge', verge, GRASS, -2, 4)):
        polygons = [p for p in parts(g) if p.geom_type == 'Polygon' and p.area >= minimum]
        clipped = area_only(union(polygons).intersection(cell))
        if not clipped.is_empty:
            yield Feature(f'outer-{name}-{key}', clipped,
                          dict(material=material, priority=priority, path=name == 'walk'))


def candidates(city, ways):
    # Explicit tree rows take precedence over inferred avenue trees.
    for w in sorted((f for f in ways if f.get('natural') == 'tree_row' and level(f)), key=lambda f:f.id):
        n = max(1, round(w.g.length/8))
        for j in range(n):
            yield Feature(f'outer-row-{w.id}-{j}', w.g.interpolate((j+.5)/n, normalized=True), w.p.copy())

    paths = Layer(w for w in ways if w.get('highway') in ('cycleway', 'footway')
                  and level(w) and w.get('access') not in ('private', 'no')
                  and w.id in city.surfaces.by_id and w.get('footway') != 'crossing' and w.get('area') != 'yes')
    for w in sorted(ways, key=lambda f:f.id):
        kind = w.get('highway')
        if (kind not in STREETS or not level(w) or w.get('access') in ('no', 'private')
                or w.g.length < 24 or w.id not in city.surfaces.by_id):
            continue
        radius = width(w, kind)/2
        for j in range(10, int(w.g.length)-9, 14):
            centre = w.g.interpolate(j)
            for path in paths.near(centre, radius+10):
                # Require the same separate path at both ends of a 12 m
                # stretch, with a similar gap. Reject transverse approaches.
                along = path.g.project(centre)
                if min(along, path.g.length-along) < 6:
                    continue
                edge = path.g.interpolate(along)
                distance = centre.distance(edge)
                gap = distance-radius-width(path, path.get('highway'))/2
                if not 3.6 <= gap <= 8:
                    continue
                if any(abs(path.g.distance(w.g.interpolate(j+d))-distance) > 1 for d in (-6,6)):
                    continue
                p = sh.LineString([centre,edge]).interpolate(radius+gap/2)
                if any(f.get('material') == GRASS and f.g.contains(p) for f in city.surfaces.near(p)):
                    yield Feature(f'outer-avenue-{w.id}-{path.id}-{j}', p, {'kokoluokka':'18'})


def rows(city, ways, reserves, extent):
    recorded = Layer(f for f in city.nodes if f.get('natural') == 'tree')
    taken = {}
    for tree in candidates(city, ways):
        p = tree.g
        if not extent.contains(p):
            continue
        if any(layer.touches(p, d) for layer, d in (
                (city.trees, 4), (recorded, 4), (city.buildings, 2), (city.land.sea, 2),
                (city.tracks, 5), (city.platforms, 2), (city.bridges, 2), (city.crossings, 2),
                (reserves, 1), (city.streets, 1))):
            continue
        if any(f.get('material') not in (GRASS, WOOD, SHRUB)
               for f in city.surfaces.near(p, 1.2)):
            continue
        x, z = int(p.x//4), int(p.y//4)
        if any(p.distance(q) < 4 for i in range(x-1,x+2) for k in range(z-1,z+2)
               for q in taken.get((i,k), ())):
            continue
        taken.setdefault((x,z), []).append(p)
        yield tree


def enrich(city, extent=None, workers=1):
    extent = (BOUND if extent is None else extent).difference(CORE)
    if extent.is_empty:
        return
    ways = city.ways.near(extent, 18)
    reserves = Layer(exclusions(ways))
    for w in ways:
        f = city.surfaces.by_id.get(w.id)
        if (f and f.get('source') == w.id and f.get('path') and w.get('highway') in WALKS
                and level(w) and extent.covers(f.g) and (material := finish(w)) is not None
                and material != f.get('material')):
            f.p['material'] = material
            city.counts['outer_path_finish'] += 1
    x, z, u, v = extent.bounds
    cells = [(i, k) for i in range(int(x//T), int(u//T)+1) for k in range(int(z//T), int(v//T)+1)]

    def one(at):
        i, k = at
        cell = extent.intersection(sh.box(i*T, k*T, (i+1)*T, (k+1)*T))
        return list(patch(city, reserves, cell, f'{i}_{k}')) if cell.area else []
    additions = [f for found in spread(one, cells, workers, chunk=16, lost=[], at=square) for f in found]
    city.surfaces = Layer([*city.surfaces, *additions])
    trees = list(rows(city, ways, reserves, extent))
    city.trees = Layer([*city.trees, *trees])
    city.counts.update(outer_surfaces=len(additions), outer_trees=len(trees))
    city.counts['surfaces'], city.counts['trees'] = len(city.surfaces), len(city.trees)
