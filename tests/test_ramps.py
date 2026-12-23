"""Ramps where a way would climb a cliff."""
import numpy as np
import pytest
import shapely as sh

from compiler.ramps import STREET, ramps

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
