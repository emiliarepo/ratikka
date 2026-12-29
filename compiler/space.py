"""Paint coherent land use and resolve every placement against the same indices."""
from collections import defaultdict
import math
import numpy as np
from rasterio.transform import Affine
from scipy.ndimage import binary_dilation, find_objects, label, maximum_filter, uniform_filter
from scipy.spatial import cKDTree
import shapely as sh
from shapely import Point, LineString, box

from . import landmark_steps
from .burn import burn
from .geo import BOUND, GRID, T, X0, X1, Z0, Z1, Layer, Feature, digest, parts, points_at
from .layout import (GROUND,GRASS,WOOD,SHRUB,ROCK,GRAVEL,PAVE,ROAD,ROADSETTS,STONE,SETT,TRAM,
                     CYCLE,ASPHALT_CYCLE,ASPHALT_WALK,CAST_ROAD,STOP,SOIL,FLOWERS,QUAY,CONCRETE,CROSSING,CURB,ROAD_WIDTH,PATH_WIDTH,
                     DECKING,main_surface,width)
from .paving import PAVED_PLANT_EXCLUDED, blocks_trunk, fill_grates, mapped_tree
from .terrain import VERTICES, stencil


def tile_key(x,z):
    return int(math.floor(x/T)),int(math.floor(z/T))


def burned(entries,shape=GRID,transform=VERTICES):
    return burn(entries, np.zeros(shape, dtype=np.uint8), transform)


def street_entries(city):
    return sorted(city.surfaces,key=lambda f: f.get('priority'))


def paint(layers, shape, transform):
    # Low-priority OSM features fill private space and brand-new construction.
    # Authoritative YLRE edges win wherever there is an inventory polygon.
    return burned([(f.g,f.get('material')) for f in layers],shape,transform)


# What needs the open sky. A park, a wood or a garden on the map often goes on under the houses in it.
OPEN_AIR = (GROUND, GRASS, WOOD, SHRUB, FLOWERS, SOIL)


def floored(ground, houses, transform):
    """Pave the open ground that lies under a house. People see it through glass fronts and in covered passages."""
    houses = [(f.g, 1) for f in houses if f.get('location') != 'underground' and not str(f.get('layer') or '').startswith('-')]
    if not houses:
        return ground
    under = burned(houses, ground.shape, transform) > 0
    return np.where(under & np.isin(ground, OPEN_AIR), np.uint8(PAVE), ground)


def near_water(sea, points):
    """Keep the few long shorelines on the prepared side of the distance test."""
    candidates = np.zeros(len(points), dtype=bool)
    for water in sea:
        sh.prepare(water.g)
        candidates |= sh.dwithin(water.g, points, 2.)
    # Keep the original point-first predicate for rounding at the clearance limit.
    near = np.zeros(len(points), dtype=bool)
    indices = np.flatnonzero(candidates)
    if len(indices):
        hits = sea.index.query(points[indices], predicate='dwithin', distance=1.15)
        near[indices[hits[0]]] = True
    return near


TREE_KINDS = ('pine','spruce','birch','linden','maple','oak','rowan','willow','cherry')
TREE_GENERA = (
    (('betula','populus','alnus'),'birch'),
    (('acer',),'maple'),
    (('quercus',),'oak'),
    (('sorbus',),'rowan'),
    (('salix',),'willow'),
    (('prunus','malus'),'cherry'),
)


def tree_kind(f):
    species = str(f.get('suku') or f.get('genus') or '').lower()
    if 'pinus' in species:
        return 'pine'
    if species.startswith(('picea','abies','larix')) or f.get('leaf_type')=='needleleaved':
        return 'spruce'
    # Further Puurekisteri genera keep distinct crowns. Birch and linden
    # remain the fallbacks for the older classes.
    for genera,kind in TREE_GENERA:
        if species.startswith(genera):
            return kind
    return 'linden'


def tree_height(f):
    size = f.get('kokoluokka') or '27'
    diameter = int(size.split(' ')[0]) if size[:1].isdigit() else 22
    return round(min(21.,4.7+diameter*.23) * (.87 + digest(f.id)%29*.01),1)


# Free ground between the edge of a mapped path and the middle of an invented plant.
BESIDE = {'wood': .4, 'bush': .5, 'grass': 0., 'flower': 0.}
# An invented lamp leaves this much on each side of the middle of a mapped path.
LAMP_CLEAR = 1.


def on_path(ways, bounds, points, margin):
    """Which points stand on a mapped path. Most paths are narrower than the metre grid that places plants."""
    out = np.zeros(len(points), dtype=bool)
    paths = [f for f in ways.near(bounds, 12) if f.get('highway') in PATH_WIDTH and f.get('area') != 'yes'
             and main_surface(f)]
    if paths and len(points):
        reach = np.array([width(f, f.get('highway'))/2+margin for f in paths])
        hits = sh.STRtree(points).query(np.array([f.g for f in paths]), predicate='dwithin', distance=reach)
        out[hits[1]] = True
    return out


def on_track(ways, bounds, points, margin):
    """Which points stand beside a mapped railway. The list of tracks leaves many of them out, and some bridges."""
    out = np.zeros(len(points), dtype=bool)
    rails = [f.g for f in ways.near(bounds, 12) if f.get('railway') in ('rail', 'subway', 'light_rail', 'tram') and
             f.get('tunnel') in (None, 'no')]
    if rails and len(points):
        out[sh.STRtree(points).query(np.array(rails), predicate='dwithin', distance=margin)[1]] = True
    return out


NO_PLANTS = (*PAVED_PLANT_EXCLUDED, STOP)
_SLIVER_BARE = (GROUND, GRASS)
_SLIVER_HARD = (ROAD, ROADSETTS, CAST_ROAD, PAVE, STONE, SETT, CURB,
                CYCLE, ASPHALT_WALK, ASPHALT_CYCLE, TRAM, CONCRETE, CROSSING)


def bed_margins(ground):
    """Close unmarked gaps between track beds and continue the road up to the outer bed.

    Only on the three-sample grid. Read all four directions from the same survey so a
    repaired strip cannot carry a second one past a kerb, a lawn or a junction.
    """
    if TRAM not in ground:
        return ground
    out = ground.copy()
    road = np.isin(ground, (ROAD, ROADSETTS, CAST_ROAD, CURB))
    for src, dst, edge in ((ground, out, road), (ground.T, out.T, road.T)):
        # Parallel beds can leave a metre of unclassified ground between the rails.
        # Read both ends before filling, so a marked lawn or path always breaks the run.
        for gap in (1, 2, 3):
            between = (src[:, :-gap-1] == TRAM) & (src[:, gap+1:] == TRAM)
            for i in range(1, gap+1):
                between &= src[:, i:i+between.shape[1]] == GROUND
            for i in range(1, gap+1):
                dst[:, i:i+between.shape[1]][between] = TRAM
        for a, b, street in ((src, dst, edge), (src[:, ::-1], dst[:, ::-1], edge[:, ::-1])):
            bare = (a[:, :-2] == TRAM) & (a[:, 1:-1] == GROUND)
            one = bare & street[:, 2:]
            b[:, 1:-1][one] = a[:, 2:][one]
            two = bare[:, :-1] & (a[:, 2:-1] == GROUND) & street[:, 3:]
            b[:, 1:-2][two] = b[:, 2:-1][two] = a[:, 3:][two]
    return out


def paving_edges(ground):
    """Join a single coarse paving sample between asphalt and a concrete apron to the apron."""
    if PAVE not in ground or ROAD not in ground:
        return ground
    out = ground.copy()
    for src, dst in ((ground, out), (ground.T, out.T)):
        a, b = src[:, :-2], src[:, 2:]
        between = ((a == ROAD) & (b == CONCRETE)) | ((b == ROAD) & (a == CONCRETE))
        dst[:, 1:-1][between & (src[:, 1:-1] == PAVE)] = CONCRETE
        # A diagonal line of paving samples can leave bare gaps against a lawn.
        verge = ((a == ROAD) & (b == GRASS)) | ((b == ROAD) & (a == GRASS))
        beside = (src[2:, 1:-1] == PAVE) | (src[:-2, 1:-1] == PAVE)
        dst[1:-1, 1:-1][verge[1:-1] & beside & (src[1:-1, 1:-1] == GROUND)] = PAVE
    return out


def heal_slivers(ground, passes=2):
    """Eliminate 1- and 2-texel bare/grass seam slivers trapped between paved surfaces."""
    if ground.shape[0] < 3 or ground.shape[1] < 3:
        return ground
    out = ground.copy()
    for _ in range(max(1, passes)):
        c = out[1:-1, 1:-1]
        n, s, w, e = out[:-2, 1:-1], out[2:, 1:-1], out[1:-1, :-2], out[1:-1, 2:]
        bare = np.isin(c, _SLIVER_BARE)
        hn = np.isin(n, _SLIVER_HARD)
        hs = np.isin(s, _SLIVER_HARD)
        hw = np.isin(w, _SLIVER_HARD)
        he = np.isin(e, _SLIVER_HARD)
        trapped = bare & ((hn & hs) | (hw & he) | ((hn.astype(np.uint8) + hs + hw + he) >= 3))
        if not trapped.any():
            break
        rows, cols = np.nonzero(trapped)
        nxt = out.copy()
        for r, col in zip(rows.tolist(), cols.tolist()):
            vals = [int(v) for v, ok in ((n[r, col], hn[r, col]), (s[r, col], hs[r, col]),
                                         (w[r, col], hw[r, col]), (e[r, col], he[r, col])) if ok]
            # Majority paved neighbour; deterministic tie-break by first seen.
            nxt[r + 1, col + 1] = max(vals, key=vals.count)
        out = nxt
    return out


_ORPHAN_SPECK = (CURB, CYCLE)


# A kerb of 15 cm meets a cell centre at least once in so many cells of its own line.
KERB_GAP = 3


def alone(ground):
    """Kerb and cycle path cells, without the outermost ring, that belong to no line.

    The edge codes draw a kerb between two cell centres, so its own cells may lie apart.
    That takes a change of material across the kerb. A kerb through a lawn has none, and
    would leave a row of dots. A cycle path has no such code and needs a neighbour.
    """
    c = ground[1:-1, 1:-1]
    n, s, w, e = ground[:-2, 1:-1], ground[2:, 1:-1], ground[1:-1, :-2], ground[1:-1, 2:]
    beside = (n == c) | (s == c) | (w == c) | (e == c)
    border = (n != s) | (w != e)
    kerb = np.isin(ground, CURB)
    size = 2*KERB_GAP+1
    line = (uniform_filter(kerb.astype('f4'), size, mode='constant')*size*size > 1.5)[1:-1, 1:-1]
    return np.isin(c, _ORPHAN_SPECK) & ~beside & ~((c == CURB) & line & border)


def heal_orphan_specks(ground):
    """Dissolve single CURB/CYCLE cells that belong to no line."""
    if ground.shape[0] < 3 or ground.shape[1] < 3:
        return ground
    isolated = alone(ground)
    if not isolated.any():
        return ground
    out = ground.copy()
    n, s, w, e = ground[:-2, 1:-1], ground[2:, 1:-1], ground[1:-1, :-2], ground[1:-1, 2:]
    rows, cols = np.nonzero(isolated)
    for r, col in zip(rows.tolist(), cols.tolist()):
        vals = [int(v) for v in (n[r, col], s[r, col], w[r, col], e[r, col]) if int(v) != 255]
        if vals:
            out[r + 1, col + 1] = max(vals, key=vals.count)
    return out


# A kerb of 15 cm in a lawn shows as dashes. A dash is shorter than this many cells.
KERB_DASH = 15
_LAWN = (GROUND, GRASS, WOOD, SHRUB)


def heal_kerb_dashes(ground):
    """Give the loose pieces of a kerb back to the lawn that lies on both sides of it.

    A kerb between two materials is drawn along their edge, so its broken cells do no harm.
    One inside a lawn has no such edge and leaves a row of dashes. A piece that reaches the
    outermost ring may go on outside, and stays.
    """
    kerb = ground == CURB
    if not kerb.any():
        return ground
    names, count = label(kerb, np.ones((3, 3)))
    padded = np.pad(ground, 1, mode='edge')
    lawn = np.isin(padded, _LAWN)
    edge = (padded != CURB) & ~lawn
    # Any other neighbour, also across a corner, means that the kerb borders something.
    borders = maximum_filter(edge, 3)[1:-1, 1:-1]
    beside = np.bincount(names[borders & kerb], minlength=count+1) > 0
    out = ground.copy()
    for n, part in enumerate(find_objects(names), 1):
        rows, cols = part
        if (beside[n] or max(rows.stop-rows.start, cols.stop-cols.start) > KERB_DASH or not rows.start or not cols.start
                or rows.stop == ground.shape[0] or cols.stop == ground.shape[1]):
            continue
        ring = tuple(slice(max(0, a.start-1), a.stop+1) for a in part)
        here = names[ring] == n
        around = ground[ring][maximum_filter(here, 3) & np.isin(ground[ring], _LAWN)]
        if len(around):
            out[ring][here] = np.bincount(around).argmax()
    return out


_GROUNDED_PROPS = frozenset({'light', 'bin', 'seat', 'rack', 'parked_car', 'bollard'})


def sanitize_props(props_by_tile, height_fn, *, min_y=0.35, max_slope=0.45):
    """Drop street props on water or steep cliffs and re-snap y to final terrain."""
    removed = 0
    for key, items in props_by_tile.items():
        kept = []
        for item in items:
            kind = item[0]
            if kind not in _GROUNDED_PROPS:
                kept.append(item)
                continue
            x, z = float(item[1]), float(item[3])
            y = float(height_fn(x, z))
            if y < min_y:
                removed += 1
                continue
            dx = float(height_fn(x + 1.0, z)) - float(height_fn(x - 1.0, z))
            dz = float(height_fn(x, z + 1.0)) - float(height_fn(x, z - 1.0))
            if (dx * dx + dz * dz) ** 0.5 * 0.5 > max_slope:
                removed += 1
                continue
            updated = list(item)
            updated[2] = round(y, 2)
            kept.append(updated)
        props_by_tile[key] = kept
    return removed


class Space:
    x0,z0 = X0,Z0

    def __init__(self,city,workers=1):
        self.city = city
        self.props = defaultdict(list)
        self.plants = defaultdict(list)
        self.walks = defaultdict(list)
        self.cars = defaultdict(list)
        self.trackbeds = self.make_beds()
        self.ground = paint(street_entries(city), GRID, VERTICES)
        from .relief import refit
        refit(city, self.ground, workers)
        canopy_entries = [(f.g, int(round(f.get('canopy_m'))))
                          for f in sorted(city.surfaces, key=lambda f: f.get('priority'))
                          if f.get('source') == 'hsy' and (f.get('canopy_m') or 0) > 0]
        self.canopy = burned(canopy_entries, GRID, VERTICES) if canopy_entries else None
        from .secondary import sauna_base
        columns=[q for key in ('vallila_blocks','kansi_blocks','pasila_blocks','rata_blocks','niemi_blocks','junatie_blocks','metrosilta_blocks')
                 for q in getattr(city,key,())]
        columns.extend(getattr(city,'sompa_blocks',{}).values())
        self.blocks=stencil([city.tilkka_piers
                             if f.id=='b794033' and hasattr(city,'tilkka_piers') else
                             sauna_base(f).difference(city.sompa_cut)
                             if f.id=='b873795' and hasattr(city,'sompa_cut') else sauna_base(f)
                             for f in city.buildings]+columns).astype(bool)
        from .kaisa import exclude
        exclude(self.blocks)
        self.solid = stencil([f.g.buffer(2.8) for f in city.tracks] + [f.g.buffer(.45) for f in city.platforms]
                             + [f.g for f in city.bridges] + [f.g for f in city.crossings]).astype(bool)
        self.solid |= self.blocks | city.land.water
        outline=getattr(city,'pasila_outline',None)
        if outline is not None:
            self.solid|=stencil([outline]).astype(bool)
        self.forbid = binary_dilation(self.solid,iterations=1)
        if hasattr(city,'metrosilta_outline'):
            # Preserve the traffic traces beneath the elevated railway.
            self.forbid |= binary_dilation(stencil([city.metrosilta_outline]),iterations=1)
        if hasattr(city,'junatie_outline'):
            self.forbid |= stencil([city.junatie_outline]).astype(bool)
        # Grass pavers remain transport infrastructure, including the margins.
        if len(city.grass_beds):
            self.forbid |= stencil([f.g for f in city.grass_beds]).astype(bool)
        # Include the railways under the railway station where they are mapped.
        lines = [w.g for w in city.ways if w.get('railway') in ('rail','narrow_gauge') and main_surface(w)]
        if lines:
            self.forbid |= binary_dilation(stencil(lines).astype(bool),iterations=2)
        # Author the apron once, shared between terrain, surface queries,
        # vegetation, city furniture and the rendered station.
        from .yard import exclude
        exclude(self.forbid, self.ground)
        self.greens = self.generate_trees()
        self.forbid |= np.isin(self.ground, NO_PLANTS)
        city.counts['empty_grates'] = fill_grates(city.surfaces, self.greens)
        self.place_furniture(workers)
        self.traffic()

    def make_beds(self):
        from .railcross import BED_RADIUS, surveyed_bed
        radius=BED_RADIUS
        beds = []
        for f in self.city.tracks:
            if f.get('bridge') or f.get('tunnel') or f.get('operating'):
                continue
            g = f.g.simplify(.035).buffer(radius,quad_segs=3)
            g = surveyed_bed(self.city,f,g,radius)
            outline=getattr(self.city,'pasila_outline',None)
            if outline is not None and g.intersects(outline):
                g=g.difference(outline)
            if not g.is_empty:
                beds.append(Feature(f.id,g,dict(material=TRAM)))
        return Layer(beds)

    def textures(self,i,k,factor):
        x,z = i*T,k*T
        # Bed margins reach three cells. Two sliver passes read one neighbour each, the speck pass reads
        # KERB_GAP, and a kerb dash is at most KERB_DASH long.
        # Repair the guard texel with the same context as the adjacent tile.
        radius = 3+2+KERB_GAP+KERB_DASH
        margin = (radius+1)/factor
        area = box(x-margin,z-margin,x+T+margin,z+T+margin)
        n = T*factor+2*(radius+1)
        transform = Affine.translation(x-margin,z-margin) @ Affine.scale(1/factor)
        # Ground textures are cell-centred at both resolutions. The placement
        # grid (self.ground) samples vertices and would shift coarse materials.
        features = sorted(self.city.surfaces.near(area), key=lambda f:f.get('priority'))
        painted = paint(features,(n,n),transform)
        ground = floored(painted, self.city.buildings.near(area), transform)
        floor = ground != painted
        beds = burned([(f.g,f.get('material')) for f in self.trackbeds.near(area)],(n,n),transform)
        ground = np.where((beds>0)&(~np.isin(ground,[ROAD,ROADSETTS,SETT,STONE,PAVE,CYCLE,ASPHALT_CYCLE,ASPHALT_WALK,CAST_ROAD])),TRAM,ground)
        if factor == 3:
            ground = bed_margins(ground)
        else:
            ground = paving_edges(ground)
        # The earth around a house is no gap between its floor and a path.
        ground = np.where(floor, ground, heal_slivers(np.where(floor, painted, ground)))
        ground = heal_kerb_dashes(heal_orphan_specks(ground))
        return ground[radius:-radius,radius:-radius].astype(np.uint8)

    def generate_trees(self):
        rails = Layer(f for f in self.city.ways if f.get('railway') in ('rail','subway','light_rail','tram') and f.get('tunnel') in (None,'no'))
        candidates = sorted((f for f in self.city.trees if f.g.within(BOUND)),key=lambda f:f.id)
        recorded = cKDTree(np.array([(f.g.x,f.g.y) for f in candidates]).reshape(-1,2))
        extra = [f for f in self.city.nodes if f.get('natural')=='tree' and f.g.within(BOUND)]
        if extra:
            distances = recorded.query([[f.g.x,f.g.y] for f in extra])[0]
            candidates.extend(f for f,d in zip(extra,distances) if d>2.7)
        coords = np.array([(f.g.x,f.g.y) for f in candidates]).reshape(-1,2)
        zz = np.rint(coords[:,1]).astype(int)-Z0
        xx = np.rint(coords[:,0]).astype(int)-X0
        ok = ~self.forbid[zz,xx]
        heights = self.city.land.height(coords)
        wet = sh.contains_xy(sh.union_all([f.g for f in self.city.land.sea]),*coords.T)
        keep = []
        on_traffic = 0
        for f,(x,z),y,valid,material in zip(candidates,coords,heights,ok&~wet,self.ground[zz,xx]):
            if (not valid or y<.39 or self.city.corridor.blocks_way((x,z)) or self.city.buildings.touches(f.g,.6) or
                    self.city.tracks.touches(f.g,3.05) or rails.touches(f.g,3.05) or self.city.platforms.touches(f.g,.6)):
                continue
            if mapped_tree(f.id):
                if blocks_trunk(self.city, f.g):
                    on_traffic += 1
                    continue
            elif material in NO_PLANTS:
                continue
            keep.append(f)
            self.plants[tile_key(x,z)].append([round(x,2),round(float(y),2),round(z,2),
                                                 tree_height(f),tree_kind(f),digest(f.id),f.id])
        self.city.counts['removed_tree'] += len(candidates) - len(keep)
        self.city.counts['mapped_trees_on_traffic'] = on_traffic
        self.city.counts['registered_trees'] = len(keep)
        return Layer(keep)

    def understory(self,i,k,bounds,distance):
        rng = np.random.default_rng(digest(f'vegetation/{i}/{k}'))
        x0,z0 = i*T,k*T
        window = self.ground[z0-self.z0:z0-self.z0+T,x0-self.x0:x0-self.x0+T]
        # All random samples still need a classified planting surface. Multiple
        # densities keep the birch margins open and the conifer stands dense.
        tile_plants = list(self.plants[i,k])
        if not np.any(np.isin(window,[WOOD,GRASS,SHRUB,ROCK,FLOWERS])):
            return tile_plants
        prescriptions = [
            (5.75,{WOOD:1.,GRASS:.032,ROCK:.052},'wood'),
            (2.18 if distance<330 else 3.8,{SHRUB:1.,WOOD:.09,ROCK:.011},'bush'),
        ]
        if distance<290:
            prescriptions.extend([(2.35,{GRASS:.48,WOOD:.085},'grass'),
                                  (1.24,{FLOWERS:1.,GRASS:.016},'flower')])
        old = self.greens.near(bounds,3.2)
        measured = cKDTree([[f.g.x,f.g.y]for f in old]) if old else None
        for spacing,types,kind in prescriptions:
            if not np.isin(window,list(types)).any():
                continue
            count = int(T/spacing)
            # Jittered strata are aligned across shared tile boundaries.
            points = np.column_stack([a.ravel() for a in np.meshgrid(np.arange(count),np.arange(count))])
            points = (points+rng.uniform(.16,.84,size=points.shape))*(T/count)+[x0,z0]
            xx = np.rint(points[:,0]).astype(int)-self.x0
            zz = np.rint(points[:,1]).astype(int)-self.z0
            land = self.ground[zz,xx]
            exclude = self.forbid[zz,xx].copy()
            if measured and kind=='wood':
                exclude |= measured.query(points)[0]<3.9
            p = np.zeros(256)
            for code,prob in types.items():
                p[code] = prob
            valid=(rng.random(len(xx))<p[land])&(~exclude)
            idx = np.nonzero(valid)[0]
            if not len(idx):
                continue
            chosen = points[idx]
            # Keep invented trunks and bushes farther from pedestrian corridors
            # than mapped grates. Cull using exact vector geometry at the end.
            h = self.city.land.height(chosen)
            check = sh.points(chosen)
            ok = (h > .50) & ~near_water(self.city.land.sea, check)
            for layer,margin in ((self.city.tracks,3.25),(self.city.buildings,1.3),
                                 (self.city.platforms,1.)):
                near = layer.index.query(check,predicate='dwithin',distance=margin)
                ok[near[0]]=False
            ok &= ~on_path(self.city.ways, bounds, check, BESIDE[kind]) & ~on_track(self.city.ways, bounds, check, 3.25)
            size = rng.uniform(.72,1.28,len(h))
            seed = rng.integers(1,2**30,len(h))
            species = rng.choice(['pine','spruce','birch','linden'],len(h),p=[.42,.19,.31,.08])
            for j in np.nonzero(ok)[0]:
                x,z = chosen[j]
                plant = kind
                if kind=='wood':
                    plant = 'pine' if land[idx[j]]==ROCK else str(species[j])
                    canopy_m = int(self.canopy[zz[idx[j]], xx[idx[j]]]) if self.canopy is not None else 0
                    if canopy_m > 0:
                        base_h = canopy_m * (.94 if plant == 'birch' else 1.0)
                    else:
                        base_h = 12.8 if plant!='spruce' else 15.8
                    scale = base_h * size[j]
                else:
                    scale = {'grass':.41,'flower':.58,'bush':1.26}[kind]*size[j]
                tile_plants.append([round(x,2),round(float(h[j]),2),round(z,2),round(scale,2),plant,int(seed[j])])
        if flights := landmark_steps.BY_TILE.get((i, k)):
            return [p for p in tile_plants if not landmark_steps.on_steps(p, flights)]
        return tile_plants

    def place_furniture(self,workers=1):
        ways = self.city.ways
        road = Layer(f for f in ways if f.get('highway') in ROAD_WIDTH and main_surface(f))
        walk = Layer(f for f in ways if f.get('highway') in PATH_WIDTH and main_surface(f))
        tracked = []
        for f in self.city.nodes:
            if not f.g.within(BOUND):
                continue
            x,z = f.g.x,f.g.y
            kind = {'street_lamp':'light','traffic_signals':'signal'}.get(f.get('highway'))
            kind = kind or {'bench':'seat','waste_basket':'bin','bicycle_parking':'rack'}.get(f.get('amenity'))
            if not kind or self.forbid[round(z)-Z0,round(x)-X0]:
                continue
            if self.city.buildings.touches(f.g,.55) or self.city.platforms.touches(f.g,1.25):
                continue
            if self.greens.touches(f.g,.85):
                continue
            route = (walk if kind in ('seat','bin','rack') else road).nearest(f.g)
            size = 1.
            if kind=='seat':
                # A blocked seat is suppressed rather than projected onto an
                # arbitrary path. Keep a pedestrian route through wide plazas.
                if walk.touches(f.g,1.45) or road.touches(f.g,2.4):
                    self.city.counts['removed_seat']+=1
                    continue
            s = route.g.project(f.g)
            a,b = points_at(route.g,[s-1.6,s+1.6])
            dx,dz=b-a
            yaw = math.atan2(dz,dx)
            if (x-a[0])*(-dz)+(z-a[1])*dx>0:
                yaw += math.pi
            y=self.city.land.at(x,z)
            if y<.35:
                continue
            if kind=='seat':
                blade = LineString([[x-.94*math.cos(yaw),z-.94*math.sin(yaw)],
                                    [x+.94*math.cos(yaw),z+.94*math.sin(yaw)]]).buffer(.29)
                if any(f.get('path') or f.get('road') for f in self.city.surfaces.near(blade,.05)):
                    self.city.counts['removed_seat']+=1
                    continue
            self.props[tile_key(x,z)].append([kind,round(x,2),round(float(y),2),round(z,2),
                                                 round(yaw,3),round(size,2),f.id])
            self.city.counts[kind]+=1
            tracked.append(Feature(f.id,f.g,{'kind':kind}))
        from .suojatie import resolve
        self.crosswalks = resolve(self.city,self.props)
        self.furniture = Layer(tracked)
        self.forbid |= stencil([self.city.corridor.approaches()]).astype(bool)
        self.fill_offroute_streetlife(road, walk)
        self.streets = self.city.roads.tiles(self.city, self.props, workers)

    def fill_offroute_streetlife(self, road, walk):
        """Add deterministic streetlamps, bollards, and curbside parked cars on quiet residential streets."""
        from .kerbside import SOURCE, Lines, by_the_kerb
        from .roads import carriageways
        from .streetlamps import Spots
        lines = None if SOURCE.is_file() else Lines(self.city.ways)
        survey = carriageways(self.city.streets)
        existing_lights = Layer(f for f in self.furniture if f.get('kind') == 'light')
        added_lights = Spots()
        for f in road:
            hw = f.get('highway')
            if hw not in ('residential', 'tertiary', 'unclassified', 'living_street') or f.id not in self.city.roads.of:
                continue
            if f.g.length < 28:
                continue
            w_half = self.city.roads.width(f.id) * 0.5
            lamp_offset = w_half + 0.85
            for s in np.arange(12.0, f.g.length - 10.0, 28.0):
                a, b = points_at(f.g, [s - 1.0, s + 1.0])
                dx, dz = b - a
                norm = math.hypot(dx, dz)
                if norm < 1e-6:
                    continue
                tx, tz = dx / norm, dz / norm
                nx, nz = -tz, tx
                cx, cz = points_at(f.g, [s])[0]
                side = 1 if (digest(f'{f.id}:{int(s)}') % 2 == 0) else -1
                # Where the path beside the street takes one side, the lamp stands on the other.
                side = next((a for a in (side, -side) if not walk.touches(
                    Point(cx + a * nx * lamp_offset, cz + a * nz * lamp_offset), LAMP_CLEAR)), 0)
                if not side:
                    continue
                lx, lz = cx + side * nx * lamp_offset, cz + side * nz * lamp_offset
                if not (X0 + 2 <= lx < X1 - 2 and Z0 + 2 <= lz < Z1 - 2):
                    continue
                pt = Point(lx, lz)
                if (self.forbid[round(lz) - Z0, round(lx) - X0]
                        or self.city.buildings.touches(pt, 0.7)
                        or self.city.tracks.touches(pt, 3.0)
                        or self.city.platforms.touches(pt, 1.4)
                        or self.greens.touches(pt, 1.1)
                        or existing_lights.touches(pt, 24.0)):
                    continue
                if added_lights.within(lx, lz, 24.0):
                    continue
                ly = self.city.land.at(lx, lz)
                if ly < 0.35:
                    continue
                yaw = math.atan2(dz, dx) + (math.pi if side > 0 else 0.0)
                lid = f'offroute-light:{f.id}:{int(s)}'
                self.props[tile_key(lx, lz)].append(['light', round(lx, 2), round(float(ly), 2),
                                                     round(lz, 2), round(yaw, 3), 1.0, lid])
                self.city.counts['light'] += 1
                added_lights.add(lx, lz)

                # Place an occasional curbside parked car along wider residential streets clear of tracks & crossings.
                if lines is not None and hw == 'residential' and w_half >= 2.75 and (digest(f'car:{f.id}:{int(s)}') % 3 == 0):
                    street, _ = self.city.roads.of[f.id]
                    spot = by_the_kerb(lines, street, (cx, cz), survey)
                    if not spot:
                        continue
                    (px, pz), cyaw = spot
                    if not (X0 + 4 <= px < X1 - 4 and Z0 + 4 <= pz < Z1 - 4):
                        continue
                    cpt = Point(px, pz)
                    if (added_lights.within(px, pz, 1.2)
                            or self.city.buildings.touches(cpt, 1.4)
                            or self.city.tracks.touches(cpt, 4.2)
                            or self.city.crossings.touches(cpt, 6.0)
                            or walk.touches(cpt, 1.2)):
                        continue
                    py = self.city.land.at(px, pz)
                    if py < 0.3 or self.city.land.water[round(pz) - Z0, round(px) - X0]:
                        continue
                    cid = f'offroute-car:{f.id}:{int(s)}'
                    self.props[tile_key(px, pz)].append(['parked_car', round(px, 2), round(float(py), 2),
                                                         round(pz, 2), round(cyaw, 3), 1.0, cid])
                    self.city.counts['parked_car'] += 1
        self.city.counts['sanitized_props'] += sanitize_props(self.props, self.city.land.at)

    def traffic(self):
        """Keep sufficiently long, obstacle-free sections for local movement."""
        for f in self.city.ways:
            kind = f.get('highway')
            if f.get('area')=='yes' or not main_surface(f):
                continue
            pedestrian = kind in ('footway','pedestrian','path')
            if not pedestrian and kind not in ('primary','secondary','residential','tertiary','unclassified'):
                continue
            minimum = 18. if pedestrian else 39.
            if f.g.length<minimum or self.city.mainline.distance(f.g)>430:
                continue
            line = f.g.simplify(.12)
            if not pedestrian:
                line = line.offset_curve(min(width(f,kind)*.24,2.05) if f.get('oneway')!='yes' else .12)
            if line.geom_type!='LineString' or line.length<minimum:
                continue
            stations=np.linspace(0,line.length,1+int(np.ceil(line.length/1.65)))
            samples=points_at(line,stations)
            x,z = np.rint(samples).astype(int).T
            valid=(x>=X0)&(x<X1)&(z>=Z0)&(z<Z1)
            x,z=np.clip(x-X0,0,X1-X0),np.clip(z-Z0,0,Z1-Z0)
            valid &= ~self.solid[z,x]
            if pedestrian:
                valid &= ~np.isin(self.ground[z,x],[ROAD,ROADSETTS,CAST_ROAD,CYCLE,ASPHALT_CYCLE])
            else:
                valid &= np.isin(self.ground[z,x],[ROAD,ROADSETTS,CAST_ROAD])
            diff=np.diff(np.r_[False,valid,False].astype(int))
            for a,b in zip(np.flatnonzero(diff==1),np.flatnonzero(diff==-1)):
                if stations[b-1]-stations[a]<minimum:
                    continue
                pos=samples[a:b:2]
                xyz=np.column_stack((pos[:,0],self.city.land.height(pos),pos[:,1]))
                if np.any(abs(np.diff(xyz[:,1]))>.65):
                    continue
                x,z=pos[len(pos)//2]
                dst = self.walks if pedestrian else self.cars
                dst[tile_key(x,z)].append([digest(f.id+str(a)),xyz.round(2).tolist()])
