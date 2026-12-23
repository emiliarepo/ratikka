"""Refuse a city that a bake left with a hole beside a line.

    python qa/bake_faults.py RAW CITY

RAW is the folder of compiler.bake with its audit.json. CITY has the finished paths.rc. compiler/robust.py
explains the faults. A repaired shape is only listed.
"""
import gzip
import json
from pathlib import Path
import sys

import shapely as sh

# A tile is 192 m, so this covers the tile of a line and those beside it.
NEAR = 192


def refused(faults, lines):
    """The faults that left something out within NEAR of a line. One without a place counts too."""
    return [f for f in faults if f['kind'] != 'repaired' and
            (not f['at'] or len(f['at']) != 4 or sh.box(*f['at']).distance(lines) <= NEAR)]


def main(raw, city):
    faults = json.loads((raw/'audit.json').read_bytes())['faults']
    paths = json.loads(gzip.decompress((city/'paths.rc').read_bytes()))
    lines = sh.MultiLineString([[p[::2] for p in (q[:3] for q in r['points'])] for r in paths['routes'].values()])
    for f in faults:
        print(f['kind'], f['step'], f['at'], f['error'], f.get('inputs', ''))
    bad = refused(faults, lines)
    print(len(faults), 'faults,', len(bad), 'of them beside a line that left something out')
    return bad


if __name__ == '__main__':
    sys.exit(1 if main(*map(Path, sys.argv[1:3])) else 0)
