"""Small interrupted raw jobs. No source downloads or built city required."""

from collections import Counter
import os
from types import SimpleNamespace

import numpy as np
import pytest
import shapely as sh

from compiler import checkpoints, geo, robust
from compiler.height_owners import Ground, Heights
from compiler.objects import Buildings
from compiler.paving import GRATE
from compiler.space import Space


@pytest.fixture
def job(tmp_path, monkeypatch):
    source = tmp_path/'source'
    source.mkdir()
    (source/'street').write_bytes(b'old')
    fingerprint = checkpoints.inputs
    monkeypatch.setattr(checkpoints, 'inputs', lambda limit: fingerprint(limit, [source]))
    monkeypatch.setattr(robust, 'faults', [])
    monkeypatch.setattr(robust, 'inputs', str(tmp_path/'faults'))
    calls = []

    def run(stop=None, limit=None, refresh=False, enabled=True):
        output = tmp_path/'raw'
        folder = tmp_path/'work' if enabled else None
        restart = checkpoints.Checkpoints(folder, output, limit, refresh)
        robust.faults.clear()
        land = Ground(x0=0, z0=0, h=np.zeros((4, 4), dtype='f4'))
        land.heights = Heights(land)
        city = SimpleNamespace(land=land, counts=Counter(), issues=[], surfaces=geo.Layer([]), trees=geo.Layer([]))

        def step(name):
            calls.append(name)
            city.counts[name] += 1
            if name == stop:
                raise InterruptedError

        def cover():
            step('land')
            city.surfaces = geo.Layer([geo.Feature('a', sh.box(0, 0, 2, 2), dict(material=1, alatyyppi=GRATE))])
            geo.write(tmp_path/'faults/shape.pkl', b'evidence')
            robust.faults.append(dict(kind='repaired', inputs='shape.pkl'))

        def street():
            step('street')
            city.surfaces.by_id['a'].p['material'] = 7
            city.trees = geo.Layer([geo.Feature('b', sh.Point(0, 0), {})])

        restart.cover(city, {'land': cover, 'street': street}, print)

        def space():
            step('space')
            assert city.surfaces.by_id['a'].get('material') == 7
            city.surfaces.by_id['a'].p['material'] = 6
            with land.writing('relief', 0):
                land.put(np.s_[:2, :2], 2)
            result = Space.__new__(Space)
            result.city = city
            result.greens = city.trees
            result.props = {(0, 0): [['seat', 1]]}
            return result

        spaces = restart.space(city, space)

        def buildings():
            step('buildings')
            spaces.quays = {(0, 0): ['quay']}
            city.issues.append('wall')
            result = Buildings.__new__(Buildings)
            result.city = city
            result.walls = {(0, 0): ['wall']}
            return result

        blocks = restart.buildings(city, spaces, buildings)
        meta, paths, crowns = dict(cells=[]), {}, {}
        tile = output/'tiles/0_0.rc'

        def tiles():
            step('tiles')
            meta['cells'].append('0_0')
            crowns['0_0'] = ['birch']
            geo.pack(tile, [spaces.props[0, 0], blocks.walls[0, 0], spaces.quays[0, 0]])

        def rewrite(name):
            paths[name] = True
            tile.write_bytes(tile.read_bytes()+name.encode())
            step(name)

        restart.tiles(city, {'tiles': tiles, 'decks': lambda: rewrite('decks'), 'lamps': lambda: rewrite('lamps'),
                             'parking': lambda: rewrite('parking'), 'verges': lambda: rewrite('verges')},
                      meta, paths, crowns)
        assert blocks.city is spaces.city is city
        assert land.heights.land is land and not land.h.flags.writeable
        assert spaces.greens.touches(sh.Point(0, 0))
        assert city.surfaces.by_id['a'].get('material') == 6
        return (tile.read_bytes(), meta, paths, crowns, city.counts, city.issues, list(robust.faults),
                land.h.tobytes(), land.heights.passes)

    return run, calls


@pytest.mark.parametrize('stop', ['street', 'space', 'buildings', 'tiles', 'decks', 'lamps', 'parking', 'verges'])
def test_resume_at_first_unfinished_pass(job, stop, tmp_path):
    run, calls = job
    expected = run(enabled=False)
    order = calls.copy()
    calls.clear()
    with pytest.raises(InterruptedError):
        run(stop)
    assert calls == order[:order.index(stop)+1]
    (tmp_path/'faults/shape.pkl').unlink()
    calls.clear()
    assert run() == expected
    assert calls == order[order.index(stop):]
    assert (tmp_path/'faults/shape.pkl').read_bytes() == b'evidence'
    calls.clear()
    assert run() == expected
    assert not calls


def test_new_source_at_same_date_and_size_or_new_extent_misses(job, tmp_path):
    run, calls = job
    expected = run()
    path = tmp_path/'source/street'
    date = path.stat().st_mtime_ns
    path.write_bytes(b'new')
    os.utime(path, ns=(date, date))
    for options in ({}, {'limit': 200}, {'limit': 200, 'refresh': True}):
        calls.clear()
        assert run(**options) == expected
        assert calls[0] == 'land'


def test_corrupt_tile_snapshot_rolls_back_to_buildings(job, tmp_path):
    run, calls = job
    expected = run()
    path = tmp_path/'work/tiles.checkpoint'
    path.write_bytes(path.read_bytes()[:-1])
    calls.clear()
    assert run() == expected
    assert calls[0] == 'tiles'


def test_private_cache_stays_out_of_output(tmp_path):
    with pytest.raises(ValueError, match='outside'):
        checkpoints.Checkpoints(tmp_path/'cache', tmp_path, None)


def test_interrupted_write_keeps_last_complete_snapshot(job, tmp_path, monkeypatch):
    run, calls = job
    with pytest.raises(InterruptedError):
        run('lamps')
    previous = (tmp_path/'work/tiles.checkpoint').read_bytes()
    with monkeypatch.context() as patch:
        def interrupt(*args, **kwargs):
            raise InterruptedError
        patch.setattr(checkpoints.pickle, 'dump', interrupt)
        with pytest.raises(InterruptedError):
            run()
    assert (tmp_path/'work/tiles.checkpoint').read_bytes() == previous
    calls.clear()
    run()
    assert calls == ['lamps', 'parking', 'verges']
