"""Count faults that the bake repeats all over the city, and list places where each one shows.

    PYTHONPATH=. python -m qa.bake_faults STAGE/city [--json .local/faults.json] [--before OLD.json]

Reads every packed tile once over three workers, in 5 to 10 minutes.
Each count belongs to one general rule of the compiler, so a rule can be judged by its count
over the whole city. Every place is a lead: look at it before changing anything.
"""
import argparse
from base64 import b64decode
from concurrent.futures import ProcessPoolExecutor
import gzip
import json
from multiprocessing import get_context
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import binary_dilation, find_objects, label
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from scipy.spatial import cKDTree

from compiler.edges import _unpack
from compiler.layout import (ASPHALT_CYCLE, ASPHALT_WALK, CONCRETE, CURB, CYCLE, GRASS, GRAVEL, PAVE, QUAY,
                             ROAD, ROCK, ROADSETTS, SETT, SOIL, STONE, T, TRAM, WATER)

RULES = {
    'leaning walls': 'A wall of a house stands upright on its base line, without folds.',
    'steep soft ground': 'Paving and lawn never climb more than a metre within a metre. A wall or rock does.',
    'kerb teeth': 'A kerb cell that touches the next one only at a corner is still a kerb.',
    'broken bands': 'A band of paving is wide enough to reach a cell centre in every row, or it belongs to its neighbour.',
    'lawn scraps': 'A lawn has no loose scraps of paving or tram bed smaller than two square metres.',
    'empty grates': 'A patch of soil in paving has a tree in it, or it is paved.',
}
NEAR = 60.
PAVED = np.isin(np.arange(256), (PAVE, ROAD, CYCLE, GRAVEL, SETT, CONCRETE, ROADSETTS, ASPHALT_WALK, ASPHALT_CYCLE))
HARD = np.isin(np.arange(256), (ROCK, STONE, CURB, QUAY, WATER))
EIGHT = np.ones((3, 3), bool)


def leaning(tri):
    """Square metres of wall that almost stand but lean, and the middle of the worst piece."""
    p = tri.reshape(-1, 3, 3)/100.
    n = np.cross(p[:, 1]-p[:, 0], p[:, 2]-p[:, 0])
    length = np.linalg.norm(n, axis=1)
    area = length/2
    lean = np.degrees(np.arcsin(np.clip(np.abs(n[:, 1])/np.maximum(length, 1e-9), 0, 1)))
    tall = np.ptp(p[:, :, 1], axis=1) > 3
    bad = (lean > .7) & (lean < 30) & tall & (area > 3)
    if not bad.any():
        return 0., None
    worst = np.argmax(np.where(bad, area*np.minimum(lean, 8), 0))
    return float(area[bad].sum()), p[worst].mean(axis=0)


def teeth(ids, across, down):
    """Cells at whose very centre a kerb begins although the raster says something else.

    Codes 34 to 133 hold both ends of a kerb between two centres, in tenths.
    """
    out = np.zeros(ids.shape, bool)
    for codes, step in ((across, (0, 1)), (down, (1, 0))):
        kerb = (codes >= 34) & (codes < 134)
        z, x = np.nonzero(kerb & ((codes-34)//10 == 0))
        out[z, x] = True
        z, x = np.nonzero(kerb & ((codes-34) % 10 == 9))
        out[z+step[0], x+step[1]] = True
    return out & (ids != CURB)


def thin(ids):
    """Cells of a paved surface that no two by two block of the same surface covers."""
    same = (ids[:-1, :-1] == ids[1:, :-1]) & (ids[:-1, :-1] == ids[:-1, 1:]) & (ids[:-1, :-1] == ids[1:, 1:])
    wide = np.zeros(ids.shape, bool)
    for a, b in ((0, 0), (0, 1), (1, 0), (1, 1)):
        wide[a:a+same.shape[0], b:b+same.shape[1]] |= same
    return ~wide & PAVED[ids]


def patches(mask, small, large, factor):
    """Middle (x, z) in metres, square metres and surrounding cells of every patch of that size."""
    marks, _ = label(mask, EIGHT)
    for number, spot in enumerate(find_objects(marks), 1):
        if max(s.stop-s.start for s in spot) > (large*factor*factor)+2:
            continue
        grown = tuple(slice(max(0, s.start-1), s.stop+1) for s in spot)
        own = marks[grown] == number
        size = own.sum()/factor**2
        if small <= size <= large:
            z, x = np.nonzero(own)
            yield ((x.mean()+grown[1].start-.5)/factor, (z.mean()+grown[0].start-.5)/factor, size,
                   grown, binary_dilation(own, EIGHT) & ~own)


def rows(mask, least, factor):
    """Middle and size of every group of at least so many marked cells, two cells apart at most."""
    marks, count = label(binary_dilation(mask, EIGHT), EIGHT)
    marks[~mask] = 0
    sizes = np.bincount(marks.ravel(), minlength=count+1)
    for number, spot in enumerate(find_objects(marks, count), 1):
        if spot and sizes[number] >= least:
            z, x = np.nonzero(marks[spot] == number)
            yield (x.mean()+spot[1].start-.5)/factor, (z.mean()+spot[0].start-.5)/factor, int(sizes[number])


def broken(ids, factor):
    """Groups of at least three separate pieces of one thin band."""
    band = thin(ids)
    for material in np.unique(ids[band]):
        own = band & (ids == material)
        # Pieces and groups are local, so work on the cells and not on the whole raster.
        z, x = np.nonzero(own)
        near = cKDTree(np.stack((z, x), 1)).sparse_distance_matrix(
            cKDTree(np.stack((z, x), 1)), 5, p=np.inf, output_type='coo_matrix')
        near.data += 1
        _, group = connected_components(near)
        touch = near.data <= 2
        _, piece = connected_components(coo_matrix((near.data[touch], (near.row[touch], near.col[touch])), near.shape))
        pairs = np.unique(np.stack((group, piece)), axis=1)
        number = np.bincount(pairs[0])
        cells = np.bincount(group)
        for n in np.nonzero((number >= 3) & (cells >= 3*factor))[0]:
            at = group == n
            yield (x[at].mean()-.5)/factor, (z[at].mean()-.5)/factor, int(number[n])


def surfaces(ids, factor, trees):
    """Finds (rule, x, z, size) in one ground raster with a margin of one cell."""
    out = [('broken bands', *spot) for spot in broken(ids, factor)]
    for x, z, size, spot, ring in patches(PAVED[ids] | (ids == TRAM), 1/factor**2, 2, factor):
        if (ids[spot][ring] == GRASS).mean() >= .9:
            out.append(('lawn scraps', x, z, size))
    for x, z, size, spot, ring in patches(ids == SOIL, .5, 6, factor):
        if PAVED[ids[spot][ring]].mean() >= .9 and not any(np.hypot(x-a, z-b) < 1.5 for a, b in trees):
            out.append(('empty grates', x, z, size))
    return out


def steep(h, ids, covered):
    """Patches of at least six lattice cells of soft ground that climb over a metre each."""
    q = np.stack((h[:-1, :-1], h[:-1, 1:], h[1:, :-1], h[1:, 1:]))
    bad = (np.ptp(q, axis=0) > 100) & ~(q == -160).any(axis=0) & ~HARD[ids] & ~covered
    marks, count = label(bad, EIGHT)
    sizes = np.bincount(marks.ravel(), minlength=count+1)
    for number, spot in enumerate(find_objects(marks), 1):
        if sizes[number] >= 6:
            z, x = np.nonzero(marks[spot] == number)
            yield x.mean()+spot[1].start+.5, z.mean()+spot[0].start+.5, int(sizes[number])


def tile(job):
    city, key = job
    return found(json.loads(gzip.decompress((city/f'tiles/{key}.rc').read_bytes())), *map(int, key.split('_')))


def found(t, i, k):
    """Number of houses in an unpacked tile, and its faults as (rule, x, z, size, id)."""
    from scripts.compact_tiles import unpack_heights
    factor, n = t['factor'], t['factor']*T+2
    ids = np.frombuffer(b64decode(t['ground']), 'u1').reshape(n, n)
    x0, z0 = i*T, k*T
    out, houses = [], 0
    cover = Image.new('1', (T, T))
    draw = ImageDraw.Draw(cover)
    for b in t['buildings']:
        for part in b['rings']:
            if part and len(part[0]) > 2:
                draw.polygon([(x-x0, z-z0) for x, z in part[0]], fill=1)
        if b['kind'] == 'small':
            continue
        houses += 1
        area, at = leaning(np.frombuffer(b64decode(b['tri']), '<i4' if b.get('wide') else '<i2'))
        if area > 10:
            out.append(('leaning walls', at[0]+x0+T/2, at[2]+z0+T/2, area, b['id']))
    trees = [(p[0]-x0, p[2]-z0) for p in t['plants']]
    spots = surfaces(ids, factor, trees)
    if t.get('edges'):
        across, down = _unpack(ids, np.frombuffer(b64decode(t['edges']), 'u1'))[:2]
        spots += [('kerb teeth', *spot) for spot in rows(teeth(ids, across, down), 3, factor)]
    covered = binary_dilation(np.asarray(cover), iterations=2)
    middle = ids[1+factor//2:-1:factor, 1+factor//2:-1:factor]
    spots += [('steep soft ground', *spot) for spot in steep(unpack_heights(t['hPlanes']).astype(int), middle, covered)]
    return houses, out+[(rule, x+x0, z+z0, float(size), None) for rule, x, z, size in spots]


def scan(city, workers=3, keys=None):
    keys = keys or json.loads((city/'city.json').read_bytes())['cells']
    paths = json.loads(gzip.decompress((city/'paths.rc').read_bytes()))
    rails = cKDTree(np.concatenate([np.asarray(r['points'])[:, [0, 2]] for r in paths['routes'].values()
                                    if r.get('vehicle') != 'sm5' and 'of' not in r]))
    finds, houses = {rule: [] for rule in RULES}, 0
    with ProcessPoolExecutor(workers, mp_context=get_context('fork')) as pool:
        for count, found in pool.map(tile, [(city, key) for key in keys], chunksize=32):
            houses += count
            for rule, x, z, size, name in found:
                finds[rule].append((round(float(x), 1), round(float(z), 1), round(size, 1), name))
    report = dict(version=1, tiles=len(keys), houses=houses, rules={})
    for rule, places in finds.items():
        away = rails.query([r[:2] for r in places])[0] if places else np.zeros(0)
        order = sorted((n for n in range(len(places)) if away[n] < NEAR), key=lambda n: -places[n][2])
        report['rules'][rule] = dict(
            rule=RULES[rule], count=len(places), size=round(sum(r[2] for r in places)), nearTrams=len(order),
            places=[dict(x=places[n][0], z=places[n][1], size=places[n][2], **({'id': places[n][3]} if places[n][3] else {}))
                    for n in order[:40]])
    return report


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('city', type=Path)
    ap.add_argument('--json', type=Path)
    ap.add_argument('--before', type=Path, help='report of an older city to compare with')
    ap.add_argument('--workers', type=int, default=3)
    args = ap.parse_args()
    before = json.loads(args.before.read_text())['rules'] if args.before else {}
    report = scan(args.city, args.workers)
    if args.json:
        args.json.write_text(json.dumps(report, indent=1)+'\n')
    print(f"{report['tiles']} tiles, {report['houses']} houses")
    for rule, row in report['rules'].items():
        old = f" (was {before[rule]['count']})" if rule in before else ''
        print(f"{rule}: {row['count']}{old}, {row['nearTrams']} within {NEAR:.0f} m of a tram line, size {row['size']}")
        for p in row['places'][:5]:
            print('   ', p)


if __name__ == '__main__':
    main()
