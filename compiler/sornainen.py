"""Street level under Junatie and Kalasatama station. See docs/sornainen.md."""
import numpy as np
import shapely as sh

from .geo import Feature, Layer
from .landings import Patch, ease
from .layout import PAVE

# Same orthonormal frame as web/landmarks/redi. Positive v points south.
C, S = np.array([.975, .222]) / np.hypot(.975, .222)
ORIGIN = np.array([1742., -1942.])
BASIS = np.array([[C, S], [-S, C]])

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
    patch.h[use] = np.clip(patch.h, target-tolerance, target+tolerance)[use]


def entrances(way):
    """Stop at exterior thresholds and pass east of REDI's support line."""
    line = way.g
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
    city.ways = Layer(walks.get(f.id, f) for f in city.ways)
    replaced = {path.id for path in paths}
    surfaces = []
    for f in city.surfaces:
        if f.id in replaced:
            continue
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
