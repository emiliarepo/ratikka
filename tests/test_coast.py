import numpy as np
import pytest

from compiler.coast import REPAIRS, PLATFORM, heights
from compiler.ring_rail import join


def test_walk_stays_on_its_own_level_where_railways_cross():
    z = np.linspace(-6000, -6200, 101)
    upper = dict(points=[[0, 24, -6000], [0, 25, -6200]])
    lower = dict(points=[[-50, 16, -6100], [50, 16, -6100]])
    walk = np.column_stack((np.zeros(101), z))
    assert np.allclose(heights(walk, [lower, upper]), np.linspace(24, 25, 101), atol=.002)
    with pytest.raises(ValueError, match='No track'):
        heights(walk+[5, 0], [upper, lower])


def test_relations_reach_the_leppavaara_platform_once():
    for key, whole in (('A-0', [1, PLATFORM]), ('A-1', [PLATFORM, 1])):
        assert REPAIRS[key]([1]) == whole
        assert REPAIRS[key](whole) == whole


def test_first_way_runs_towards_the_second():
    ways = {1: ([(1, 0, 0), (2, 0, 9)], 80, None), 2: ([(1, 0, 0), (3, 0, -9)], 80, None)}
    walk = join([1, 2], ways)
    assert len(walk['points']) == 3
    assert walk['segments'][1]['start'] == 1
