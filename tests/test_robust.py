"""A bad shape does not end a bake, and does not pass unseen."""
import gzip
import json

import numpy as np
import pytest
import shapely as sh

from compiler import robust
from compiler.spread import spread
from qa.bake_holes import main, refused


@pytest.fixture(autouse=True)
def faults(monkeypatch, tmp_path):
    monkeypatch.setattr(robust, 'faults', [])
    monkeypatch.setattr(robust, 'inputs', str(tmp_path))
    return robust.faults


def failing(times, inputs, exact=sh.union_all):
    """An overlay function that fails `times` times, as shapely does on edges that almost coincide."""
    left = [times]

    def operation(*args, **options):
        if left[0]:
            left[0] -= 1
            raise sh.errors.GEOSException('TopologyException: Ring edge missing')
        return exact(*args, **options)
    operation.__name__ = 'overlay'
    return robust._wrap(operation, inputs)


A, B = sh.box(0, 0, 4, 4), sh.box(2, 0, 6, 4)


def test_an_operation_that_fails_runs_again_and_is_listed(faults, tmp_path):
    assert failing(1, 1)([A, B]).equals(sh.box(0, 0, 6, 4))
    assert [(f['kind'], f['at']) for f in faults] == [('repaired', [0, 0, 4, 4])]
    assert (tmp_path/faults[0]['inputs']).is_file()


def test_pairs_that_work_stay_exact(faults):
    third = sh.box(0, 0, 1/3, 1)
    out = failing(2, 2, sh.intersection)(np.array([A, third]), B.buffer(9))
    assert out[1].equals(third) and len(faults) == 1


def test_an_operation_that_fails_twice_says_so(faults):
    with pytest.raises(sh.errors.GEOSException):
        failing(2, 1)([A, B])
    assert faults[0]['kind'] == 'failed'


@pytest.mark.parametrize('workers', (1, 3))
def test_a_step_goes_on_without_one_tile(faults, workers):
    def work(tile):
        if tile[0] == 5:
            raise ValueError('bad tile')
        return tile[0]
    out = list(spread(work, [(n, 0) for n in range(9)], workers, lost=None, at=robust.square))
    assert out == [0, 1, 2, 3, 4, None, 6, 7, 8]
    assert [(f['kind'], f['at']) for f in faults] == [('lost', [960, 0, 1152, 192])]


def test_many_lost_tiles_end_the_bake():
    with pytest.raises(RuntimeError, match='lost more than'):
        list(spread(lambda n: 1/0, range(50), 1, lost=None, at=lambda n: [n, n, n, n]))


def test_only_a_hole_beside_a_line_refuses_the_city():
    line = sh.LineString([(0, 0), (1000, 0)])
    near, far, fixed = (dict(kind=k, at=at) for k, at in (
        ('lost', [0, 192, 192, 384]), ('lost', [0, 960, 192, 1152]), ('repaired', [0, 0, 192, 192])))
    assert refused([near, far, fixed, dict(kind='lost', at=None)], line) == [near, dict(kind='lost', at=None)]


def test_a_hole_beside_the_end_of_a_shared_route_is_refused(tmp_path):
    routes = {'P-0': {'points': [[0, 3, 0, 0], [500, 3, 0, 500]]},
              'P-0b': {'of': 'P-0', 'start': {'at': 1, 'points': [[0, 3, 2000], [300, 3, 2000]]}}}
    (tmp_path/'paths.rc').write_bytes(gzip.compress(json.dumps({'routes': routes}).encode()))

    def bad(at):
        fault = {'kind': 'lost', 'step': 'streets', 'at': at, 'error': 'x'}
        (tmp_path/'audit.json').write_text(json.dumps({'faults': [fault]}))
        return len(main(tmp_path, tmp_path))
    assert bad([100, 1950, 110, 1960]) == 1
    assert bad([100, 900, 110, 910]) == 0
