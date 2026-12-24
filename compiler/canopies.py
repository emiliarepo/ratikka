"""Roofs without walls, and houses whose lowest floor hangs over the ground.

The map says `building=roof`, `canopy` or `carport` for the first, and `min_height` or
`building:min_level` for the second. Both stand on posts, so people walk through below.
"""
import re

import numpy as np
import shapely as sh

from .leikkaus import stations

OPEN = ('roof', 'canopy', 'carport')
LOW, HIGH = 2.4, 3.2  # Room below a small and a large roof that has no height on the map
DRIVE = 4.5           # Room where a street runs through
ROOM = 2.2            # Less than this is no way through
SMALL = 120.          # Square metres
STOREY = 3.08
STEP = 6.5            # Metres between posts along an edge
PATHS = ('footway', 'cycleway', 'path', 'steps', 'pedestrian', 'track', 'corridor')
RAILS = ('rail', 'subway', 'light_rail', 'narrow_gauge')
HELD = .25            # Share of its rim along a house that carries a roof without posts
BOARD = 1.4           # Metres that people need between a tram or a train and a post
KERB = .8             # Metres between a lane and a post at a stop


def metres(value):
    found = re.fullmatch(r'\s*(\d+(?:[.,]\d+)?)\s*m?\s*', str(value or ''))
    return float(found[1].replace(',', '.')) if found else 0.


def hangs(f):
    """Metres from the ground to the lowest floor of a house that the map lifts, or 0."""
    low = metres(f.get('min_height')) or metres(f.get('building:min_level'))*STOREY
    return low if low >= ROOM else 0.


def is_open(f):
    """Whether people can walk below, by the tags alone."""
    if f.get('mesh_count') or f.get('trimmed') or f.id in stations():
        return False
    if f.get('location') == 'underground' or str(f.get('layer') or '').startswith('-'):
        return False
    return f.get('building') in OPEN or hangs(f) > 0


def ways_below(city, g):
    """Mapped streets, paths and railways that cross the footprint at street level."""
    return [w for w in city.ways.near(g) if (w.get('highway') or w.get('railway') in RAILS)
            and w.get('tunnel') in (None, 'no', 'building_passage', 'covered')
            and w.get('bridge') in (None, 'no') and not str(w.get('layer') or '').startswith('-')
            and w.g.intersection(g).length > 1]


def solid(p, low, high):
    """A prism with an underside."""
    import mapbox_earcut as earcut

    from .objects import prism, rings, xyz
    boundary = rings(p)
    coords = np.concatenate(boundary)
    ends = np.cumsum([len(r) for r in boundary], dtype='uint32')
    floor = xyz(coords, low)[earcut.triangulate_float64(coords, ends).reshape(-1, 3)]
    return np.concatenate([prism(p, low, high), floor])


def places(p, inset):
    """Points for posts just inside the rim: at the corners, and between them on long edges."""
    inner = p.buffer(-inset)
    parts = [q for q in sh.get_parts(inner) if q.geom_type == 'Polygon' and not q.is_empty]
    for q in parts:
        rim = np.asarray(q.exterior.simplify(.5).coords)
        kept = []
        for a, b in zip(rim, rim[1:]):
            n = max(1, int(np.ceil(np.hypot(*(b-a))/STEP)))
            for s in range(n):
                at = a+(b-a)*s/n
                if all(np.hypot(*(at-k)) > 1.5 for k in kept):
                    kept.append(at)
        yield from kept


def held(city, f, g):
    """Whether houses beside a roof carry it."""
    walls = [h.g for h in city.buildings.near(g, .7) if h.id != f.id and not is_open(h)]
    return bool(walls) and g.boundary.intersection(sh.union_all(walls).buffer(.7)).length > HELD*g.length


def spare_places(city, g, size):
    """Places for the posts of a roof that would hang in the air, where the first choice leaves none.

    The outline of a square, a yard or a platform is no path. Lanes, tracks and the strip where
    people board stay free, and so does the middle of a path that runs below."""
    from .layout import width
    near, room = city.ways.near(g, 12), []
    kerb = KERB if any(w.get('highway') == 'platform' and w.g.dwithin(g, 1) for w in near) else .3
    for w in near:
        kind = w.get('highway')
        if w.get('tunnel') not in (None, 'no', 'building_passage', 'covered') or w.get('bridge') not in (None, 'no'):
            continue
        if w.get('railway') in (*RAILS, 'tram'):
            room.append((w.g, 1.7+BOARD+size/2))
        elif kind == 'platform' or kind and w.g.is_ring and w.get('area') == 'yes':
            continue
        elif kind in PATHS:
            room.append((w.g, width(w, kind)/2+size/2))
        elif kind:
            room.append((w.g, width(w, kind)/2+kerb+size/2))
    room += [(t.g, 1.3+BOARD+size/2) for t in city.tracks.near(g, 6)]
    gap, kept = min(STEP, max(1.5, g.area**.5*.6)), []
    for p in sh.get_parts(g):
        edge = [q for part in sh.get_parts(p.buffer(-size/2-.1)) if not part.is_empty
                for q in sh.get_coordinates(sh.segmentize(part.exterior, .5))]
        for at in [*places(p, size/2+.1), *edge]:
            if (all(np.hypot(*(at-k)) >= gap for k in kept)
                    and not any(line.dwithin(sh.Point(at), clear) for line, clear in room)):
                kept.append(at)
                yield at


def posts(city, f, g, ways, low, size):
    """Posts from the ground to `low`, clear of every way and of the houses beside."""
    from .layout import width
    room = [(w.g, (.5 if w.get('railway') else width(w, w.get('highway'))/2)+.3+size/2) for w in ways]
    first = [at for p in sh.get_parts(g) for at in places(p, size/2+.1)
             if not any(line.dwithin(sh.Point(at), clear) for line, clear in room)]
    stand = [*raised(city, f, first, low, size)]
    if not stand and not held(city, f, g):
        stand = [*raised(city, f, spare_places(city, g, size), low, size)]
    return stand


def raised(city, f, spots, low, size):
    """The posts at those places that no house fills."""
    for x, z in spots:
        if any(h.id != f.id and not is_open(h) for h in city.buildings.near(sh.Point(x, z), .3)):
            continue
        r = size/2
        foot = float(city.land.height(np.array([[x, z]]))[0])-.15
        if low-foot > 1.5:
            post = solid(sh.orient_polygons(sh.box(x-r, z-r, x+r, z+r)), foot, low)
            # Its top would lie in the same plane as the underside of the roof.
            yield post[post[:, :, 1].min(axis=1) < low]


def model(city, f, g, base):
    """Triangles of the open building in metres, or None where it has to stay as it was.

    A hall over a railway is lifted later, with the heights of its tracks."""
    from .objects import polygons
    if not is_open(f):
        return None
    ways = ways_below(city, g)
    if any(w.get('railway') in RAILS for w in ways):
        return None
    shape = sh.MultiPolygon(list(polygons(g)))
    if shape.is_empty:
        return None
    lift, large = hangs(f), g.area > SMALL
    if f.get('building') in OPEN:
        points = sh.get_coordinates(sh.segmentize(shape, 2))
        ground = float(city.land.height(points).max())
        slab = .4 if large else .2
        total = metres(f.get('height_m'))
        clear = HIGH if large else LOW
        if any(w.get('highway') not in PATHS for w in ways):
            clear = DRIVE if large else max(clear, 3.)
        if lift or total-slab >= ROOM:
            clear = lift or total-slab
        # A roof on a slope clears the uphill end too.
        low = ground+clear
        high = max(low+slab, ground+total)
        # A gable or a thick deck is a guess. Keep the roof thin.
        high = min(high, low+1.5)
    else:
        low = base+lift
        high = base+max(f.get('extrusion_height', f.get('high')), lift+STOREY)
    size = max(.35 if large else .16, .06*lift if lift > 6 else 0)
    return np.concatenate([*(solid(p, low, high) for p in polygons(g)), *posts(city, f, shape, ways, low, size)])
