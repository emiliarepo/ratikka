"""Refit packed ground with the bake's own relief, surface and crossing rules.

A full regional bake takes hours. This pass reads finished tiles, runs the same
functions as compiler.bake on them and returns only the tiles that change.
"""
from base64 import b64decode
from collections import Counter
from concurrent.futures import ProcessPoolExecutor
import gzip
import json
from multiprocessing import get_context
import os
from types import SimpleNamespace

import numpy as np
import rasterio
from rasterio.transform import Affine
from rasterio.warp import Resampling, reproject
import shapely as sh
from scipy.ndimage import binary_dilation, map_coordinates

from scripts.compact_tiles import heights, put_heights, unpack_heights
from . import raised_streets
from .anchors import FURNITURE, clear_walls, seat_anchors
from .bake import filter_paved_plants
from .paving import keep_tree
from .crossings import reconcile
from .road_decks import Deck, settle
from .edges import compile_edges, flood
from .geo import CACHE, GEODATA, GRID, ORIGIN, T, X0, X1, Z0, Z1, Feature, Layer, osm, read, registry
from .height_owners import Ground
from .layout import City, bridge_poly, main_surface
from .objects import encode, footing
from .relief import HALO, Sea, pieces
from .space import NO_PLANTS, Space, burned, paint
from .terrain import smooth, survey_weight


class Packed:
    """Finished tiles as one lattice. Decoded once to disk, then read in windows."""
    def __init__(self, folder, cache):
        self.folder = folder
        self.meta = json.loads((folder/'city.json').read_bytes())
        self.cells = {tuple(map(int, k.split('_'))) for k in self.meta['cells']}
        self.cache = cache
        if not (cache/'done').exists():
            self._decode()
        self._open('r')

    def __getstate__(self):
        return {k: v for k, v in self.__dict__.items() if k not in ('h', 'land')}

    def __setstate__(self, state):
        self.__dict__.update(state)
        self._open('r' if (self.cache/'done').exists() else 'r+')

    def _open(self, mode):
        self.h = np.memmap(self.cache/'heights', '<i2', mode, shape=GRID)
        self.land = np.memmap(self.cache/'ground', 'u1', mode, shape=GRID)

    def _decode(self):
        self.cache.mkdir(parents=True, exist_ok=True)
        self._open('w+')
        self.h[:] = -160
        with ProcessPoolExecutor(3, mp_context=get_context('fork')) as pool:
            for _ in pool.map(self._store, sorted(self.cells), chunksize=64):
                pass
        (self.cache/'done').touch()

    def _store(self, key):
        i, k = key
        x, z = i*T-X0, k*T-Z0
        tile = self.tile(i, k)
        f = tile['factor']
        g = np.frombuffer(b64decode(tile['ground']), 'u1').reshape(T*f+2, T*f+2)
        # The texel that covers a vertex. The next tile owns the shared edge.
        self.land[z:z+T, x:x+T] = g[1+f//2:-1:f, 1+f//2:-1:f]
        self.h[z:z+T+1, x:x+T+1] = unpack_heights(tile['hPlanes'])

    def tile(self, i, k):
        return json.loads(gzip.decompress((self.folder/f'tiles/{i}_{k}.rc').read_bytes()))

    def grid(self, i, k):
        """Centimetres of one tile."""
        return self.window(i*T, k*T, (T+1, T+1))

    def window(self, x0, z0, shape):
        """Beyond the bake there is open water."""
        return self._cut(self.h, x0, z0, shape, -160)

    def ground(self, x0, z0, shape):
        """Material at each vertex."""
        return self._cut(self.land, x0, z0, shape, 0)

    @staticmethod
    def _cut(source, x0, z0, shape, missing):
        out = np.full(shape, missing, source.dtype)
        a, b = max(x0, X0), max(z0, Z0)
        c, d = min(x0+shape[1], X1+1), min(z0+shape[0], Z1+1)
        if c > a and d > b:
            out[b-z0:d-z0, a-x0:c-x0] = source[b-Z0:d-Z0, a-X0:c-X0]
        return out


class Survey:
    """Window reads of the two elevation models that compiler.terrain blends."""
    process = None

    def _open(self):
        # Opened on first use. A forked worker cannot share its parent's files.
        self.process = os.getpid()
        self.city = rasterio.open(GEODATA/'helsinki/raw/terrain.tif')
        self.sheets = [rasterio.open(CACHE/p) for p in read(GEODATA/'manifest.json')['dem']]

    def window(self, x0, z0, shape):
        """Heights at lattice vertices, NaN where neither model has data."""
        if self.process != os.getpid():
            self._open()
        target = Affine(1, 0, ORIGIN[0]+x0-.5, 0, -1, ORIGIN[1]-z0+.5)
        west, north = target @ (0, 0)
        east, south = target @ shape[::-1]

        def sample(source, out):
            b = source.bounds
            if b.left < east and b.right > west and b.bottom < north and b.top > south:
                reproject(rasterio.band(source, 1), out, dst_transform=target, dst_crs=3879,
                          resampling=Resampling.bilinear, init_dest_nodata=False)
        national = np.full(shape, np.nan, 'float32')
        for sheet in self.sheets:
            sample(sheet, national)
        city = np.zeros(shape, 'float32')
        sample(self.city, city)
        missing = (city < -100) | ~np.isfinite(city)
        city[missing] = national[missing]
        w = survey_weight(np.arange(x0, x0+shape[1]))
        return np.where(np.isfinite(national), city+(national-city)*w, city)


class PackedLand:
    """The height and water queries that surface compilation makes of Land."""
    def __init__(self, packed, ways, paths):
        from .terrain import completed_water
        self.packed, self.lattice = packed, packed.h
        sea, self.skerries, self.obsolete = completed_water(ways)
        self.marine = Sea(sea, ways)
        self.sea = pieces(sea)
        self.inland, self.culverts = {}, []
        self.bridges = paths['bridges']
        self.routes = []
        for k, r in paths['routes'].items():
            if r.get('vehicle') != 'sm5':
                p = np.asarray(r['points'])[:, :3]
                along = np.r_[0, np.cumsum(np.hypot(*np.diff(p[:, [0, 2]], axis=0).T))]
                self.routes.append(SimpleNamespace(key=k, line=sh.LineString(p[:, [0, 2]]), station=along, h=p[:, 1]))

    def height(self, xy):
        p = np.atleast_2d(xy)
        return map_coordinates(self.lattice, [p[:, 1]-Z0, p[:, 0]-X0], order=1, mode='nearest',
                               output='float64')/100

    def at(self, x, z):
        return float(self.height([[x, z]])[0])

    def in_water(self, xy):
        return self.height(np.rint(xy)) < -1.5


class Window(Ground):
    """One lattice window that the deck and street fitters can edit like Land."""
    def __init__(self, h, wet, x0, z0, routes):
        self.h, self.water, self.x0, self.z0, self.routes = h, wet, x0, z0, routes


class Refit:
    """Recompute packed vertices with the bake's rules, in the order the bake applies them."""
    def __init__(self, city, relief, decks, dry, frozen):
        self.city, self.relief, self.decks = city, relief, decks
        self.packed, self.survey = city.land.packed, Survey()
        self.dry = Layer(Feature(str(n), g, {}) for n, g in enumerate(dry))
        self.frozen = sh.STRtree([sh.box(i*T, k*T, i*T+T, k*T+T) for i, k in frozen])

    def block(self, x, z, u, w):
        """Changed centimetres and surveyed water levels of one core, or None."""
        a, b = x-HALO, z-HALO
        old = self.packed.window(a, b, (w-z+2*HALO, u-x+2*HALO))
        packed = old/100.
        h, wet = packed.copy(), old == -160
        area = sh.box(a, b, u+HALO, w+HALO)
        survey = None
        if wet.any():
            survey = self.survey.window(a, b, h.shape)
            culverts = [(f.g, 1) for f in self.dry.near(area)]
            if culverts:
                dry = burned(culverts, h.shape, Affine.translation(a-.5, b-.5)).astype(bool) & wet
                h[dry] = np.maximum(survey[dry], .34)
                wet &= ~dry
            level = self.city.land.marine.inland(np.where(np.isfinite(survey), survey, -1.6), wet, a, b)
            h = np.where(np.isfinite(level), level, h)
        window = Window(h, wet, a, b, self.city.routes)
        raised_streets.apply(window, self.city.ways)
        for deck in self.decks:
            if deck.g.dwithin(area, 12):
                (settle if isinstance(deck, Deck) else reconcile)(window, deck)
        h = self.relief.apply(h, wet, self.packed.ground(a, b, h.shape), a, b).copy()
        zz, xx = np.nonzero(np.abs(h-packed) > 1e-6)
        if len(self.frozen.query(area)) and len(xx):
            at, d = self.frozen.query_nearest(sh.points(xx+a, zz+b), max_distance=24, return_distance=True,
                                              all_matches=False)
            keep = np.ones(len(xx))
            keep[at[0]] = smooth((d-4)/20)
            h[zz, xx] = packed[zz, xx]+(h[zz, xx]-packed[zz, xx])*keep
        core = np.s_[HALO:HALO+w-z, HALO:HALO+u-x]
        new = np.rint(h[core]*100).astype('<i2')
        return new if np.any(new != old[core]) else None


class Lazy(dict):
    """Decode a neighbour's plants or furniture only when an edge rule asks for them."""
    def __init__(self, load):
        super().__init__()
        self.load = load

    def __missing__(self, key):
        return self.setdefault(key, self.load(key))

    def get(self, key, default=None):
        return self[key] or default


class PackedSpace(Space):
    """The texture and planting rules of a bake, one finished tile at a time."""
    def __init__(self, city, packed):
        self.city, self.packed = city, packed
        self.trackbeds = self.make_beds()
        self.keep_out = city.corridor.approaches()
        self.plants = Lazy(lambda key: self._entries(
            key, 'plants', lambda p: keep_tree(city, p) and not city.corridor.blocks_way((p[0], p[2]))))
        self.props = Lazy(lambda key: self._entries(key, 'props', lambda p: True))

    def _entries(self, key, name, use):
        return [p for p in self.packed.tile(*key)[name] if use(p)] if key in self.packed.cells else []

    def planting(self, i, k, bounds, distance):
        """Repeat Space's exclusions on this tile's placement grid, then plant it."""
        city = self.city
        self.x0, self.z0 = i*T-4, k*T-4
        shape = (T+9, T+9)
        lattice = Affine.translation(self.x0-.5, self.z0-.5)
        area = sh.box(self.x0, self.z0, self.x0+T+8, self.z0+T+8)

        def burn(shapes, value=1):
            return burned([(g, value) for g in shapes], shape, lattice).astype(bool)
        surfaces = sorted(city.surfaces.near(area), key=lambda f: f.get('priority'))
        self.ground = paint(surfaces, shape, lattice)
        self.canopy = burned([(f.g, round(f.get('canopy_m'))) for f in surfaces if f.get('canopy_m')],
                             shape, lattice)
        solid = burn([f.g.buffer(r) for layer, r in ((city.tracks, 2.8), (city.platforms, .45), (city.bridges, 0),
                                                     (city.crossings, 0), (city.buildings, 0))
                      for f in layer.near(area, r)])
        solid |= burn([f.g for f in city.land.sea.near(area)])
        lines = burn([w.g for w in city.ways.near(area) if w.get('railway') in ('rail', 'narrow_gauge')
                      and main_surface(w)])
        self.forbid = binary_dilation(solid) | np.isin(self.ground, NO_PLANTS)
        self.forbid |= burn([self.keep_out])
        if lines.any():
            self.forbid |= binary_dilation(lines, iterations=2)
        trees = [p for a in (-1, 0, 1) for b in (-1, 0, 1) for p in self.plants[i+a, k+b]]
        self.greens = Layer(Feature(str(n), sh.Point(p[0], p[2]), {}) for n, p in enumerate(trees))
        return self.understory(i, k, bounds, distance)


def surfaces(folder, cache):
    """Rebuild the vector layers behind the packed textures."""
    from . import landcover, outer_streets, path_gaps
    packed = Packed(folder, cache)
    paths = json.loads(gzip.decompress((folder/'paths.rc').read_bytes()))
    city = object.__new__(City)
    city.issues, city.counts = [], Counter()
    city.ways, city.nodes = osm()
    city.land = PackedLand(packed, city.ways, paths)
    city.routes = city.land.routes
    city.mainline = sh.MultiLineString([r.line for r in city.routes])
    city.bridges = Layer(Feature(b['way'], bridge_poly(b), b) for b in paths['bridges'])
    city.tracks = city.collect_tracks()
    city.platforms = Layer({p['code']: Feature(p['code'], _platform(p), p)
                            for p in paths['platforms']}.values())
    city.streets = registry('streets')
    city.trees = registry('trees')
    city.buildings = city.collect_buildings()
    city.crossings = Layer(Feature(c['way'], sh.Polygon(c['outline']).buffer(0), c)
                           for c in paths['crossings'])
    city.surfaces = city.collect_surfaces()
    landcover.complete(city, workers=3)
    path_gaps.complete(city)
    outer_streets.enrich(city)
    return city


def _platform(p):
    pos = np.asarray(p['points'])
    normal = np.column_stack((-pos[:, 4], pos[:, 3]))*p['side']
    edge = pos[:, [0, 2]]+normal*1.35
    return sh.Polygon(np.concatenate((edge, (edge+normal*p['width'])[::-1]))).buffer(0)


def reseat(i, k, before, after, plants, props):
    """Move what stood on the old ground to the new one. Elevated items stay."""
    furniture = [p for p in props if p[0] in FURNITURE or p[0] in ('parked_car', 'zebra')]
    rows = [(p, 0, 1, 2) for p in plants]+[(p, 1, 2, 3) for p in furniture]
    if rows:
        x, y, z = np.array([[p[a], p[b], p[c]] for p, a, b, c in rows]).T
        at = [z-k*T, x-i*T]
        old, new = (map_coordinates(h, at, order=1, mode='nearest') for h in (before, after))
        for n in np.flatnonzero((np.abs(old-y) < .06) & (np.abs(new-old) > .004)):
            row, _, b, _ = rows[n]
            row[b] = round(float(new[n]), 2)
    clear_walls(i, k, after, plants)
    seat_anchors(i, k, after, plants, props)


def move(tile, after):
    """Give a tile other ground, in centimetres, and move what stands on it."""
    before = heights(tile)
    reseat(tile['i'], tile['k'], before/100, after/100, tile['plants'], tile['props'])
    put_heights(tile, after)


def lift_buildings(space, tile):
    """Raise extruded blocks whose street the lid rule brought back. Returns id to metres."""
    lifted = {}
    for b in tile['buildings']:
        if b['mesh']:
            continue
        xy = np.concatenate([ring for rings in b['rings'] for ring in rings])
        at = [xy[:, 1]-Z0, xy[:, 0]-X0]
        old, new = (footing(map_coordinates(h, at, order=1, mode='nearest', output='float64')/100)
                    for h in (space.packed.h, space.city.land.lattice))
        if new-old < 1:
            continue
        lifted[b['id']] = by = round(new-old, 2)
        b['base'], b['top'] = round(b['base']+by, 2), round(b['top']+by, 2)
        kind = '<i4' if b.get('wide') else '<i2'
        tri = np.frombuffer(b64decode(b['tri']), kind).reshape(-1, 3).copy()
        tri[:, 1] += round(by*100)
        b['tri'] = encode(tri)
    return lifted


def rebuild(space, key, before, after, decks, inland):
    """Return one finished tile on its new ground, or None when nothing changes."""
    i, k = key
    tile = space.packed.tile(i, k)
    bounds = sh.box(i*T, k*T, i*T+T, k*T+T)
    distance = bounds.distance(space.city.mainline)
    factor = space.city.corridor.factor(bounds, distance)
    finer = factor > tile['factor']
    moved = not np.array_equal(before, after)
    water = Layer(inland.near(bounds, 1))
    if not (finer or moved or len(water)):
        return None
    before, after = before/100., after/100.
    if moved:
        put_heights(tile, np.rint(after*100).astype('<i2'))
    if finer:
        surface = space.textures(i, k, factor)
        plants = space.planting(i, k, bounds, space.city.corridor.planting(bounds, distance))
        tile['plants'] = filter_paved_plants(plants, surface, i, k, factor)
        tile['props'] = [p for p in tile['props'] if not str(p[6]).startswith('offroute-')
                         or not space.keep_out.contains(sh.Point(p[1], p[3]))]
        tile.update(factor=factor, ground=encode(surface))
        tile.update(compile_edges(space, i, k, factor, surface))
    elif len(water):
        flood(tile, water)
    for deck in decks:
        if deck.g.intersects(bounds):
            tile['plants'] = [p for p in tile['plants'] if not deck.g.dwithin(sh.Point(p[0], p[2]), 1)]
            tile['props'] = [p for p in tile['props'] if not deck.g.dwithin(sh.Point(p[1], p[3]), .3)]
    reseat(i, k, before, after, tile['plants'], tile['props'])
    return tile, lift_buildings(space, tile)
