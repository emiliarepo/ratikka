"""No mound of an old survey stands inside a house."""
from types import SimpleNamespace

import numpy as np
import pytest
import shapely as sh

from compiler import house_ground
from compiler.geo import Feature, Layer

N = 80
Z, X = np.mgrid[:N, :N].astype(float)
HOUSE = sh.box(20, 20, 60, 50)


PASS = Feature('w1', sh.LineString([(18, 22), (62, 22)]), dict(highway='footway', tunnel='building_passage'))


def lay(ground, *houses, wet=None, ways=(PASS,)):
    h = np.broadcast_to(ground, (N, N)).astype('f4').copy()
    land = SimpleNamespace(h=h, x0=0, z0=0, water=np.zeros((N, N), bool) if wet is None else wet)
    city = SimpleNamespace(land=land, buildings=Layer(Feature(f'b{n}', g, {}) for n, g in enumerate(houses)), ways=Layer(ways),
                           counts={})
    was = h.copy()
    return house_ground.apply(city), was, h


def mound(top, box=(24, 24, 56, 46)):
    return np.where((X > box[0]) & (X < box[2]) & (Z > box[1]) & (Z < box[3]), top, 3.)


def test_a_ramp_that_stood_there_before_the_house_goes():
    # As at Kalasatama: 3 m on the street, 11 m inside.
    changed, was, h = lay(mound(11.), HOUSE)
    assert changed == 1 and h.max() < 3.2
    outside = ~((X >= 18) & (X <= 62) & (Z >= 18) & (Z <= 52))
    assert (h[outside] == was[outside]).all()


def test_a_house_on_a_hillside_keeps_the_slope():
    changed, was, h = lay(3+.15*X, HOUSE)
    assert changed == 0 and (h == was).all()
    # A mound on a slope comes down to the slope.
    changed, _, h = lay(3+.15*X+mound(4.)-3, HOUSE)
    assert changed == 1 and h[35, 25:56] == pytest.approx(3+.15*X[35, 25:56], abs=.15)


def test_a_basement_and_the_same_mound_in_the_open_stay():
    for ground, houses in ((mound(-1.), [HOUSE]), (mound(11.), [sh.box(2, 60, 12, 70)])):
        ways = [PASS, Feature('w2', sh.LineString([(0, 65), (70, 65)]), PASS.p)]
        changed, was, h = lay(ground, *houses, ways=ways)
        assert changed == 0 and (h == was).all()


def test_houses_wall_to_wall_are_one():
    # The mound runs through the wall that they share, so neither side of it is ground.
    changed, was, h = lay(mound(9.), sh.box(20, 20, 40, 50), sh.box(40, 20, 60, 50))
    assert changed == 1 and h.max() < 3.2
    # Only the first one is open now. The closed one keeps what it hides.
    short = Feature('w1', sh.LineString([(18, 22), (38, 22)]), PASS.p)
    changed, was, h = lay(mound(9.), sh.box(20, 20, 40, 50), sh.box(40, 20, 60, 50), ways=[short])
    assert changed == 1 and h[:, :39].max() < 3.2 and (h[:, 43:] == was[:, 43:]).all()


def test_a_mound_that_goes_on_outside_is_ground():
    # Rock on one side of the house: the ground inside may rise to it, but no higher.
    rock = np.where(X >= 40, 8., 3.)
    changed, was, h = lay(np.where((X > 30) & (X < 40) & (Z > 24) & (Z < 46), 9., rock), HOUSE)
    assert (h <= was).all() and h.max() == 8 and h[35, 62] == 8
    assert changed == 1 and h[35, 22:58].max() <= 8.11


def test_the_edge_of_the_map_and_water_stay():
    wet = X > 30
    changed, was, h = lay(mound(11.), sh.box(-10, -10, 90, 90), HOUSE, wet=wet)
    assert (h[wet] == was[wet]).all()


def test_a_closed_house_keeps_what_it_hides():
    outdoors = [Feature('w1', sh.LineString([(18, 22), (62, 22)]), tags) for tags in
                (dict(highway='footway'), dict(highway='footway', tunnel='yes', layer='-1'),
                 dict(highway='corridor', indoor='yes', covered='yes'))]
    for way in outdoors:
        changed, was, h = lay(mound(11.), HOUSE, ways=[way])
        assert changed == 0 and (h == was).all()
    # No passage, but on the list of houses without collision walls.
    named = SimpleNamespace(ways=Layer([]), buildings=Layer([Feature('b872803', HOUSE, {})]))
    assert 'b872803' in house_ground.open_houses(named)
