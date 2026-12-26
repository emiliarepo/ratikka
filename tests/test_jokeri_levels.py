"""A bridge over line 15 meets its banks and leaves the tram its room."""
from types import SimpleNamespace

import numpy as np
import pytest
import shapely as sh

from compiler.crossings import grade
from compiler.geo import Feature, Layer
from compiler.height_owners import Ground
from compiler.jokeri_passages import DEPTH, ROOM, banks, overhead, profile
from compiler.road_decks import settle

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
    assert banks(SimpleNamespace(land=land, ways=Layer([main, street])), main, ORG, U, 40.) == ([21., 20.], [True, True])
    # Another bridge at the end has no ground under it.
    other = way('other', (40, 0), (80, 0), bridge='yes')
    assert banks(SimpleNamespace(land=land, ways=Layer([main, other])), main, ORG, U, 40.) == ([21., 21.], [True, False])


@pytest.mark.parametrize('dry, raised', [([True, True], True), ([False, True], False)])
def test_the_bank_reaches_the_end_of_the_bridge(dry, raised):
    # The survey smears the cut below the bridge into the first metre of the bank.
    h = np.full((40, 60), 20.)
    h[:, 11:49] = 16.
    h[:, 10] = 18.
    land = Ground(h=h, water=np.zeros(h.shape, bool), x0=0, z0=0, routes=[])
    deck = Feature('deck', sh.box(10, 16, 50, 24), dict(axis=[10, 20, 1, 0, 40, 20., 20., 0]))
    settle(land, deck, dry)
    assert (h[20, 10] > 19.9) == raised and h[20, 30] == 16. and h[5, 10] == 18.


@pytest.mark.parametrize('railway, level', [('subway', 12.), ('light_rail', 5.)])
def test_a_metro_bridge_keeps_the_height_of_its_track(monkeypatch, railway, level):
    monkeypatch.setattr('compiler.jokeri_passages.lanes', lambda *_: [])
    monkeypatch.setattr('compiler.jokeri_passages.span', lambda key, name, poly, axis, *_: Feature(key, poly, dict(axis=axis, supports=[])))
    way = Feature('bridge', sh.LineString([(0, 0), (40, 0)]), dict(railway=railway, bridge='yes'))
    # The survey shows the embankment at the ends of the bridge and the street a few metres on.
    land = SimpleNamespace(height=lambda p: np.where((p[:, 0] < -1) | (p[:, 0] > 41), 5., 12.))
    city = SimpleNamespace(land=land, ways=Layer([way]), streets=Layer([]))
    rail = SimpleNamespace(xy=np.array([[200., 0.]]), h=np.array([0.]))
    (model, _), = overhead(city, [(rail, dict(ways=['bridge']))], sh.box(18, -9, 22, 9))
    assert model.get('axis')[5:7] == [level, level]
