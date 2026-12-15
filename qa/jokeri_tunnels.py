"""Replay packed tunnel mouths, sides, roofs and Huopalahti access at both walk rates."""
import argparse
import gzip
import hashlib
import json
import math
from pathlib import Path
import subprocess


def probes(paths, rows):
    for d in paths['crossings']:
        if 'lining' not in d:
            continue
        key = d['way']
        a, b = d['lining']
        for i in [0, -1]:
            p, q = a[i], b[i]
            x, y, z = [(u+v)/2 for u, v in zip(p, q)]
            dx, dz = (q[2]-p[2])/5, (p[0]-q[0])/5
            yield f'{key} mouth {i}', True, [[x-dx, y-7.1, z-dz], [x+dx, y-7.1, z+dz]]
        for j, (side, other) in enumerate([(a, b), (b, a)]):
            i = len(side)//2
            x, y, z = side[i]
            dx, dz = other[i][0]-x, other[i][2]-z
            length = math.hypot(dx, dz)
            roof = min((v for w in d['walls'] for v in w[:2]), key=lambda v: math.hypot(v[0]-x, v[2]-z))[1]
            for level, height, clear in [('floor', y-7.1, False), ('roof', roof, True)]:
                yield f'{key} side {j} {level}', clear, [
                    [x+s*dx/length, height, z+s*dz/length] for s in (1, -1)]
        if key != 'w1302561872':
            continue
        for code, side, other in [('H0744', a, b), ('H0745', b, a)]:
            for end in [0, 1]:
                ramp = next(r for r in rows if r['code'] == code and r['end'] == end)['points'][:-1]
                x, y, z = ramp[-1]
                j = min(range(len(a)), key=lambda i: math.hypot(x-side[i][0], z-side[i][2]))
                sign = 1 if (code == 'H0744') == bool(end) else -1
                # Stay inside the face, then continue one sample beyond the mouth.
                points = [[p+.105*(q-p) for p, q in zip(side[i], other[i])]
                          for i in range(j+sign, len(a) if sign > 0 else -1, sign)]
                points.append([2*p-q for p, q in zip(points[-1], points[-2])])
                yield f'{code} ramp {end} to mouth', True, ramp+points
                # Foot-designated vertices outside the returns, never a shortcut through a side.
                targets = {('H0744', 0): ('w732517215', -3077.273, -5255.032),
                           ('H0745', 1): ('w873441252', -3099.877, -5253.298),
                           ('H0745', 0): ('w941763251', -2849.795, -5590.314)}
                if (code, end) in targets:
                    way, u, v = targets[code, end]
                    yield f'{code} to {way}', True, ramp+points+[[u, y, v]]
                if end:
                    # Three interior vertices of OSM w140593846 (layer -1).
                    yield f'{code} to crossing', True, ramp+[
                        [-2962.67, y, -5419.75], [-2965.33, y, -5421.71], [-2969.29, y, -5424.49]]


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('links', type=Path)
    args = parser.parse_args()
    links = json.loads(args.links.read_text())
    packed = Path('web/city/paths.rc').read_bytes()
    if links['paths'] != hashlib.sha256(packed).hexdigest():
        raise ValueError('Wrong walking report')
    jobs = list(probes(json.loads(gzip.decompress(packed)), links['rows']))
    for code, way in [('H0744', 'w1006092772'), ('H0745', 'w345608047')]:
        row = next(r for r in links['rows'] if r['code'] == code and r['way'] == way and r['end'] == 0)
        jobs.append((f'{code} solid side', False, row['points']))
    assert len(jobs) >= 23
    results = json.loads(subprocess.check_output(
        ['node', 'qa/jokeri_walk.mjs', 'web/city'], input=json.dumps([p for _, _, p in jobs]).encode()))
    returns = []
    for (name, clear, points), pair in zip(jobs, results, strict=True):
        assert [r['hz'] for r in pair] == [15, 60]
        print(name, [r.get('finish', 'blocked') for r in pair])
        assert all(('end' in r) == clear for r in pair), name
        if ' to w' in name:
            end = pair[0]['end']
            returns.append([[end['x'], end['y'], end['z']], *points[-2::-1]])
        if name.endswith('roof'):
            assert all(r['finish'] == 'bridge' for r in pair), name

    reverse = json.loads(subprocess.check_output(
        ['node', 'qa/jokeri_walk.mjs', 'web/city'], input=json.dumps(returns).encode()))
    for pair in reverse:
        print('return', [r.get('finish', 'blocked') for r in pair])
        assert all(r.get('finish') == 'platform' for r in pair)


if __name__ == '__main__':
    main()
