"""Water levels, natural banks and cut slopes on the metre lattice.

The survey holds retaining walls and shores as one-cell steps. On a square
lattice such a step follows the cell edges and renders as a sawtooth. These
rules use only local windows, so a full bake and a pass over finished tiles
give the same vertices on both sides of a tile edge.
"""
import numpy as np
from scipy.ndimage import (distance_transform_edt, gaussian_filter, grey_closing, maximum_filter, minimum_filter,
                           uniform_filter)
from scipy.spatial import cKDTree
import shapely as sh

SEA = .20
BED = -1.6
# Survey levels below this belong to the sea plane that the client draws.
TIDAL = 1.2
REACH = 6
BATTER = 4
CULVERT = 12
STEPS = 64
# Furthest cell that can influence a vertex: shore, clearance and relaxation.
HALO = 96
# Minimum filter and Gaussian support of inland_level.
LEVEL_HALO = 16
BLOCK = 768
LID = 43
HALL = 60
# Authored tram streets keep their reviewed ground. Line 15 has none: its cuts and
# brooks lie as the survey left them, and only its own structures stay fixed.
CORRIDOR = 200
MEASURED = ('15-',)


def smooth(t):
    x = np.clip(t, 0., 1.)
    return x*x*(3-2*x)


class Sea:
    """The municipal sea polygons, separate from the combined lake and sea mask."""
    def __init__(self, water, ways):
        self.ways = ways
        self.area = sh.union_all([f.g for f in water if f.get('tyyppi') == 'Merialue'])
        sh.prepare(self.area)

    def inland(self, survey, wet, x, z):
        """Keep high returns from bridge decks and old fill out of the sea.

        Only examine candidates. A river flowing into the sea still uses the
        low coastal samples to bring its mouth down to the sea plane.
        """
        level = inland_level(survey, wet)
        rows, cols = np.nonzero(np.isfinite(level))
        if len(rows):
            tidal = sh.intersects_xy(self.area, x+cols, z+rows)
            if tidal.any():
                from .layout import PATH_WIDTH, ROAD_WIDTH, main_surface, width
                # A surveyed path or road may be on reclaimed land outside
                # the older sea outline. Preserve its width and the adjacent
                # metre of lattice supporting the last walking surface.
                points = sh.points(x+cols[tidal], z+rows[tidal])
                clear = np.ones(len(points), bool)
                for f in self.ways.near(sh.MultiPoint(points), 16):
                    kind = f.get('highway')
                    if (kind in ROAD_WIDTH or kind in PATH_WIDTH) and main_surface(f):
                        clear &= ~sh.dwithin(points, f.g, width(f, kind)/2+1.5)
                level[rows[tidal][clear], cols[tidal][clear]] = np.nan
        return level


def inland_level(survey, wet):
    """Surface of ponds and rivers above the sea plane, NaN elsewhere.

    Laser surveys record still water as a flat face. Narrow streams also catch
    their banks, so follow the lowest nearby return before smoothing."""
    out = np.full(survey.shape, np.nan)
    if not wet.any():
        return out
    low = minimum_filter(np.where(wet, survey, 1e4), size=9, mode='nearest')
    weight = gaussian_filter(wet.astype('float64'), 3, truncate=3, mode='nearest')
    total = gaussian_filter(np.where(wet, low, 0.).astype('float64'), 3, truncate=3, mode='nearest')
    y = total[wet]/weight[wet]
    # Meet the sea without a step: a river mouth descends to just above the plane.
    # Lower readings are as often a pontoon in a harbour as a stream.
    y = np.where(y < TIDAL+.6, .3+(y-TIDAL)*2.5, y)
    y[y < .3] = np.nan
    out[wet] = y
    return out


def pieces(sea, size=768):
    """Cut the long shorelines into small polygons. Exact queries then stay local."""
    from .geo import Feature, Layer
    out, todo = [], [f.g for f in sea]
    while todo:
        g = todo.pop()
        a, b, c, d = g.bounds
        if g.geom_type != 'Polygon':
            todo.extend(p for p in sh.get_parts(g) if p.geom_type in ('Polygon', 'MultiPolygon'))
        elif max(c-a, d-b) <= size or sh.get_num_coordinates(g) < 64:
            out.append(g)
        else:
            x, z = (a+c)/2, (b+d)/2
            halves = ((a, b, x, d), (x, b, c, d)) if c-a > d-b else ((a, b, c, z), (a, z, c, d))
            todo.extend(p for p in sh.intersection(g, [sh.box(*h) for h in halves]) if not p.is_empty)
    return Layer(Feature(f'water-{n}', g, {}) for n, g in enumerate(out))


def culverts(ways, sea, height):
    """Short at-grade paths over inland water. Without a mapped bridge the brook is piped.

    Both banks must carry the path. Jetties and paths that end at a shore stay cut."""
    from .layout import PATH_WIDTH, ROAD_WIDTH, main_surface, width
    out = []
    sea = pieces(sea)
    for f in ways:
        kind = f.get('highway')
        if (kind not in PATH_WIDTH and kind not in ROAD_WIDTH or kind == 'steps' or not main_surface(f)
                or f.get('bridge') not in (None, 'no') or f.get('layer', '0') != '0'
                or f.get('area') == 'yes' or f.get('man_made') or not sea.touches(f.g)):
            continue
        for g in sh.get_parts(sh.line_merge(f.g.intersection(sea.union(f.g)))):
            if g.geom_type != 'LineString' or not 1 < g.length <= CULVERT:
                continue
            a, b = sorted(sh.line_locate_point(f.g, sh.points([g.coords[0], g.coords[-1]])))
            if a < 1 or b > f.g.length-1 or np.median(height(g.segmentize(.5).coords)) < 1:
                continue
            line = sh.LineString(sh.get_coordinates(
                sh.line_interpolate_point(f.g, np.linspace(a-1, b+1, 9))))
            out.append(line.buffer(width(f, kind)/2+1, cap_style='flat'))
    return out


def lakes(sea, inland, dry=()):
    """Paint inland water per tile, with neighbours for the shared texel rim."""
    from .geo import Feature, T, area_only
    from .layout import WATER
    culverted = sh.union_all(list(dry))
    tiles = {(i+a, k+b) for i, k in inland for a in (-1, 0, 1) for b in (-1, 0, 1)}
    sea = pieces(sea)
    for i, k in sorted(tiles):
        cell = sh.box(i*T, k*T, i*T+T, k*T+T)
        g = area_only(sea.union(cell).intersection(cell).difference(culverted))
        if g.area > .1:
            yield Feature(f'inland-water-{i}_{k}', g, dict(material=WATER, priority=30))


class Shore:
    """Distance to the mapped water edge, sampled near it."""
    def __init__(self, sea):
        lines = []
        for ring in sh.get_rings(sh.get_parts(sh.union_all([f.g for f in sea]))):
            xy = sh.get_coordinates(ring)
            lines.extend(sh.LineString(xy[i:i+17]) for i in range(0, len(xy)-1, 16))
        self.tree = sh.STRtree(lines)

    def distance(self, x0, z0, wet):
        """Positive on land. Cells beyond REACH hold plus or minus infinity."""
        d = np.where(wet, -np.inf, np.inf)
        if not wet.any() or wet.all():
            return d
        near = ((distance_transform_edt(~wet) <= REACH+1) &
                (distance_transform_edt(wet) <= REACH+1))
        z, x = np.nonzero(near)
        (at, _), length = self.tree.query_nearest(
            sh.points(x+x0, z+z0), max_distance=REACH, return_distance=True, all_matches=False)
        d[z[at], x[at]] = np.where(wet[z[at], x[at]], -length, length)
        return d


def banks(h, wet, signed, soft):
    """Ease natural land down to the water along the mapped edge."""
    if not np.isfinite(signed).any():
        return h
    out = h.copy()
    _, (a, b) = distance_transform_edt(~wet, return_indices=True)
    level = np.where(h[a, b] < 0, SEA, h[a, b])
    land = np.isfinite(signed) & ~wet
    rise = np.maximum(h[land]-level[land], 0)
    t = np.clip(signed[land]/np.clip(1.6*rise, 1, REACH-1), 0, 1)
    out[land] -= rise*(1-.35*t-.65*smooth(t))*soft[land]
    # The bed meets the plane at the same edge, so interpolation follows the
    # mapped curve. A quay keeps its full depth.
    bed = np.isfinite(signed) & wet & (h < 0)
    slope = np.maximum(BED, SEA-.05+.6*signed[bed])
    _, (a, b) = distance_transform_edt(wet, return_indices=True)
    out[bed] += (slope-out[bed])*soft[a[bed], b[bed]]
    return out


def quay_walks(h, paint, paths, on_ground, x0, z0, *, shift=None):
    """Carry the last row of paving under a mapped walk at the water's edge."""
    from .layout import ASPHALT_WALK, GRAVEL, PAVE, QUAY, SETT, STONE
    quay = paint == QUAY
    if not quay.any() or not (h <= SEA).any():
        return h
    paved = maximum_filter(quay, 3) & np.isin(paint, (QUAY, PAVE, GRAVEL, STONE, SETT, ASPHALT_WALK))
    dry = paved & (h >= SEA+.14)
    if not dry.any():
        return h
    distance, (j, i) = distance_transform_edt(~dry, return_indices=True)
    z, x = np.nonzero((h <= SEA) & (distance <= np.sqrt(2)))
    # Six triangles share this corner. Their NE-SW diagonals leave the
    # opposite two corners of the surrounding square outside its reach.
    corners = np.array([[-1, 0], [0, -1], [1, -1], [1, 0], [0, 1], [-1, 1]])
    ring = np.column_stack((x, z))[:, None, :]+corners
    if shift is not None:
        # The wall fit can draw a dry corner away from a waterside path.
        # Only revisit faces with a moved corner, away from the tile seam.
        keep = (x > 0) & (z > 0) & (x < h.shape[1]-1) & (z < h.shape[0]-1)
        x, z, ring = x[keep], z[keep], ring[keep]
        moves = np.stack([d[ring[..., 1], ring[..., 0]] for d in shift], axis=2)
        # A shifted seabed marks the water face of a quay wall. Leave it submerged.
        moved_corner = np.any(moves != 0, axis=2)
        wet = h[ring[..., 1], ring[..., 0]] <= SEA
        moved = moved_corner.any(axis=1) & ~(wet & moved_corner).any(axis=1)
        moved &= (shift[0][z, x] == 0) & (shift[1][z, x] == 0)
        if not moved.any():
            return h
        x, z, ring = x[moved], z[moved], (ring+moves)[moved]
    faces = sh.polygons(ring+[x0, z0])
    at, way = paths.query(faces, predicate='intersects')
    inside = on_ground[way] & sh.relate_pattern(faces[at], paths.geometries[way], 'T********')
    cells = z[at[inside]], x[at[inside]]
    out = h.copy()
    out[cells] = h[j[cells], i[cells]]
    return out


def lawn_banks(h, paint, free):
    """Round steep runs in a grass bank beside a path. Keep a metre of untouched verge."""
    from .layout import ASPHALT_CYCLE, ASPHALT_WALK, CYCLE, GRASS, PAVE
    path = np.isin(paint, (ASPHALT_CYCLE, ASPHALT_WALK, CYCLE, PAVE))
    if not path.any() or not (paint == GRASS).any():
        return h
    lawn = minimum_filter((paint == GRASS) & free, 3)
    grade = np.hypot(*np.gradient(h))
    # A row of steep triangles casts a checkerboard. Leave isolated bumps and cliffs alone.
    bank = lawn & (grade > .70) & (maximum_filter(grade, 3) < 1.1) & maximum_filter(path, 11)
    if not bank.any():
        return h
    bank &= uniform_filter(bank.astype(float), 9)*81 > 4.5
    if not bank.any():
        return h
    weight = gaussian_filter(maximum_filter(bank, 5).astype(float), 1)
    delta = np.clip(gaussian_filter(h, 1.35)-h, -.2, .2)
    # Do not let the blur reach flat grass on the other side of a path.
    return h + delta*np.minimum(1, weight*1.3)*lawn*(maximum_filter(grade, 5) > .25)


def quay_apron(h, paint, quays, x0, z0):
    """Bed the pavement 3 cm under the 13 cm rear lip. Leave the water and roads alone."""
    from .layout import GRAVEL, PAVE, QUAY, SETT, SOIL, STONE, WATER
    if not quays:
        return h
    ends = np.array(sorted((a[:3], b[:3]) for _, _, a, b, *_ in quays))
    edges = sh.linestrings(ends[:, :, ::2])
    apron = np.isin(paint, (PAVE, QUAY, SETT, STONE, GRAVEL, SOIL))
    # Paint samples cell centres. The last dry vertex can already carry the next water cell.
    rim = (paint == WATER) & maximum_filter(apron, 3)
    z, x = np.nonzero((apron | rim) & (h > SEA))
    points = sh.points(x+x0, z+z0)
    (at, seg), distance = sh.STRtree(edges).query_nearest(points, max_distance=2.8,
                                                        return_distance=True, all_matches=False)
    if not len(at):
        return h
    t = sh.line_locate_point(edges[seg], points[at], normalized=True)
    top = ends[seg, 0, 1]*(1-t)+ends[seg, 1, 1]*t
    cells = z[at], x[at]
    target = top-.16
    # The rear strip reaches 1.62 m inland. Blend back into the survey beyond it.
    delta = target-h[cells]
    out = h.copy()
    out[cells] += np.where(abs(delta) < .35, delta*smooth((2.8-distance)/1.18), 0)
    return out


def batters(h, free, solid=None, rising=None, paved=None):
    """Relax one-cell cliffs in soft ground into even slopes between fixed edges.

    Ground under a building does not pull on the soil outside it. Beside a
    building the soil may only rise, so no wall loses its footing. Paving is
    drawn up to the next vertex. That one may only come nearer to its height, so
    no edge tilts and no cliff stays right beside it."""
    solid = np.zeros(h.shape, bool) if solid is None else solid
    step = np.zeros(h.shape, bool)
    for axis in (0, 1):
        lo = [slice(None)]*2
        hi = [slice(None)]*2
        lo[axis], hi[axis] = slice(None, -1), slice(1, None)
        lo, hi = tuple(lo), tuple(hi)
        tall = (np.abs(np.diff(h, axis=axis)) > 1.) & ~solid[lo] & ~solid[hi]
        step[lo] |= tall
        step[hi] |= tall
    free = free & ~solid
    step &= free
    if not step.any():
        return h
    band = free & (distance_transform_edt(~step) <= BATTER)
    band[[0, -1]] = band[:, [0, -1]] = False
    z, x = np.nonzero(band)
    around = [(z-1, x), (z+1, x), (z, x-1), (z, x+1)]
    weight = [(~solid[n]).astype('float64') for n in around]
    total = sum(weight)
    held = total == 0
    total[held] = 1
    floor = np.where(rising[z, x], h[z, x], -np.inf) if rising is not None else np.full(len(z), -np.inf)
    top = np.full(len(z), np.inf)
    if paved is not None:
        share = uniform_filter(paved.astype('float64'), 3)[z, x]
        edge = share > .05
        level = uniform_filter(np.where(paved, h, 0.), 3)[z, x][edge]/share[edge]
        here = h[z, x][edge]
        floor[edge] = np.maximum(floor[edge], np.minimum(here, level))
        top[edge] = np.maximum(here, level)
    out = h.astype('float64')
    for _ in range(STEPS):
        y = sum(out[n]*w for n, w in zip(around, weight))/total
        out[z, x] = np.clip(np.where(held, out[z, x], y), floor, top)
    return out


def footings(h, solid):
    """Take the survey's trace of a facade off the ground along both sides of it.

    Such a ridge pokes out through the drawn wall. Ground beside a building is
    never higher than all ground four metres in and out."""
    if not solid.any():
        return h
    rim = np.where(solid, distance_transform_edt(solid), distance_transform_edt(~solid)) <= 2
    cap = maximum_filter(np.where(rim, -np.inf, h), size=9, mode='nearest')
    return np.where(rim & np.isfinite(cap), np.minimum(h, cap+.2), h)


def lids(h, covered, measured=None):
    """Carry the street over covered track. The survey sees through to the rails.

    A closing takes the level of the lower rim. Its square is wider than a
    double-track station, and local, so windows agree. `measured` is the ground
    without the banks of stairs, which are no rim."""
    if not covered.any():
        return h
    rim = grey_closing(h if measured is None else measured, size=(LID, LID), mode='nearest')
    rim = np.maximum(gaussian_filter(rim, 2, truncate=3, mode='nearest'), h)
    return np.where(covered, h+(rim-h)*smooth((rim-h-.4)/.6), h)


def thresholds(h, doors, solid, halls, x0, z0):
    """Cut down a bank that blocks a station door, and keep ground out of the hall behind.

    The survey cell at the door is its sill. Ordinary slopes stay, and nothing rises. The nearest door decides a vertex.
    halls holds the number of the building each door opens into, or -1."""
    out = h.copy()
    owner, wanted = halls
    inside = distance_transform_edt(solid) > 1
    zz, xx = np.mgrid[:h.shape[0], :h.shape[1]]
    near = np.full(h.shape, np.inf)
    for (x, z), hall in sorted(zip(doors, wanted)):
        i, k = int(round(x))-x0, int(round(z))-z0
        if not (0 <= i < h.shape[1] and 0 <= k < h.shape[0]):
            continue
        a = np.s_[max(0, k-HALL):k+HALL+1, max(0, i-HALL):i+HALL+1]
        d = np.hypot(xx[a]+x0-x, zz[a]+z0-z)
        sill, ground = h[k, i], h[a]
        first = d < near[a]
        give = .04*d+.5*np.maximum(0, d-8)
        street = ~solid[a] & (np.abs(ground-sill) < 4)
        rise = ground[street & (d >= 4) & (d < 8)]
        blocked = len(rise) and np.percentile(rise, 90) > sill+.9
        # A step taller than 4 m is a stairwell or a bridge, not a bank.
        level = np.where(street & (d < 16) & bool(blocked), np.minimum(ground, sill+give), ground)
        # A survey cell in the facade can catch the hillside. Halls sit below the street too.
        front = ground[street & (d >= 1) & (d < 8)]
        floor = min(sill, np.percentile(front, 10)) if len(front) else sill
        # The doorway itself keeps its sill, so the paving still meets it.
        under = np.where(d < 6, sill, floor-.3)
        # Ground level with the sill is the floor people walk on. Only what rises above it goes.
        walked = sill if sill < floor+1 else floor
        intrudes = smooth((ground-walked-.15)/.3)
        level = np.where(inside[a] & (owner[a] == hall) & (hall > 0) & (d < HALL),
                         ground+(np.minimum(ground, under)-ground)*intrudes, level)
        out[a] = np.where(first, level, out[a])
        near[a] = np.minimum(near[a], d)
    return out


def clearance(hard):
    """Fade from finished ground to open soil over two metres."""
    if not hard.any():
        return np.ones(hard.shape)
    return np.clip((distance_transform_edt(~hard)-1)/2, 0, 1)


class Relief:
    """Apply the rules to one window of a city."""
    def __init__(self, city, doors=()):
        self.city = city
        self.shore = Shore(city.land.sea)
        from .geo import points_at
        self.points = [tuple(p) for p in doors]
        self.doors = [sh.Point(p).buffer(6) for p in doors]
        self.index = sh.STRtree(self.doors)
        self.trams = cKDTree(np.concatenate([np.empty((0, 2)), *(
            points_at(r.line, np.arange(0, r.line.length+5, 5)) for r in city.routes
            if not r.key.startswith(MEASURED))]))
        self.surveyed = sh.union_all([r.line for r in city.routes if r.key.startswith(MEASURED)])

    def covered(self, x0, z0, shape):
        """Rail just under a roof or street, open at its portals.

        Deeper layers are bored, so dips above them are real ground. A door
        pinned over the track opens from the street, not from the rails."""
        from .space import burned
        from rasterio.transform import Affine
        area = sh.box(x0, z0, x0+shape[1], z0+shape[0])
        lattice = Affine.translation(x0-.5, z0-.5)
        lines = [f.g for f in self.city.ways.near(area, 20) if f.get('railway') in ('subway', 'rail')
                 and (f.get('tunnel') in ('yes', 'building_passage') or f.get('covered') == 'yes')
                 and str(f.get('layer') or 0) in ('0', '-1')]
        if not lines:
            return np.zeros(shape, bool)
        # Joined first, so only real portals get a flat end.
        joined = sh.line_merge(sh.union_all(lines))
        out = burned([(joined.buffer(18, cap_style='flat'), 1)], shape, lattice).astype(bool)
        open_track = [f.g.buffer(4, cap_style='flat') for f in self.city.ways.near(area, 4)
                      if f.get('railway') in ('subway', 'rail') and f.get('tunnel') in (None, 'no')
                      and f.get('covered') in (None, 'no')]
        return out & ~burned([(g, 1) for g in open_track], shape, lattice).astype(bool) if open_track else out

    def measured(self, h, x0, z0):
        """The ground of a window without the banks that stairs climb on."""
        from .geo import GRID, X0, Z0
        cells, level = getattr(self.city.land, 'stair_banks', ((), ()))
        if not len(cells):
            return h
        z, x = np.divmod(cells, GRID[1])
        z, x = z+Z0-z0, x+X0-x0
        here = (z >= 0) & (z < h.shape[0]) & (x >= 0) & (x < h.shape[1])
        out = h.copy()
        out[z[here], x[here]] = np.minimum(h[z[here], x[here]], level[here])
        return out

    def halls(self, doors, x0, z0, shape):
        """Number the closed buildings that station doors open into."""
        from .space import burned
        from rasterio.transform import Affine
        numbers, wanted = {}, []
        for p in doors:
            at = sh.Point(p)
            near = [f for f in self.city.buildings.near(at, 3)
                    if f.get('building') not in ('roof', 'canopy', 'carport')]
            if near:
                f = min(near, key=lambda f: (f.g.distance(at), f.id))
                wanted.append(numbers.setdefault(f.id, (len(numbers)+1, f.g))[0])
            else:
                wanted.append(-1)
        owner = burned([(g, n) for n, g in numbers.values()], shape, Affine.translation(x0-.5, z0-.5))
        return owner, wanted

    def fixed(self, x0, z0, shape, doors=True):
        """Structures that keep their fitted ground, buildings, and their two-metre rim."""
        from .quays import _ZONES
        from .space import burned
        from rasterio.transform import Affine
        area = sh.box(x0, z0, x0+shape[1], z0+shape[0])
        city = self.city
        shapes = [(f.g.buffer(r), 1) for layer, r in (
            (city.tracks, 3), (city.bridges, 5), (city.crossings, 5),
            (city.platforms, 3)) for f in layer.near(area, r)]
        shapes += [(self.doors[i], 1) for i in self.index.query(area)] if doors else []
        # Barriers, steps and stacked paths carry their own surveyed levels. On the quays and
        # in the cuts beside line 15 a step along a mapped retaining wall is that wall.
        for f in city.ways.near(area, 3):
            if (f.get('barrier') in ('wall', 'city_wall') or
                    f.get('barrier') == 'retaining_wall' and (
                        f.g.intersects(_ZONES) or sh.dwithin(f.g, self.surveyed, CORRIDOR)) or
                    f.get('highway') == 'steps' or f.get('railway') == 'platform' or
                    f.get('railway') in ('rail', 'subway', 'light_rail', 'tram')
                    and f.get('tunnel') in (None, 'no')):
                shapes.append((f.g.buffer(3), 1))
        lattice = Affine.translation(x0-.5, z0-.5)
        built = [f.g for f in city.buildings.near(area, 2)]
        return tuple(burned(q, shape, lattice).astype(bool) for q in (
            shapes, [(g, 1) for g in built], [(g.buffer(2), 1) for g in built]))

    def apply(self, h, wet, ground, x0, z0):
        """h in metres with final water levels. Returns a new array."""
        from .layout import FLOWERS, GRASS, GROUND, ROCK, SAND, SHRUB, SOIL, WOOD
        source = h
        h = lids(h, self.covered(x0, z0, h.shape) & ~wet, self.measured(h, x0, z0))
        doors = [self.points[i] for i in self.index.query(sh.box(x0, z0, x0+h.shape[1], z0+h.shape[0]))]
        if doors:
            kept, solid, _ = self.fixed(x0, z0, h.shape, doors=False)
            h = np.where(kept | wet, h, thresholds(h, doors, solid, self.halls(doors, x0, z0, h.shape), x0, z0))
        signed = self.shore.distance(x0, z0, wet)
        steep = max(np.abs(np.diff(np.where(wet, np.nan, h), axis=a))[
            np.isfinite(np.diff(np.where(wet, np.nan, h), axis=a))].max(initial=0) for a in (0, 1))
        if h is source and not np.isfinite(signed).any() and steep <= 1:
            return h
        fixed, solid, beside = self.fixed(x0, z0, h.shape)
        soil = np.isin(ground, (GROUND, GRASS, WOOD, SHRUB, SOIL, FLOWERS))
        shoreline = soil | np.isin(ground, (ROCK, SAND))
        paved = ~shoreline & ~wet
        soft = clearance(paved | fixed | beside)
        # Doors hold their sills here too: a sill is never above all ground around it.
        held = kept if doors else fixed
        h = np.where(held | wet, h, footings(h, solid))
        out = banks(h, wet, signed, soft)
        out = batters(out, soil & ~wet & ~fixed & (signed > 2), solid, beside, paved)
        changed = np.abs(out-source) > 1e-6
        if not changed.any():
            return source
        z, x = np.nonzero(changed)
        d, _ = self.trams.query(np.column_stack((x+x0, z+z0)), distance_upper_bound=CORRIDOR+20)
        out[z, x] = source[z, x]+(out[z, x]-source[z, x])*smooth((d-CORRIDOR)/20)
        return out


def blocks(x0, z0, x1, z1):
    """Half-open cores that cover the lattice once, so shared vertices have one owner."""
    for z in range(z0, z1+1, BLOCK):
        for x in range(x0, x1+1, BLOCK):
            yield x, z, min(x+BLOCK, x1+1), min(z+BLOCK, z1+1)


def refit(city, ground, workers=1):
    """Run the rules over a finished bake lattice. Read all of it before writing."""
    from .geo import X0, X1, Z0, Z1
    from .height_owners import SOIL
    from .spread import spread
    land = city.land
    if land.heights:
        land.heights.pave(ground)
    relief = Relief(city, city.corridor.doors.values())

    def one(block):
        x, z, u, w = block
        a, b = max(X0, x-HALO), max(Z0, z-HALO)
        area = np.s_[b-Z0:min(Z1+1, w+HALO)-Z0, a-X0:min(X1+1, u+HALO)-X0]
        h = land.h[area]
        out = relief.apply(h, land.water[area], ground[area], a, b)
        if out is not h:
            core = np.s_[z-b:w-b, x-a:u-a]
            return np.s_[z-Z0:w-Z0, x-X0:u-X0], out[core].astype('float32')
    done = [d for d in spread(one, blocks(X0, Z0, X1, Z1), workers,
                               lost=None, at=list) if d]
    with land.writing('relief', SOIL):
        for area, core in done:
            land.put(area, core)
