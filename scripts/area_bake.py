"""Bake a few tiles in about a minute and see them in the game.

    python scripts/area_store.py .local/area.sqlite                 # once per source update
    python scripts/area_bake.py STAGE .local/trial --at pasila=-1034,-3848,1

--at takes a local point or a tile name, then a radius in tiles. The script
runs the compiler twice over the area: as it was at --base, and as it is in the
working tree. The difference goes on top of the finished STAGE, so everything
that a small area cannot know stays as it was: authored places, railway beds and
the fitted ground of the Metro. All other files are links to STAGE.

If STAGE has the folder `before`, the difference goes on the tiles as they were
before ramps, walls, house feet and guard rails. Those steps then run again
around the changed tiles, so the trial looks like a finished stage.

--base is the revision that baked STAGE. Its results are kept, so a second try
runs only the changed compiler.
"""
import argparse
from base64 import b64decode
import gzip
import hashlib
from importlib.util import find_spec
import io
import json
import math
import os
from pathlib import Path
import pickle
import subprocess
import sys
import tarfile
import time

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
LINES = '12,13,11,2,3,5,7,9,1,1T,5T,4,10,6,8,15'
T = 192
# Two tiles of ground around the area. The widest ground rule reads 96 m.
RIM = 2
# Source shapes further out still shape the streets that enter the area.
REACH = 420
COVER = 120
# Centimetres between a stage and a fresh compile that tell of a later pass, such as a railway cut.
LATER = 50
SIDE = 4  # The ramps work on blocks of this many tiles each way


# --- One compiler run over one area ------------------------------------------

def narrow(area):
    """Shrink the compiler's grid to the area. Must run before any other compiler module loads."""
    import shapely as sh
    from compiler import geo
    i0, k0, i1, k1 = area
    whole = geo.X0, geo.Z0, geo.X1, geo.Z1
    geo.X0, geo.Z0 = max(whole[0], (i0-RIM)*T), max(whole[1], (k0-RIM)*T)
    geo.X1, geo.Z1 = min(whole[2], (i1+RIM)*T), min(whole[3], (k1+RIM)*T)
    geo.BOUND = sh.box(geo.X0, geo.Z0, geo.X1, geo.Z1)
    geo.GRID = geo.Z1-geo.Z0+1, geo.X1-geo.X0+1


def quiet(function, fallback=None):
    """Authored places name records or cells that a small area may not hold. Both runs leave them out."""
    def call(*args, **kwargs):
        try:
            return function(*args, **kwargs)
        except (KeyError, IndexError, ValueError, AttributeError):
            return fallback() if callable(fallback) else fallback
    return call


class Route:
    """A finished tram line, with what the ground rules ask of it."""
    def __init__(self, key, row):
        from scipy.spatial import cKDTree
        import shapely as sh
        p = np.asarray(row['points'], dtype=float)
        self.key, self.lead, self.stops = key, row.get('lead', 0.), row['stops']
        self.xy, self.h = p[:, [0, 2]], p[:, 1]
        ahead = np.gradient(self.xy, axis=0)
        self.tangent = ahead/np.maximum(np.hypot(*ahead.T), 1e-9)[:, None]
        self.station = np.r_[0, np.cumsum(np.hypot(*np.diff(self.xy, axis=0).T))]
        self.line, self.tree = sh.LineString(self.xy), cKDTree(self.xy)


def ground(ways, store, paths, box):
    """The measured ground, before any street is laid."""
    from compiler import north, relief, terrain
    from compiler.geo import Feature, Layer
    from compiler.terrain import Land, stencil
    import shapely as sh

    def layer(name):
        return Layer(Feature(ident, g, p) for ident, g, p in store.near(name, box))
    land = object.__new__(Land)
    land.sea, land.skerries, land.obsolete = layer('sea'), list(layer('skerries')), store.get('obsolete')
    land.water = (stencil([f.g for f in land.sea]) if len(land.sea) else np.zeros(terrain.GRID, 'u1')).astype(bool)
    from compiler import ajotie
    ajotie.hallituskatu = lambda city, mml: None
    land.h, land.dry_bridges = terrain.dem(ways, land.sea)
    if hasattr(land, 'writing'):
        from compiler.height_owners import Heights
        land.heights = Heights(land, waiting=True)
    land.culverts = relief.culverts(ways, land.sea, land.height)
    if land.culverts:
        land.water &= ~stencil(land.culverts).astype(bool)
    land.inland = land.lakes()
    near = sh.box(*box)
    land.routes = [Route(k, r) for k, r in paths['routes'].items()
                   if r.get('vehicle') != 'sm5' and 'of' not in r]
    land.bridges = [b for b in paths['bridges'] if near.intersects(sh.LineString(np.asarray(b['points'])[:, [0, 2]]))]
    north.condition = lambda land: None
    corridor = land.routes[:2]
    if not any(r.line.dwithin(near, 1) for r in corridor):
        # Away from line 12 only the water levels apply.
        if hasattr(land, 'writing'):
            land.bed = lambda: None
        else:
            land.adjust = lambda: settle_water(land)
    land.adjust(*((' before the streets',) if hasattr(land, 'writing') else ()))
    return land


def settle_water(land):
    """`Land.level_water` for a revision that has none."""
    from compiler.geo import X0, Z0
    from compiler.terrain import SEA_LEVEL
    land.h[~land.water] = np.maximum(land.h[~land.water], SEA_LEVEL+.14)
    land.h[land.water] = -1.6
    for (i, k), level in land.inland.items():
        part = land.h[k*T-Z0:k*T-Z0+T+1, i*T-X0:i*T-X0+T+1]
        np.copyto(part, level, where=np.isfinite(level))


def upper_level(city):
    """The hand-built upper level of Pasila shapes the ground around it. True if the area holds the eastern part."""
    from compiler import geo, kansi, ylitys
    from compiler.geo import Layer
    ways, room = city.ways.by_id, geo.BOUND.buffer(-90)
    east = all(row[1] in ways and room.contains(ways[row[1]].g) for row in kansi.SPANS)
    city.kansi_blocks = []  # The other models add their railings here, even without the eastern part.
    if east:
        kansi.prepare(city)
    routes = {r.key: r for r in city.routes}
    models = [ylitys._upper(city, [routes[k] for k in ylitys.ORDER], *row) for row in ylitys.SPANS
              if all(f'w{k}' in ways and room.contains(ways[f'w{k}'].g) for k in row[2])]
    owned = {k for m in models for k in [m.id, *m.get('members')]}
    city.crossings = Layer([d for d in city.crossings if d.id not in owned
                            and owned.isdisjoint(d.get('members', ()))]+models)
    for m in models:
        city.shore.by_way.update(dict.fromkeys(m.get('members'), m))
    return east


def tunnel_covers(paths, near):
    """The covers of tram tunnels that touch an area. A later step cuts a cover into parts named way/part."""
    import shapely as sh
    from compiler.geo import Feature
    rows = paths.get('crossings', ())
    lined = {c['way'] for c in rows if c.get('lining')}
    covers = [Feature(c['way'], sh.make_valid(sh.Polygon(c['outline'])), c) for c in rows
              if c['way'].split('/')[0] in lined and len(c.get('outline') or ()) > 2]
    return [f for f in covers if f.g.intersects(near)]


def compile_area(area, store, paths, info):
    """Every general rule of compiler.bake over one area, in the bake's order."""
    narrow(area)
    from collections import Counter, defaultdict
    from fnmatch import fnmatch
    import shapely as sh
    from compiler import (ajotie, bake, corridor, crossings, dry_bridges, geo, kaisa, landcover, layout, outer_streets,
                          path_gaps, pointwork, raised_streets, secondary, surface_cover, terrain, yard)
    from compiler.geo import Feature, Layer
    from compiler.objects import Buildings
    from compiler.space import Space
    from compiler.walls import compile_walls
    box = geo.X0-REACH, geo.Z0-REACH, geo.X1+REACH, geo.Z1+REACH
    near = sh.box(*box)

    def crop(name):
        return [Feature(ident, g, p) for ident, g, p in store.near(name, box)]
    layout.registry = lambda name: Layer(crop(name))
    # Woods and parks are many and touch nothing far away.
    cover = [Feature(ident, g, p) for ident, g, p in
             store.near('cover', (area[0]*T-COVER, area[1]*T-COVER, area[2]*T+COVER, area[3]*T+COVER))]
    landcover.relations = lambda: crop('relations')
    landcover.hsy_features = lambda root=None, pattern='*', **_: [f for f in cover if fnmatch(f.id, f'*{pattern}*')]
    # A stage already holds these. Their cells may lie outside the area.
    ajotie.throats = quiet(lambda city, make=ajotie.throats: list(make(city)), list)
    secondary.bryga = quiet(lambda ways, make=secondary.bryga: list(make(ways)), list)
    kaisa.exclude = lambda blocks: None
    yard.exclude = lambda forbid, ground: None

    ways, nodes = Layer(crop('ways')), Layer(crop('nodes'))
    info(len(ways), 'ways')
    city = object.__new__(layout.City)
    city.issues, city.counts, city.ways, city.nodes = [], Counter(), ways, nodes
    city.land = land = ground(ways, store, paths, box)
    info('measured ground')
    city.routes = land.routes
    city.mainline = sh.MultiLineString([r.line for r in land.routes])
    city.bridges = Layer(Feature(b['way'], layout.bridge_poly(b), b) for b in land.bridges)
    city.tracks = Layer(f for f in city.collect_tracks() if f.g.intersects(near))
    rows = {}
    for p in paths['platforms']:
        pos = np.asarray(p['points'])
        edge = pos[:, [0, 2]]+np.column_stack((-pos[:, 4], pos[:, 3]))*p['side']*1.35
        far = edge+np.column_stack((-pos[:, 4], pos[:, 3]))*p['side']*p['width']
        rows[p['code']] = Feature(p['code'], sh.Polygon(np.concatenate((edge, far[::-1]))).buffer(0), p)
    city.platforms = Layer(f for f in rows.values() if f.g.intersects(near))
    city.streets = layout.registry('streets')
    city.buildings = city.collect_buildings()
    try:
        from compiler.graded_streets import apply as road_bed
    except ImportError:  # Revisions before the graded streets
        from compiler.streets import road_bed
    # An older revision to compare with books nothing.
    booked = hasattr(land, 'writing')

    def lay(name, owner, work, *args):
        if not booked:
            return work(*args)
        with land.writing(name, OWNERS.index(owner)):
            return work(*args)
    if booked:
        from compiler.height_owners import OWNERS, mapped
        land.heights.claim(mapped(city))
    lay('graded_streets', 'street', road_bed, city)
    land.adjust()
    if booked:
        lay('raised_streets', 'authored', raised_streets.apply, land, ways)
    else:
        raised_streets.apply(land.h, geo.X0, geo.Z0, ways, land.water)
    info('streets on the ground')
    city.shore = lay('shore_bridges', 'street', crossings.ShoreBridges, city, city.streets)
    decks = list(dry_bridges.models(land.dry_bridges, city.streets))
    lay('dry_bridges', 'street', dry_bridges.landings, land, decks)
    city.crossings = Layer([*city.shore.layer, *decks])
    for deck in decks:
        city.shore.by_way.update(dict.fromkeys(deck.get('members'), deck))
    city.road_details = store.get('details')
    city.surfaces = city.collect_surfaces()
    city.trees = layout.registry('trees')
    a, b, c, d = geo.BOUND.bounds
    doors = {n: p for n, p in store.get('doors').items() if a <= p[0] <= c and b <= p[1] <= d}
    city.corridor = corridor.Corridor(city, doors)
    pasila = lay('pasila', 'authored', upper_level, city)
    if (Path(bake.__file__).with_name('road_decks.py')).is_file():
        from compiler import road_decks
        corridor.entrances = lambda source=None: doors
        # The covers of tram tunnels come from the stage. No bridge is built into one.
        covers = tunnel_covers(paths, near)
        city.crossings = Layer([*city.crossings, *covers])
        if find_spec('compiler.street_slabs'):
            from compiler import street_slabs
            street_slabs.prepare(city)
        lay('road_decks', 'street', road_decks.prepare, city)
        if find_spec('compiler.bridge_stairs'):
            from compiler import bridge_stairs
            bridge_stairs.prepare(city)
        known = {f.id for f in covers}
        city.crossings = Layer(f for f in city.crossings if f.id not in known)
        if find_spec('compiler.tunnel_mouths'):
            from compiler import tunnel_mouths
            lay('tunnel_mouths', 'opening', tunnel_mouths.prepare, city)
    info(len(city.crossings), 'decks')
    inside = [r for r in land.routes if r.line.within(geo.BOUND.buffer(-4))]
    lay('protect_railheads', 'track', pointwork.protect_railheads,
        SimpleLand(land, [*inside, *clip(land.routes, geo.BOUND.buffer(-4))]))
    if find_spec('compiler.house_ground'):
        from compiler import house_ground
        lay('passages', 'street', house_ground.passages, city)
    lay('surface_cover', 'street', surface_cover.repair, city)
    landcover.complete(city)
    info(len(city.surfaces), 'surfaces')
    path_gaps.complete(city)
    outer_streets.enrich(city)
    city.surfaces = Layer([*city.surfaces, *city.corridor.forecourts()])
    # An older revision to compare with may not have this step.
    if find_spec('compiler.paving'):
        from compiler.paving import bands
        city.surfaces, _ = bands(city.surfaces)
    space = Space(city)
    space.quays = {}
    info('ground and planting')
    blocks = Buildings(city)
    blocks.walls = compile_walls(blocks.by_tile, land.height, {})
    if pasila:
        from compiler import kansi
        kansi.index_walls(blocks.walls, city)
    info('buildings')
    tiles, i0, k0, i1, k1 = {}, *area

    class Kept:
        """compiler.bake.tile packs to disk and asks for the size."""
        def __truediv__(self, name):
            return self

        def stat(self):
            return os.stat(__file__)
    bake.OUT = Kept()
    bake.pack = lambda path, raw: tiles.__setitem__((raw['i'], raw['k']), raw)
    for k in range(k0, k1):
        for i in range(i0, i1):
            bounds = sh.box(i*T, k*T, i*T+T, k*T+T)
            bake.tile(space, blocks, defaultdict(list), i, k, bounds, bounds.distance(city.mainline), {})
    info(len(tiles), 'tiles')
    found = dict(tiles=tiles, decks={f.id: f.p for f in city.crossings})
    if booked:
        found['passes'] = land.heights.passes
    return found


class SimpleLand:
    def __init__(self, land, routes):
        self.h, self.water, self.routes, self.put = land.h, land.water, routes, getattr(land, 'put', None)


def clip(routes, area):
    """The parts of each line that lie on the small grid."""
    import shapely as sh
    for r in routes:
        inside = sh.contains_xy(area, *r.xy.T)
        for a, b in np.flatnonzero(np.diff(np.r_[False, inside, False])).reshape(-1, 2):
            if b-a > 3 and b-a < len(inside):
                yield Route(r.key, dict(stops=[], points=np.column_stack((r.xy[a:b, 0], r.h[a:b], r.xy[a:b, 1]))))


def worker(job):
    start = time.monotonic()

    def info(*values):
        print(f'{time.monotonic()-start:6.1f}s', job['name'], *values, flush=True)
    # The compiler comes from the working folder, the store reader from here.
    sys.path[0:0] = [job['tree']]
    from scripts.area_store import Store
    paths = json.loads(gzip.decompress((Path(job['stage'])/'city/paths.rc').read_bytes()))
    found = compile_area(job['area'], Store(job['store']), paths, info)
    part = Path(job['out']+'.part')
    part.write_bytes(pickle.dumps(found))
    part.rename(job['out'])


# --- The difference on top of a finished stage --------------------------------

def grid(tile):
    return np.frombuffer(b64decode(tile['h']), '<i2').reshape(T+1, T+1).astype(int)


def sample(h, x, z):
    """Bilinear centimetres of one tile grid at tile coordinates."""
    from scipy.ndimage import map_coordinates
    return map_coordinates(h.astype(float), [np.atleast_1d(z), np.atleast_1d(x)], order=1, mode='nearest')


def changed(old, new):
    """Rows that the new run dropped and added, as a multiset."""
    from collections import Counter
    key = [json.dumps(r, sort_keys=True) for r in old], [json.dumps(r, sort_keys=True) for r in new]
    gone, come = Counter(key[0])-Counter(key[1]), Counter(key[1])-Counter(key[0])
    return gone, [json.loads(r) for r in come.elements()]


def untouched(before, h0):
    """1 where the stage still has the ground of the general rules, 0 where a later pass replaced it.

    The change eases in over 4 m, so a bed or cut keeps its edge."""
    from scipy.ndimage import distance_transform_edt
    later = np.abs(before-h0) > LATER
    return np.minimum(distance_transform_edt(~later)/4, 1) if later.any() else np.ones(later.shape)


def corners(house):
    """The mesh of a house in centimetres."""
    return np.frombuffer(b64decode(house['tri']), '<i4' if house.get('wide') else '<i2').reshape(-1, 3).astype(int)


def rebuilt(house, old, new):
    """A house with what changed in it. None where a later pass of the full bake gave it a shape of its own."""
    from compiler.objects import encode
    shape = 'tri', 'wide', 'base', 'top', 'cuts'
    out = {**{f: v for f, v in house.items() if f in new or f not in old},
           **{f: v for f, v in new.items() if f not in shape and v != old.get(f)}}
    if all(old.get(f) == new.get(f) for f in shape):
        return out
    if house.get('cuts') != old.get('cuts'):
        return None
    up = 0
    if (house['tri'], house.get('wide')) != (old['tri'], old.get('wide')):
        was, now = corners(old), corners(house)
        if was.shape != now.shape:
            return None
        # The ground of the whole city can lift a house a little.
        moves = np.unique(now-was, axis=0)
        if moves[:, [0, 2]].any():
            return None
        if len(moves) > 1:
            # The same walls with another height. A new height goes on them, any other change does not.
            low = was[:, 1] == was[:, 1].min()
            if new['top'] == old['top'] or new['base'] != old['base'] or (now-was)[low].any():
                return None
            return {**out, **{f: new[f] for f in shape if f in new}, 'base': house['base']}
        up = int(moves[0, 1])
    for f in ('tri', 'wide', 'cuts'):
        out.pop(f, None)
        if f in new:
            out[f] = new[f]
    if up:
        tri = corners(new)+(0, up, 0)
        out['tri'] = encode(tri.astype('<i4' if new.get('wide') else '<i2'))
        assert np.array_equal(corners(out), tri)
    for f in ('base', 'top'):
        out[f] = house[f] if new[f] == old[f] else round(new[f]+house[f]-old[f], 2)
    return out


def merge(staged, old, new, fade):
    """Put what the compiler change did to a tile on the finished tile. fade is 1 inside the area, 0 on its rim."""
    from compiler.edges import _runs, _unpack
    from compiler.objects import encode
    from compiler.regional_ground import reseat
    from scripts.compact_tiles import put_heights, unpack_heights
    i, k = staged['i'], staged['k']
    before, h0, h1 = unpack_heights(staged['hPlanes']).astype(int), grid(old), grid(new)
    after = before+np.rint((h1-h0)*fade*untouched(before, h0)).astype(int)
    report = dict(tile=f'{i}_{k}', moved=int((after != before).sum()), most=int(np.abs(after-before).max()),
                  unlike=round(100*float((np.abs(before-h0) > 2).mean()), 1))
    put_heights(staged, after.astype('<i2'))
    # What stood on the ground and is the same in both runs moves with it.
    reseat(i, k, before/100., after/100., staged['plants'], staged['props'])
    for field, x, y, z in (('plants', 0, 1, 2), ('props', 1, 2, 3)):
        gone, come = changed(old[field], new[field])
        if not gone and not come:
            continue
        # Height is what the reseat above already did, so it does not tell rows apart.
        def place(row, y=y):
            return json.dumps(row[:y]+row[y+1:])
        moved = {place(json.loads(r)) for r in gone} & {place(r) for r in come}
        gone = {place(json.loads(r)) for r in gone}-moved
        rows = [r for r in staged[field] if place(r) not in gone]
        for r in come:
            if place(r) not in moved:
                at = r[x]-i*T, r[z]-k*T
                r[y] = round(r[y]+float(sample(after-h1, *at)[0])/100, 2)
                rows.append(r)
        staged[field] = rows
    n = T*staged['factor']+2
    cuts = 'edges' in old and 'edges' in new and old['edges'] != new['edges']
    if (old['ground'] != new['ground'] or cuts) and staged['factor'] == old['factor'] == new['factor']:
        g, a, b = (np.frombuffer(b64decode(t['ground']), 'u1').reshape(n, n) for t in (staged, old, new))
        repaint = a != b
        out = np.where(repaint, b, g)
        near = repaint.copy()
        near[1:] |= repaint[:-1]
        near[:-1] |= repaint[1:]
        near[:, 1:] |= repaint[:, :-1]
        near[:, :-1] |= repaint[:, 1:]
        if 'edges' in staged and 'edges' in new:
            kept, fresh = (_unpack(q, np.frombuffer(b64decode(t['edges']), 'u1')) for q, t in ((g, staged), (b, new)))
            h, v, ao, bevel = (np.where(near, f, s) for s, f in zip(kept, fresh))
            # A boundary can move between two unchanged cell centres. Keep later
            # edits by applying only cuts whose starting value matches the stage.
            if cuts:
                prior = _unpack(a, np.frombuffer(b64decode(old['edges']), 'u1'))
                same = (g == a) & (a == b)
                for axis, dst, before_cut, after_cut in zip((1, 0), (h, v), prior, fresh):
                    move_cut = (dst == before_cut) & (before_cut != after_cut) & (dst > 0) & (after_cut > 0)
                    move_cut &= same & np.roll(same, -1, axis=axis)
                    dst[move_cut] = after_cut[move_cut]
            staged['edges'] = encode(np.concatenate([h[:, :-1][out[:, :-1] != out[:, 1:]],
                                                     v[:-1][out[:-1] != out[1:]], _runs(ao), _runs(bevel)]))
        staged['ground'] = encode(out)
        report['painted'] = round(100*float(repaint.mean()), 2)
    a, b, g = (np.frombuffer(b64decode(t['blocked']), 'u1') for t in (old, new, staged))
    staged['blocked'] = encode(g ^ (a ^ b))
    known = {b['id']: b for b in old['buildings']}
    fresh = {b['id']: b for b in new['buildings']}
    houses, missed = [], sorted({n for n in {*known, *fresh} if (n in known) != (n in fresh)})
    for b in staged['buildings']:
        n = b['id']
        if n in known and n in fresh and known[n] != fresh[n] and (out := rebuilt(b, known[n], fresh[n])) != b:
            missed += [n] if out is None else []
            b = out or b
        houses.append(b)
    there = {b['id'] for b in houses}
    missed += sorted(n for n in {*known, *fresh}-there if n in known and n in fresh and known[n] != fresh[n])
    staged['buildings'] = houses
    if missed:
        report['missed'] = missed
    for field in ('walls', 'paths', 'roads'):
        gone, come = changed(old[field], new[field])
        if gone or come:
            staged[field] = [r for r in staged[field] if json.dumps(r, sort_keys=True) not in gone]+come
    for field in ('crosswalks', 'streets', 'barriers', 'steps', *sorted(set(new)-set(old)-set(staged))):
        if old.get(field) != new.get(field):
            staged[field] = new.get(field)
            if staged[field] is None:
                del staged[field]
    return report


def packed(data):
    return gzip.compress(json.dumps(data, ensure_ascii=False, separators=(',', ':'), allow_nan=False).encode(),
                         compresslevel=7, mtime=0)


def rim(area, key, kept=()):
    """1 inside the area, easing to 0 over 24 m at its outer edge and at the tiles in `kept`, where the neighbours keep their ground."""
    i0, k0, i1, k1 = area
    x, z = np.arange(T+1)+(key[0]-i0)*T, np.arange(T+1)+(key[1]-k0)*T
    d = np.minimum(np.minimum(x, (i1-i0)*T-x)[None], np.minimum(z, (k1-k0)*T-z)[:, None])
    x, z = np.arange(T+1), np.arange(T+1)
    for a, b in ((a, b) for a in (-1, 0, 1) for b in (-1, 0, 1) if (key[0]+a, key[1]+b) in kept):
        d = np.minimum(d, np.hypot({-1: x, 0: 0*x, 1: T-x}[a][None], {-1: z, 0: 0*z, 1: T-z}[b][:, None]))
    t = np.clip(d/24, 0, 1)
    return t*t*(3-2*t)


def around(tiles, steps, side=1):
    """The tiles of all blocks up to some steps from these."""
    blocks = {(i//side+a, k//side+b) for i, k in tiles for a in range(-steps, steps+1) for b in range(-steps, steps+1)}
    return {(i*side+a, k*side+b) for i, k in blocks for a in range(side) for b in range(side)}


def inside(area, *runs):
    """Names of the bridges that reach into an area, with all their slabs. A run knows too little about those further out."""
    import shapely as sh
    i0, k0, i1, k1 = area
    core = sh.box(i0*T, k0*T, i1*T, k1*T)
    here = {n.split('/')[0] for run in runs for n, d in run.items()
            if len(d.get('outline') or ()) > 2 and core.intersects(sh.Polygon(d['outline']))}
    return {n for run in runs for n in run if n.split('/')[0] in here}


class Trial:
    """A stage of links in which files can change."""
    def __init__(self, stage, output):
        if output.exists():
            raise SystemExit(f'{output} exists')
        self.stage, self.output, self.before = stage, output, stage/'before'
        link(stage/'city', output/'city')
        self.files = json.loads((stage/'release.json').read_text())

    def source(self, name):
        """A file as it was before the last steps, if the stage has kept it."""
        kept = self.before/name
        return kept if kept.exists() else self.stage/'city'/name

    def put(self, name, data):
        path = self.output/'city'/name
        path.unlink(missing_ok=True)
        path.write_bytes(data)
        self.files['files'][name] = hashlib.sha256(data).hexdigest()

    def seal(self):
        (self.output/'release.json').write_bytes(json.dumps(self.files, sort_keys=True, separators=(',', ':')).encode())

    def last_steps(self, changed):
        """Finish the changed tiles and those that a change can reach. All others stay as they are in the stage."""
        from scripts.stage_region import last_steps
        # A ramp reads its whole block, and a wall the tiles beside it.
        shown = around(changed, 1)
        worked = around(shown, 0, SIDE)
        cells = [f'{i}_{k}' for i, k in sorted(worked) if (self.stage/f'city/tiles/{i}_{k}.rc').exists()]
        # What lies around them has to be as unfinished as they are.
        loose = [n for n in ['paths.rc', 'traffic.rc', *(f'tiles/{i}_{k}.rc' for i, k in around(worked, 2))]
                 if (self.before/n).exists() and n not in self.fresh]
        for name in loose:
            self.put(name, (self.before/name).read_bytes())
        self.seal()
        last_steps(self.output, cells, json.loads((self.before/'doors.json').read_text()))
        self.files = json.loads((self.output/'release.json').read_text())
        old = json.loads((self.stage/'release.json').read_text())['files']
        stay = {f'tiles/{i}_{k}.rc' for i, k in shown} | {'paths.rc', 'traffic.rc'}
        for name in [n for n, digest in self.files['files'].items() if n not in stay and digest != old[n]]:
            (self.output/'city'/name).unlink()
            os.link(self.stage/'city'/name, self.output/'city'/name)
            self.files['files'][name] = old[name]
        self.seal()


def finish(stage, output, results, leave=()):
    """Link the stage and write the tiles and decks that changed.

    Stops without a release.json when a house, a tile or a deck of the new run finds no place in the stage. `leave`
    names those that may stay as they are."""
    # The key of a kept result names the code on disk, so load all rules at once, before an edit can part them.
    from scripts.stage_region import FROZEN
    trial = Trial(stage, output)
    rows, deck_changes, missed, changed = [], [], [], set()
    trial.fresh = fresh = set()
    for area, old, new in results:
        for key in sorted(new['tiles']):
            name = f'tiles/{key[0]}_{key[1]}.rc'
            # The full bake keeps these tiles as they were published, and the client checks some of them.
            if old['tiles'].get(key) == new['tiles'][key] or key in FROZEN:
                continue
            if not (stage/'city'/name).exists() or key not in old['tiles']:
                missed.append(name)
                continue
            data = trial.source(name).read_bytes()
            staged = json.loads(gzip.decompress(data))
            report = merge(staged, old['tiles'][key], new['tiles'][key], rim(area, key, FROZEN))
            missed += [f'{n} in {name}' for n in report.get('missed', ()) if n not in leave]
            before, data = len(data), packed(staged)
            trial.put(name, data)
            fresh.add(name)
            changed.add(key)
            rows.append(dict(report, before=before, after=len(data)))
        ids = inside(area, old['decks'], new['decks'])
        ids = {n for n in ids if old['decks'].get(n) != new['decks'].get(n)}
        deck_changes.append({n: new['decks'].get(n) for n in ids})
    if any(deck_changes):
        paths = json.loads(gzip.decompress(trial.source('paths.rc').read_bytes()))
        standing = {c.get('way') for c in paths['crossings']}
        for change, (_, old, _) in zip(deck_changes, results):
            # A later pass of the full bake drew this one by itself.
            for n in [n for n in change if n in old['decks'] and n not in standing]:
                missed += [f'deck {n}'] if n not in leave else []
                del change[n]
            for deck in (d for n in change for d in (old['decks'].get(n), change[n]) if d and d.get('outline')):
                changed |= {(math.floor(x/T), math.floor(z/T)) for x, z in deck['outline']}
            paths['crossings'] = [c for c in paths['crossings'] if c.get('way') not in change]
            paths['crossings'] += [c for c in change.values() if c]
        trial.put('paths.rc', packed(paths))
        fresh.add('paths.rc')
    if missed:
        raise SystemExit('These changes did not reach the stage. Name what may stay with --leave: '+', '.join(missed))
    trial.seal()
    if changed and trial.before.exists():
        trial.last_steps(changed)
    return rows, sum(map(len, deck_changes))


def link(source, target):
    """Hard links where the disk allows them, so a trial takes no room."""
    for folder, _, names in os.walk(source):
        to = target/Path(folder).relative_to(source)
        to.mkdir(parents=True)
        for name in names:
            os.link(Path(folder)/name, to/name)


# --- Command line -------------------------------------------------------------

def tree(rev, work):
    """The compiler of a revision in a folder of its own, with this checkout's sources."""
    sha = subprocess.check_output(['git', 'rev-parse', rev+'^{commit}'], cwd=ROOT, text=True).strip()
    folder = work/f'compiler-{sha[:12]}'
    if not folder.exists():
        part = folder.with_suffix('.part')
        old = subprocess.check_output(['git', 'ls-tree', '--name-only', sha, 'sources'], cwd=ROOT, text=True).split()
        data = subprocess.check_output(['git', 'archive', sha, 'compiler', 'scripts', 'src', *old], cwd=ROOT)
        tarfile.open(fileobj=io.BytesIO(data)).extractall(part, filter='data')
        (part/'.local').mkdir()
        (part/'.local/sources').symlink_to((ROOT/'.local/sources').resolve())
        part.rename(folder)
    return folder, sha[:12]


def areas(specs):
    for spec in specs:
        name, _, where = spec.rpartition('=')
        *at, radius = where.split(',')
        i, k = map(int, at[0].split('_')) if len(at) == 1 else (math.floor(float(v)/T) for v in at)
        r = int(radius)
        if r > 4:
            raise SystemExit(f'{spec}: the radius is in tiles of 192 m')
        yield name or f'{i}_{k}', (i-r, k-r, i+r+1, k+r+1)


def bake(name, area, stage, store, work, base, jobs):
    """Run one compiler over one area in its own process, or reuse a kept result."""
    folder, key = base if base else (ROOT, 'now')
    size = '_'.join(map(str, area))
    digest = hashlib.sha256((stage/'release.json').read_bytes()).hexdigest()[:8]
    out = work/f'area-{size}-{key}-{digest}.pkl'
    if not base or not out.exists():
        out.unlink(missing_ok=True)
        job = dict(name=f'{name}/{key}', tree=str(folder), area=area, stage=str(stage), store=str(store), out=str(out))
        env = dict(os.environ, RATIKKA_LINES=LINES, OPENBLAS_NUM_THREADS='1', OMP_NUM_THREADS='1',
                   VECLIB_MAXIMUM_THREADS='1', GDAL_CACHEMAX='64', PROJ_NETWORK='OFF', PYTHONDONTWRITEBYTECODE='1')
        jobs.append(subprocess.Popen(['nice', '-n', '5', sys.executable, str(Path(__file__).resolve()), '--job',
                                      json.dumps(job)], cwd=folder, env=env))
    return out


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('stage', type=Path)
    parser.add_argument('output', type=Path)
    parser.add_argument('--at', action='append', required=True, metavar='[NAME=]X,Z,RADIUS')
    parser.add_argument('--base', default='origin/main', help='revision that baked STAGE')
    parser.add_argument('--store', type=Path, default=ROOT/'.local/area.sqlite')
    parser.add_argument('--jobs', type=int, default=2, help='compilers at a time, each about 2 GB')
    parser.add_argument('--work', type=Path, default=ROOT/'.local/area')
    parser.add_argument('--leave', action='append', default=[], metavar='HOUSE', help='a house or deck that keeps the shape it has in STAGE')
    args = parser.parse_args()
    start = time.monotonic()
    args.work.mkdir(parents=True, exist_ok=True)
    stage, store = args.stage.resolve(), args.store.resolve()
    if not store.exists():
        parser.error('Run scripts/area_store.py first')
    base, jobs, runs = tree(args.base, args.work.resolve()), [], []
    for name, area in areas(args.at):
        runs.append((area, *(bake(name, area, stage, store, args.work.resolve(), b, jobs) for b in (base, None))))
        while sum(j.poll() is None for j in jobs) >= args.jobs and not any(j.poll() for j in jobs):
            time.sleep(.2)
        if any(j.poll() for j in jobs):
            break
    if any(j.wait() for j in jobs):
        raise SystemExit('A run failed')
    results = [(area, pickle.loads(old.read_bytes()), pickle.loads(new.read_bytes())) for area, old, new in runs]
    os.environ['RATIKKA_LINES'] = LINES
    rows, decks = finish(stage, args.output.resolve(), results, args.leave)
    for row in rows:
        print(json.dumps(row))
    print(f'{time.monotonic()-start:.0f}s {len(rows)} tiles and {decks} decks changed in {args.output}')


if __name__ == '__main__':
    if sys.argv[1:2] == ['--job']:
        worker(json.loads(sys.argv[2]))
    else:
        main()
