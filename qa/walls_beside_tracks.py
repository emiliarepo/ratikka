"""Retaining walls beside tracks that an older city has and a new one lacks.

    python qa/walls_beside_tracks.py NEW OLD [--most .05]

Both are folders with paths.rc and tiles/. Prints every stretch of over five metres and fails when more than a share
of the old walls near a track has no new wall within three metres.
"""
import argparse
from concurrent.futures import ProcessPoolExecutor
import gzip
import json
from pathlib import Path
import sys

import numpy as np
import shapely as sh
from shapely.ops import substring

NEAR = 15.    # Metres between a track and a wall beside it
SAME = 3.     # A wall can move this far
SHORT = 5     # Metres of a stretch that nobody misses


def read(path):
    return json.loads(gzip.decompress(path.read_bytes()))


def walls(paths):
    return [[sh.LineString(np.reshape(row[1], (-1, 4))[:, :2]) for row in read(path).get('retaining', ())]
            for path in paths]


def tracks(city):
    paths = read(city/'paths.rc')
    rows = [q['points'] for q in (*paths['routes'].values(), *paths.get('rata', {}).get('lines', ())) if len(q.get('points', ())) > 1]
    # Short pieces keep the search fast.
    return [sh.LineString(np.asarray(p)[n:n+41, [0, 2]]) for p in rows for n in range(0, len(p)-1, 40)]


def gone(old, new, lines):
    """Metres of old wall beside the lines, and the missing stretches as (metres, line)."""
    lines, new, metres, out = sh.STRtree(lines), sh.STRtree(new), 0., []
    for wall in old:
        points = sh.line_interpolate_point(wall, np.arange(.5, wall.length))
        if not len(points):
            continue
        near, there = np.zeros((2, len(points)), bool)
        near[lines.query(points, predicate='dwithin', distance=NEAR)[0]] = True
        there[new.query(points, predicate='dwithin', distance=SAME)[0]] = True
        metres += near.sum()
        for a, b in np.flatnonzero(np.diff(np.r_[False, near & ~there, False])).reshape(-1, 2):
            if b-a > SHORT:
                out.append((int(b-a), substring(wall, a, b)))
    return metres, sorted(out, key=lambda q: -q[0])


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('new', type=Path)
    parser.add_argument('old', type=Path)
    parser.add_argument('--most', type=float, default=.05, help='largest share that may be missing')
    parser.add_argument('--jobs', type=int, default=4)
    args = parser.parse_args()
    found = []
    with ProcessPoolExecutor(args.jobs) as pool:
        for city in (args.old, args.new):
            names = sorted((city/'tiles').glob('*.rc'))
            parts = [names[n:n+200] for n in range(0, len(names), 200)]
            found.append([wall for part in pool.map(walls, parts) for tile in part for wall in tile])
    metres, rows = gone(*found, tracks(args.old))
    for length, line in rows:
        at = line.interpolate(.5, normalized=True)
        print(f'{length} m at ({at.x:.0f}, {at.y:.0f})')
    lost = sum(length for length, _ in rows)
    print(f'{lost} of {metres:.0f} m of wall beside tracks are gone, {100*lost/max(metres, 1):.1f} %')
    return int(lost > args.most*metres)


if __name__ == '__main__':
    sys.exit(main())
