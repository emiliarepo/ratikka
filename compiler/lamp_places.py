"""List the street lamps of a finished city in one small file.

    python -m compiler.lamp_places CITY

Writes CITY/lamps.rc from the tiles and lists it in CITY/city.json. Only the tiles around the
eye are loaded, and a street farther off would lie dark without the places of its lamps.
A tile has [kind, x, y, z, turn] for each lamp, one after another in one list. The places are
steps of 20 cm from the north-west corner of the tile, y from sea level, and `turn` is the yaw
in 1/32 of a circle. Lamps go from west to east, and x and y hold the step from the lamp before.
A kind is the mount and the size of the post. The client knows how each of them shines.
"""
import argparse
from concurrent.futures import ProcessPoolExecutor
import gzip
import json
import math
from pathlib import Path

from .geo import OUT, T, compact, pack

NAME = 'lamps.rc'
STEP = .2
TURNS = 32


def lamps(tile):
    """Every lamp of a tile as (mount, size, x, y, z, yaw). One on a wire or a wall has no yaw."""
    return [('post', p[5], *p[1:5]) for p in tile['props'] if p[0] == 'light'] + \
        [(mount, 1, x, y, z, 0) for _, mount, x, y, z, *_ in tile.get('lamps', [])]


def read(path):
    return lamps(json.loads(gzip.decompress(path.read_bytes())))


def places(rows, i, k, kinds):
    """The flat list of a tile. `kinds` grows by those it meets first."""
    out, before = [], (0, 0)
    for x, y, z, turn, kind in sorted((round((x-i*T)/STEP), round(y/STEP), round((z-k*T)/STEP), round(yaw/math.tau*TURNS) % TURNS,
                                       kinds.setdefault((mount, size), len(kinds))) for mount, size, x, y, z, yaw in rows):
        out += [kind, x-before[0], y-before[1], z, turn]
        before = x, y
    return out


def gather(city, cells):
    """Write the list from the tiles as they are now, and nothing else."""
    kinds, tiles = {}, {}
    with ProcessPoolExecutor(4) as pool:
        for key, rows in zip(cells, pool.map(read, [city/f'tiles/{key}.rc' for key in cells], chunksize=64)):
            if rows:
                tiles[key] = places(rows, *map(int, key.split('_')), kinds)
    # A stage shares its files with others, so never write into one.
    part = city/f'{NAME}.part'
    pack(part, dict(version=1, tile=T, step=STEP, turns=TURNS, kinds=[*kinds], tiles=tiles))
    part.replace(city/NAME)
    return f'{sum(map(len, tiles.values()))//5} lamps on {len(tiles)} tiles, {len(kinds)} kinds, {(city/NAME).stat().st_size/1e6:.2f} MB'


def write(city):
    manifest = city/'city.json'
    meta = json.loads(manifest.read_bytes())
    print(gather(city, meta['cells']))
    meta['extras'] = [*(e for e in meta.get('extras', []) if e != NAME), NAME]
    manifest.write_bytes(compact(meta))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('city', type=Path, nargs='?', default=OUT)
    write(parser.parse_args().city)
