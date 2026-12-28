"""Measure peaks inside mapped ways against their approaches, in metres.

    python -m qa.way_surface CITY STREET_SCAN.json

Use the matching street scan and its .npz file. The result is a list to inspect.
A height grid cannot say which level the player stands on where a deck crosses.
"""
import argparse
from collections import Counter
import json
from pathlib import Path

import numpy as np
import shapely as sh

from qa.world.ways import load
from scripts.under_decks import Ground

STEP = .25  # A single high step, clear of an ordinary kerb
REACH = 3.  # Read the profile a few strides either side of the suspected peak


def excess(line, points, at):
    """Height above the line joining the approaches. Keep the actual grade on a slope."""
    s = sh.line_locate_point(line, sh.points(points))
    a, b = np.maximum(0, s-REACH), np.minimum(line.length, s+REACH)
    ends = sh.get_coordinates(sh.line_interpolate_point(line, np.r_[a, b]))
    low, high = np.split(at(ends), 2)
    profile = low+(high-low)*(s-a)/np.maximum(b-a, 1e-6)
    return at(points)-profile


def check(line, half, centre, at, excluded=()):
    """Highest lattice point inside the way in the two metres around a flag."""
    x, z = np.rint(centre).astype(int)
    points = np.mgrid[x-2:x+3, z-2:z+3].reshape(2, -1).T
    dots = sh.points(points)
    inside = sh.dwithin(dots, line, half) & sh.dwithin(dots, sh.Point(centre), 2.)
    for shape in excluded:
        inside &= ~sh.intersects(dots, shape)
    points = points[inside]
    if not len(points):
        return None
    diff = excess(line, points, at)
    if not np.isfinite(diff).any():
        return None
    peak = np.nanargmax(diff)
    return dict(point=points[peak].tolist(), above=round(float(diff[peak]), 3), high=bool(diff[peak] > STEP))


def ranked(scan):
    used = set(np.load(scan.with_suffix('.npz'))['ways'].tolist())
    rows = [w for w in load() if w[0] in used and len(w[-1]) >= 4]
    lines = sh.STRtree([sh.LineString(np.reshape(w[-1], (-1, 2))) for w in rows])
    out = []
    for finding in json.loads(scan.read_bytes())['findings']:
        if finding['kind'] != 'spike of ground':
            continue
        p = sh.Point(finding['x'], finding['z'])
        n = lines.nearest(p)
        line = lines.geometries[n]
        out.append((line.distance(p), -finding['pixels'], finding, rows[n], line))
    return sorted(out, key=lambda row: row[:2])


def measure(city, scan):
    from base64 import b64decode
    from compiler.layout import CURB
    from scripts.retaining_walls import read, T
    ground = Ground(city)
    decks = {}
    for deck in read(city/'paths.rc')['crossings']:
        if len(deck.get('outline') or ()) < 3:
            continue
        shape = sh.Polygon(deck['outline'])
        for key in deck.get('members') or ():
            decks.setdefault(key, []).append(shape)
    for distance, _, f, (key, kind, below, bridge, half, name, _), line in ranked(scan):
        x, z = f['x'], f['z']
        row = dict(x=x, z=z, way=key, kind=kind, name=name, distance=round(distance, 3))
        # A way can use a tunnel roof without a bridge tag on the way itself.
        bridge = bridge or any(shape.distance(sh.Point(x, z)) <= REACH for shape in decks.get(key, ()))
        if bridge or below or kind == 'steps' or distance > half+2:
            yield row | dict(skip='deck' if bridge else below or ('stairs' if kind == 'steps' else 'outside'))
            continue
        omit = []
        for i in range(int((x-3)//T), int((x+3)//T)+1):
            for k in range(int((z-3)//T), int((z+3)//T)+1):
                path = city/f'tiles/{i}_{k}.rc'
                if not path.exists():
                    continue
                tile = read(path)
                for _, points, *_ in tile.get('retaining') or ():
                    wall = sh.LineString(np.reshape(points, (-1, 4))[:, :2])
                    if wall.distance(sh.Point(x, z)) < 3:
                        omit.append(wall.buffer(.5))
                scale = tile['factor']
                paint = np.frombuffer(b64decode(tile['ground']), 'u1').reshape(T*scale+2, -1)
                for u in range(max(i*T, round(x)-2), min((i+1)*T, round(x)+3)):
                    for v in range(max(k*T, round(z)-2), min((k+1)*T, round(z)+3)):
                        if paint[1+(v-k*T)*scale, 1+(u-i*T)*scale] == CURB:
                            omit.append(sh.Point(u, v))
        result = check(line, half, [x, z], ground.at, omit)
        yield row | (result or dict(skip='no exposed ground'))
        ground.tiles.clear()


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('city', type=Path)
    parser.add_argument('scan', type=Path)
    args = parser.parse_args()
    rows = list(measure(args.city, args.scan))
    print(json.dumps(dict(counts=Counter(r.get('skip') or ('high' if r['high'] else 'level') for r in rows), rows=rows)))
