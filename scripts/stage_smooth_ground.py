"""Bring a finished regional stage up to the current ground rules without a full bake.

Every rule lives in compiler/ and runs in compiler.bake too. This script only
finds the tiles they change, rewrites those and links the rest.
"""
import argparse
from base64 import b64decode
from concurrent.futures import ProcessPoolExecutor
import gzip
import json
from multiprocessing import get_context
import os
from pathlib import Path
import shutil
import sys
import time

import numpy as np
import shapely as sh
from scipy.ndimage import map_coordinates

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
os.environ.setdefault('RATIKKA_LINES', '12,13,11,2,3,5,7,9,1,1T,5T,4,10,6,8,15')

from compiler import crossings, regional_ground as rg, road_decks  # noqa: E402
from compiler.bake import distant_trees  # noqa: E402
from compiler.corridor import Corridor, entrances  # noqa: E402
from compiler.geo import GRID, T, X0, X1, Z0, Z1, Feature, Layer, compact  # noqa: E402
from compiler.objects import encode  # noqa: E402
from compiler.relief import Relief, blocks, culverts, lakes  # noqa: E402
from scripts import city_release_v2 as v2, city_release_v3 as v3  # noqa: E402

# Client cuts and native rooms were fitted to these exact lattices.
FROZEN = {tuple(map(int, k.split('_'))) for k in v2.GUARDS | v2.WEST | {'10_-5'}}
STEP = 8
STATE = {}


def packed_json(data):
    return gzip.compress(compact(data), compresslevel=7, mtime=0)


def equip(city):
    """Add the decks, culverts and corridor that the current rules derive."""
    survey = rg.Survey()

    def height(xy):
        p = np.atleast_2d(xy)
        a, b = np.floor(p.min(axis=0)).astype(int)
        c, d = np.ceil(p.max(axis=0)).astype(int)
        return map_coordinates(survey.window(a, b, (d-b+2, c-a+2)), [p[:, 1]-b, p[:, 0]-a], order=1)
    known = {c.id for c in city.crossings} | {b.id for b in city.bridges}
    decks = []
    for f in city.ways:
        if f.get('man_made') != 'bridge' or not f.g.is_ring or f.id in known or f.id in crossings.OWNED:
            continue
        shape = sh.Polygon(f.g).buffer(0)
        # Finished stages lack only the decks that the layer rule adds.
        if (sum(p.g.intersection(shape).area for p in city.land.sea.near(shape)) >= 3 and
                any(crossings.carried(w, f, shape) for w in city.ways.near(shape))):
            decks.append(crossings.mapped(f, shape, city.ways, city.land, city.streets))
    city.crossings = Layer([*city.crossings, *decks])
    dry_decks = road_decks.missing(city)
    city.crossings = Layer([*city.crossings, *dry_decks])
    decks += dry_decks
    city.corridor = Corridor(city, entrances())
    city.surfaces = Layer([*city.surfaces, *city.corridor.forecourts()])
    dry = culverts(city.ways, city.land.sea, height)
    STATE.update(city=city, decks=decks, dry=dry,
                 refit=rg.Refit(city, Relief(city, city.corridor.doors.values()), decks, dry, FROZEN))


def cut(i, k):
    """One tile of the recomputed lattice."""
    z, x = k*T-Z0, i*T-X0
    return np.array(STATE['lattice'][z:z+T+1, x:x+T+1])


def block(bounds):
    return bounds, STATE['refit'].block(*bounds)


def rebuild(key):
    space = STATE['space']
    before, after = space.packed.grid(*key), cut(*key)
    tile = rg.rebuild(space, key, before, after, STATE['decks'], STATE['inland'])
    if tile is None:
        return key, None, None, None
    tile, lifted = tile
    name = STATE['output']/f'city/tiles/{key[0]}_{key[1]}.rc'
    data = packed_json(tile)
    name.unlink()
    name.write_bytes(data)
    changed = np.abs(after.astype(int)-before)
    return key, v2.sha(data), distant_trees(*key, tile['plants']), dict(
        moved=int((changed > 0).sum()), most=int(changed.max()), factor=tile['factor'], bytes=len(data), lifted=lifted)


def horizon(raw, moved, crowns, lifted):
    data = json.loads(gzip.decompress(raw))
    shape = ((Z1-Z0)//STEP+1, (X1-X0)//STEP+1)
    h = np.frombuffer(b64decode(data['h']), '<i2').reshape(shape).copy()
    n = T//STEP+1
    for i, k in moved:
        z, x = (k*T-Z0)//STEP, (i*T-X0)//STEP
        h[z:z+n, x:x+n] = cut(i, k)[::STEP, ::STEP]
    data['h'] = encode(h)
    for rows in data['skyline'].values():
        for row in rows:
            if row[4] in lifted:
                row[0], row[1] = (round(v+lifted[row[4]], 1) for v in row[:2])
    for (i, k), trees in crowns.items():
        if trees:
            data['crowns'][f'{i}_{k}'] = trees
        else:
            data['crowns'].pop(f'{i}_{k}', None)
    return data


def traffic(raw, packed, moved):
    """Lift lane points with the street they lie on."""
    data = json.loads(gzip.decompress(raw))
    moved, cache = set(moved), {}

    def fit(points):
        for p in points:
            key = int(p[0]//T), int(p[2]//T)
            if key not in moved:
                continue
            if key not in cache:
                cache[key] = packed.grid(*key)/100., cut(*key)/100.
            at = [[p[2]-key[1]*T], [p[0]-key[0]*T]]
            old, new = (float(map_coordinates(g, at, order=1)[0]) for g in cache[key])
            if abs(old-p[1]) < .12 and abs(new-old) > .004:
                p[1] = round(p[1]+new-old, 2)
    for edges in data['modes'].values():
        for e in edges:
            fit(e['p'])
            for _, link in e['next']:
                fit(link)
    return data


def stage(source, output, cache, city=None):
    start = time.monotonic()

    def info(*values):
        print(f'{time.monotonic()-start:6.0f}s', *values, flush=True)
    v2.require(not output.exists() and not output.resolve().is_relative_to(source.resolve()), 'Choose a new output')
    release = v2.strict((source/'release.json').read_bytes())
    v2.require(v2.sha((source/'release.json').read_bytes()) == v3.FIRST_REGION, 'Wrong regional stage')
    files = dict(release['files'])
    city = city or rg.surfaces(source/'city', cache)
    equip(city)
    packed = city.land.packed
    info('Surfaces ready', len(city.surfaces), 'decks', len(STATE['decks']), 'culverts', len(STATE['dry']))
    todo = [b for b in blocks(X0, Z0, X1, Z1)
            if any((i, k) in packed.cells for i in range(b[0]//T-1, (b[2]-1)//T+1)
                   for k in range(b[1]//T-1, (b[3]-1)//T+1))]
    fork = get_context('fork')
    # Private pages hold only what changes. The decoded source stays as it was.
    lattice = np.memmap(cache/'heights', '<i2', 'c', shape=GRID)
    STATE['lattice'] = lattice
    count = 0
    with ProcessPoolExecutor(3, mp_context=fork) as pool:
        for (x, z, u, w), core in pool.map(block, todo, chunksize=2):
            if core is not None:
                area = lattice[z-Z0:w-Z0, x-X0:u-X0]
                np.copyto(area, core, where=area != core)
                count += 1
    info(count, 'of', len(todo), 'blocks move')
    # Tiles whose water now stands above the sea plane.
    inland = set()
    for i, k in packed.cells:
        wet = packed.grid(i, k) == -160
        if wet.any() and (cut(i, k)[wet] >= 30).any():
            inland.add((i, k))
    STATE['inland'] = Layer(lakes(city.land.sea, inland, STATE['dry']))
    city.surfaces = Layer([*city.surfaces, *STATE['inland']])
    city.land.lattice = lattice
    STATE.update(space=rg.PackedSpace(city, packed), output=output)
    info(len(inland), 'tiles with inland water')
    output.mkdir(parents=True)
    shutil.copytree(source/'city', output/'city', copy_function=os.link)
    jobs = sorted(packed.cells-FROZEN)
    changed, crowns = {}, {}
    with ProcessPoolExecutor(3, mp_context=fork) as pool:
        for n, (key, digest, trees, row) in enumerate(pool.map(rebuild, jobs, chunksize=8)):
            if digest:
                name = f'tiles/{key[0]}_{key[1]}.rc'
                changed[name] = dict(row, before=(source/'city'/name).stat().st_size)
                files[name] = digest
                crowns[key] = trees
            if n % 2000 == 0:
                info(n, 'tiles', len(changed), 'changed')
    lifted = {b: by for r in changed.values() for b, by in r['lifted'].items()}
    moved = [tuple(map(int, n[6:-3].split('_'))) for n, r in changed.items() if r['moved']]

    def put(name, value):
        data = packed_json(value)
        (output/'city'/name).unlink()
        (output/'city'/name).write_bytes(data)
        changed[name] = dict(bytes=len(data), before=(source/'city'/name).stat().st_size)
        files[name] = v2.sha(data)
    put('horizon.rc', horizon((source/'city/horizon.rc').read_bytes(), moved, crowns, lifted))
    put('traffic.rc', traffic((source/'city/traffic.rc').read_bytes(), packed, moved))
    paths = v2.body((source/'city/paths.rc').read_bytes())
    paths['crossings'].extend(d.p for d in STATE['decks'])
    put('paths.rc', paths)
    raw = v3.marker(files)
    (output/'release.json').write_bytes(raw)
    (output/'changed.json').write_text(json.dumps(changed, indent=1, sort_keys=True))
    delta = sum(r['bytes']-r['before'] for r in changed.values())
    info(len(changed), 'files changed', round(delta/1e6, 2), 'MB larger', 'release', v2.sha(raw))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', type=Path, help='Verified V3 stage')
    parser.add_argument('output', type=Path)
    parser.add_argument('--cache', type=Path, default=ROOT/'.local/lattice', help='Decoded copy of the source tiles')
    args = parser.parse_args()
    stage(args.source, args.output, args.cache)
