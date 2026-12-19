"""Run python -m qa.metro_neighbourhoods web/city > report.json.

Inspect the tile containing each platform and its eight neighbours, extending
the same search to packed street entrances. Coordinates are local x,z metres.
Exit 2 for incomplete coverage, 1 for review candidates only, 0 for clean.
"""
import argparse
from collections import Counter, defaultdict
import gzip
import json
from math import floor
from pathlib import Path

import numpy as np
from shapely import Polygon

from compiler.geo import ORIGIN, T, read
from qa import surface_sanity as sanity

# Rounded platform viewpoints from src/metro/crowd/places.ts keep the search
# independent of which stations an older metro.rc happens to include.
PLATFORMS = {
    '2000103': (-7906, -578), '2000102': (-6772, -1635), '2000101': (-6465, -647),
    '1000119': (-5114, 695), '1000118': (-3765, 1171), '1000101': (-1684, 734),
    '1000102': (-752, 90), '1000103': (-367, -64), '1000104': (140, -251),
    '1000105': (229, -1183), '1000106': (751, -1918), '1000107': (1715, -1955),
    '1000108': (3469, -2115), '1000109': (4655, -2730), '1000110': (5436, -3936),
    '1000111': (7306, -4487),
}


def neighbourhood(points):
    return {f'{floor(x/T)+di}_{floor(z/T)+dk}' for x, z in points
            for di in (-1, 0, 1) for dk in (-1, 0, 1)}


def candidates(tile, footprints):
    buildings = {b['id']: b for b in tile['buildings']}
    for row in sanity.building_findings(tile):
        b = buildings[row['id']]
        x, z = b['rings'][0][0][0]
        yield dict(row, feature='building', x=x, z=z, base=b['base'], top=b['top'])
    props = {(p[0], p[1], p[3]): p for p in tile['props']}
    for row in sanity.prop_findings(tile, footprints):
        p = props[row['kind'], row['x'], row['z']]
        yield dict(row, feature='prop', id=p[6] if len(p) > 6 else None, y=p[2])
    plants = {(p[0], p[2]): p for p in tile['plants']}
    for row in sanity.plant_findings(tile):
        p = plants[row['x'], row['z']]
        yield dict(row, feature='plant', y=p[1], kind=p[4], seed=p[5])


def audit(path, stations):
    meta = read(path/'city.json')
    if meta['version'] != 1 or meta['tileSize'] != T or meta['origin'] != ORIGIN.tolist():
        raise ValueError('Expected RC v1 tiles in the Helsinki local coordinate system')
    cells = set(meta['cells'])
    metro = path/'metro.rc'
    packed = {}
    if metro.exists():
        with gzip.open(metro) as src:
            packed = {s['id']: s for s in json.load(src)['stations']}

    owners = defaultdict(list)
    coverage = []
    for station in stations:
        sid = station['id']
        entrances = packed.get(sid, {}).get('entrances', [])
        points = [PLATFORMS[sid], *((e['x'], e['z']) for e in entrances)]
        keys = sorted(neighbourhood(points))
        for key in keys:
            owners[key].append(sid)
        coverage.append(dict(id=sid, name=station['name'], platform=PLATFORMS[sid],
                             packed=sid in packed, entrances=len(entrances), tiles=keys))

    tiles, missing = {}, {}
    for key in sorted(owners):
        if key not in cells:
            missing[key] = 'outside-manifest'
        elif not (path/'tiles'/f'{key}.rc').is_file():
            missing[key] = 'missing-file'
        else:
            tile = sanity.raw_tile(path, key)
            if tile['version'] != 1 or f"{tile['i']}_{tile['k']}" != key or tile['factor'] not in (1, 3):
                raise ValueError(f'Bad RC tile header for {key}')
            tiles[key] = tile
    for row in coverage:
        row['missing'] = [key for key in row['tiles'] if key in missing]

    footprints = [Polygon(shell, holes) for t in tiles.values() for b in t['buildings']
                  for shell, *holes in b['rings']]
    findings = [dict(row, tile=key, stations=owners[key])
                for key, tile in tiles.items() for row in candidates(tile, footprints)]
    seams = 0
    heights = {key: sanity.heights(t) for key, t in tiles.items()}
    for key, tile in tiles.items():
        i, k = tile['i'], tile['k']
        for di, dk in ((1, 0), (0, 1)):
            other = f'{i+di}_{k+dk}'
            if other not in tiles:
                continue
            seams += 1
            a, b = heights[key], heights[other]
            delta = abs(a[:, -1]-b[:, 0] if di else a[-1, :]-b[0, :])
            n = int(np.argmax(delta))
            gap = round(float(delta[n]), 2)
            if gap > sanity.SEAM_LIMIT:
                findings.append(dict(feature='terrain', reasons=['seam'], tile=key, neighbour=other,
                                     stations=sorted(set(owners[key]+owners[other])), gap=gap,
                                     x=(i+di)*T+dk*n, z=(k+dk)*T+di*n))
    incomplete = bool(missing) or any(not s['entrances'] for s in coverage)
    return dict(complete=not incomplete, stations=coverage, missingTiles=missing,
                checkedTiles=len(tiles), checkedSeams=seams,
                checkedBuildings=sum(len(t['buildings']) for t in tiles.values()),
                checkedPlants=sum(len(t['plants']) for t in tiles.values()),
                checkedProps=sum(p[0] in sanity.PROPS for t in tiles.values() for p in t['props']),
                counts=Counter(r['feature'] for r in findings), findings=findings)


def main():
    registry = read(Path(__file__).parent/'fixtures/metro-public-entrances.json')['stations']
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('city', type=Path)
    parser.add_argument('--station', action='append', choices=[s['id'] for s in registry])
    args = parser.parse_args()
    report = audit(args.city, [s for s in registry if not args.station or s['id'] in args.station])
    print(json.dumps(report, ensure_ascii=False, indent=2, allow_nan=False))
    return 2 if not report['complete'] else int(bool(report['findings']))


if __name__ == '__main__':
    raise SystemExit(main())
