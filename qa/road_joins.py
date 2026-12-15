"""Audit all packed shoreline cells against road bridge outlines."""
import argparse
from collections import Counter
import gzip
import json
from pathlib import Path

from compiler.geo import T, X0, X1, Z0, Z1, osm, pack, read, registry
from compiler.layout import ROAD
from compiler.road_joins import repair
from compiler.terrain import completed_water


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('city', type=Path)
    parser.add_argument('--apply', action='store_true', help='Replace generated road joins in paths.rc')
    args = parser.parse_args()
    meta = read(args.city/'city.json')
    if (meta['bounds'] != [X0, Z0, X1, Z1] or meta['tileSize'] != T or
            meta['materials'][ROAD] != 'asphalt'):
        parser.error('Select the same RATIKKA_LINES and source extent as the packed city')
    file = args.city/'paths.rc'
    with gzip.open(file) as stream:
        paths = json.load(stream)
    ways, _ = osm()
    streets = registry('streets')
    sea, _, _ = completed_water(ways)
    before = paths['crossings']
    rows = repair(paths, meta['cells'], args.city, ways, streets, sea, audit=True)
    changed = paths['crossings'] != before
    if args.apply and changed:
        pack(file, paths)
    print(json.dumps(dict(tiles=len(meta['cells']), changed=changed,
                          counts=Counter(r['reason'] for r in rows), rows=rows)))


if __name__ == '__main__':
    main()
