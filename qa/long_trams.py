"""Survey packed, forward right-hand stops. No stock or eligibility overrides."""
import argparse
import gzip
import json
from pathlib import Path

import numpy as np
import shapely as sh

from compiler.vehicle_fit import X54, VALMET, band, boarding, sample, sweep, walk_lane


def survey(city, target=False):
    with gzip.open(city/'paths.rc') as stream:
        paths = json.load(stream)
    platforms = {p['code']: p for p in paths['platforms']}
    obstacles = {code: band(p)[0] for code, p in platforms.items()}
    routes = paths['routes']
    keys = ['4-0', '4-1', '5-0', '5-1', '5T-0', '5T-1', '10-0', '10-1', '7-0', '7-1', '9-0', '9-1']
    cells = set()
    for key in keys:
        route = routes[key]
        route['points'] = np.asarray(route['points'])
        for i, j in np.unique(np.floor(route['points'][:, [0, 2]]/192).astype(int), axis=0):
            cells.update((i+a, j+b) for a in range(-1, 2) for b in range(-1, 2))
    for i, j in sorted(cells):
        tile = city/'tiles'/f'{i}_{j}.rc'
        if tile.exists():
            with gzip.open(tile) as stream:
                for ident, rings in json.load(stream)['walls']:
                    if ident not in obstacles:
                        obstacles[ident] = sh.Polygon(rings[0], rings[1:])
    walls = sh.STRtree([g for ident, g in obstacles.items() if ident not in platforms])
    lanes = {code: walk_lane(p, obstacles[code], walls) for code, p in platforms.items()}
    overlaps = {code: len(walls.query(obstacles[code], predicate='intersects')) for code in platforms}
    long_stops = {t['code'] for k in keys[:4] for t in routes[k]['stops']}
    tree = sh.STRtree(list(obstacles.values()))
    ids = list(obstacles)
    report = {}
    for key in keys:
        route = routes[key]
        result = report[key] = {}
        if not paths['turns'][key]['reverse']:
            other = routes[paths['turns'][key]['to']]
            delta = np.arange(-30, 30.01, .25)
            error = sample(route, route['last']+delta)-sample(other, other['first']+delta)
            result['handoffM'] = float(np.max(np.linalg.norm(error, axis=1)))
        for stock, lengths in [('Valmet', VALMET), ('X54', X54)]:
            if lengths == X54 and key not in keys[:4]:
                continue
            calls = []
            for t in route['stops']:
                code = t['code']
                p = platforms[code]
                clear = 30.4 if target and code in long_stops else p.get('flatLength', 24.97)
                calls.append(dict(boarding(route, t, p, lengths, clear),
                                  walk=lanes[code], wallHits=overlaps[code]))
            result[stock] = dict(calls=calls, sweep=sweep(route, lengths, tree, ids))
    return report


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('city', nargs='?', type=Path, default=Path('web/city'))
    parser.add_argument('--target', action='store_true', help='Model a 30.4 m flat on 4/5')
    args = parser.parse_args()
    print(json.dumps(survey(args.city, args.target), indent=2))
