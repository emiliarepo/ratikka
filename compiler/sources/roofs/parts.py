"""Measure the stepped roofs of Espoo buildings with a large spread in height."""
import argparse
from collections import defaultdict
from hashlib import sha256
import json
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import urlopen

import numpy as np
import shapely as sh

from compiler.sources.roofs.fetch import OUT, QUERY, SERVICE, SIDE, buildings


def tiers(faces, low):
    """Join faces into bands from high to low, ignoring the undersides of overhangs."""
    roofs = []
    for p in faces:
        if np.max(p[:, 2])-low < 3:
            continue
        n = np.cross(p[1:-1]-p[0], p[2:]-p[0]).sum(axis=0)
        if abs(n[2]) < .5*np.linalg.norm(n):
            continue
        shape = sh.make_valid(sh.Polygon(p[:, :2]))
        if shape.area > 1:
            roofs.append((float(p[:, 2].mean()), shape))
    if not roofs:
        return
    levels = []
    # Keep roof furniture and sloping faces within the same three-storey band.
    for y, g in sorted(roofs, key=lambda row: -row[0]):
        if not levels or levels[-1][0][0]-y > 9:
            levels.append([])
        levels[-1].append((y, g))
    if len(levels) < 2:
        return
    covered = sh.Polygon()
    storeys = []
    for level in levels:
        heights, shapes = zip(*level)
        union = sh.union_all(sh.set_precision(shapes, .05))
        visible = union.difference(covered)
        if visible.area < 24:
            continue
        top = np.average(heights, weights=sh.area(shapes))
        covered = covered.union(union)
        storeys.append((float(top-low), visible.area, covered))
    if not storeys:
        return
    # Require usable space on both roofs, with at least four storeys between them.
    significant = [(top, g) for top, area, g in storeys if area >= max(.08*covered.area, 60)]
    if len(significant) < 2 or significant[0][0]-significant[-1][0] < 12:
        return
    return [(round(top, 2), g) for top, g in reversed(significant)]


def squares(rows):
    # Only request sheets that could contain a tall building with distinct roof levels.
    by_square = defaultdict(list)
    for r in rows:
        if r['spread'] < 8 or r['high']-r['low'] < 25:
            continue
        p = sh.from_wkt(r['outline']).representative_point()
        by_square[int(p.x//SIDE)*SIDE, int(p.y//SIDE)*SIDE].append(r)
    return by_square


def collect(folder, rows):
    hashes, found = {}, {}
    for (x, y), candidates in sorted(squares(rows).items()):
        path = folder / f'{x}-{y}.xml'
        if not path.exists():
            query = QUERY | dict(bbox=f'{x},{y},{x+SIDE},{y+SIDE}')
            with urlopen(SERVICE+urlencode(query, safe=':,'), timeout=200) as reply:
                data = reply.read()
            if b'FeatureCollection' not in data[:2000]:
                raise ValueError(data[:160])
            path.write_bytes(data)
        data = path.read_bytes()
        hashes[path.stem] = sha256(data).hexdigest()
        targets = [(r, sh.from_wkt(r['outline'])) for r in candidates]
        for faces in buildings(data):
            points = np.concatenate(faces)
            extent = sh.box(*points[:, :2].min(axis=0), *points[:, :2].max(axis=0))
            for r, outline in targets:
                if not extent.buffer(.2).covers(outline) or abs(points[:, 2].min()-r['low']) > .1:
                    continue
                levels = tiers(faces, r['low'])
                if not levels or levels[0][1].intersection(outline).area < .8*outline.area:
                    continue
                key = sha256(r['outline'].encode()).hexdigest()
                found[key] = [[height, sh.to_wkt(sh.set_precision(g.simplify(.25), .1), rounding_precision=1)]
                              for height, g in levels]
    return dict(sheets=hashes, roofs=found)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('folder', type=Path)
    parser.add_argument('output', type=Path)
    args = parser.parse_args()
    args.folder.mkdir(parents=True, exist_ok=True)
    data = collect(args.folder, json.loads((OUT/'espoo.json').read_bytes()))
    if args.output.exists() and json.loads(args.output.read_bytes())['sheets'] != data['sheets']:
        parser.error('The WFS sheets changed. Write to a new file to review the update.')
    args.output.write_text(json.dumps(data, sort_keys=True, separators=(',', ':'))+'\n')
    print(len(data['roofs']), 'building profiles from', len(data['sheets']), 'squares')
