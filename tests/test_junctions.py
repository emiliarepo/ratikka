from collections import Counter

import numpy as np
import pytest
import shapely as sh

from qa.junctions import (Way, check_join, eligible, inspect, road_arms, sample,
                          topology, traffic_index)


class Ground:
    route = sh.LineString([(0, 0), (12, 0)])
    meta = {'sea': .2}
    mask = sh.Polygon()

    def __init__(self, at):
        self.at = at


def way(kind='primary_link'):
    return Way(1, {'highway': kind}, [10, 11, 12], np.array([[-12, 0], [0, 0], [12, 0]]))


def findings(at, kind='primary_link'):
    return inspect(way(kind), Ground(at), {}, Counter())


def test_diagonal_and_padded_material():
    tile = ([100, 200, 300, 600], bytes([0]*4+[1]+[0]*4), 1, ['soil', 'asphalt'])
    assert sample(tile, 1, .25, .25) == ('asphalt', 1.75)
    assert sample(tile, 1, .75, .75) == ('asphalt', 4.25)


def test_t_split_requires_shared_node_and_disconnected_pavement():
    spur = Way(2, {'highway': 'secondary'}, [11, 13], np.array([[0, 0], [0, 12]]))
    arms = road_arms([way(), spur])[11]
    assert topology([way(), spur]) == {11: [1, 1, 2]}
    def scene(start):
        return Ground(lambda x, z: ('asphalt' if abs(z) < 2 or
                                    (abs(x) < 2 and z >= start) else 'meadow', 5))
    assert check_join(11, arms, scene(0)) is None
    assert check_join(11, arms, scene(5))['issue'] == 'local-split'
    assert check_join(11, arms, scene(13))['issue'] == 'missing-anchor'
    spur.nodes[0] = 14
    assert not road_arms([way(), spur])


def test_cliff_crossfall_and_normal_grade():
    assert not findings(lambda x, z: ('asphalt', 5+.03*x+.02*z))
    assert findings(lambda x, z: ('asphalt', 5+.35*z))[0]['crossPct'] == 35
    drop, = findings(lambda x, z: ('asphalt', 5 if x < 0 else 3))
    assert drop['gradePct'] == 200 and drop['confidence'] == 'strong'


@pytest.mark.parametrize('kind,issue', [('primary_link', 'road-gap'), ('cycleway', 'path-gap')])
def test_gap_and_exclusions(kind, issue):
    row, = findings(lambda x, z: ('trees' if x > 2 else 'asphalt', 4), kind)
    assert row['issue'] == issue and row['confidence'] == 'review'
    assert not findings(lambda x, z: None if x > 2 else ('asphalt', 4), kind)
    assert not eligible(dict(highway=kind, bridge='yes'))
    assert not eligible(dict(highway=kind, tunnel='yes'))
    assert eligible(dict(highway='path', bicycle='designated'))


def test_one_missing_side_and_compiled_turn():
    half, = findings(lambda x, z: ('meadow' if z > 1 else 'asphalt', 5))
    assert half['issue'] == 'half-road'
    modes, turns = traffic_index({'modes': {'car': [
        dict(w=1, a=10, b=11, next=[[1, []]]), dict(w=2, a=11, b=12, next=[])]}})
    assert modes[1] == {'car'} and turns[11] == {('car', 1, 2)}


def test_paved_crossing_is_not_a_severed_arm():
    spur = Way(2, {'highway': 'secondary'}, [11, 13], np.array([[0, 0], [0, 12]]))
    arms = road_arms([way(), spur])[11]
    scene = Ground(lambda x, z: ('cycle' if 2 <= z <= 5 else 'asphalt', 5))
    assert check_join(11, arms, scene) is None
    scene.mask = sh.box(-2, -2, 2, 2)
    assert not inspect(way(), scene, {}, Counter())


def test_deck_mask_breaks_grade_comparison():
    scene = Ground(lambda x, z: ('asphalt', 5 if x < 0 else 10))
    scene.mask = sh.box(-2, -2, 2, 2)
    assert not inspect(way(), scene, {}, Counter())
