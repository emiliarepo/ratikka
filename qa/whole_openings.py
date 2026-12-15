"""Check the real near atlas against visible wall unions and an optional previous atlas."""
import argparse
from collections import Counter
import gzip
import json
from pathlib import Path

import numpy as np
import shapely as sh

from openings import ROOT, run_audit


def inspect(tile, previous, report):
    count = Counter(tiles=1, planes=len(tile['planes']))
    if previous:
        assert tile['key'] == previous['key']
        assert len(tile['planes']) == len(previous['planes'])
    if not tile['planes']:
        return count
    walls, slots = [], []
    for index, p in enumerate(tile['planes']):
        wall = sh.union_all(sh.polygons(p['tri']), grid_size=.00001).buffer(.00002)
        sh.prepare(wall)
        walls.append(wall)
        old = previous['planes'][index] if previous else p
        assert all(p[k] == old[k] for k in p if k != 'cells')
        for n in range(p['w'] * p['l']):
            i, j = divmod(n, p['l'])
            if j == 0 and i < 23 and p['flags'] & (2 << i):
                count['masked'] += 1
                continue
            start = n * 4
            bay = p['cells'][start:start+4]
            prior = old['cells'][start:start+4]
            if prior[0] and prior[:3] != bay[:3]:
                raise ValueError((tile['key'], p['id'], p['offset'], i, j, prior, bay))
            balcony = (8 <= p['style'] <= 10 and j and (i+p['seed']) % 3 == 0
                       and bay[1]/255 <= (.192 if p['narrow'] else .135))
            slots.append((index, i, j, *bay[:3], bool(balcony), bool(prior[0]), bay[3], prior[3]))
    if not slots:
        return count
    plane, i, j, width, sill, head, balcony, kept, rhythm, old_rhythm = np.array(slots).T
    wall = np.array(walls)[plane]
    core = sh.box(i+.27, j+.25, i+.73, j+.74)
    whole = sh.covers(wall, core)
    partial = ~whole & sh.intersects(wall, core)
    active = width > 0
    pane = sh.box(i+.475-width/255, j+sill/255, i+.525+width/255, j+head/255+.025)
    cut = active & ~sh.covers(wall, pane)
    recess = sh.box(i+.075, j+.046, i+.925, j+.942)
    crosses = active & (balcony > 0) & ~sh.covers(wall, recess)
    clipped = crosses & (rhythm != 85)
    if previous:
        added = active & (kept == 0)
        assert not np.any(added & (rhythm != 85))
        ground = added & (j == 0)
        count['addedGround'] += int(ground.sum())
        # Separate reserved thresholds and wall cuts from candidates that
        # require terrain or building metadata beyond this wall atlas.
        for k in np.flatnonzero(ground | (whole & ~active & (j == 0))):
            p = tile['planes'][plane[k]]
            if i[k] == int(.51 * p['w']):
                assert not ground[k]
                count['blankEntry'] += 1
                continue
            trim = 3 <= p['style'] <= 6
            radius = .225 + (.075 if trim else .04)
            bottom = .195 if trim else .25
            fits = sh.covers(wall[k], sh.box(i[k]+.5-radius, bottom, i[k]+.5+radius, 1))
            if ground[k]:
                assert fits and (width[k], sill[k], head[k]) == (57, 71, 163)
            else:
                count['blankGroundOther' if fits else 'blankGroundCut'] += 1
        changed = (kept > 0) & (rhythm != old_rhythm)
        assert not np.any(changed & ((balcony == 0) | (rhythm != 85)))
        # Float32 wall coordinates and GEOS snapping can hide a marginal cut.
        marginal = changed & ~crosses
        if marginal.any():
            assert not sh.covers(wall[marginal], sh.buffer(recess[marginal], .00005)).any()
        count['marginalRecess'] += int(marginal.sum())
        count['repairedRecess'] += int((changed & crosses).sum())
    for label, mask in [('whole', whole), ('partial', partial), ('active', active),
                        ('lost', whole & ~active), ('cut', cut), ('clippedRecess', clipped),
                        ('added', active & (kept == 0))]:
        count[label] += int(mask.sum())
        if label in ('partial', 'lost', 'cut', 'clippedRecess', 'added'):
            for k in np.flatnonzero(mask):
                p = tile['planes'][plane[k]]
                print(label, tile['key'], p['id'], p['offset'], i[k], j[k],
                      width[k], sill[k], head[k], file=report)
    return count


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('out', type=Path)
    parser.add_argument('--baseline', type=Path)
    parser.add_argument('--tiles', nargs='+')
    args = parser.parse_args()
    if args.baseline and args.baseline.resolve() == args.out.resolve():
        parser.error('Choose a different output directory for the comparison')
    keys = args.tiles or sorted(json.loads((ROOT/'web/city/city.json').read_text())['cells'])
    args.out.mkdir(parents=True, exist_ok=True)
    total = Counter()
    with gzip.open(args.out/'atlas.gz', 'wb', compresslevel=1) as atlas, (args.out/'bays.txt').open('w') as report:
        baseline = gzip.open(args.baseline/'atlas.gz') if args.baseline else None
        try:
            for line in run_audit(['detail', *keys]):
                atlas.write(line)
                total.update(inspect(json.loads(line), json.loads(next(baseline)) if baseline else None, report))
            if baseline:
                assert not baseline.readline()
        finally:
            if baseline:
                baseline.close()
    print(dict(total))
    assert total['tiles'] == len(keys) and total['active'] and not total['cut']
    if args.baseline:
        assert not total['clippedRecess']


if __name__ == '__main__':
    main()
