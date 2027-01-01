"""Put the ground of an older city back on small places of a stage, where a new rule made it worse.

    python scripts/restore_ground.py STAGE CITY before
    python scripts/restore_ground.py STAGE CITY after
    python scripts/restore_ground.py STAGE CITY finish
    python scripts/restore_ground.py STAGE PREVIOUS_CITY ways
    python scripts/restore_ground.py STAGE PREVIOUS_CITY banks --walls-from WALL_CITY

compiler/overrides/restored_places.json lists the places as x, z, metres and why. `before` runs on the packed stage, and
`after` runs when the last step that makes ramps and walls is done, because those steps change the ground again.

On a finished city, `finish` keeps the cleared props and trees, moves them with the ground, and updates the lamp
index and short paths. Apply it once before adding distant relief. In the earlier passes, heights, paint, blocked
ground, plants and props inside each circle come from CITY, and with `walls` the walls too.
Heights ease over EASE metres at the edge. `drop` takes decks away and `deck` takes them from CITY. `whole` restores a
bridge even when the new bake lost every slab. `level` lays its slabs along a line between two heights. `raise` lifts
the ground of a box to a height where it lies above another one, for a bridge end with a lip over it. The script fails
when the edge of a circle is steeper than both cities, so move or resize that circle.
`houses` keeps a fitted building and its skyline together on the original footprint. `landing` brings adjoining street
slabs down at a stop, then limits their climb away from it.
"""
import argparse
from base64 import b64decode
import gzip
import hashlib
import json
import math
import os
from pathlib import Path
import sys

import numpy as np
import shapely as sh
from scipy.ndimage import maximum_filter, minimum_filter

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from compiler import far_view, lamp_places, short_paths  # noqa: E402
from compiler.edges import _runs, _unpack  # noqa: E402
from compiler.height_owners import AUTHORED  # noqa: E402
from compiler.objects import encode  # noqa: E402
from compiler.over_tracks import base, raise_to  # noqa: E402
from compiler.regional_ground import move  # noqa: E402
from compiler.retaining import STEP  # noqa: E402
from scripts import ground_book  # noqa: E402
from scripts.city_release_v3 import marker  # noqa: E402
from scripts.compact_tiles import unpack_heights  # noqa: E402
from scripts.retaining_walls import encode as encode_shift, layers, packed, read  # noqa: E402
from scripts.train_room import place  # noqa: E402

PLACES = ROOT/'compiler/overrides/restored_places.json'
T = 192
EASE = 4.
ROUGH = 30  # The edge of a circle can be this many centimetres a metre steeper than both cities


def within(places, x, z):
    """How far points lie inside the nearest circle, in metres. Negative outside."""
    return np.max([r-np.hypot(x-a, z-b) for a, b, r in places], axis=0)


def repainted(tile, old, places):
    """`ground`, `edges` and `blocked` of a tile with those of the older one inside the circles."""
    f, x, z = tile['factor'], tile['i']*T, tile['k']*T
    n = f*T+2
    at = (np.arange(n)-.5)/f
    mask = within(places, *np.meshgrid(x+at, z+at)) > 0
    grounds = [np.frombuffer(b64decode(t['ground']), 'u1').reshape(n, n) for t in (tile, old)]
    out = np.where(mask, grounds[1], grounds[0])
    edges = [_unpack(g, np.frombuffer(b64decode(t['edges']), 'u1')) for g, t in zip(grounds, (tile, old))]
    h, v, ao, bevel = (np.where(mask, b, a) for a, b in zip(*edges))
    grid = np.arange(T+1)
    solid = within(places, *np.meshgrid(x+grid, z+grid)) > 0
    bits = [np.unpackbits(np.frombuffer(b64decode(t['blocked']), 'u1'), bitorder='little') for t in (tile, old)]
    blocked = bits[0].copy()
    blocked[:solid.size] = np.where(solid.ravel(), bits[1][:solid.size], bits[0][:solid.size])
    return dict(ground=encode(out), blocked=encode(np.packbits(blocked, bitorder='little')),
                edges=encode(np.concatenate([h[:, :-1][out[:, :-1] != out[:, 1:]], v[:-1][out[:-1] != out[1:]],
                                             _runs(ao), _runs(bevel)])))


def restored(tile, old, places, finished=False):
    """Change a tile in place. Returns how many lattice points moved."""
    i, k = tile['i'], tile['k']
    grid = np.arange(T+1)
    share = np.clip(within(places, *np.meshgrid(i*T+grid, k*T+grid))/EASE, 0, 1)
    before, past = (unpack_heights(t['hPlanes']).astype(float) for t in (tile, old))
    after = np.rint(before+(past-before)*share).astype('<i2')
    if finished:
        # Do not bring back a peak that flatten_specks removed on otherwise unchanged ground.
        ring = [[1, 1, 1], [1, 0, 1], [1, 1, 1]]
        alone = ~maximum_filter(before != past, footprint=ring, mode='constant', cval=True)
        level = maximum_filter(before, footprint=ring)
        half_step = STEP*100/2  # Packed heights are centimetres.
        flat = level-minimum_filter(before, 3) < half_step
        peak = alone & flat & (past-before > half_step) & (before == level)
        after[peak] = before[peak]
    move(tile, after)
    fields = () if finished else (('plants', 0, 2), ('props', 1, 3))
    for field, x, z in fields:
        inside = [[within(places, p[x], p[z]) > 0 for p in t[field]] for t in (tile, old)]
        tile[field] = [p for p, on in zip(tile[field], inside[0]) if not on]+[p for p, on in zip(old[field], inside[1]) if on]
    if tile['factor'] == old['factor']:
        tile.update(repainted(tile, old, places))
    return int((after != before).sum())


def raised(tile, boxes):
    """Lift the ground of a tile in place inside boxes of (x, z, x, z, above, to). Returns how many lattice points moved."""
    i, k = tile['i'], tile['k']
    x, z = np.meshgrid(i*T+np.arange(T+1), k*T+np.arange(T+1))
    before = unpack_heights(tile['hPlanes']).astype(float)
    after = before.copy()
    for x0, z0, x1, z1, above, to in boxes:
        on = (x >= x0) & (x <= x1) & (z >= z0) & (z <= z1) & (before > above*100)
        after[on] = np.maximum(after[on], to*100)
    after = np.rint(after).astype('<i2')
    move(tile, after)
    return int((after != before).sum())


def parted(row, area, inside):
    """The pieces of a wall inside or outside an area, as rows of their own."""
    kind, flat, *fence = row
    p = np.reshape(flat, (-1, 4))
    line = sh.LineString(p[:, :2])
    s = np.r_[0, np.cumsum(np.hypot(*np.diff(p[:, :2], axis=0).T))]
    out = []
    for piece in sh.get_parts(line.intersection(area) if inside else line.difference(area)):
        if piece.geom_type != 'LineString' or piece.length < .3:
            continue
        a, b = sorted(line.project(sh.Point(q)) for q in (piece.coords[0], piece.coords[-1]))
        at = np.r_[a, s[(s > a) & (s < b)], b]
        out.append([kind, np.column_stack([np.interp(at, s, c) for c in p.T]).round(2).ravel().tolist(), *fence])
    return out


def walled(tile, old, places, keep_matching_walls=False):
    """Give a tile the walls of the older one inside the circles, and the ground that was moved to their faces."""
    i, k = tile['i'], tile['k']
    grid = np.arange(T+1)
    inside = within(places, *np.meshgrid(i*T+grid, k*T+grid)) > 0
    moves = np.where(inside[..., None], layers(old)[..., 1:], layers(tile)[..., 1:])
    tile.pop('shift', None)
    if shift := encode_shift(moves[..., 0]/100, moves[..., 1]/100):
        tile['shift'] = shift
    # Cutting an unchanged wall at the circle would split it and change its IDs.
    if keep_matching_walls and all(tile.get(k) == old.get(k) for k in ('retaining', 'walls')):
        # The packed inventory expects retaining rows after the ground shifts.
        if 'retaining' in tile:
            tile['retaining'] = tile.pop('retaining')
        return
    area = sh.union_all([sh.Point(x, z).buffer(r, 32) for x, z, r in places])
    both = (tile, False), (old, True)
    rows = [part for t, on in both for row in t.get('retaining') or () for part in parted(row, area, on)]
    bodies = [part for t, on in both for ident, rings in t.get('walls') or () if ident.startswith('rw')
              for ring in [sh.make_valid(sh.Polygon(rings[0]))]
              for part in sh.get_parts(ring.intersection(area) if on else ring.difference(area)) if part.geom_type == 'Polygon' and part.area > .02]
    tile.pop('retaining', None)
    if rows:
        tile['retaining'] = rows
    tile['walls'] = [w for w in tile.get('walls') or () if not w[0].startswith('rw')] + \
        [[f'rw{i}_{k}_{n}', [np.round(part.exterior.coords[:-1], 2).tolist()]] for n, part in enumerate(bodies)]


def steps(h):
    """The largest step from a lattice point to the next ones, by point."""
    out = np.zeros(h.shape)
    for a, b in ((np.s_[:, 1:], np.s_[:, :-1]), (np.s_[1:], np.s_[:-1])):
        d = np.abs(h[a]-h[b])
        out[a], out[b] = np.maximum(out[a], d), np.maximum(out[b], d)
    return out


def rough(i, k, new, old, after, places):
    """Places where the edge of a circle is steeper than both cities, as (centimetres, x, z)."""
    x, z = np.meshgrid(i*T+np.arange(T+1), k*T+np.arange(T+1))
    deep = within(places, x, z)
    more = (steps(after)-np.maximum(steps(new), steps(old)))*((deep > -2) & (deep < EASE+1))
    return [(round(float(more[at])), int(x[at]), int(z[at])) for at in [np.unravel_index(more.argmax(), more.shape)] if more[at] > ROUGH]


def levelled(decks, first, last):
    """Lay the slabs of one bridge, in their order along it, on a line between two heights."""
    boxes = {}
    for deck in decks:
        # Both halves of a wide road lie in one box and move together.
        boxes.setdefault(place(deck['way'])[0], []).append(deck)
    boxes = [boxes[n] for n in sorted(boxes)]
    at = np.r_[0, np.cumsum([box[0]['axis'][4] for box in boxes])]
    y = np.interp(at, at[[0, -1]], (first, last))
    for box, ends in zip(boxes, zip(y, y[1:])):
        for deck in box:
            raise_to(deck, ends)


def lower_landing(slabs, x, z, height, radius, grade):
    """Lower the surface and its edges together. At a stop, tracks and paving share one level."""
    def limit(a, y, b):
        return min(y, round(height+max(0., math.hypot(a-x, b-z)-radius)*grade, 3))

    for slab in slabs:
        if not slab.get('meshLevels') or slab.get('source') != 'slab':
            raise ValueError(f"Not a surveyed street slab: {slab['way']}")
        for _, _, points in slab['faces']:
            for i in range(0, len(points), 3):
                points[i+1] = limit(*points[i:i+3])
        for rim in (slab['rim'], *slab.get('flanks', ())):
            for point in rim:
                point[1] = limit(*point[:3])


def sky(city, key):
    """The stage has one horizon until far_view.cut splits it into squares."""
    horizon = read(city/'horizon.rc')
    if horizon.get('version', 1) == 1:
        return 'horizon.rc', horizon
    i, k = (int(n)*T//far_view.SQUARE for n in key.split('_'))
    name = f'skyline-{i}-{k}.rc'
    skyline, crowns = far_view.read_skyline(gzip.decompress((city/name).read_bytes()))
    return name, dict(skyline=skyline, crowns=crowns)


def restore_skyline(target, source, key, house, put):
    ident = house['id']
    _, old = sky(source, key)
    rows = [r for r in old['skyline'].get(key, []) if r[4] == ident]
    for row in rows:
        # A refined house has a separate, simpler distant shell.
        if not row[8] or (house.get('refined') and len(row) == 11):
            continue
        if (not house['tri'].startswith(row[8]) or bool(len(row) > 10 and row[10]) != bool(house.get('wide'))
                or (row[11] if len(row) > 11 else None) != house.get('cuts')):
            raise ValueError(f'Different skyline mesh for {ident} in source city')
    name, current = sky(target, key)
    block = current['skyline'].setdefault(key, [])
    if [r for r in block if r[4] == ident] == rows:
        return
    at = next((i for i, r in enumerate(block) if r[4] == ident), len(block))
    block[:] = [r for r in block if r[4] != ident]
    block[at:at] = rows
    if name == 'horizon.rc':
        put(name, current)
    else:
        (_, _, square), = far_view.skylines(current)
        put(name, gzip.compress(square, compresslevel=9, mtime=0))


def wall_ground(tile):
    """The pieces that have to agree at a retaining wall, independent of paving and houses."""
    return [tile.get(k) for k in ('hPlanes', 'shift', 'retaining')] + [
        [w for w in tile.get('walls', ()) if w[0].startswith('rw')]]


def restore_wall_ground(tile, old, expected):
    """Carry over the released ground, including the surveyed shore, without blending across wall faces."""
    current, repaired = wall_ground(tile), wall_ground(old)
    if current == repaired:
        return 0
    if hashlib.sha256(json.dumps(current, separators=(',', ':')).encode()).hexdigest() != expected:
        raise ValueError(f"Review changed ground in {tile['i']}_{tile['k']} before restoring walls")
    target = unpack_heights(old['hPlanes'])
    changed = int(np.count_nonzero(unpack_heights(tile['hPlanes']) != target))
    if changed:
        move(tile, target)
    for field in ('shift', 'retaining'):
        if field in old:
            tile[field] = old[field]
        else:
            tile.pop(field, None)
    if current[-1] != repaired[-1]:
        tile['walls'] = [w for w in tile.get('walls', ()) if not w[0].startswith('rw')] + repaired[-1]
    return changed


def apply(stage, city, places, drop=(), found=None, deck=(), level=(), walls=False, lift=(), whole=(), landing=(), houses=(),
          finished=False, keep_matching_walls=False, profiles=False, wall_tiles=None):
    """Change a stage. Returns the moved lattice points by tile, and adds rough edges to `found`."""
    stage, city, moved = Path(stage), Path(city), {}
    release = json.loads((stage/'release.json').read_bytes())

    def put(name, data):
        path = stage/'city'/name
        part = path.with_suffix('.part')
        part.write_bytes(data if isinstance(data, bytes) else packed(data))
        release['files'][name] = hashlib.sha256(part.read_bytes()).hexdigest()
        os.replace(part, path)
    cells = {(i, k) for x, z, r in places for i in range(int((x-r)//T), int((x+r)//T)+1)
             for k in range(int((z-r)//T), int((z+r)//T)+1)}
    for key, expected in (wall_tiles or {}).items():
        name = f'tiles/{key}.rc'
        tile = read(stage/'city'/name)
        moved[name] = restore_wall_ground(tile, read(city/name), expected)
        put(name, tile)
    checks = {}
    for i, k in sorted(cells):
        name = f'tiles/{i}_{k}.rc'
        tile = read(stage/'city'/name)
        old = read(city/name)
        heights = [unpack_heights(t['hPlanes']).astype(float) for t in (tile, old)]
        moved[name] = restored(tile, old, places, finished)
        if walls:
            walled(tile, old, places, keep_matching_walls)
        if found is not None:
            checks[i, k] = heights
        put(name, tile)
    for i, k in sorted({(i, k) for x0, z0, x1, z1, *_ in lift for i in range(math.ceil(x0/T)-1, math.floor(x1/T)+1)
                        for k in range(math.ceil(z0/T)-1, math.floor(z1/T)+1)}):
        name = f'tiles/{i}_{k}.rc'
        tile = read(stage/'city'/name)
        moved[name] = moved.get(name, 0)+raised(tile, lift)
        put(name, tile)
    for key, ident, _ in houses:
        name = f'tiles/{key}.rc'
        tile = read(stage/'city'/name)
        old = next((b for b in read(city/name)['buildings'] if b['id'] == ident), None)
        current = next((b for b in tile['buildings'] if b['id'] == ident), None)
        if not old or not current or old['rings'] != current['rings']:
            raise ValueError(f'No matching footprint for {ident} in {key}')
        restore_skyline(stage/'city', city, key, old, put)
        current.clear()
        current.update(old)
        put(name, tile)
    if drop or deck or level or whole or landing:
        paths = read(stage/'city/paths.rc')
        old = {c['way']: c for c in read(city/'paths.rc')['crossings']} if deck or whole else {}
        standing = {c['way'] for c in paths['crossings']}
        ways = {base(c) for c in paths['crossings']}
        if whole:
            if absent := set(whole) - {base(c) for c in old.values()}:
                raise SystemExit(f'No such bridge in the source city: {sorted(absent)}')
            paths['crossings'] = [c for c in paths['crossings'] if base(c) not in whole]
            paths['crossings'].extend(c for c in old.values() if base(c) in whole)
        if missing := {*drop, *deck}-standing | set(deck)-set(old) | {way for way, *_ in level}-ways:
            raise SystemExit(f'No such deck: {sorted(missing)}')
        paths['crossings'] = [old[c['way']] if c['way'] in deck else c for c in paths['crossings'] if c['way'] not in drop]
        for slab in paths['crossings']:
            # The older city can lack the other half of a wide road. It goes with the slab beside it, and the slabs
            # before and after that one meet it.
            row, _, number = slab['way'].partition('/')
            if slab['way'] in deck or not number.replace('+', '').isdecimal():
                continue
            along = place(slab['way'])[0]
            before, beside, after = (old[name] if (name := f'{row}/{along+n}') in deck else None for n in (-1, 0, 1))
            ends = beside['axis'][5:7] if beside else [before['axis'][6] if before else slab['axis'][5],
                                                       after['axis'][5] if after else slab['axis'][6]]
            if ends != slab['axis'][5:7]:
                raise_to(slab, ends)
            if beside:
                slab['depth'] = min(slab['depth'], beside['depth'])
        for way, first, last in level:
            levelled([c for c in paths['crossings'] if base(c) == way], first, last)
        for names, x, z, height, radius, grade, _ in landing:
            slabs = [c for c in paths['crossings'] if c['way'] in names]
            if missing := set(names)-{c['way'] for c in slabs}:
                raise SystemExit(f'No such slab: {sorted(missing)}')
            lower_landing(slabs, x, z, height, radius, grade)
        put('paths.rc', paths)
        if finished and short_paths.NAME in release['files']:
            short_paths.save(stage/'city', release['files'])
    if profiles and cells:
        from scripts.ramp_ground import refit
        from scripts.stage_region import FROZEN
        doors = stage/'before/doors.json'
        entrances = json.loads(doors.read_bytes()) if doors.exists() else ()
        for name, tile in refit(stage/'city', cells, places, FROZEN, entrances).items():
            put(name, tile)
    for (i, k), heights in checks.items():
        tile = read(stage/f'city/tiles/{i}_{k}.rc')
        found += rough(i, k, *heights, unpack_heights(tile['hPlanes']).astype(float), places)
    if finished and moved:
        lamps = read(stage/'city'/lamp_places.NAME)
        kinds = {tuple(kind): i for i, kind in enumerate(lamps['kinds'])}
        for name in moved:
            key = Path(name).stem
            rows = lamp_places.read(stage/'city'/name)
            if rows:
                lamps['tiles'][key] = lamp_places.places(rows, *map(int, key.split('_')), kinds)
            else:
                lamps['tiles'].pop(key, None)
        lamps['kinds'] = list(kinds)
        put(lamp_places.NAME, lamps)
    part = stage/'release.part'
    part.write_bytes(marker(release['files']))
    os.replace(part, stage/'release.json')
    ground_book.write(stage, 'restored places', AUTHORED)
    return moved


def restore(stage, city, when, *, walls_from=None):
    """Restore one phase and report its edge checks on the final surface."""
    if when == 'banks' and not walls_from:
        raise ValueError('Restoring banks requires the city with the repaired wall feet')
    plan = json.loads(PLACES.read_text())
    if when == 'banks':
        marker_path = Path(walls_from).parent/'release.json'
        if hashlib.sha256(marker_path.read_bytes()).hexdigest() != plan['wall_feet']['source']:
            raise ValueError('Use the released ground and wall faces from 21f43c22')
    places, edges = plan[when], []
    circles = [tuple(row[:3]) for row in places.pop('at')]
    lift = [tuple(row[:6]) for row in places.pop('raise', ())]
    changed = apply(stage, city, circles, found=edges, lift=lift, finished=when in ('finish', 'ways', 'banks'), **places)
    if when == 'banks':
        walls = apply(stage, walls_from, [], finished=True, wall_tiles=plan['wall_feet']['tiles'])
        for name, count in walls.items():
            changed[name] = changed.get(name, 0)+count
    return changed, edges


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('stage', type=Path)
    parser.add_argument('city', type=Path)
    parser.add_argument('when', choices=('before', 'after', 'finish', 'ways', 'banks'))
    parser.add_argument('--walls-from', type=Path, help='City with the repaired wall feet (21f43c22), required for banks')
    args = parser.parse_args()
    if (args.when == 'banks') != bool(args.walls_from):
        parser.error('Supply --walls-from with banks only, and always with banks')
    changed, edges = restore(args.stage, args.city, args.when, walls_from=args.walls_from)
    for name, points in changed.items():
        print(name, points)
    for step, x, z in edges:
        print(f'the edge at ({x}, {z}) is {step} cm a metre steeper than both cities')
    sys.exit(int(bool(edges)))
