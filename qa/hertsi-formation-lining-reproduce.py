"""Regenerate and check the three detached Herttoniemi lining measurements.

Inputs are previously reviewed sampled geometry, not authority to use a new
survey, infer an unsampled roof, or deploy. No render asset is written.
"""
from argparse import ArgumentParser
from functools import lru_cache
import gzip
from hashlib import sha256
import json
from pathlib import Path

from shapely.geometry import Point, Polygon
from shapely.ops import unary_union

PARTS = ('floor', 'soffit', 'left', 'right')
PINS = {
    'metro archive': '94502ad0b5e020614a641bb619455f70d4bdb2a607d143bacd3e9e990abdbfe7',
    'east tile': 'fe618f568839479b8b34b690fa8551ed8136bf0d4e2a6b0f6ac407ffc477bd4f',
    'rail transects': '617b1baf51d71f495bc561c4eabfdb6c5c21d6011df897e95b5f96e7f6ad36d7',
    'official ground survey': '3bacc4294f0a15197d45f3afdada1167715761acc799fffc211eefa9ba41b6c9',
    'apron section survey': '784be6c8ba978eae1e67f026725871afa9bb67b2ba63783ca50467eef3ddc404',
    'single lid panel': '6592a84b61d33ecb6ba776bd19b28625ec98d9a706dc49d635c289b5f64d7404',
}


def exact(path, role):
    raw = path.read_bytes()
    if sha256(raw).hexdigest() != PINS[role]:
        raise ValueError(f'Changed reviewed {role}')
    return json.loads(gzip.decompress(raw) if raw[:1] == b'\x1f' else raw)


def face(mesh, name, points, heading):
    for i, j, k in ((0, 1, 2), (0, 2, 3)):
        a, b, c = (points[n] for n in (i, j, k))
        u, v = [y - x for x, y in zip(a, b)], [y - x for x, y in zip(a, c)]
        normal = [u[1]*v[2]-u[2]*v[1], u[2]*v[0]-u[0]*v[2], u[0]*v[1]-u[1]*v[0]]
        t = sum(x * y for x, y in zip(normal, heading))
        if abs(t) < 1e-8:
            raise ValueError(f'Degenerate fitted {name}')
        mesh[name].append([a, b, c] if t > 0 else [a, c, b])


def dry(rows, seen, office, repaired=None):
    selected = [i for i, r in enumerate(rows) if -87.0 <= r['u'] <= -1.5]
    footprint = unary_union([Polygon(r[0], r[1:]) for r in office['rings']]).buffer(.008)

    @lru_cache(None)
    def direct(i, j):
        lower = seen[i]['desiredUnderside'] + .34
        return [h for h, normal, _ in seen[i]['ground'][j]['obs'] if normal > .28 and lower <= h <= 37]

    def support(i, j):
        if repaired == (rows[i]['u'], j):
            return True
        if direct(i, j):
            return True
        x, z, y, *_ = rows[i]['ground'][j]
        if y < seen[i]['desiredUnderside']+.34 or not footprint.covers(Point(x, z)):
            return False
        neighbours = [h for k in range(max(0, i-2), min(len(rows), i+3))
                      for col in range(max(0, j-1), min(13, j+2))
                      for h in direct(k, col) if h > 25]
        return len(neighbours) >= 3

    def vertex(i, j, upper):
        r = rows[i]
        x, z, *_ = r['ground'][j]
        lo, hi = sorted((r['railA'][1], r['railB'][1]))
        y = hi+3.73302+.30 if upper else lo-.54
        return [round(x, 6), round(y, 6), round(z, 6)]

    mesh = {k: [] for k in PARTS}
    for i, k in zip(selected, selected[1:]):
        for j in range(12):
            for upper, name, direction in ((False, 'floor', [0, 1, 0]), (True, 'soffit', [0, -1, 0])):
                ring = [(i, j), (k, j), (k, j+1), (i, j+1)]
                if not upper or all(support(a, b) for a, b in ring):
                    face(mesh, name, [vertex(a, b, upper) for a, b in ring], direction)
        for j, name, sign in ((0, 'left', 1), (12, 'right', -1)):
            if support(i, j) and support(k, j):
                x, z = rows[i]['n']
                direction = [sign*x, 0, sign*z]
                face(mesh, name, [vertex(i, j, False), vertex(k, j, False), vertex(k, j, True),
                                  vertex(i, j, True)], direction)
    return mesh


def connector(rows):
    # The survey itself is pinned; preserve its independent roof constraints.
    for r in rows:
        if (r['roof'] < r['stockTop']+.295
                or min(g['rawDEM']-r['roof'] for g in r['places']) < .285
                or min(g['archivedGround']-r['roof'] for g in r['places']) < .285):
            raise ValueError('Inward connector has no independent vertical reserve')

    def vertex(r, col, upper):
        p = r['places'][col]
        y = (r['roof'] if upper else r['floor'])-.012*(1-r['phase'])**6
        return [round(p['x'], 6), round(y, 6), round(p['z'], 6)]

    mesh = {k: [] for k in PARTS}
    for a, b in zip(rows, rows[1:]):
        for upper, kind, direction in ((False, 'floor', [0, 1, 0]), (True, 'soffit', [0, -1, 0])):
            face(mesh, kind, [vertex(a, 0, upper), vertex(b, 0, upper), vertex(b, 24, upper),
                              vertex(a, 24, upper)], direction)
        x, z = a['n']
        for kind, j, d in (('left', 0, 1), ('right', 24, -1)):
            face(mesh, kind, [vertex(a, j, False), vertex(b, j, False), vertex(b, j, True),
                              vertex(a, j, True)], [d*x, 0, d*z])
    return mesh


def main():
    p = ArgumentParser(description=__doc__)
    for n in ('archive', 'rail_transects', 'municipal_transects', 'apron_survey', 'single_panel_receipt'):
        p.add_argument(n, type=Path)
    p.add_argument('--source', type=Path, default=Path('src/stations/metro/hertsi/formation-data'))
    a = p.parse_args()
    r = exact(a.archive/'release.json', 'metro archive')
    assert r['tiles/24_-15.rc'] == PINS['east tile']
    tile = exact(a.archive/'city/tiles/24_-15.rc', 'east tile')
    office, = (o for o in tile['buildings'] if o['id'] == 'b743764')
    rows = exact(a.rail_transects, 'rail transects')['rows']
    seen = exact(a.municipal_transects, 'official ground survey')['rows']
    apron = exact(a.apron_survey, 'apron section survey')['sections']
    panel = exact(a.single_panel_receipt, 'single lid panel')
    assert len(rows) == len(seen) == 249 and (panel['u'], panel['j']) == (-65., 5)
    assert panel['minimumReconstructedReserve'] >= 1.55
    base = dry(rows, seen, office)
    covered = dry(rows, seen, office, (panel['u'], panel['j']))
    key = lambda t: tuple(tuple(v) for v in t)
    slit = {}
    for name in PARTS:
        old = set(map(key, base[name]))
        fixed = set(map(key, covered[name]))
        assert old <= fixed
        # The narrow delta receipt sorts world triples before encoding;
        # preserve individual triangle winding and the source ordering.
        slit[name] = sorted(t for t in covered[name] if key(t) not in old)
    for name, mesh in [('dry', base), ('connector', connector(apron)), ('slit', slit)]:
        data = (a.source/f'{name}.ts').read_text().split('=', 1)[1]
        expected = json.loads(data)['mesh']
        for part in PARTS:
            if mesh[part] != expected[part]:
                raise ValueError(f'{name}/{part} geometry differs from the hardware-tested mesh')
        print(name, {k: len(mesh[k]) for k in PARTS})


if __name__ == '__main__':
    main()
