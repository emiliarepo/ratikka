"""A fresh fit and a reused fit must give the same terrain, including across a key boundary."""
from copy import copy
from types import SimpleNamespace

import numpy as np
import pytest
import shapely as sh

from compiler import geo, landcover, robust, terrain
from compiler.edges import compile_edges
from compiler.geo import Feature, Layer, T
from compiler.layout import GRASS, PAVE, ROCK
from compiler.objects import encode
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
        cache = None if mode == 'off' else FitCache(tmp_path/'cache', refresh=mode == 'refresh')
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
    for path in (tmp_path/'cache').glob('*.fit'):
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


def test_a_failed_refresh_cannot_hide_a_fault_on_the_next_run(sample, monkeypatch):
    _, _, run, calls = sample
    before = run()
    monkeypatch.setattr(robust, 'faults', [])
    monkeypatch.setattr(robust, 'inputs', None)
    with monkeypatch.context() as broken:
        broken.setattr(landcover, '_fit_hsy', lambda *args: 1/0)
        assert not run('refresh')
    assert run() == before and calls == ['a', 'b', 'c']


def test_reused_and_fresh_packed_ground_are_byte_identical(sample, tmp_path):
    city, patches, run, calls = sample

    def pack(mode):
        rows = run(mode)
        space = object.__new__(Space)
        space.trackbeds, space.props, space.plants = Layer([]), {}, {}
        space.city = copy(city)
        space.city.surfaces = Layer(Feature(name, sh.from_wkb(wkb), tags) for name, tags, wkb in rows)
        tiles = []
        for i, factor in ((0, 3), (1, 1)):
            surface = space.textures(i, 0, factor)
            tiles.append(dict(i=i, k=0, factor=factor, ground=encode(surface),
                              **compile_edges(space, i, 0, factor, surface)))
        path = tmp_path/'ground.rc'
        geo.pack(path, tiles)
        return path.read_bytes()

    baseline = pack('refresh')
    assert pack('reuse') == baseline and not calls
    assert pack('off') == baseline
    city.trees = Layer([Feature('t', sh.Point(T+.1, 16), {})])
    edited = pack('reuse')
    assert calls == ['a', 'c'] and edited == pack('off') and edited != baseline


def test_unavailable_cache_cannot_stop_a_fit(sample, tmp_path, monkeypatch, capsys):
    from compiler import hsy_cache
    _, _, run, calls = sample
    baseline = run('off')
    folder = tmp_path/'cache'
    with monkeypatch.context() as blocked:
        def full(*args):
            raise OSError('disk full')
        blocked.setattr(hsy_cache.os, 'replace', full)
        assert run() == baseline
        assert 'write failed' in capsys.readouterr().out
        assert not list(folder.iterdir())
    folder.rmdir()
    folder.touch()
    assert run() == baseline and calls == ['a', 'b', 'c']
    assert 'cache unavailable' in capsys.readouterr().out


def test_new_code_invalidates_all_groups(sample, monkeypatch):
    from compiler import hsy_cache
    _, patches, run, calls = sample
    baseline = run()
    patches.reverse()
    assert run() == baseline and not calls
    monkeypatch.setattr(hsy_cache, 'version', lambda: hsy_cache.sha256(b'new version'))
    assert run() == baseline and calls == ['a', 'b', 'c']


def test_long_patch_keeps_its_whole_geometry_and_checks_the_far_end(sample):
    city, patches, run, calls = sample
    shape = sh.box(5, 40, 3*T, 65)
    patches.append(Feature('long', shape, dict(material=GRASS, priority=-2., source='hsy')))
    baseline = run('off')
    assert run() == baseline
    assert run() == baseline and not calls
    assert baseline[-1][2] == shape.wkb
    city.trees = Layer([Feature('far', sh.Point(3*T+.2, 60), {})])
    result = run()
    assert calls == ['long']
    assert result == run('off') and result != baseline


def test_paving_depends_on_nearby_soft_cover_and_the_kind_of_house(sample):
    city, patches, run, calls = sample
    house = Feature('house', sh.box(T+.6, 12, T+8, 24), dict(floors=5))
    city.buildings = Layer([house])
    original = run()
    patches.append(Feature('d', sh.box(T, 14, T+.5, 18), dict(material=GRASS, priority=-2.)))
    changed = run()
    assert calls == ['a', 'c', 'd']
    assert changed == run('off') and changed[0] != original[0]
    house.p['floors'] = 1
    garden = run()
    assert 'a' in calls
    assert garden == run('off') and garden[0] != changed[0]


def test_cache_cannot_be_packed_with_the_city(tmp_path, monkeypatch):
    from compiler import bake
    monkeypatch.setattr(bake, 'OUT', tmp_path)
    with pytest.raises(ValueError, match='outside the compiled city'):
        bake.build(hsy_cache=tmp_path/'cache')
