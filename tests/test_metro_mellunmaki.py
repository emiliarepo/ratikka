import gzip
import json
from collections import Counter

import numpy as np
import pytest

from compiler.metro import CACHE, EDGE, TRAIN
from compiler.metro_mellunmaki import compile_mellunmaki


@pytest.fixture(scope='module')
def branch():
    path = CACHE.parent/'geometry20/metro.rc'
    if not path.exists() or not (CACHE/'hsl/hsl.zip').exists():
        pytest.skip('requires geometry20 trunk and pinned sources')
    with gzip.open(path) as f:
        trunk = json.load(f)
    return trunk, compile_mellunmaki(CACHE, trunk)


@pytest.mark.parametrize('i', [0, 1])
def test_branch(branch, i):
    trunk, data = branch
    d = data['directions'][i]
    base = trunk['directions'][i]
    assert data['stations'][0] == trunk['stations'][-1]
    assert [s['code'] for s in d['stops']] == (
        ['H0035', 'H0043', 'H0045', 'H0047'], ['H0046', 'H0044', 'H0042', 'H0034'])[i]
    assert Counter(t['line'] for t in d['trips']) == ({'M2': 943}, {'M1': 87, 'M2': 876})[i]
    old = {(t['date'], t['id']): t for t in base['trips']}
    for t in d['trips']:
        original = old[t['date'], t['id']]
        assert t['departures'][-i] == original['departures'][i-1]
    s, x, y, z = np.array(d['points']).T
    assert s[0] == 0 and np.all(np.diff(s) > 0)
    assert np.max(np.abs(np.diff(y)/np.diff(s))) <= .0321
    assert np.max(np.abs(np.hypot(np.diff(x), np.diff(z))-np.diff(s))) < .01
    assert base['points'][i-1][1:] in [p[1:] for p in d['points']]
    sections = d['corridorSections']
    assert sections[0]['fromS'] == 0 and sections[-1]['toS'] == s[-1]
    assert all(a['toS'] == b['fromS'] for a, b in zip(sections, sections[1:]))
    assert sum(c['kind'] == 'bridge' for c in sections) == 2
    for station, stop in zip(data['stations'][1:], d['stops'][::1-2*i][1:]):
        a, b = np.array(station['platform'])[2*i:2*i+2]
        for door in TRAIN['doors']:
            rail = np.array([np.interp(stop['s']+door, s, v) for v in (x, y, z)])
            edge = (a+b)/2+door*(b-a)/np.linalg.norm(b-a)
            assert abs(rail[1]+TRAIN['floor']-edge[1]) < .002
            assert abs(np.linalg.norm((rail-edge)[::2])-EDGE) < .002


def test_supplement(branch, tmp_path):
    from base64 import b64decode
    from scripts.compact_tiles import unpack_heights
    from compiler.metro_mellunmaki_ground import compile_surroundings

    city = CACHE.parent/'geometry20'
    if not (city/'horizon.rc').exists() or not (CACHE/'extent/raw/L4134E.tif').exists():
        pytest.skip('requires local geometry20 tiles and pinned NLS ground')
    base = json.loads((city/'city.json').read_text())
    manifest = compile_surroundings(CACHE, city, branch[1], tmp_path)
    extra = set(manifest['cells'])
    assert extra.isdisjoint(base['cells'])
    assert {'39_-39', '47_-40', '48_-41'} <= extra
    grids = {}

    def grid(key):
        if key not in grids:
            with gzip.open((tmp_path if key in extra else city)/'tiles'/f'{key}.rc') as f:
                tile = json.load(f)
            grids[key] = unpack_heights(tile['hPlanes'])
        return grids[key]

    for key in extra:
        i, k = map(int, key.split('_'))
        for di, dk in [(0, 1), (0, -1), (-1, 0), (1, 0)]:
            other = f'{i+di}_{k+dk}'
            if other in extra or other in base['cells']:
                a, b = grid(key), grid(other)
                if di:
                    a, b = a.T, b.T
                np.testing.assert_array_equal(a[-1 if di+dk > 0 else 0], b[0 if di+dk > 0 else -1])
    with gzip.open(city/'horizon.rc') as f, gzip.open(tmp_path/'horizon.rc') as g:
        original, extended = json.load(f), json.load(g)
    x, z, right, bottom = base['bounds']
    left, top, x1, z1 = manifest['bounds']
    for name, dtype in [('h', '<i2'), ('ground', 'u1')]:
        field = np.frombuffer(b64decode(extended[name]), dtype).reshape((z1-top)//8+1, (x1-left)//8+1)
        assert field[(z-top)//8:(bottom-top)//8+1, (x-left)//8:(right-left)//8+1].tobytes() == b64decode(original[name])
