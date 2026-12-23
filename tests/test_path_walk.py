"""The path check finds steps and filled tunnels, and leaves ordinary paths alone."""
import numpy as np

from qa.path_walk import filled, groups, rises, tunnel, walkable


def test_a_step_counts_once_and_a_slope_does_not():
    at = np.tile(np.arange(0, 20, .5), 2)
    owner = np.repeat([0, 1], 40)
    y = np.r_[np.where(at[:40] < 10, 5, 6.2), 5+at[40:]*.3]
    found = groups(rises(y, np.ones(80, bool), owner), .5, owner, at)
    assert len(found) == 1 and owner[found[0]] == 0 and abs(at[found[0]]-10) <= .5


def test_the_end_of_one_path_and_the_start_of_the_next_are_no_step():
    y, owner = np.r_[np.full(10, 5.), np.full(10, 9.)], np.repeat([0, 1], 10)
    assert not rises(y, np.ones(20, bool), owner).any()
    y[4] = np.nan
    assert not rises(y, np.isfinite(y), owner).any()


def test_only_a_tunnel_without_a_deck_is_filled():
    at = np.arange(0, 21.)
    y = np.where((at > 5) & (at < 15), 9., 6.)
    none, deck = np.zeros(21, bool), np.ones(21, bool)
    assert filled(y, at, none)[0] is not None
    assert filled(y, at, deck)[0] is None
    assert filled(6+at*.1, at, none)[0] is None


def test_stairs_and_indoor_ways_are_not_walked():
    assert walkable(dict(highway='footway'))
    assert not walkable(dict(highway='steps')) and not walkable(dict(highway='footway', tunnel='yes'))
    assert tunnel(dict(highway='cycleway', tunnel='yes'))
    assert not tunnel(dict(highway='footway', tunnel='building_passage'))
