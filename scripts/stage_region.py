"""Turn a raw regional bake into a complete compact stage.

    python scripts/stage_region.py RAW LIVE OUTPUT --ring .local/ring.json --pbf PBF --terrain SHEETS \\
        --hsl HSL_ZIP --long-distance TRAINS

Adds the Ring Rail and the remaining railways, with --hsl also the commuter
trains of the coast line and the main line and with --long-distance the
long-distance trains. Packs the tiles and copies the
Metro archive and supplements from LIVE, the published stage. The client's cuts
and rooms were fitted to the exact ground of a few tiles. Those keep LIVE's
ground and buildings, and the ground around them eases into the new bake.
"""
import argparse
from base64 import b64decode
from collections import defaultdict
from concurrent.futures import ProcessPoolExecutor
from functools import lru_cache
from itertools import combinations
import gzip
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import tempfile

import numpy as np
from scipy.ndimage import distance_transform_edt, label, map_coordinates
import shapely as sh

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
os.environ.setdefault('RATIKKA_LINES', '12,13,11,2,3,5,7,9,1,1T,5T,4,10,6,8,15')

from compiler import bridge_stairs, far_houses, far_view, lamp_places, metro_fork, regional_ground, short_paths  # noqa: E402
from compiler.corridor import entrances  # noqa: E402
from compiler.height_owners import AUTHORED, SOIL, STREET, TRACK, report  # noqa: E402
from compiler.leikkaus import RESIZED, admitted, straighter  # noqa: E402
from compiler.geo import T, X0, X1, Z0, Z1, compact  # noqa: E402
from compiler.regional_ground import reseat  # noqa: E402
from compiler.relief import smooth  # noqa: E402
from scripts import restore_ground, wire_anchors
from scripts import bridge_rails, city_release_v2 as v2, city_release_v3 as v3, fences, ground_book, ground_planes, house_cuts, house_feet, house_passages, metro_room, rail_bridge_ends, ramp_ground, retaining_walls, slab_things, track_trees, train_room, under_decks  # noqa: E402
from scripts.compact_tiles import compact as compact_tile, fold, unpack_heights  # noqa: E402

FROZEN = {tuple(map(int, k.split('_'))) for k in v2.GUARDS | v2.WEST | {'10_-5'}}
FADE = 24
# Metres around a fitted station door that keep the published ground, and where the new ground takes over.
SILL = 3, 10
STEP = 8
# Centimetres. Walls reach far enough into the ground to hide a small shift.
STILL = 2
SHELL = 10
# The far ground is seen from hundreds of metres. Whole 5 cm steps take a third
# of the download and keep every shore on its own side of the water.
UNIT = 5


def packed_json(data):
    return gzip.compress(compact(data), compresslevel=7, mtime=0)


def near(key):
    return {(key[0]+a, key[1]+b) for a in (-1, 0, 1) for b in (-1, 0, 1)}


def clusters(keys):
    """Groups of kept tiles whose surroundings touch, so one window covers each fade."""
    left, out = set(keys), []
    while left:
        group, todo = set(), [left.pop()]
        while todo:
            key = todo.pop()
            group.add(key)
            linked = {k for k in left if near(k) & near(key)}
            left -= linked
            todo.extend(linked)
        out.append(group)
    return out


def ease(group, kept, fresh):
    """Centimetre grids around kept tiles. kept and fresh return a tile's grid, or None.

    Shared edges take the kept level and the difference fades over FADE metres."""
    around = set().union(*map(near, group))
    i0, k0 = (min(k[a] for k in around) for a in (0, 1))
    shape = tuple((max(k[a] for k in around)-low+1)*T+1 for a, low in ((1, k0), (0, i0)))
    new = np.full(shape, -160, 'i4')
    delta, held = np.zeros(shape), np.zeros(shape, bool)

    def at(key):
        z, x = (key[1]-k0)*T, (key[0]-i0)*T
        return np.s_[z:z+T+1, x:x+T+1]
    grids = {key: g for key in sorted(around) if (g := fresh(key)) is not None}
    for key, grid in grids.items():
        new[at(key)] = grid
    for key in sorted(group):
        delta[at(key)] = kept(key).astype('i4')-new[at(key)]
        held[at(key)] = True
    distance, (z, x) = distance_transform_edt(~held, return_indices=True)
    fade = np.where((new == -160) & ~held, 0, 1-smooth(distance/FADE))
    # A shifted wall can put the edge at the top of a bank in one bake and at its foot
    # in the other. Count the climb already made towards the kept level only once.
    change = delta[z, x]
    climbed = np.clip(new-new[z, x], np.minimum(change, 0), np.maximum(change, 0))
    out = np.rint(new+(change-climbed)*fade).astype('<i2')
    return {key: out[at(key)] for key in grids if key not in group}


def move(tile, after):
    if np.array_equal(unpack_heights(tile['hPlanes']), after):
        return False
    regional_ground.move(tile, after.astype('<i2'))
    return True


def dig(tile, fresh, decks):
    """A kept tile takes the floor of the tunnel mouths that the new bake opened in it."""
    before, after = (unpack_heights(t['hPlanes']) for t in (tile, fresh))
    z, x = np.mgrid[tile['k']*T:tile['k']*T+T+1, tile['i']*T:tile['i']*T+T+1]
    inside = np.zeros(before.shape, bool)
    for deck in decks:
        if '-mouth-' in str(deck.get('way')):
            inside |= sh.contains_xy(sh.Polygon(deck['outline']), x, z)
    return move(tile, np.where(inside & (after != -160), np.minimum(before, after), before))


def approaches(tile, fresh, decks, doors=(), bed=None):
    """Keep the new street between two facing bridge ends where the old ground would leave steps at both.

    A station tile keeps its old ground, but the road slabs come from the new bake. Trust the strip between
    them only when the new ground runs at deck level all the way across it.
    """
    origin = np.array([tile['i'], tile['k']])*T
    ends = []
    for deck in decks:
        if deck.get('source') != 'road' or not deck.get('axis') or len(deck.get('outline') or ()) < 3:
            continue
        x, z, u, v, length, y0, y1, *_ = deck['axis']
        if max(abs(x-origin[0]-T/2), abs(z-origin[1]-T/2)) > T/2+length:
            continue
        for along, sign, y in ((0, -1, y0), (length, 1, y1)):
            direction = sign*np.array([u, v])
            tip = np.array([x+along*u, z+along*v])
            if np.min(np.minimum(tip-origin, origin+T-tip)) < 3:
                continue
            # Measure the width half a metre inside the slab.
            side = np.array([-v, u])*15
            cross = sh.LineString([tip-direction*.5-side, tip-direction*.5+side])
            width = sh.Polygon(deck['outline']).buffer(0).intersection(cross).length
            if width >= 5:
                ends.append((tip-origin, direction, y, width/2))
    before, after = (unpack_heights(t['hPlanes']) for t in (tile, fresh))
    weight = np.zeros_like(before, float)
    for (a, u, y, left), (b, v, h, right) in combinations(ends, 2):
        length = np.linalg.norm(b-a)
        # Between two lane widths and a short approach. Both ends are on the same level.
        if not 6 <= length <= FADE or abs(y-h) > .5:
            continue
        along = (b-a)/length
        # The road leaves each slab within about ten degrees of straight ahead.
        if along@u < .98 or along@v > -.98:
            continue
        road = sh.LineString([a+origin, b+origin])
        reach = max(left, right)+SILL[1]
        if any(road.distance(sh.Point(p)) < reach for p in doors):
            continue
        if bed is not None and road.dwithin(sh.MultiPoint(bed+origin), reach):
            continue
        path = np.linspace(a, b, int(np.ceil(length))+1)
        level = np.linspace(y, h, len(path))
        old, new = (map_coordinates(g/100, path.T[::-1], order=1) for g in (before, after))
        if min(y-old[0], h-old[-1]) < .5 or np.max(abs(level-new)) > .5:
            continue
        z, x = np.indices(before.shape)
        s = (x-a[0])*along[0]+(z-a[1])*along[1]
        d = abs((z-a[1])*along[0]-(x-a[0])*along[1])
        half = np.interp(s, [0, length], [left, right])
        # Allow another five metres for a parallel cycle bridge and its kerb, plus a metre
        # of shoulder. Only follow the part at deck level connected to the road.
        on = abs(after/100-np.interp(s, [0, length], [y, h])) < .5
        parts, _ = label(on & (d < half+6) & (s >= -2) & (s <= length+2))
        middle = np.rint((a+b)/2).astype(int)
        strip = parts[tuple(middle[::-1])]
        if strip:
            half = np.where(parts == strip, half+5, half)
        # Include the last triangle below each slab. Fade over the shoulder and leave shared edges alone.
        fade = smooth(np.minimum.reduce([s+3, length+3-s, half+2-d, x, z, T-x, T-z])/2)
        weight = np.maximum(weight, fade)
    weight[(before == -160) | (after == -160)] = 0
    return move(tile, np.rint(before+weight*np.maximum(0, after.astype(int)-before)))


def refresh_deck_lines(tile, fresh):
    """The bridge slabs come from the new city even on preserved station ground."""
    def raised(row):
        return len(row) > 10 and bool(row[10])

    ground = [r for r in tile.get('streets', ()) if not raised(r)]
    decks = [r for r in fresh.get('streets', ()) if raised(r)]
    if ground or decks:
        tile['streets'] = ground + decks
    else:
        tile.pop('streets', None)


def refresh_houses(tile, fresh):
    """A kept tile takes the houses of the new bake that stand upright at last. Returns their ids."""
    new = {b['id']: b for b in fresh['buildings']}
    taken = {b['id'] for b in tile['buildings'] if b['id'] in new and 'sompa' not in b and righted(b, new[b['id']])}
    tile['buildings'] = [new[b['id']] if b['id'] in taken else b for b in tile['buildings']]
    return taken


def refresh_props(tile, fresh):
    """A kept tile takes the lamps and parked cars of the new bake, stood on its own ground."""
    before, after = (unpack_heights(t['hPlanes'])/100. for t in (fresh, tile))
    replace = ('light', 'parked_car')
    props = [list(p) for p in fresh['props'] if p[0] in replace]
    reseat(tile['i'], tile['k'], before, after, [], props)
    tile['props'] = [p for p in tile['props'] if p[0] not in replace]+props
    tile.pop('lamps', None)
    if 'lamps' in fresh:
        tile['lamps'] = fresh['lamps']


def shell(b):
    return np.frombuffer(b64decode(b['tri']), '<i4' if b.get('wide') else '<i2').reshape(-1, 3).astype(int)


@lru_cache(maxsize=1)
def fitted():
    """Ids of the mapped doors that a station in the client has a floor and a sill for."""
    return {name for path in (ROOT/'src/stations').rglob('*.ts')
            for name in re.findall(r'\bn\d{6,}\b', path.read_text('utf-8'))}


def sills(tile, known, fresh, doors):
    """The new ground, with the published level kept at the doors and fading out around them."""
    if not len(doors):
        return fresh
    z, x = np.mgrid[:T+1, :T+1]
    gap = np.min([np.hypot(x+tile['i']*T-a, z+tile['k']*T-b) for a, b in doors], axis=0)
    hold = 1-smooth((gap-SILL[0])/(SILL[1]-SILL[0]))
    hold[(known == -160) | (fresh == -160)] = 0
    return np.rint(fresh+(known.astype(int)-fresh)*hold).astype('<i2')


def righted(old, new):
    """Whether the published walls lean, the new ones stand and the client can draw them."""
    return (bool(old.get('mesh') and new.get('mesh')) and admitted(new['id'], new['tri'])
            and straighter(*(shell(b).reshape(-1, 3, 3)/100 for b in (old, new))))


def same_shell(old, new, doors):
    """Whether a building keeps its published record. Station doors and shop fronts were fitted to the exact walls."""
    if old['id'] in RESIZED:
        return False
    if 'sompa' in old:
        return True
    if righted(old, new):
        return False
    if old['id'] in house_feet.named():
        return True
    a, b = shell(old), shell(new)
    if a.shape == b.shape and np.abs(a-b).max(initial=0) <= SHELL:
        return True
    rings = [ring for part in old['rings'] for ring in part]
    walls = sh.union_all([sh.Polygon(ring) for ring in rings if len(ring) > 2])
    return abs(old['base']-new['base']) < .3 and any(walls.distance(sh.Point(d)) < 40 for d in doors)


def rail_ground(paths):
    """Lattice points under each tram bed, including both copies of a tile edge."""
    beds = defaultdict(list)
    for route in paths['routes'].values():
        if route.get('vehicle') or 'points' not in route:
            continue
        xz = np.asarray(route['points'])[:, [0, 2]]
        for x, z in np.unique(np.rint(xz).astype(int), axis=0):
            for i in range((x-3)//T, (x+2)//T+1):
                for k in range((z-3)//T, (z+2)//T+1):
                    beds[f'{i}_{k}'].append((x-i*T, z-k*T))
    return {name: np.unique(points, axis=0) for name, points in beds.items()}


def familiar(tile, old, doors, own=(), bed=None):
    """Keep published values that barely changed, and those at a station's own doors.

    Rooms and sills were fitted to them. Returns the kept buildings."""
    fresh, known = (unpack_heights(t['hPlanes']) for t in (tile, old))
    keep = np.abs(fresh.astype(int)-known) <= STILL
    if bed is not None:
        # Even a centimetre of old ground can cover the new rail head.
        for dx in range(-2, 3):
            for dz in range(-2, 3):
                x, z = (bed+[dx, dz]).T
                inside = (x >= 0) & (x <= T) & (z >= 0) & (z <= T)
                keep[z[inside], x[inside]] = False
    move(tile, sills(tile, known, np.where(keep, known, fresh), own))
    before, kept = {b['id']: b for b in old['buildings']}, []
    for n, b in enumerate(tile['buildings']):
        last = before.get(b['id'])
        if last is not None and last != b and same_shell(last, b, doors):
            tile['buildings'][n] = last
            kept.append(b['id'])
    return kept


def beside(doors, key):
    """Doors in or near a tile."""
    i, k = map(int, key.split('_'))
    return [d for d in doors if max(abs(d[0]-(i+.5)*T), abs(d[1]-(k+.5)*T)) < T]


def convert(job):
    source, live, target, doors, own, bed = job
    data = compact_tile(source.read_bytes())
    tile = v2.body(data)
    # The published stage has no tile where the map has grown.
    kept = familiar(tile, v2.body(live.read_bytes()), doors, own, bed) if live.exists() else []
    data = packed_json(tile)
    target.write_bytes(data)
    return v2.sha(data), kept


def coarse(data, h):
    """The pack with its heights as bit planes, still ahead of the skyline."""
    out = {}
    for name, value in data.items():
        if name == 'h':
            out.update(side=h.shape[1], unit=UNIT, planes=fold(np.rint(h/UNIT)))
        else:
            out[name] = value
    return out


def horizon(raw, city, cells, live, kept):
    """Sample the distant ground from the finished tiles."""
    data = json.loads(gzip.decompress(raw))
    v2.require(data['version'] == 1 and data['step'] == STEP, 'Unexpected horizon step')
    h = np.frombuffer(b64decode(data['h']), '<i2').reshape((Z1-Z0)//STEP+1, (X1-X0)//STEP+1).copy()
    n = T//STEP+1
    for key in cells:
        i, k = map(int, key.split('_'))
        z, x = (k*T-Z0)//STEP, (i*T-X0)//STEP
        h[z:z+n, x:x+n] = unpack_heights(v2.body((city/f'tiles/{key}.rc').read_bytes())['hPlanes'])[::STEP, ::STEP]
    # The far shell of a kept building is the kept shell.
    published = {row[4]: row for rows in live['skyline'].values() for row in rows if row[4] in kept}
    for rows in data['skyline'].values():
        rows[:] = [published.get(row[4], row) for row in rows]
    return packed_json(coarse(data, h))


def run(module, *args):
    subprocess.run([sys.executable, '-m', 'compiler.'+module, *map(str, args)], cwd=ROOT, check=True)


def rails(raw, work, ring, pbf, terrain):
    """Run the railway compilers. work/ring gets the city and work/rail the newer files."""
    ground_book.start(work, raw)
    run('ring_city', raw, work/'ring', ring, pbf, '--terrain', terrain, '--loop')
    ground_book.write(work, 'ring_city', TRACK, work/'ring')
    run('regional_rail', pbf, work/'ring', work/'rail/paths.rc', '--beds', '--ground', raw)
    ground_book.write(work, 'regional_rail', TRACK, work/'rail', work/'ring')
    run('under_tracks', work/'rail/paths.rc')
    run('over_tracks', pbf, work/'ring', work/'rail')
    ground_book.write(work, 'over_tracks', TRACK, work/'rail', work/'ring')


def trains(work, hsl, pbf, others):
    """Run the trains of the coast line and the main line over the finished tracks. work/coast gets their files."""
    city = work/'tracks'
    city.mkdir(exist_ok=True)
    for name in ('paths.rc', 'network.rc', 'timetable.rc', 'service.rc'):
        (city/name).unlink(missing_ok=True)
        (city/name).symlink_to(newest(name, work/'rail', work/'ring').resolve())
    run('coast', city, work/'coast', hsl, pbf, *(('--long-distance', others) if others else ()))


def newest(name, *folders):
    return next((folder/name for folder in folders if (folder/name).exists()), folders[-1]/name)


def last_steps(output, cells, doors, jobs=3):
    """Everything that comes after packing, for the named tiles of a stage. Steps that take no names look at all of it."""
    print(len(rail_bridge_ends.apply(output, FROZEN)), 'railway bridges made to reach their banks', flush=True)
    print(len(under_decks.apply(output, keep=FROZEN)), 'humps cleared from the ways below bridges', flush=True)
    ground_book.write(output, 'under_decks', STREET)
    opened, halls, decks = metro_room.apply(output, cells, FROZEN)
    print(len(opened), 'tiles opened for the Metro, houses put above it:', *halls, 'and decks under its rails:', *decks, flush=True)
    ground_book.write(output, 'metro_room', TRACK)
    # Before the ramps and walls, which are fitted to the ground.
    print('Ground laid as planes: {} tiles, {} points'.format(*ground_planes.apply(output, cells, jobs, FROZEN, doors)), flush=True)
    ground_book.write(output, 'ground_planes', SOIL)
    ramps, _ = ramp_ground.apply(output, cells, jobs, FROZEN, doors)
    ground_book.write(output, 'ramp_ground', STREET)
    length, _ = retaining_walls.apply(output, cells, jobs, FROZEN, doors)
    ground_book.write(output, 'retaining_walls', SOIL)
    # A wall can move the ground of a way, so look once more.
    more, _ = ramp_ground.apply(output, cells, jobs, FROZEN, doors)
    ground_book.write(output, 'ramp_ground after walls', STREET)
    print(round(length/1000, 1), 'km of retaining wall and', len(ramps)+len(more), 'ramps', flush=True)
    # Before the feet, which know a passage by the way that runs through the house.
    print('{} houses with a passage opened in {} tiles'.format(*house_passages.apply(output, cells, keep=FROZEN)), flush=True)
    houses, _ = house_feet.apply(output, cells, jobs, FROZEN)
    print(houses, 'houses brought down to the ground', flush=True)
    print(slab_things.apply(output), 'things stand on street slabs', flush=True)
    print(len(train_room.apply(output)[0]), 'bridge slabs changed for the trains below', flush=True)
    print(bridge_rails.apply(output, cells, keep=FROZEN), 'tiles with guard rails on bridges', flush=True)
    print('Walls made whole:', house_cuts.mend(output), flush=True)
    fenced, report = fences.apply(output, cells, jobs)
    print(fenced, 'tiles with fences and garden walls\n'+fences.told(report), flush=True)


def finish(output, cells, doors, restore_from=None):
    """Run the last steps. `before` keeps the files that they replace, so that a trial can run them again on a few tiles."""
    city, before = output/'city', output/'before'
    (before/'tiles').mkdir(parents=True)
    names = [*(f'tiles/{key}.rc' for key in cells), 'paths.rc', 'traffic.rc']
    for name in names:
        os.link(city/name, before/name)
    (before/'doors.json').write_text(json.dumps(doors))

    def restore(when):
        if restore_from is not None:
            changed, edges = restore_ground.restore(output, restore_from, when)
            print(when, 'restored', len(changed), 'tiles, rough edges', edges, flush=True)

    restore('before')
    last_steps(output, cells, doors)
    restore('after')
    for name in names:
        if (before/name).samefile(city/name):
            (before/name).unlink()


def assemble(folders, live, output, doors, restore_from=None):
    """Pack a city whose newest files come first in folders. The last folder has all of them."""
    own = [at for name, at in doors.items() if name in fitted()]
    doors = list(doors.values())
    city = output/'city'
    (city/'tiles').mkdir(parents=True)
    meta = json.loads((folders[-1]/'city.json').read_text())
    old = json.loads((live/'city/city.json').read_text())
    cells = meta['cells']
    v2.require(set(cells) >= set(old['cells']), 'The new bake lacks published tiles')
    meta.update(partial=False, tileHeights='hPlanes', attribution=old['attribution'],
                extras=[name for name in meta['extras'] if name not in (short_paths.NAME, far_houses.NAME) and not far_view.FILE.fullmatch(name)])
    names = [f'tiles/{k}.rc' for k in cells]
    paths = json.loads(gzip.decompress(newest('paths.rc', *folders).read_bytes()))
    beds = rail_ground(paths)
    with ProcessPoolExecutor(3) as pool:
        done = dict(zip(names, pool.map(convert, [
            (newest(n, *folders), live/'city'/n, city/n, beside(doors, key), beside(own, key), beds.get(key)) for n, key in zip(names, cells)], chunksize=32)))
    files = {n: digest for n, (digest, _) in done.items()}
    kept = {b for _, ids in done.values() for b in ids}

    def put(name, data):
        path = city/name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)
        files[name] = v2.sha(data)

    def read(folder, key):
        path = folder/f'city/tiles/{key[0]}_{key[1]}.rc'
        return v2.body(path.read_bytes()) if path.exists() else None

    def grid(folder):
        def load(key):
            tile = read(folder, key)
            return None if tile is None else unpack_heights(tile['hPlanes'])
        return load
    tiles, decks, upright = {}, paths['crossings'], set()
    for group in clusters(FROZEN):
        for key, after in ease(group, grid(live), grid(output)).items():
            tile = read(output, key)
            if move(tile, after):
                tiles[key] = tile
        for key in group:
            fresh, tile = read(output, key), read(live, key)
            cell = f'{key[0]}_{key[1]}'
            approaches(tile, fresh, decks, beside(doors, cell), beds.get(cell))
            dig(tile, fresh, decks)
            upright |= refresh_houses(tile, fresh)
            refresh_props(tile, fresh)
            refresh_deck_lines(tile, fresh)
            tiles[key] = tile
    from compiler import verges
    if verges.SOURCE.is_file():
        verges.install(city, cells, paths, kept={key: tiles[key] for key in FROZEN})
    # A building stands in one tile only, and the kept tiles choose first.
    owned = {b['id'] for key in FROZEN for b in tiles[key]['buildings']}
    kept = (kept | owned)-upright
    for key in sorted(set().union(*map(near, FROZEN))-FROZEN):
        tile = tiles.get(key) or read(output, key)
        if tile and any(b['id'] in owned for b in tile['buildings']):
            tile['buildings'] = [b for b in tile['buildings'] if b['id'] not in owned]
            tiles[key] = tile
    for (i, k), tile in tiles.items():
        put(f'tiles/{i}_{k}.rc', packed_json(tile))
    put('city.json', v2.canonical(meta))
    put('horizon.rc', horizon(newest('horizon.rc', *folders).read_bytes(), city, cells,
                              far_view.whole(live/'city'), kept))
    for name in sorted(v3.names(meta)-files.keys()):
        kept = name.startswith('trunk/') or name in v3.SUPPLEMENTS
        data = (live/'city'/name if kept else newest(name, *folders)).read_bytes()
        if name == 'vuosaari.json':
            data = metro_fork.supplement(data, json.loads(gzip.decompress((live/'city/trunk/metro.rc').read_bytes())))
        put(name, data)
    raw = v3.marker(files)
    (output/'release.json').write_bytes(raw)
    ground_book.write(output, 'published places', AUTHORED)
    finish(output, cells, [(*d, SILL[1]) for d in own], restore_from)
    ground_book.write(output, 'other last steps', SOIL)
    for line in report(ground_book.close(output)):
        print(line, flush=True)
    # Station rooms were fitted to ground and walls, so the kept tiles take part.
    print('Plants beside tracks:', dict(track_trees.apply(output, jobs=3)), flush=True)
    if wrong := house_cuts.check(city)[1]:
        raise ValueError(f'{len(wrong)} houses would lose walls, see scripts/house_cuts.py: {wrong[:5]}')
    # The kept tiles and the ramps moved some lamps since the bake.
    if lamp_places.NAME in meta['extras']:
        print(lamp_places.gather(city, cells), flush=True)
        files = json.loads((output/'release.json').read_bytes())['files']
        put(lamp_places.NAME, (city/lamp_places.NAME).read_bytes())
        (output/'release.json').write_bytes(v3.marker(files))
    # The steps above look at the far view as one file, and the game reads it in squares. It also loads the short paths
    # instead of paths.rc, which nothing below may change.
    far_view.cut(city)
    files = json.loads((output/'release.json').read_bytes())['files']
    far_view.record(city, files)
    print('Far houses:', far_houses.save(city, files), flush=True)
    wire_anchors.apply(city, files)
    paths = retaining_walls.read(city/'paths.rc')
    if bridge_stairs.open_station_links(paths['crossings']):
        put('paths.rc', packed_json(paths))
    short_paths.save(city, files)
    (output/'release.json').write_bytes(v3.marker(files))
    raw = (output/'release.json').read_bytes()
    print(len(cells), 'tiles', len(tiles), 'fitted to the Metro archive', round(sum(
        (city/n).stat().st_size for n in files)/1e6, 1), 'MB, release', v2.sha(raw), flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    for name, text in (('raw', 'finished bake with extras'), ('live', 'published stage'), ('output', 'new folder')):
        parser.add_argument(name, type=Path, help=text)
    for name in ('ring', 'pbf', 'terrain'):
        parser.add_argument('--'+name, type=Path, required=True)
    parser.add_argument('--hsl', type=Path, help='HSL timetable. Adds the trains of the coast line and the main line')
    parser.add_argument('--long-distance', type=Path, help='made by compiler/sources/rails/long_distance.py')
    parser.add_argument('--work', type=Path, help='keep the railway steps here and reuse them')
    parser.add_argument('--restore-from', type=Path, help='older city directory for the before and after ground passes')
    args = parser.parse_args()
    if args.output.exists():
        parser.error('Choose a new output')
    if args.long_distance and not args.hsl:
        parser.error('Long-distance trains also need --hsl')
    with tempfile.TemporaryDirectory(dir=args.output.parent) as tmp:
        work = args.work or Path(tmp)/'work'
        if not (work/'rail/paths.rc').exists():
            work.mkdir(parents=True)
            rails(args.raw.resolve(), work.resolve(), args.ring.resolve(), args.pbf.resolve(), args.terrain.resolve())
        folders = [work/'rail', work/'ring']
        if args.hsl:
            trains(work, args.hsl.resolve(), args.pbf.resolve(), args.long_distance and args.long_distance.resolve())
            folders.insert(0, work/'coast')
        (Path(tmp)/'stage').mkdir()
        ground_book.carry(work, Path(tmp)/'stage')
        assemble(folders, args.live, Path(tmp)/'stage', entrances(args.pbf), args.restore_from)
        (Path(tmp)/'stage').rename(args.output)


if __name__ == '__main__':
    main()
