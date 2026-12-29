"""A fresh fit and a reused fit must give the same terrain, including across a key boundary."""
from types import SimpleNamespace

import numpy as np
import pytest
import shapely as sh

from compiler import geo, landcover, robust, terrain
from compiler.geo import Feature, Layer, T
from compiler.layout import GRASS, PAVE, ROCK
from compiler.space import Space


@pytest.fixture
def sample(monkeypatch, tmp_path):
    from compiler.hsy_cache import FitCache

    monkeypatch.setattr(terrain, 'X0', 0)
    monkeypatch.setattr(terrain, 'Z0', 0)
    land = object.__new__(terrain.Land)
    land.h = np.zeros((T+1, 4*T+1), 'f4')
    land.sea = Layer([])
    empty = Layer([])
    city = SimpleNamespace(land=land, surfaces=empty, nodes=empty, ways=empty, buildings=empty,
                           platforms=empty, tracks=empty, bridges=empty, crossings=empty, grass_beds=empty, trees=empty)

    def patch(name, x, material):
        return Feature(name, sh.box(x, 15, x+2, 17), dict(material=material, priority=-2., source='hsy'))

    patches = [patch('c', 10, GRASS), patch('a', T-.2-2, PAVE), patch('b', 3*T, GRASS)]
    monkeypatch.setattr(landcover, 'hsy_features', lambda *args, **kw: iter(patches))
    calls = []
    fit = landcover._fit_hsy

    def counted(city, f, *args):
        calls.append(f.id)
        return fit(city, f, *args)
    monkeypatch.setattr(landcover, '_fit_hsy', counted)

    def run(mode='reuse'):
        calls.clear()
        cache = None if mode == 'off' else FitCache(tmp_path, refresh=mode == 'refresh')
        rows = list(landcover.recover_hsy(city, cache=cache))
        return [(f.id, f.p.copy(), f.g.wkb) for f in rows]

    return city, patches, run, calls


def test_reuse_preserves_order_and_empty_results_and_can_be_bypassed(sample):
    city, patches, run, calls = sample
    city.surfaces = Layer([Feature('street', patches[0].g, dict(priority=14))])
    first = run('off')
    assert [row[0] for row in first] == ['a', 'b']
    assert run() == first and calls == ['a', 'b', 'c']
    assert run() == first and calls == []
    assert run('refresh') == first and calls == ['a', 'b', 'c']
    city.surfaces = Layer([])
    restored = run()
    assert calls == ['a', 'c'] and restored == run('off')
    assert [row[0] for row in restored] == ['a', 'b', 'c']


@pytest.mark.parametrize('edit', ['tree', 'wall', 'slope', 'source', 'sea'])
def test_local_change_refits_the_affected_group_only(sample, edit):
    city, patches, run, calls = sample
    before = run()
    if edit == 'tree':
        city.trees = Layer([Feature('t', sh.Point(T+.1, 16), {})])
    if edit == 'wall':
        city.buildings = Layer([Feature('h', sh.box(T+.1, 10, T+10, 30), dict(floors=6))])
    if edit == 'slope':
        city.land.h[:, T:] = 5
    if edit == 'source':
        patches[0].p['canopy_m'] = 7.
    if edit == 'sea':
        city.land.sea = Layer([Feature('s', sh.box(T-1, 14, T+1, 18), {})])
    result = run()
    assert calls == ['a', 'c']
    assert result == run('off') and result != before
    if edit == 'slope':
        assert result[0][1]['material'] == ROCK


def test_broken_entry_and_failed_fit_are_misses(sample, tmp_path, monkeypatch):
    city, patches, run, calls = sample
    expected = run()
    for path in tmp_path.glob('*.fit'):
        path.write_bytes(path.read_bytes()[:-1])
    assert run() == expected and calls == ['a', 'b', 'c']
    monkeypatch.setattr(robust, 'faults', [])
    monkeypatch.setattr(robust, 'inputs', None)
    patches[1].p['priority'] = -5
    with monkeypatch.context() as fork:
        fork.setattr(landcover, '_fit_hsy', lambda *a: 1/0)
        assert [f[0] for f in run()] == ['b']
        assert len(robust.faults) == 2
    run()
    assert calls == ['a', 'c']


def test_reused_and_fresh_packed_ground_are_byte_identical(sample, tmp_path):
    city, patches, run, calls = sample

    def pack(mode):
        rows = run(mode)
        space = object.__new__(Space)
        space.trackbeds = Layer([])
        space.city = SimpleNamespace(buildings=city.buildings,
            surfaces=Layer(Feature(name, sh.from_wkb(wkb), tags) for name, tags, wkb in rows))
        path = tmp_path/'ground.rc'
        from compiler.objects import encode
        geo.pack(path, [encode(space.textures(i, 0, f)) for i in range(4) for f in (1, 3)])
        return path.read_bytes()

    baseline = pack('refresh')
    assert pack('reuse') == baseline and not calls
    assert pack('off') == baseline
