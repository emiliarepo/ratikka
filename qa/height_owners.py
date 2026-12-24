"""What a step of the stage did to ground that the bake gave to somebody.

    python qa/height_owners.py RAW/heights.zip RAW BEFORE AFTER --as soil

RAW is the finished bake that the stage read. BEFORE and AFTER are city folders with `tiles`,
one from before the step and one from after it. --as is the rank that the step has a right to.
Prints the points it changed for each owner, and the worst places on ground that it should leave alone.
"""
import argparse
from base64 import b64decode
import gzip
import json
from pathlib import Path
import sys

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from compiler.geo import T  # noqa: E402
from compiler.height_owners import OWNERS, Saved, Tally  # noqa: E402
from scripts.compact_tiles import unpack_heights  # noqa: E402


def heights(tile):
    if 'hPlanes' in tile:
        return unpack_heights(tile['hPlanes']).reshape(T+1, T+1)
    return np.frombuffer(b64decode(tile['h']), '<i2').reshape(T+1, T+1)


def read(folder, name):
    return json.loads(gzip.decompress((folder/'tiles'/f'{name}.rc').read_bytes()))


def compare(saved, raw, before, after, rank):
    """The tally of all tiles in both folders, and how many of them have no owners on record."""
    tally, unknown = Tally(after.name, rank), 0
    for path in sorted((after/'tiles').glob('*.rc')):
        name = path.stem
        other = before/'tiles'/path.name
        if not other.exists() or other.samefile(path):
            continue
        i, k = map(int, name.split('_'))
        was, now = heights(read(before, name)), heights(read(after, name))
        if (was == now).all():
            continue
        if not (raw/'tiles'/path.name).exists():
            unknown += 1
            continue
        owner, writer = saved.tile(name, read(raw, name)['h'])
        if owner.min() == len(OWNERS)-1 and not writer.any():
            unknown += 1
            continue
        # The last row and column belong to the next tile as well. Steps still read them.
        tally.add(was[:, :-1], now[:, :-1], owner[:, :-1], 100, i*T, k*T, edge=1)
    return tally, unknown


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('saved', type=Path)
    for name in ('raw', 'before', 'after'):
        parser.add_argument(name, type=Path)
    parser.add_argument('--as', dest='rank', choices=OWNERS, default='soil')
    args = parser.parse_args()
    tally, unknown = compare(Saved(args.saved), args.raw, args.before, args.after, OWNERS.index(args.rank))
    row = tally.row()
    for name, count in row['points'].items():
        print(f"{name:9} {count:9} points, at most {row['most'][name]} m")
    print(row['refused'], 'points of a stronger owner,', row['stepPlaces'], 'places with a new step on a way,',
          unknown, 'tiles without owners')
    for title, rows in (('Changed although it belongs to another', row['places']), ('New step on a way', row['steps'])):
        for x, z, count, most in rows[:15]:
            print(f'{title}: ({x}, {z}) {count} points, {most} m')


if __name__ == '__main__':
    main()
