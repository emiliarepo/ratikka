"""Lay only the ground of the whole region again, on top of a finished bake.

    python scripts/ground_bake.py BAKE OUT --workers 5

Runs every pass that writes heights, and takes all else from BAKE: houses, paving, plants and walls. That is a
quarter of the time of a bake. OUT is a bake like BAKE, so the stage and every check work on it, and faults
outside the trial areas show before the long bake starts. The paving must be the same in both. A change
of rails or paving needs a full bake. The tile of the stairs at Huopalahti stays as in BAKE.

With `--streets FILE` the work comes in two parts. The first run solves the streets, saves the city and stops. The
second goes on from there, as often as needed, while the compiler stays the same.
"""
import argparse
from base64 import b64decode
import gzip
import hashlib
import json
import os
from pathlib import Path
import pickle
import shutil
import sys

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
STATION = '-16_-29'   # Its passage and stairs are cut into each other, so neither can change alone
PASSAGE = 'w1302561872'


def paving(folder, cells):
    """The material at each point of the ground. An older bake shows it only in its tiles, up to half a metre off."""
    from compiler.geo import GRID, T, X0, Z0
    from compiler.height_owners import FILE, Saved
    out, saved = np.zeros(GRID, 'u1'), Saved(folder/FILE)
    for name in cells:
        i, k = map(int, name.split('_'))
        z, x = k*T-Z0, i*T-X0
        kept = saved.paving(name)
        if kept is not None:
            out[z:z+T+1, x:x+T+1] = kept
            continue
        tile = json.loads(gzip.decompress((folder/f'tiles/{name}.rc').read_bytes()))
        f = tile['factor']
        grid = np.frombuffer(b64decode(tile['ground']), 'u1').reshape(T*f+2, T*f+2)
        out[z:z+T, x:x+T] = grid[1:-1:f, 1:-1:f]
    return out


def compiler_hash():
    found = hashlib.sha256(repr([os.environ.get(k) for k in ('RATIKKA_LINES', 'RATIKKA_GEODATA')]).encode())
    for path in sorted((ROOT/'compiler').rglob('*.py')):
        found.update(path.read_bytes())
    return found.hexdigest()


def save_city(path, city):
    """Save a city whose streets are solved. Half a file never gets the name."""
    part = path.with_suffix('.part')
    with part.open('wb') as out:
        pickle.dump(compiler_hash(), out)
        pickle.dump(city, out, protocol=5)
    part.replace(path)


def load_city(path):
    with path.open('rb') as file:
        if pickle.load(file) != compiler_hash():
            raise SystemExit(f'{path} comes from another compiler. Remove it to solve the streets again')
        city = pickle.load(file)
    # A locked grid comes back as one that nobody can ever open.
    city.land.h = np.require(city.land.h, requirements='W')
    city.land.h.flags.writeable = False
    return city


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('bake', type=Path)
    parser.add_argument('out', type=Path)
    parser.add_argument('--workers', type=int, default=3)
    parser.add_argument('--streets', type=Path, help='keep the city with its solved streets in this file')
    args = parser.parse_args()
    bake, out = args.bake.resolve(), args.out.resolve()
    os.environ['RATIKKA_OUT'] = str(out)
    from compiler.bake import City, fit_decks, level
    from compiler.geo import T, X0, X1, Z0, Z1, pack
    from compiler.height_owners import FILE, report
    from compiler.regional_ground import move
    from compiler.relief import refit
    from compiler.spread import spread
    from scripts.compact_tiles import heights
    about = json.loads((bake/'city.json').read_text())
    if about['bounds'] != [X0, Z0, X1, Z1]:
        raise SystemExit(f'The bake covers {about["bounds"]}, but the sources here {[X0, Z0, X1, Z1]}. Use its sources and lines')
    if args.streets and not args.streets.exists():
        save_city(args.streets, City(args.workers))
        print('The streets are solved. Run the same command again to go on', flush=True)
        return
    # Both share the unchanged files. `pack` replaces a file and never writes into one.
    shutil.copytree(bake, out, copy_function=os.link)
    cells = about['cells']
    city = load_city(args.streets) if args.streets else City(args.workers)
    steps = level(city)[2]
    refit(city, paving(bake, cells), args.workers)
    land = city.land
    land.heights.close()
    print(*report(land.heights.passes), sep='\n', flush=True)

    def lay(name):
        i, k = map(int, name.split('_'))
        path, z, x = out/f'tiles/{name}.rc', k*T-Z0, i*T-X0
        tile = json.loads(gzip.decompress(path.read_bytes()))
        after = np.rint(land.h[z:z+T+1, x:x+T+1]*100).astype('<i2')
        if name == STATION or np.array_equal(heights(tile), after):
            return False
        move(tile, after)
        pack(path, tile)
        return True
    print(sum(spread(lay, cells, args.workers, chunk=32)), 'of', len(cells), 'tiles have other ground', flush=True)
    paths = json.loads(gzip.decompress((out/'paths.rc').read_bytes()))
    kept = [d for d in paths['crossings'] if d['way'] == PASSAGE]
    paths['crossings'] = kept+[f.p for f in city.crossings if f.p['way'] != PASSAGE]+[steps]
    fit_decks(city, paths, cells, out)
    pack(out/'paths.rc', paths)
    (out/FILE).unlink()
    land.heights.save(out, [tuple(map(int, c.split('_'))) for c in cells])


if __name__ == '__main__':
    main()
