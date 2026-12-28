"""Ramps where a way would climb a cliff."""
import numpy as np
import pytest
import shapely as sh

from compiler.ramps import STREET, ramps
from scripts.ramp_ground import beds

SIZE = 97
AXIS = np.arange(SIZE)
PATH = sh.LineString([(2, 48), (94, 48)])


@pytest.fixture
def cliff():
    """Two metres down at x = 48."""
    return np.broadcast_to(np.where(AXIS < 48, 12., 10.), (SIZE, SIZE)).copy()


def run(h, *ways, held=None, free=None):
    return ramps(h, ways, np.zeros(h.shape, int) if held is None else held, np.ones(h.shape, bool) if free is None else free)


def test_a_path_down_a_cliff_gets_a_ramp(cliff):
    h, places = run(cliff, (PATH, 1.2, 0))
    assert len(places) == 1
    assert np.abs(np.diff(h[48])).max() < .36
    # The ends and the ground beside it stay.
    assert h[48, 10] == 12 and h[48, 90] == 10
    assert np.array_equal(h[56:], cliff[56:])


def test_a_street_gets_only_a_gentle_ramp(cliff):
    h, places = run(cliff, (PATH, 3, 1))
    assert places and max(p[3] for p in places) <= STREET
    assert np.abs(np.diff(h[48])).max() < STREET+.02


def test_a_crossing_street_keeps_its_level(cliff):
    held = np.zeros(cliff.shape, int)
    held[:, 48:55] = 7
    h, places = run(cliff, (PATH, 1.2, 0), (sh.LineString([(51, 2), (51, 94)]), 3, 7), held=held)
    assert places and np.array_equal(h[:, 48:55], cliff[:, 48:55])


def test_fixed_ground_and_gentle_slopes_stay(cliff):
    free = np.ones(cliff.shape, bool)
    free[:, 40:56] = False
    h, places = run(cliff, (PATH, 1.2, 0), free=free)
    assert not places and np.array_equal(h, cliff)
    slope = np.broadcast_to(10+.3*AXIS, cliff.shape).copy()
    h, places = run(slope, (PATH, 1.2, 0))
    assert not places and np.array_equal(h, slope)


def test_a_ramp_that_cuts_the_paths_beside_it_is_left_out(cliff):
    # Flat paths close together run along the top of the cliff.
    along = [(sh.LineString([(x, 2), (x, 94)]), 1.2, 0) for x in (30, 34, 38, 42, 46)]
    below = [(sh.LineString([(x, 2), (x, 94)]), 1.2, 0) for x in (50, 54, 58, 62)]
    h, places = run(cliff, (PATH, 1.2, 0), *along, *below)
    for line, _, _ in (*along, *below):
        x = int(line.coords[0][0])
        assert np.abs(np.diff(h[:, x])).max() < .9


def test_a_way_does_not_move_to_another_storey():
    h = np.broadcast_to(np.where(AXIS < 48, 18., 10.), (SIZE, SIZE)).copy()
    fresh, places = run(h, (PATH, 1.2, 0))
    assert not places and np.array_equal(fresh, h)


def test_the_ground_beside_a_house_stays(cliff):
    tender = np.zeros(cliff.shape, bool)
    tender[46, 40:47] = True
    h, places = ramps(cliff, [(PATH, 1.2, 0)], np.zeros(cliff.shape, int), np.ones(cliff.shape, bool), tender)
    assert np.abs(h-cliff)[tender].max() < .31


def test_a_narrow_slot_or_ridge_across_a_way_goes_whatever_its_height():
    for level in (4., 20.):
        h = np.full((SIZE, SIZE), 12.)
        h[:, 47:50] = level
        fresh, places = run(h, (PATH, 1.2, 0))
        assert places and np.abs(fresh[48]-12).max() < .05
        assert np.array_equal(fresh[56:], h[56:])


def test_a_wide_trench_and_a_street_in_a_slot_stay():
    h = np.full((SIZE, SIZE), 12.)
    h[:, 44:53] = 5
    fresh, places = run(h, (PATH, 1.2, 0))
    assert not places and np.array_equal(fresh, h)
    h[:, 44:53] = 12
    h[:, 47:50] = 5
    held = np.zeros(h.shape, int)
    held[:, 47:50] = 7
    fresh, places = run(h, (PATH, 1.2, 0), held=held)
    assert np.array_equal(fresh[:, 47:50], h[:, 47:50])


def test_only_the_ground_right_beside_a_train_track_stays():
    """A ramp may start 4 m from the middle of a train track, and 2.2 m from that of a tram."""
    def line(x):
        return dict(points=[[x, 5, 0], [x, 5, 100]])
    tree, _ = beds(dict(routes={'12': line(0)}, rata=dict(lines=[line(50)])))
    for x, reach in ((0, 2.2), (50, 4)):
        assert len(tree.query(sh.Point(x+reach-.1, 50), predicate='intersects'))
        assert not len(tree.query(sh.Point(x+reach+.1, 50), predicate='intersects'))


def test_a_ramp_leaves_no_spikes_at_the_wall(cliff):
    from scripts.ramp_ground import trim_wall

    # A diagonal cut leaves two points of the bank touching only at a corner.
    after = cliff.copy()
    after[20:30, 40:48] = 10
    after[24, 44] = after[25, 45] = 12
    wall = np.zeros_like(after, bool)
    wall[24, 44] = wall[25, 45] = True
    expected = after.copy()
    expected[wall] = 10
    assert np.array_equal(trim_wall(cliff, after, wall), expected)
    assert np.array_equal(trim_wall(after, after, wall), after)
    assert np.array_equal(trim_wall(cliff, after, ~wall), after)


def test_a_path_meets_the_road_without_a_ridge_between_two_cuts():
    from compiler.ramps import path_mouths
    road = sh.LineString([(10, 48), (48, 48), (90, 48)])
    path = sh.LineString([(48, 48), (48, 62)])
    h = np.full((SIZE, SIZE), 6.1)
    h[:50] = 4.7
    h[51, 47:50] = 4.9
    ways = [(road, 1.75, 1), (path, 1., 0)]
    free = np.ones_like(h, bool)
    free[:50] = False
    result = path_mouths(h, ways, free)
    assert result[50, 48] <= 5.2
    assert np.abs(np.diff(result[48:56, 48])).max() <= .5
    assert np.array_equal(result[:50], h[:50])
    assert np.array_equal(path_mouths(h, ways, ~free), h)
    assert np.array_equal(path_mouths(result, ways, free), result)
    reverse = [(road, 1.75, 1), (sh.reverse(path), 1., 0)]
    assert np.allclose(path_mouths(h, reverse, free), result)
    # A level path across the crest cannot be cut in two.
    crossing = sh.LineString([(40, 50), (56, 50)])
    higher = h.copy()
    higher[50] = 6.7
    assert np.array_equal(path_mouths(higher, ways+[(crossing, 1., 0)], free), higher)
    # A path passing the street on another level has no common node.
    separate = sh.LineString([(10, 48), (90, 48)])
    assert np.array_equal(path_mouths(h, [(separate, 1.75, 1), ways[1]], free), h)


def test_a_driveway_does_not_push_a_cone_into_a_level_through_road():
    from compiler.ramps import junctions
    through = sh.LineString([(10, 48), (48, 48), (90, 48)])
    branch = sh.LineString([(48, 48), (48, 75)])
    h = np.full((SIZE, SIZE), 19.3)
    h[47:50, 48] = 21.7
    free = np.ones_like(h, bool)
    ways = [(through, 1.75, 1), (branch, 1.75, 2)]
    assert np.allclose(junctions(h, ways, free), 19.3)
    # A crossing on a different level has no common node.
    separate = sh.LineString([(10, 48), (90, 48)])
    assert np.array_equal(junctions(h, [(separate, 1.75, 1), ways[1]], free), h)
    assert np.array_equal(junctions(h, ways, ~free), h)


def test_a_rising_side_road_meets_the_street_without_a_step_or_a_lip():
    from compiler.ramps import junctions
    through = sh.LineString([(10, 48), (48, 48), (90, 48)])
    branch = sh.LineString([(48, 75), (48, 48)])
    h = np.full((SIZE, SIZE), 2.3)
    h[50:, 47:50] = 3.8
    h[49, 48] = 4.2
    ways = [(through, 3.2, 1), (branch, 1.75, 2)]
    result = junctions(h, ways, np.ones_like(h, bool))
    assert np.allclose(result[48:53, 47:50], np.linspace(2.3, 3.8, 5)[:, None])
    assert np.array_equal(result[53:], h[53:])
    assert np.array_equal(result[:49], h[:49])


def test_lowering_a_junction_cannot_move_a_cliff_to_a_level_side_road():
    from compiler.ramps import junctions
    through = sh.LineString([(10, 48), (48, 48), (90, 48)])
    branch = sh.LineString([(48, 75), (48, 48)])
    h = np.full((SIZE, SIZE), 23.7)
    h[48:, 47:50] = 25.7+.1*(AXIS[48:, None]-48)
    ways = [(through, 1.75, 1), (branch, 1.75, 2)]
    free = np.ones_like(h, bool)
    assert np.array_equal(junctions(h, ways, free), h)
