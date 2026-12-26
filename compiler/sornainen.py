"""Street level under Junatie and Kalasatama station. See docs/landmark-evidence.md."""
import json
from pathlib import Path

import numpy as np
import shapely as sh

from .geo import Feature, Layer, T
from .house_ground import level
from .landings import Patch, ease
from .layout import (ASPHALT_CYCLE, DECKING, GRASS, GRAVEL, PAVE, ROAD, SETT,
                     SHRUB, SOIL, STONE, osm_surface)

# Same orthonormal frame as web/town/landmarks/redi. Positive v points south.
C, S = np.array([.975, .222]) / np.hypot(.975, .222)
ORIGIN = np.array([1742., -1942.])
BASIS = np.array([[C, S], [-S, C]])

REDI = json.loads((Path(__file__).with_name('overrides')/'arcades.json').read_bytes())['redi']

# Deck edge strips classified as ordinary paths and dividers by YLRE.
UPPER = {
    's65168', 's65169', 's65170', 's65171', 's65172', 's343785', 's343786',
    's343792', 's343811', 's343813', 's343815', 's343816',
}
WALKS = ('w404491055', 'w95841047', 'w159206278', 'w1020243044', 'w628777095')


def world(uv):
    return ORIGIN + np.asarray(uv) @ BASIS


def frame(left, north, right, south):
    return sh.Polygon(world([[left,north], [right,north], [right,south], [left,south]]))


def grade(land, profiles):
    patch = Patch(land, (1680, -1998, 1794, -1872))
    u, v = ((patch.pts - ORIGIN) @ BASIS.T).T.reshape(2, *patch.h.shape)
    # Both directions share a street. Read actual rail levels, independent
    # of terminal extensions or chainage changes. No rail array is written.
    levels = []
    for south, heights in profiles:
        order = np.argsort(south)
        levels.append(np.interp(v, south[order], heights[order]))
    # Crossfall outside the track reservation from exposed DEM sections.
    target = np.mean(levels, axis=0) - .017 * np.clip(u - np.clip(u, -5, 2), -20, 17)
    # Fully replace the deck returns through the public footways. Let the
    # remaining relief rise only behind the station and inside the mall.
    margin = np.minimum.reduce([u+27, 21-u, v+25, 41-v])
    # West bus pavement follows a retaining wall beyond the south fascia.
    margin = np.maximum(margin, np.minimum.reduce([u+21, -16-u, v-33, 56-v]))
    tolerance = .036 * np.maximum(-margin, 0) + 12 * ease((-margin-10) / 8)
    use = patch.dry & (margin > -18)
    patch.put(np.where(use, np.clip(patch.h, target-tolerance, target+tolerance), patch.h))


def east_grade(land):
    """Lower two public passages where the DEM follows the deck or roof."""
    patch = Patch(land, (1810,-1994,1972,-1770))
    u,v = ((patch.pts-ORIGIN) @ BASIS.T).T.reshape(2,*patch.h.shape)
    # Kalasatamankatu and the open footway around the SE corner. The
    # eastern road approach continues this plane beyond u=221. Leave
    # room for both adjacent samples when interpolating at that joint.
    lane = np.minimum.reduce([u-92,108-u,v+34,53-v])
    east = np.minimum.reduce([u-181,222.5-u,v+25,43-v])
    margin = np.maximum(lane,east)
    target = 3.15-.002*v
    tolerance = 12*ease(-margin/7)
    use = patch.dry & (margin > -7) & (u <= 222.5)
    patch.put(np.where(use, np.clip(patch.h, target-tolerance, target+tolerance), patch.h))

    # The roof return at b882094 projects a +5 m mound through the
    # square. Exposed flanks read +3.0 to +3.2. Fade inside the block,
    # away from Leonkatu and the planted parcel facing Arielinkatu.
    margin = np.minimum.reduce([u-134,160-u,v-70,98-v])
    use = patch.dry & (margin > -6)
    ceiling = 3.13 + .004*(150-u) + 3*ease(-margin/6)
    patch.put(np.where(use, np.minimum(patch.h,ceiling), patch.h))


# OSM junctions on the simplified retail outline. Keep their identities in
# the walking graph and move every incident edge to the same side of the wall.
# Keys are REDI-frame coordinates rounded to a decimetre.
JUNCTIONS = {
    (19.9,87.8): (18.9,89.1), (44.1,96.9): (44.1,100.45),
    (84.,108.2): (84.,111.1), (88.,109.6): (88.,111.5),
    (16.,-6.3): (16.9,-6.29), (16.1,-8.6): (16.9,-8.59),
    (15.8,1.9): (16.9,1.87), (15.6,20.3): (16.9,20.32),
    (15.3,35.4): (16.9,35.37),
    (174.2,41.): (182.5,41.05), (175.9,38.5): (184.,38.49),
}
# Intermediate bends are shape points, never new connections. The negative
# keys keep them distinct from OSM nodes in the separately compiled graph.
BENDS = {
    ('w354380964', (84.,108.2)): (-354380964,63.,108.75),
    ('w989352627', (148.8,81.1)): (-989352627,164.,72.25),
    ('w989352627', (175.9,38.5)): (-989352628,207.4,-2.5),
}
FRONTAGE = ('w354380964','w731943692','w1134539569','w989352627','w1574959358')


def pavement(key, chain):
    for node,x,z in chain:
        uv = tuple(np.round(([x,z]-ORIGIN) @ BASIS.T, 1))
        if uv in JUNCTIONS:
            x,z = world(JUNCTIONS[uv])
        yield [node,x,z]
        if (key,uv) in BENDS:
            ident,u,v = BENDS[key,uv]
            yield [ident,*world([u,v])]


def walking_graph(ways):
    """Align the separate PBF graph before its ground and lane checks."""
    moved = {}
    for way,_,chain in ways:
        key = f'w{way}'
        if key in FRONTAGE or key in WALKS:
            chain[:] = list(pavement(key,chain))
            moved.update((node,xy) for node,*xy in chain)
    for _,_,chain in ways:
        for point in chain:
            if point[0] in moved:
                point[1:] = moved[point[0]]


def englantilaisaukio(city):
    """Recover the paved square inside YLRE's unclassified s468069."""
    if not hasattr(city,'nodes') or 'w996936990' not in city.ways.by_id:
        return
    # Bryga's two roof trees would otherwise grow through Junatie. All
    # five mapped parking polygons are rows, not single parked bicycles.
    nodes = [f for f in city.nodes if f.id not in ('n10032217946','n10032217947')]
    for key in ('w996936990','w996936991','w996936992','w996936993','w1075173612'):
        way = city.ways.by_id[key]
        if way.get('amenity') != 'bicycle_parking' or not way.g.is_ring:
            raise ValueError(f'Recheck bicycle stands {key}')
        area = sh.Polygon(way.g)
        yield key+'-pad', area.buffer(.22,join_style='mitre'), SETT, 10
        corners = np.asarray(area.minimum_rotated_rectangle.exterior.coords)
        edges = np.diff(corners,axis=0)
        axis = edges[np.argmax(np.linalg.norm(edges,axis=1))]
        for i in range(3):
            ident = f'{key}-row-{i}'
            if ident not in city.nodes.by_id:
                p = sh.Point(np.asarray(area.centroid.coords[0]) + (i-1)*axis*.31)
                nodes.append(Feature(ident,p,way.p))
    city.nodes = Layer(nodes)
    city.counts['nodes'] = len(nodes)
    # The unclassified ground also extends over the road. Stop at
    # Arielinkatu and preserve the planted beds and separated cycling.
    plaza = sh.Polygon(world([(135,80),(165,68),(207,55),(180,138),(135,124)]))
    yield 's468069-square', plaza, STONE, 4
    for key in ('w1075167822','w1075167823','w1377209532','w1075173614'):
        way = city.ways.by_id[key]
        bed = sh.Polygon(way.g).intersection(plaza)
        yield key+'-rim', bed.buffer(.34), SETT, 5
        yield key+'-bed', bed, SHRUB if way.get('natural') == 'scrub' else GRASS, 6
    yield 'w1075173611-terrace', sh.Polygon(city.ways.by_id['w1075173611'].g), DECKING, 9


def courts(city):
    """Join YLRE pavements to the model's recessed glass and loading bays."""
    def polygon(points):
        return sh.Polygon(world(points))

    yield from englantilaisaukio(city)
    # Granite extends behind the reveals, not just to the footprint. Return
    # the Leonkatu edge around the projecting south corner, clear of the rail.
    yield 'b872803-apron', polygon([
        (14.5,-72),(24,-72),(24,84),(66,101),(86,105),(91,105),
        (91,112.8),(84,112),(63,109.8),(43,101),(18.5,90.4),
        (12,86),(12,74),(13.7,62),(13.7,-23),(14.5,-37)
    ]), STONE, 9
    yield 'b882094-apron', polygon([
        (109,108),(137,108),(141,124.5),(109,115.5)
    ]), STONE, 9
    yield 'w626938278-passage', frame(92,-39,108,76), STONE, 10
    yield 'w989352627-east', polygon([
        (161,70),(182,34),(203,-6),(207,-31),(215,-31),
        (216,8),(207,38),(174,67),(165,75)
    ]), STONE, 8.5
    yield 's595460-reveal', frame(18.5,-68,23,88), STONE, 16
    yield 's595462-arcade', frame(15.65,-23,23,61.9), PAVE, 17
    yield 'w404491055-station', frame(-24,-24.8,-18,-1), PAVE, 17
    yield 'w404491055-returns', frame(-23,-2,-18,55), STONE, 9
    yield 'w404491055-bus', frame(-20.7,-2,-18,54), PAVE, 17
    yield 's595926-infill', frame(2.5,-51,4.7,-38), SETT, 9
    # The upper strips s65169/70 leave a transverse hole through the
    # ground carriageways. Follow s595324/326 and s595314/321 across it.
    for name,l,r in [('east',5.4,11.45),('west',-14.6,-8.55)]:
        yield 'redi-'+name+'-lane', frame(l,-6.32,r,2.1), ROAD, 16
    yield 's595455-link', frame(8.95,-22.55,11.45,2.1), ASPHALT_CYCLE, 17
    yield 's595450-link', frame(11.45,-22.55,13.65,2.1), SETT, 16
    yield 'w1020243044-north', frame(15.6,-71.5,20.1,-23), PAVE, 16
    yield 's595453-margin', frame(8.78,-22.55,9.1,2.1), ROAD, 16
    yield 's595450-platform', frame(2.1,-22.55,5.4,2.1), STONE, 16
    yield 'w1023989670-arcade', frame(19,-71.7,87,-66), PAVE, 16
    yield 'b794406-walk', polygon([(15.4,-212),(19,-212),(20,-92),(16,-92)]), PAVE, 9
    yield 'b794406-court', polygon([(17,-95),(43,-105),(87,-97),(88,-90),(17,-90)]), STONE, 6
    # Kantakartta 13-0-1030 marks this cleared parcel as under construction.
    if 'w1094782827' in city.ways.by_id:
        site = city.ways.by_id['w1094782827']
        if site.get('landuse') == 'brownfield':
            yield site.id+'-yard', sh.Polygon(site.g).intersection(frame(10,110,104,181)), GRAVEL, 3
            yield 'leonkatu-works', polygon([(19,111),(57,122),(50,169),(21,161),(13,142)]), SOIL, 3
            # A gravel shoulder below the temporary fence, clear of the
            # permanent s594190 and s643353 sidewalks and their lamp row.
            yield 'leonkatu-verge', polygon([(18,110),(103,135),(102,142),(17,117)]), GRAVEL, 5
    for key in ('w354380964','w731943692','w989352627'):
        if key in city.ways.by_id:
            line = city.ways.by_id[key].g
            yield key+'-sidewalk', line.buffer(1.05,cap_style='flat'), PAVE, 17


def site_walls(result, city):
    """The short and long returns leave the service access and path open."""
    if 'leonkatu-works' not in city.surfaces.by_id:
        return
    for i,(a,b) in enumerate([((17,121),(20,115)), ((20,115),(51,124.4)),
                              ((57,126.2),(99,139)), ((99,139),(96,146))]):
        line = sh.LineString(world([a,b]))
        ring = list(line.buffer(.09,cap_style='flat').exterior.coords)[:-1]
        x,z = np.floor(np.asarray(ring)/T).astype(int).T
        if np.ptp(x) or np.ptp(z):
            raise ValueError('Check Leonkatu worksite tile')
        result[x[0],z[0]].append([f'w1094782827-fence-{i}',[ring]])


def entrances(way):
    """Stop at exterior thresholds and pass east of REDI's support line."""
    chain = ((0,*p) for p in way.g.coords)
    line = sh.LineString([xy for _,*xy in pavement(way.id,chain)])
    if way.id in ('w95841047', 'w159206278'):
        line = line.difference(frame(-36, -24, -20.55, -2))
    elif way.id in ('w1020243044', 'w628777095'):
        # Keep the branch to the mall connected. Insert the north and
        # south ties even on long OSM segments with no intermediate nodes.
        if way.id == 'w628777095':
            line = line.difference(frame(19.55, -23, 30, -3))
        coords = list(line.coords)
        for v in (-23, -18, 36, 41):
            edge = sh.LineString(world([[10,v], [21,v]]))
            coords.extend(sh.get_coordinates(line.intersection(edge)))
        pts = np.unique(coords, axis=0)
        pts = pts[np.argsort(sh.line_locate_point(line, sh.points(pts)))]
        u,v = ((pts-ORIGIN) @ BASIS.T).T
        limit = np.interp(v, [-23,-18,36,41], [14,16.7,16.7,14])
        line = sh.remove_repeated_points(sh.LineString(
            pts + np.maximum(limit-u, 0)[:,None]*BASIS[0]), tolerance=.001)
    return Feature(way.id, line, way.p)


def prepare(city):
    profiles = []
    for route in city.routes:
        if route.key not in ('13-0', '13-1', '11-0', '11-1'):
            continue
        u, v = ((route.xy - ORIGIN) @ BASIS.T).T
        use = (abs(u) < 6) & (abs(v) < 65)
        if use.any() and v[use].min() < -35 and v[use].max() > 55:
            profiles.append((v[use], route.h[use]))
    if not profiles:
        return
    grade(city.land, profiles)
    slab = frame(-39, -3, 23, 37)
    if 'w989352627' in city.ways.by_id:
        east_grade(city.land)
        slab = slab.union(frame(88,-4,222,37))
    # The mall has no walls that stop people, and the survey shows the old ramps inside it.
    houses = [f.g for f in getattr(city, 'buildings', ()) if f.id in REDI]
    if houses:
        level(city.land, houses)
    street = frame(-21, -25, 20, 41)
    paths = []
    walks = {}
    for key in WALKS:
        way = city.ways.by_id[key]
        if way.get('highway') != 'footway' or way.get('access') in ('no', 'private'):
            raise ValueError(f'Recheck Kalasatama pavement {key}')
        walks[key] = entrances(way)
        path = walks[key].g.buffer(1.15).intersection(street)
        paths.append(Feature(key+'-redi', path, dict(material=PAVE, path=True, priority=19)))
    for key in FRONTAGE:
        if key in city.ways.by_id:
            walks[key] = entrances(city.ways.by_id[key])
    city.ways = Layer(walks.get(f.id, f) for f in city.ways)
    for key,g,material,priority in courts(city):
        paths.append(Feature(key,g,dict(material=material, priority=priority,
                                        path=material in (PAVE,STONE),road=material==ROAD)))
    replaced = {path.id for path in paths}
    surfaces = []
    for f in city.surfaces:
        if f.id in replaced:
            continue
        if f.id in walks and f.get('source') == f.id:
            f = osm_surface(walks[f.id])
        if f.id in UPPER:
            f = f.cut(slab)
            if f.g.is_empty:
                continue
        surfaces.append(f)
    city.surfaces = Layer(surfaces + paths)
    city.counts['surfaces'] = len(city.surfaces)
    # A generic crossing would also lift unrelated ground paths via
    # ShoreBridges.heights. REDI already supplies this slab and every pier.
    key = 'w1069670013'
    if key in city.crossings.by_id:
        city.crossings = Layer(f for f in city.crossings if f.id != key)
        city.shore.layer = Layer(f for f in city.shore.layer if f.id != key)
        city.shore.by_way = {k:f for k,f in city.shore.by_way.items() if f.id != key}
