"""A bridge over line 15 meets its banks and leaves the tram its room."""
from types import SimpleNamespace

import numpy as np
import pytest
import shapely as sh

from compiler.crossings import grade
from compiler.geo import Feature, Layer
from compiler.jokeri_passages import DEPTH, ROOM, banks, profile

ORG, U = np.array([0., 0.]), np.array([1., 0.])


def tram(y, at=20.):
    return np.array([[at, y, z] for z in range(-5, 6)])


def test_a_bridge_with_room_below_runs_straight_between_its_banks():
    assert profile([21.2, 20.8], ORG, U, 40., tram(12.)) == [0, 0, 1, 0, 40, 21.2, 20.8, 0]


def test_a_low_bridge_rises_and_keeps_its_ends():
    axis = profile([21.2, 20.8], ORG, U, 40., tram(16.))
    assert axis[5:7] == [21.2, 20.8] and 0 < axis[7] < .8
    assert grade(axis, np.array([[20., 0.]]))[0] == pytest.approx(16+ROOM+DEPTH)


def test_the_ends_go_up_only_when_the_rise_is_not_enough():
    axis = profile([18., 18.], ORG, U, 40., tram(16.))
    assert axis[7] == pytest.approx(.8) and axis[5] == axis[6] > 18
    assert grade(axis, np.array([[20., 0.]]))[0] == pytest.approx(16+ROOM+DEPTH)


def test_a_bank_is_read_on_the_street_that_goes_on():
    def way(key, *points, **tags):
        return Feature(key, sh.LineString(points), dict(highway='cycleway', **tags))
    main, street = way('main', (0, 0), (40, 0), bridge='yes'), way('street', (40, 0), (44, 2), (44.5, 60))
    # The cut lies straight ahead of the bridge. The street turns away from it.
    land = SimpleNamespace(height=lambda p: np.where(p[:, 0] < 0, 21., np.where(p[:, 1] > .5, 20., 15.)))
    assert banks(SimpleNamespace(land=land, ways=Layer([main, street])), main, ORG, U, 40.) == [21., 20.]
    # Another bridge at the end has no ground under it.
    other = way('other', (40, 0), (80, 0), bridge='yes')
    assert banks(SimpleNamespace(land=land, ways=Layer([main, other])), main, ORG, U, 40.) == [21., 21.]
