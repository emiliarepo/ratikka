"""Grade every street and path on its own profile, then fit the ground to the street.

The old road bed spread all roads into one blurred surface, so two streets at
different levels bent each other. Here each street solves one profile along its
centre line, with a small steady cross fall. A stair climbs evenly between the streets
at its ends. A lattice point belongs to the street
it lies deepest in. Streets on one level blend, streets on two levels keep a clean
break between them. Verges leave the street edge at a slope that soil can hold.

The city is solved in blocks. A profile forgets what lies a hundred metres away, so
neighbouring blocks that share a wide rim find the same heights.
"""
from collections import defaultdict

import numpy as np
from rasterio.features import rasterize
from rasterio.transform import Affine
from scipy import sparse
from scipy.ndimage import grey_opening, label, maximum
from scipy.sparse.csgraph import connected_components
from scipy.sparse.linalg import splu
from scipy.spatial import cKDTree
import shapely as sh

from . import bridge_stairs, tunnel_mouths, underpasses
from .geo import GRID, X0, X1, Z0, Z1, points_at
from .layout import (ASPHALT_CYCLE, ASPHALT_WALK, CAST_ROAD, CYCLE, PAVE, ROAD, ROADSETTS, SETT, STONE, main_surface,
                     municipal, width)
from .spread import spread

ROADS = ('motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'unclassified', 'residential', 'living_street',
         'busway', 'service')
PATHS = ('cycleway', 'footway', 'pedestrian', 'path')
STEP = 1.5
SAMPLES = np.array([-.8, -.55, -.3, 0, .3, .55, .8])
STIFF = {True: 260., False: 60.}  # How far a profile bridges survey noise: about 9 m for streets, 6 m for paths
FALL = {True: .03, False: .025}
SAME = .6     # Streets closer in height than this are one surface
LANES = 5.    # Maximum spacing of lanes across a shared carriageway
STOREY = 4.   # and at this difference one runs over the other
KEEP = .05    # Holds the streets around such lanes. Their slope to the new level is about 20 m long
VERGE = 3.    # Soil beside a street follows a bank at least this far out
BANK = 6.     # and at most this far
WALL = .5     # A cut or a drop starts this far outside the street
CLIFF = 1.3   # Rise within VERGE that can be a wall or a rock face
SHEER = 1.2   # and the rise within one metre that makes it one
APART = 9.    # Paving up to this wide between two streets on one level lies as they do
HEAP = 2.5    # unless it stands higher than this, like a terrace
STEADY = 6.   # This much even survey along a street is ground, not a wall or the rest of a bridge
THIN = .3    # A strip under three metres wide that stands up like this was cut free by the streets beside it
TERRACE = .2  # A walkway a storey up is ground only where the survey is no steeper
CUTTING = 26. # An old survey can show the open cutting this far from a railway tunnel
CLIMB = 1.    # A stair steeper than this from end to end keeps the ground that was measured
ABUTMENT = 4.  # Before a bridge the survey can show its smeared edge this far
TRACK = 2.8   # Ground this close to a railway track never rises
TRAM = 1.9    # nor over a tram track this close
WET = .26
BLOCK = 768    # Lattice points solved together, each way
AROUND = 200.  # with the streets this far outside
RIM = 24       # and the ground this far outside
# Ground that a model in the game is fitted to: the stair of Eduskunta, the paths below the end of
# Opastinsilta, and the bank at the end of Kellosilta.
MODELLED = [sh.Polygon(q) for q in (
    [(-675, -272.3), (-659.8, -277.1), (-683.4, -353.5), (-698.7, -348.7)],
    [(-647.3, -3237.1), (-635.6, -3239.9), (-630.1, -3216.6), (-641.8, -3213.8)],
    [(-640, -3206), (-628, -3206), (-620, -3166), (-632, -3166)])]


class Block:
    """A rectangle of lattice points, `lo` up to but not including `hi`, and the streets around it."""
    def __init__(self, city, x, z):
        self.lo, self.hi = np.array([x, z]), np.minimum([x+BLOCK, z+BLOCK], [X1+1, Z1+1])
        self.box = sh.box(*self.lo, *self.hi)
        self.city, self.ways = city, city.ways.near(self.box, AROUND)
        self.routes = [r for r in city.land.routes if sh.dwithin(r.line, self.box, AROUND)]

    def near(self, layer, d=0):
        """Features of a city layer in or beside the block."""
        layer = getattr(self.city, layer, None)
        return layer.near(self.box, d) if layer else []

    def burn(self, rows, dtype='u1'):
        """Raster of (shape, value) on the points of the block and its rim."""
        rows = [q for q in rows if not q[0].is_empty]
        size = (self.hi-self.lo+2*RIM)[::-1]
        if not rows:
            return np.zeros(size, dtype)
        return rasterize(rows, out_shape=size, dtype=dtype, transform=Affine.translation(*(self.lo-RIM-.5)))

    def read(self, raster, p):
        """Values of a raster at lattice points."""
        x, z = np.clip(np.rint(p).astype(int)-(self.lo-RIM), 0, self.hi-self.lo+2*RIM-1).T
        return raster[z, x]


def paths_below_bridges(ways, land):
    """Paths whose survey can show the bridge overhead, and the bridges to fit in sections."""
    def at_grade(f):
        return (main_surface(f) and not f.g.is_ring and f.g.length >= 1.6 and f.get('area') != 'yes' and
                not f.get('indoor') and f.get('covered') != 'yes' and f.get('layer', '0') == '0' and
                f.get('level', '0') in ('0', '0.0'))

    def hidden(path, breadth):
        """A through path loses its survey only where an approach climbs a storey in one road width."""
        high = False
        for p in sh.get_parts(path.g.boundary):
            approaches = [f for f in ways.near(p) if f.id != path.id and f.get('highway') in PATHS and at_grade(f)]
            if not approaches:
                return False
            for f in approaches:
                at = f.g.project(p)
                run = f.g.interpolate([max(0., at-breadth), at, at+breadth])
                before, y, after = land.height(sh.get_coordinates(run))
                high |= y > min(before, after)+HEAP
        return high

    def below(path, deck, point, junction=None):
        """Keep the part of this path below the deck that contains the junction."""
        for part in sh.get_parts(path.g.intersection(deck)):
            if part.geom_type == 'LineString' and part.covers(point):
                start, stop = sorted(path.g.project(p) for p in sh.get_parts(part.boundary))
                turns[path.id].append((start, stop, junction))
                return part

    def turns_under(path, deck, roads, breadth):
        """A shared node with the lower road identifies a path turning along the underside."""
        for road in roads:
            for node in sorted(set(road.g.coords).intersection(path.g.coords)):
                point = sh.Point(node)
                if not deck.covers(point):
                    continue
                # Read both approaches beyond the blurred edge of the deck.
                at = road.g.project(point)
                reach = breadth+2.5
                dist = [max(0., at-reach), at, min(road.g.length, at+reach)]
                left, top, right = land.height(sh.get_coordinates(road.g.interpolate(dist)))
                if top <= max(left, right)+HEAP:
                    continue
                level = np.interp(at, dist[::2], [left, right])
                junction = path.g.project(point), width(road, road.get('highway'))/2, level
                part = below(path, deck, point, junction)
                # A split in the mapped path can still be under the same span.
                for end in sh.get_parts(path.g.boundary):
                    if part is not None and part.covers(end):
                        for f in ways.near(end):
                            if f.id != path.id and f.get('highway') in PATHS and at_grade(f) and f.g.touches(end):
                                below(f, deck, end)

    paths, bridges, turns = set(), set(), defaultdict(list)
    for way in ways:
        kind = way.get('highway')
        # A path entirely under a carriageway can follow it lengthwise.
        if way.get('bridge') not in (None, 'no') and (kind or '').removesuffix('_link') in ROADS:
            breadth = width(way, kind)
            deck = way.g.buffer(breadth/2, cap_style='flat')
            nearby = ways.near(deck)
            roads = [f for f in nearby if f.get('highway') in ROADS and at_grade(f) and f.g.crosses(way.g)]
            for path in nearby:
                if path.get('highway') not in PATHS or not at_grade(path):
                    continue
                if deck.covers(path.g):
                    if hidden(path, breadth):
                        paths.add(path.id)
                    continue
                turns_under(path, deck, roads, breadth)
        if kind not in ('platform', 'bridleway') or not at_grade(way):
            continue
        over = [f for f in ways.near(way.g) if f.get('highway') and f.get('bridge') not in (None, 'no')
                and f.g.crosses(way.g)]
        if not over:
            continue
        if kind == 'platform':
            ends = sh.get_coordinates(way.g)[[0, -1]]
            crossings = sh.get_coordinates(sh.intersection(way.g, [f.g for f in over]))
            if not all(any(f.get('highway') in PATHS and at_grade(f) and f.g.boundary.intersects(p)
                           for f in ways.near(p)) for p in sh.points(ends)):
                continue
            if land.height(crossings).max() <= land.height(ends).max() + HEAP:
                continue
        paths.add(way.id)
        bridges.update(f.id for f in over)
    return paths, bridges, turns


class Sections:
    """Cross sections of the streets of a block, about 1.5 m apart, each with its place in the shared solution."""
    def __init__(self, block):
        city = block.city
        rows, chains, unknown, nodes = [], [], [], {}
        hidden, junctions = [], []
        count = 0
        self.lanes = {}
        self.nodes = set()  # Every mapped point of these streets, in centimetres
        for f in block.ways:
            kind = (f.get('highway') or '').removesuffix('_link')
            road, tunnel = kind in ROADS, f.id in city.underpass_ways
            if not road and kind not in PATHS and f.id not in city.paths_below:
                continue
            # A bridge joins the streets at its ends, but lies on no ground.
            deck = not tunnel and f.get('bridge') not in (None, 'no') and not f.g.is_ring
            raised = f.get('layer', '0') != '0' and not tunnel and not deck
            if (not (main_surface(f) or tunnel or deck) or f.get('area') == 'yes' or f.get('indoor') or
                    f.get('level', '0') not in ('0', '0.0') and not (raised or deck) or f.get('covered') == 'yes' or
                    f.g.length < 1.6):
                continue
            self.nodes.update(map(tuple, np.rint(sh.get_coordinates(f.g)*100).astype(int)))
            n = max(2, int(np.ceil(f.g.length/STEP))+1)
            along = np.linspace(0, f.g.length, n)
            p = points_at(f.g, along)
            u = points_at(f.g, along+1.2)-points_at(f.g, along-1.2)
            u /= np.maximum(.05, np.hypot(*u.T))[:, None]
            half = width(f, f.get('highway'))/2
            ids = np.arange(count, count+n)
            if f.id in city.paths_below and kind != 'bridleway':
                hidden.append(slice(count, count+n))
                # Clear every corner of a metre cell crossed by the centre line.
                # A corner left at deck level cuts a step across a narrow path.
                half = max(half, np.sqrt(2.))
            widths = np.full(n, half, dtype=float)
            for start, stop, junction in city.turns_below.get(f.id, ()):
                under = (along >= start) & (along <= stop)
                hidden.append(ids[under])
                widths[under] = max(half, np.sqrt(2.))
                if junction is not None:
                    at, radius, level = junction
                    junctions.append((ids[abs(along-at) <= radius], level))
            count += n
            for end in (0, -1):
                key = tuple(np.rint(p[end]*100).astype(int))
                ids[end] = nodes.setdefault(key, ids[end])
            # A side street that ends on the middle of another way shares its height there.
            rows.append(np.column_stack((p, u, widths, along, np.full(n, road), np.full(n, tunnel),
                                         np.full(n, raised), np.full(n, deck))))
            if road and f.get('oneway') == 'yes' and f.get('name') and not (deck or tunnel or raised):
                self.lanes[len(chains)] = f
            chains.append(np.full(n, len(chains)))
            unknown.append(ids)
        q = np.concatenate(rows or [np.empty((0, 10))])
        self.p, self.u, self.half, self.along = q[:, :2], q[:, 2:4], q[:, 4], q[:, 5]
        self.road, self.tunnel, self.raised, self.deck = (q[:, 6:10] > 0).T
        self.chain, self.id = (np.concatenate(v or [np.empty(0, int)]) for v in (chains, unknown))
        self.normal = np.column_stack((-self.u[:, 1], self.u[:, 0]))
        if not len(q):
            return
        inside = ((self.p > (X0+2, Z0+2)) & (self.p < (X1-2, Z1-2))).all(axis=1)
        self.survey(city.land, inside)
        self.known &= ~self.deck
        self.weight[self.deck] = 0
        # The open parts of a bridleway keep their survey. A hidden path
        # takes its level from the paths at either end.
        for path in hidden:
            self.weight[path] = self.fall[path] = 0
        self.terraces(block)
        self.under(block)
        for i, level in junctions:
            self.level[i] = level
            self.weight[i] = 1.
            self.floor[i] = -np.inf
        self.over(block)
        self.lost()
        self.pin(block.routes)

    def survey(self, land, inside):
        """Level and cross fall of each section as measured, robust against walls beside the street."""
        at = self.p[None]+self.normal[None]*(self.half[:, None]*SAMPLES[:, None, None])
        y = np.full(at.shape[:2], np.nan)
        y[:, inside] = land.height(at[:, inside].reshape(-1, 2)).reshape(len(SAMPLES), -1)
        y[y < WET] = np.nan
        known = np.isfinite(y).sum(axis=0) >= 4
        y[:, ~known] = 0
        self.level = np.nanmedian(y, axis=0)
        d = self.half*SAMPLES[:, None]
        # Median of the pairwise slopes: one shoulder on a cliff does not tip the street.
        i, j = np.triu_indices(len(SAMPLES), 2)
        self.fall = np.nanmedian((y[j]-y[i])/(d[j]-d[i]), axis=0)
        spread = np.nanmedian(np.abs(y-self.level), axis=0)
        self.weight = known/(1+(spread/.12)**2)
        self.known = known
        # Along the edge of a cut the survey is a mix of two levels. The lower one still holds.
        self.floor = np.where(known & (self.weight < .2), np.nanmin(np.where(known, y, 0), axis=0), -np.inf)

    def terraces(self, block):
        """Districts such as East Pasila have walkways a storey above the street.

        Such a walkway is ground where the survey shows a level floor. Elsewhere it is a deck or a roof, and stays out."""
        up = np.flatnonzero(self.raised)
        if not len(up):
            return
        y, same = self.level, self.chain[1:] == self.chain[:-1]
        steep = np.flatnonzero(same & (np.abs(np.diff(y)) > TERRACE*np.maximum(.3, np.abs(np.diff(self.along)))))
        off = self.weight < .2
        off[steep] = off[steep+1] = True
        off &= self.raised
        ground = np.flatnonzero(~self.raised & ~self.deck)
        if len(ground):
            d, near = cKDTree(self.p[ground]).query(self.p[up], k=min(8, len(ground)), distance_upper_bound=15)
            d, near = d.reshape(len(up), -1), near.reshape(len(up), -1)
            half = np.r_[self.half[ground], 0][near]
            across = np.abs((self.u[up][:, None]*np.r_[self.u[ground], [[0, 0]]][near]).sum(axis=2)) < .7
            off[up[((d < half+.5) & across).any(axis=1)]] = True
        houses = [f.g for f in block.near('buildings')]
        if houses:
            off[up[sh.STRtree(houses).query(sh.points(self.p[up]), predicate='intersects')[0]]] = True
        self.weight[off] = 0
        self.known &= ~off

    def under(self, block):
        """The survey shows the bridge, not the street below it. Such a street runs on between the two sides.

        A walkway that follows the street overhead for a block is no reason to give up the survey, only to doubt it
        on a pavement."""
        self.tip, self.shade, self.bank = np.zeros((3, len(self.p)), bool)
        self.crossing = []
        over = [f for f in block.ways if f.get('bridge') not in (None, 'no') and (f.get('highway') or f.get('railway'))
                and f.g.geom_type == 'LineString']
        if over:
            # The survey smears the edge that a bridge rests on. Its street runs straight on to it.
            tips = [f.g.coords[k] for f in over if f.get('highway') for k in (0, -1)]
            turn = self.chain[1:] != self.chain[:-1]
            for loose in (np.flatnonzero(np.r_[True, turn]), np.flatnonzero(np.r_[turn, True])):
                loose = loose[cKDTree(np.array(tips or [(1e9, 1e9)])).query(self.p[loose])[0] < .02]
                at = np.full(self.chain[-1]+1, np.inf)
                at[self.chain[loose]] = self.along[loose]
                distance = np.abs(self.along-at[self.chain])
                self.tip |= distance < ABUTMENT
                self.bank |= self.road & (distance < self.half+ABUTMENT)
            self.weight[self.tip] = 0
            decks = [f.g.buffer(width(f, f.get('highway') or 'footway')/2+2.5, cap_style='flat') for f in over]
            hit, deck = sh.STRtree(decks).query(sh.points(self.p), predicate='intersects')
            lines = np.array([f.g for f in over])[deck]
            at = sh.line_locate_point(lines, sh.points(self.p[hit]))
            v = np.subtract(*(sh.get_coordinates(sh.line_interpolate_point(lines, np.clip(at+o, 0, sh.length(lines))))
                              for o in (1.2, -1.2)))
            along = np.abs((self.u[hit]*v).sum(axis=1)) > .85*np.hypot(*v.T)
            self.shade[hit[along]] = True
            self.weight[hit[~along]] = 0
            opened = np.array([f.id in block.city.land.path_bridges for f in over])
            self.crossing = hit[opened[deck] & ~along]

    def over(self, block):
        """A street runs on level across the trench of a path tunnel, and over a railway tunnel that was once a cutting."""
        slabs, points = block.city.underpass_slabs.near(block.box, AROUND), sh.points(self.p)
        self.dug, self.below = np.zeros((2, len(self.p)), bool)
        if len(slabs):
            at, slab = sh.STRtree([f.g.buffer(1.5) for f in slabs]).query(points, predicate='intersects')
            below = np.array([f.get('below') for f in slabs])
            across = np.abs((self.u[at]*below[slab]).sum(axis=1)) < .75
            self.weight[at[across]] = 0
        # Below a lid the survey shows the lid.
        for f in block.near('covered', AROUND):
            at = np.flatnonzero(sh.dwithin(points, f.g, .4))
            v = np.subtract(f.g.coords[-1], f.g.coords[0])
            self.below[at[np.abs(self.u[at]@v) > .7*np.linalg.norm(v)]] = True
        self.weight[self.below] = 0
        # In front of a tunnel it mixes the street with the hill above.
        mouths = block.near('mouths', AROUND)
        if mouths:
            self.weight[tunnel_mouths.blurred(mouths, self.p, self.u) & ~self.raised & ~self.deck] = 0
        self.floor[self.weight == 0] = -np.inf
        rails = [f.g for f in block.ways if f.get('railway') in ('rail', 'subway', 'light_rail') and
                 f.get('tunnel') not in (None, 'no') and f.g.geom_type == 'LineString']
        if rails:
            self.dug[sh.STRtree(rails).query(points, predicate='dwithin', distance=CUTTING)[0]] = True

    def lost(self):
        """Streets that no survey reaches, not even through the streets they lead to, have nothing to go by."""
        step = np.flatnonzero(self.chain[1:] == self.chain[:-1])
        n = len(self.p)
        graph = sparse.coo_matrix((np.ones(len(step)), (self.id[step], self.id[step+1])), shape=(n, n))
        part = connected_components(graph, directed=False)[1][self.id]
        self.known &= np.bincount(part, self.weight > 0)[part] > 1

    def pin(self, routes):
        """The rail decides the level of the street it runs in."""
        for r in routes:
            d, i = r.tree.query(self.p, distance_upper_bound=12)
            near = np.flatnonzero(d < 12)
            y = r.h[i[near]]-.035
            ok = (np.abs(y-self.level[near]) < 1.2) & ~self.tip[near] & ~self.deck[near]
            near, y = near[ok], y[ok]
            pull = np.clip((12-d[near])/7, 0, 1)
            self.level[near] += (y-self.level[near])*pull
            self.weight[near] += 30*pull
            self.fall[near] *= 1-pull

    def joints(self):
        """Section triples across the ends of two ways that run on as one street."""
        ends = defaultdict(list)
        for n in np.flatnonzero(np.r_[True, self.chain[1:] != self.chain[:-1]]):
            ends[self.id[n]].append((n, n+1, 1))
        for n in np.flatnonzero(np.r_[self.chain[1:] != self.chain[:-1], True]):
            ends[self.id[n]].append((n, n-1, -1))
        out = []
        for group in ends.values():
            for a, (n, i, s) in enumerate(group):
                out += [(i, n, j) for m, j, t in group[a+1:]
                        if self.road[n] == self.road[m] and s*t*float(self.u[n]@self.u[m]) < -.85]
        return np.array(out, dtype=int).reshape(-1, 3)

    def steady(self):
        """Sections in a stretch of at least STEADY metres that the survey shows level and even."""
        clean = self.weight > .4
        clean[1:] &= (self.chain[1:] != self.chain[:-1]) | (np.abs(np.diff(self.level)) < .3*STEP)
        run = np.cumsum(np.r_[True, (self.chain[1:] != self.chain[:-1]) | ~clean[1:] | ~clean[:-1]])
        size = np.bincount(run, clean)
        return clean & (size[run]*STEP >= STEADY)

    def linked_lanes(self):
        at = {}
        for i, f in self.lanes.items():
            for p in f.g.coords:
                at.setdefault((f.get('name'), p), []).append(i)
        pairs = set()
        for link, f in self.lanes.items():
            for p, q in zip(f.g.coords, f.g.coords[1:]):
                if np.hypot(p[0]-q[0], p[1]-q[1]) > LANES:
                    continue
                for i in at[f.get('name'), p]:
                    for j in at[f.get('name'), q]:
                        if i != j and link not in (i, j):
                            pairs.add((min(i, j), max(i, j)))
        return pairs

    def twins(self):
        """Pairs of sections of two streets too close beside each other for a wall, where the survey puts them on two
        levels, and of the streets that meet them. Every pair of such streets counts, so that they stay together all
        the way. About a storey apart, one of them runs over the other."""
        none = np.empty(0, int), np.empty(0, int)
        k = np.flatnonzero(self.road & self.known & ~self.deck & ~self.tunnel & ~self.raised)
        if len(k) < 2:
            return none
        a, b = k[cKDTree(self.p[k]).query_pairs(LANES+STEP, output_type='ndarray')].T
        a, b = (q[self.chain[a] != self.chain[b]] for q in (a, b))
        off = self.p[a]-self.p[b]
        aside, ahead = np.abs((off*self.normal[b]).sum(axis=1)), np.abs((off*self.u[b]).sum(axis=1))
        # A street can share its name with the ramp to a garage. Only widen the search where a
        # short mapped link runs straight across the gap between two lanes of the same street.
        low, high = np.minimum(self.chain[a], self.chain[b]), np.maximum(self.chain[a], self.chain[b])
        stride = self.chain.max()+1
        pair = low*stride+high
        shared = np.isin(pair, [i*stride+j for i, j in self.linked_lanes()])
        gap = aside-self.half[a]-self.half[b]
        beside = ((np.abs((self.u[a]*self.u[b]).sum(axis=1)) > .95) & (ahead < STEP/2+.1) &
                  np.where(shared, (aside < LANES) & (gap < .5), (aside < 4.2) & (gap < -.5)))
        apart = np.abs(self.h[a]-self.h[b])
        two = [q for q in np.unique(pair[beside & (apart > SAME)]) if np.median(apart[beside & (pair == q)]) < STOREY]
        joined = beside & np.isin(pair, two)
        if not joined.any():
            return none
        lanes = np.union1d(low[joined], high[joined])
        meet = (np.hypot(*off.T) < STEP/2+.1) & (np.isin(low, lanes) | np.isin(high, lanes)) & (apart < STOREY+1)
        return a[joined | meet], b[joined | meet]

    def level_out(self, smooth, push, col, n, trust=None):
        """Heights of all sections, near the survey as far as the smooth terms allow, and how far each reading counts.

        With the `trust` of an earlier result, only what the smooth terms add can move a street."""
        # Read an old cutting only where it agrees with the street on both sides.
        w, lift = trust or (np.where(self.dug, 0, self.weight), np.zeros(len(col)))
        floor = np.maximum(self.floor, -1e3)
        for _ in range(1 if trust else 3):
            used = w, lift
            gram = smooth+sparse.diags(np.bincount(col, w+lift, n))
            h = splu(gram.tocsc(), permc_spec='MMD_AT_PLUS_A', options=dict(SymmetricMode=True)).solve(
                np.bincount(col, w*self.level+lift*floor, n)+push)
            lift = np.where(h[col] < self.floor-.2, .5, lift)
            # Bridge remnants and walls pull less each time. A long clean stretch is ground, whatever the profile says.
            off = np.where(self.steady() & (np.abs(h[col]-self.level) > SAME), 0, h[col]-self.level)
            w = self.weight/(1+(off/.35)**2)*~(self.dug & (self.level < h[col]-2.5))
        return h[col], used

    def solve(self):
        """Least squares over the network of the block: near the survey, never abrupt along a street."""
        _, col = np.unique(self.id, return_inverse=True)
        n, m = col.max()+1, len(col)
        same = self.chain[2:] == self.chain[:-2]
        i = np.flatnonzero(same)
        i = np.concatenate((np.column_stack((i, i+1, i+2)), self.joints()))
        stiff = np.where(self.road[i[:, 1]], STIFF[True], STIFF[False])**.5
        bend = sparse.csr_matrix((np.concatenate((stiff, -2*stiff, stiff)),
                                  (np.tile(np.arange(len(i)), 3), col[i.T.ravel()])), shape=(len(i), n))
        first = np.flatnonzero(self.chain[1:] == self.chain[:-1])
        # Where the survey shows nothing, a profile takes the straight way, and a loose end stays level.
        blind = self.weight == 0
        slack = np.where(blind[first] & blind[first+1], 2., .15)
        hold = sparse.csr_matrix((np.concatenate((slack, -slack)), (np.tile(np.arange(len(first)), 2),
                                                                   np.concatenate((col[first], col[first+1])))),
                                 shape=(len(first), n))
        # A pavement beside a street follows it, unless the survey puts it on another level.
        roads, paths = (np.flatnonzero(q & ~self.deck) for q in (self.road, ~self.road))
        tree = cKDTree(self.p[roads])
        d, near = tree.query(self.p[paths], k=[1, 2, 3, 4], distance_upper_bound=18)
        # Two streets meet in one point. Take the first of them, whatever the tree found.
        near = np.where(d < d[:, :1]+1e-6, near, len(roads)).min(axis=1)
        ok = near < len(roads)
        a, b = paths[ok], roads[near[ok]]
        off = np.abs(((self.p[a]-self.p[b])*self.normal[b]).sum(axis=1))
        gap = off-self.half[a]-self.half[b]
        parallel = np.abs((self.u[a]*self.u[b]).sum(axis=1)) > .9
        # Under a lid or a deck a section does not know its own level.
        seen = (self.weight[a] > 0) & (self.weight[b] > 0)
        ok = (gap < 3) & parallel & seen
        # A pavement below an upper walkway seems to stand on a ledge. It is level with its street.
        ledge = ok & self.shade[a] & (self.level[a]-self.level[b] > SAME)
        self.weight[a[ledge]], self.floor[a[ledge]] = 0, -np.inf
        ok &= ledge | (np.abs(self.level[a]-self.level[b]) < SAME)
        a, b = a[ok], b[ok]
        tie = np.full(len(a), 1.2)
        side = np.sign(((self.p[a]-self.p[b])*self.normal[b]).sum(axis=1))
        rise = np.clip(self.fall[b], -.03, .03)*side*np.minimum(off[ok], self.half[b])+.03
        beside = sparse.csr_matrix((np.concatenate((tie, -tie)), (np.tile(np.arange(len(a)), 2),
                                                                np.concatenate((col[a], col[b])))), shape=(len(a), n))
        smooth = bend.T@bend+hold.T@hold+beside.T@beside+sparse.eye(n)*1e-6
        push = beside.T@(tie*rise)
        self.h, trust = self.level_out(smooth, push, col, n)
        a, b = self.twins()
        if len(a):
            tie = np.full(len(a), 3.)
            twin = sparse.csr_matrix((np.concatenate((tie, -tie)), (np.tile(np.arange(len(a)), 2),
                                                                  np.concatenate((col[a], col[b])))), shape=(len(a), n))
            # Everything else keeps its height. A street with a poor survey would swing up behind its lanes.
            keep = np.bincount(col, np.where(np.isin(col, col[np.r_[a, b]]), 0, KEEP), n)
            old = np.zeros(n)
            old[col] = self.h
            self.h, _ = self.level_out(smooth+twin.T@twin+sparse.diags(keep), push+keep*old, col, n, trust)
        cap = np.where(self.road, FALL[True], FALL[False])
        fall = np.clip(np.nan_to_num(self.fall), -cap, cap)
        total = np.cumsum(np.r_[0, fall])
        reach = np.arange(m)
        lo = np.maximum(reach-8, np.searchsorted(self.chain, self.chain, 'left'))
        hi = np.minimum(reach+9, np.searchsorted(self.chain, self.chain, 'right'))
        self.fall = (total[hi]-total[lo])/(hi-lo)
        ahead = np.zeros(m)
        ahead[first] = (self.h[first+1]-self.h[first])/np.maximum(.1, self.along[first+1]-self.along[first])
        last = np.r_[self.chain[1:] != self.chain[:-1], True]
        ahead[last] = np.r_[0, ahead[:-1]][last]
        self.grade = ahead
        # A mapped road across a quarry face can be older than the survey.
        # If the ground rises faster than one in one over twelve metres
        # and even the smoothed road exceeds one in two, neither is a road
        # profile. Preserve the face and one more span on both shoulders.
        span = int(np.ceil(12/STEP))
        road = self.known & self.road & ~self.deck & ~self.tunnel & ~self.raised & ~self.dug
        cliff = np.flatnonzero(road[:-span] & road[span:] & (self.chain[:-span] == self.chain[span:]) &
                               (np.abs(self.level[span:]-self.level[:-span]) > 12) &
                               (np.abs(self.h[span:]-self.h[:-span]) > 6))
        for start in cliff:
            around = slice(max(0, start-span), start+2*span+1)
            self.known[around] &= self.chain[around] != self.chain[start]

    def stairs(self, block):
        """Add the stairs, once the streets have their levels. Each climbs evenly from one street it meets to the next.

        Left out, a stair would lie on a cliff wherever the streets above and below it square off their ground."""
        ground = np.flatnonzero(self.known | self.deck)
        if not len(ground):
            return
        tree, rows = cKDTree(self.p[ground]), []
        for f in block.ways:
            if (f.get('highway') != 'steps' or f.get('layer', '0') != '0' or f.get('level', '0') not in ('0', '0.0') or
                    f.get('area') == 'yes' or f.g.geom_type != 'LineString' or f.g.is_ring or f.g.length < 1 or
                    any(f.get(k) not in (None, 'no') for k in ('bridge', 'tunnel', 'indoor', 'covered', 'conveying')) or
                    bridge_stairs.aloft(block.city.ways, block.city.land, f)):
                continue
            # The streets at its ends, and those that share a mapped point with it at a landing.
            nodes = sh.get_coordinates(f.g)
            place = np.r_[0, np.cumsum(np.hypot(*np.diff(nodes, axis=0).T))]
            d, near = tree.query(nodes, distance_upper_bound=STEP/2+.05)
            met = np.array([tuple(q) in self.nodes for q in np.rint(nodes*100).astype(int)])
            met[[0, -1]] = True
            met &= np.isfinite(d)
            if not met.any():
                continue
            level = block.city.land.height(np.clip(nodes, (X0, Z0), (X1, Z1)))
            half = np.zeros(len(nodes))
            level[met], half[met] = self.h[ground[near[met]]], self.half[ground[near[met]]]
            met[[0, -1]] = True
            place, level, half = place[met], level[met], half[met]
            if (level < WET).any():
                continue
            # A street is level to its edge, so the climb starts there, if the stair is long enough.
            room = np.diff(place)
            tight = np.minimum(1, .5*room/np.maximum(half[1:]+half[:-1], .1))
            before, after = np.r_[0, half[1:]*tight], np.r_[half[:-1]*tight, 0]
            if (np.abs(np.diff(level)) > CLIMB*(room-before[1:]-after[:-1])).any():
                continue
            knots = np.column_stack((place-before, place+after)).ravel()
            n = max(2, int(np.ceil(f.g.length/STEP))+1)
            along = np.linspace(0, f.g.length, n)
            p, fore, back = (points_at(f.g, along+q) for q in (0, .6, -.6))
            u = fore-back
            u /= np.maximum(.05, np.hypot(*u.T))[:, None]
            h, up, down = (np.interp(along+q, knots, np.repeat(level, 2)) for q in (0, .1, -.1))
            rows.append((p, u, np.full(n, width(f, 'steps')/2), along, h, (up-down)/.2))
        if not rows:
            return
        p, u, half, along, h, grade = (np.concatenate(q) for q in zip(*rows))
        chain = np.repeat(np.arange(len(rows)), [len(r[0]) for r in rows])+self.chain[-1]+1
        no, yes = np.zeros(len(p), bool), np.ones(len(p), bool)
        # Like a raised walkway, a stair gives way to every street it touches.
        for name, more in dict(p=p, u=u, normal=np.column_stack((-u[:, 1], u[:, 0])), half=half, along=along, h=h,
                               grade=grade, chain=chain, fall=np.zeros(len(p)), known=yes, raised=yes, road=no,
                               tunnel=no, deck=no, dug=no, below=no, bank=no).items():
            setattr(self, name, np.concatenate((getattr(self, name), more)))


def splat(s, block, reach, size=20000):
    """Every lattice point near every section: (point, section, metres outside the street edge, level, side)."""
    far = s.half[:, None]+reach+3
    good = np.flatnonzero(s.known & ((s.p > block.lo-far) & (s.p < block.hi+far)).all(axis=1))
    for start in range(0, len(good), size):
        k = good[start:start+size]
        wide = np.ceil((s.half[k]+reach).max())
        # Samples half a metre apart leave no lattice point out.
        d, t = (q.ravel() for q in np.meshgrid(np.arange(-wide, wide+.01, .5), (-.5, 0, .5)))
        j, c = np.nonzero(np.abs(d)[None] <= (s.half[k]+reach)[:, None])
        k = k[j]
        # Sections fan out on the outside of a bend.
        x = np.rint(s.p[k]+s.normal[k]*d[c, None]+s.u[k]*(t[c]*(1+np.abs(d[c])*.06))[:, None]).astype(np.int64)
        off = x-s.p[k]
        t, across = (off*s.u[k]).sum(axis=1), (off*s.normal[k]).sum(axis=1)
        ok = (np.abs(t) < 1.1+.06*np.abs(across)) & (x >= block.lo).all(axis=1) & (x < block.hi).all(axis=1)
        # Several samples round to one point. It counts once for each section.
        near = x[ok]-block.lo
        once = np.unique((k[ok]*(BLOCK+1)+near[:, 1])*(BLOCK+1)+near[:, 0], return_index=True)[1]
        k, x, t, across = (q[ok][once] for q in (k, x, t, across))
        edge = np.abs(across)-s.half[k]
        flat = np.clip(across, -s.half[k], s.half[k])
        yield (x[:, 1]-Z0)*GRID[1]+x[:, 0]-X0, k, edge, s.h[k]+s.grade[k]*t+s.fall[k]*flat, np.sign(across)


def clear(block, s, parts):
    """Leave out a street where a slab carries it. The ground there is the floor of the trench."""
    slabs = block.city.underpass_slabs.near(block.box, 2*RIM)
    if not slabs:
        return parts
    at, k, edge = parts[:3]
    raster = block.burn([(underpasses.hollow(f), n+1) for n, f in enumerate(slabs)], 'int32')
    slab = block.read(raster, spots(at))
    below = np.array([(0, 0), *(f.get('below') for f in slabs)])
    stay = (slab == 0) | (np.abs((s.u[k]*below[slab]).sum(axis=1)) >= .75) | s.below[k]
    # Past the slab a path in a tunnel gives way to anything on the ground.
    edge[s.tunnel[k] & (slab == 0)] += 50
    return [q[stay] for q in parts]


def spots(at):
    return np.column_stack((at % GRID[1]+X0, at//GRID[1]+Z0))


def held(block):
    """Ground that a wall can hold up or that has a mapped wall: paving and retaining walls."""
    paved = {ASPHALT_CYCLE, ASPHALT_WALK, CAST_ROAD, CYCLE, PAVE, ROAD, ROADSETTS, SETT, STONE}
    shapes = [f.g for f in block.city.streets.near(block.box, RIM) if municipal(f) in paved]
    shapes += [f.g.buffer(4) for f in block.ways if f.get('barrier') in ('retaining_wall', 'wall')]
    return block.burn([(g, 1) for g in shapes]).astype(bool)


def blend(y, weights, starts):
    """Average each point's consecutive samples. Both sums start with the first sample of that point."""
    return np.add.reduceat(weights*y, starts)/np.add.reduceat(weights, starts)


def fit(city, x, z):
    """The ground that the streets of a block change: lattice points, their new heights, which are free, which lie at a
    stair, and the number of sections."""
    block, land = Block(city, x, z), city.land
    s = Sections(block)
    if len(s.p):
        s.solve()
        s.stairs(block)
    parts = [np.concatenate(q) for q in zip(*splat(s, block, BANK+.5))] if len(s.p) else []
    if not parts or not len(parts[0]):
        return np.empty(0, int), np.empty(0, 'f4'), np.empty(0, bool), np.empty(0, bool), 0
    at, k, edge, y, side = clear(block, s, parts)
    # Deepest inside wins. A street beats a path of the same depth.
    order = np.lexsort((edge+np.where(s.road[k], 0, .3)+np.where(s.raised[k], .3, 0), at))
    at, k, edge, y, side = (q[order] for q in (at, k, edge, y, side))
    change = np.r_[True, at[1:] != at[:-1]]
    group = np.cumsum(change)-1
    starts = np.flatnonzero(change)
    first = starts.copy()
    # A wide approach can reach across a path at the foot of the bank.
    # Keep the lower path and the corners of its cells on the ground.
    bank = s.bank[k[first]]
    if bank.any():
        path = np.flatnonzero(bank[group] & (edge <= 1.) & ~s.road[k] & ~s.raised[k] & ~s.tunnel[k] & ~s.deck[k])
        path = path[y[path] < y[first[group[path]]]-STOREY]
        if len(path):
            nearest = path[np.r_[True, np.diff(group[path]) != 0]]
            first[group[nearest]] = nearest
    cells, e, level = at[first], edge[first], y[first]
    near = (edge < e[group]+1.2) & (np.abs(y-level[group]) < SAME)
    w = near*np.exp(-(np.maximum(edge, -3)-np.maximum(e[group], -3))/.45)
    level = blend(y, w, starts)
    # Distance to the street across the strip, if there is one.
    out = s.normal[k[first]]*side[first][:, None]
    other = np.full(len(cells), np.inf)
    across = (s.normal[k]*side[:, None]*out[group]).sum(axis=1) < -.3
    np.minimum.at(other, group[across], edge[across])
    old = land.h.flat[cells].astype(float)
    spot = spots(cells)
    # An old bank between two streets that the city paved since is gone.
    top = level.copy()
    np.maximum.at(top, group[across], y[across])
    rise = np.where(e+other < APART, old-top, 0)*(np.abs(top-level) < SAME)*block.read(held(block), spot)
    # Only the block: the whole city has 800 million points.
    row, col = np.divmod(cells, land.h.shape[1])
    row, col = row-row.min(), col-col.min()
    lump = np.zeros((row.max()+1, col.max()+1), 'f4')
    lump[row, col] = rise
    parts, _ = label(lump > SAME)
    own = parts[row, col]
    heap = (own > 0) & (maximum(lump, parts, np.arange(parts.max()+1))[own] < HEAP)

    def survey(at):
        return land.height(np.clip(spot+out*np.asarray(at)[:, None], (X0, Z0), (X1, Z1)))
    wet = land.water.flat[cells]
    on = (e <= .15) | (first != starts)
    if len(s.crossing):
        # A narrow branch crossing the same opening needs the cell corners too.
        on |= (e+s.half[k[first]] <= np.sqrt(2.)) & np.isin(k[first], s.crossing)
    # The survey smears a wall over two or three metres. Read it past the smear, so the face starts at the street.
    line = np.stack([survey(q-e) for q in np.arange(-.5, VERGE+.6, .5)])
    sheer = np.abs(line[2:]-line[:-2]).max(axis=0)
    cliff = (np.abs(survey(VERGE-e)-level) > CLIFF) & (sheer > SHEER)
    # Only paving needs a wall to hold it. Rock and earth keep the face that was measured.
    cliff &= block.read(held(block), spot+out*np.maximum(0, VERGE+.5-e)[:, None])
    beyond = survey(np.clip(1.6*(1-(e-WALL)/(VERGE-WALL)), 0, 1.6))
    # Two metres out for each metre of height, as far as there is room.
    t = np.clip(e/np.clip(2.4*np.abs(old-level), VERGE, BANK), 0, 1)
    # A drop or a cut deeper than a verge is not blended away.
    shallow = np.clip(2-np.abs(old-level), 0, 1)
    bank = old+(level-old)*(1-t*t*(3-2*t))*shallow
    # A strip between two streets has no room for a bank. If they differ in level, a wall halfway holds the upper one.
    on |= e+other < VERGE+1
    on |= heap
    fresh = np.where(on, level, np.where(cliff, np.where(e < WALL, level, beyond), bank))
    rails = [f.g for f in city.tracks.near(block.box, RIM) if not f.get('operating') and f.get('railway') != 'tram']
    beside = block.read(block.burn([(g.buffer(TRACK), 1) for g in rails]), spot) > 0
    fresh = np.where(beside, np.minimum(fresh, old), fresh)
    keep = wet | (old < WET) | (block.read(block.burn([(g, 1) for g in MODELLED if g.intersects(block.box)]), spot) > 0)
    # Trains run at the bottom of a deep cutting that was covered later. Its roof is a model of its own.
    keep |= s.dug[k[first]] & (level-old > 2)
    # A side street never rises over the tram track beside it.
    for r in block.routes:
        d, i = r.tree.query(spot, distance_upper_bound=TRAM)
        near = np.flatnonzero(d < TRAM)
        top = r.h[i[near]]-.035
        near, top = near[np.abs(fresh[near]-top) < SAME], top[np.abs(fresh[near]-top) < SAME]
        fresh[near] = np.minimum(fresh[near], top)
    inside = ((s.p >= block.lo) & (s.p < block.hi)).all(axis=1)
    # The survey reads the streets alone. Stairs come after them.
    return cells, np.where(keep, old, fresh).astype('f4'), ~(on | keep), k[first] >= len(s.level), int((s.known & inside).sum())


def shave(h, was, free):
    """Cut the strips that stand alone since `was`. A ridge that the survey knows stays."""
    low = grey_opening(h, (3, 3))
    up = h-low
    thin = free & (up > THIN) & (up > 2*(was-grey_opening(was, (3, 3))))
    h[thin] = low[thin]


def shave_strips(land, cells, was, free):
    """The same for a block of lattice points."""
    rows, cols = np.divmod(cells, land.h.shape[1])
    top, left = max(rows.min()-3, 0), max(cols.min()-3, 0)
    area = np.s_[top:rows.max()+4, left:cols.max()+4]
    window = land.h[area].copy()
    before, loose = window.copy(), np.zeros(window.shape, bool)
    before[rows-top, cols-left] = was
    loose[rows-top, cols-left] = free
    shave(window, before, loose)
    land.put(area, window)


def height_faults(cells, old, new):
    """Check exceptional cuts and fills against both original surveys before writing a block."""
    from . import terrain

    # Four storeys leaves room for the deepest ordinary rail and street cuttings.
    limit = 4*STOREY
    check = ~np.isfinite(new) | (np.abs(new-old) > limit)
    if not check.any():
        return
    row, col = np.divmod(cells[check], GRID[1])
    top, left = row.min(), col.min()
    window = terrain.PROJECTED @ terrain.Affine.translation(left, top)
    shape = (row.max()-top+1, col.max()-left+1)
    city, national = (a[row-top, col-left] for a in terrain.surveys(shape, window))
    h = new[check]
    bad = ~np.isfinite(h) | ((np.abs(h-city) > limit) & (np.abs(h-national) > limit))
    for i in np.flatnonzero(bad):
        yield (f'street at {X0+col[i]}, {Z0+row[i]} fitted to {h[i]:.2f} m, '
               f'surveys {city[i]:.2f} and {national[i]:.2f} m')


def apply(city, workers=3):
    """Lay every street into land.h."""
    underpasses.extend(city)
    tunnel_mouths.extend(city)
    city.paths_below, city.land.path_bridges, city.turns_below = paths_below_bridges(city.ways, city.land)
    blocks = [(x, z) for z in range(Z0, Z1+1, BLOCK) for x in range(X0, X1+1, BLOCK)]
    # Starting workers pays off for a district and more. No block sees another's result.
    out = spread(lambda at: fit(city, *at), blocks, workers if len(blocks) >= 12 else 1,
                 lost=((), (), (), (), 0), at=lambda b: [*b, b[0]+BLOCK, b[1]+BLOCK])
    out = [q for q in out if len(q[0])]
    was = [city.land.h.flat[cells] for cells, *_ in out]
    # Outside the worker fallback so a failed survey check stops the bake.
    faults = [fault for (cells, h, *_), old in zip(out, was) for fault in height_faults(cells, old, h)]
    if faults:
        raise ValueError('\n'.join(faults))
    for cells, h, *_ in out:
        city.land.put(np.divmod(cells, city.land.h.shape[1]), h)
    for (cells, _, free, *_), old in zip(out, was):
        shave_strips(city.land, cells, old, free)
    # The bank that a stair climbs on, with the ground that was measured there.
    banks = [(cells[up], old[up]) for (cells, h, _, stair, _), old in zip(out, was) for up in [stair & (h > old)]]
    cells, old = (np.concatenate(q) for q in zip(*banks)) if banks else (np.empty(0, int), np.empty(0, 'f4'))
    city.land.stair_banks = cells, old
    city.counts['street_sections'] = sum(n for *_, n in out)
