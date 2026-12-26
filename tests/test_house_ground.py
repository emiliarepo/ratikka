"""No mound of an old survey stands where people walk into or through a house."""
from types import SimpleNamespace

import numpy as np
import pytest
import shapely as sh

from compiler import height_owners, house_ground, terrain
from compiler.geo import Feature, Layer

N = 80
Z, X = np.mgrid[:N, :N].astype(float)
HOUSE = sh.box(20, 20, 60, 50)


def lay(ground, wet=None):
    land = terrain.Land.__new__(terrain.Land)
    land.x0 = land.z0 = 0
    land.h = np.broadcast_to(ground, (N, N)).astype('f4').copy()
    land.water = np.zeros((N, N), bool) if wet is None else wet
    return land, land.h.copy()


def mound(top, box=(24, 24, 56, 46)):
    return np.where((X > box[0]) & (X < box[2]) & (Z > box[1]) & (Z < box[3]), top, 3.)


def test_a_ramp_that_stood_there_before_the_house_goes():
    # As at Kalasatama: 3 m on the street, 11 m inside.
    land, was = lay(mound(11.))
    assert house_ground.level(land, [HOUSE]) == 1 and land.h.max() < 3.2
    outside = ~((X >= 18) & (X <= 62) & (Z >= 18) & (Z <= 52))
    assert (land.h[outside] == was[outside]).all()


def test_a_house_on_a_hillside_keeps_the_slope():
    land, was = lay(3+.15*X)
    assert house_ground.level(land, [HOUSE]) == 0 and (land.h == was).all()
    # A mound on a slope comes down to the slope.
    land, _ = lay(3+.15*X+mound(4.)-3)
    assert house_ground.level(land, [HOUSE]) == 1
    assert land.h[35, 25:56] == pytest.approx(3+.15*X[35, 25:56], abs=.15)


def test_a_basement_and_a_mound_in_the_open_stay():
    for ground, house in ((mound(-1.), HOUSE), (mound(11.), sh.box(2, 60, 12, 70))):
        land, was = lay(ground)
        assert house_ground.level(land, [house]) == 0 and (land.h == was).all()


def test_houses_wall_to_wall_are_one():
    # The mound runs through the wall that they share, so neither side of it is ground.
    land, _ = lay(mound(9.))
    assert house_ground.level(land, [sh.box(20, 20, 40, 50), sh.box(40, 20, 60, 50)]) == 1 and land.h.max() < 3.2


def test_water_and_the_edge_of_the_map_stay():
    wet = X > 30
    land, was = lay(mound(11.), wet)
    house_ground.level(land, [sh.box(-10, -10, 90, 90)])
    assert (land.h[wet] == was[wet]).all()


@pytest.fixture
def through(monkeypatch):
    monkeypatch.setattr(terrain, 'X0', 0)
    monkeypatch.setattr(terrain, 'Z0', 0)
    monkeypatch.setattr(terrain, 'VERTICES', terrain.Affine.translation(-.5, -.5))

    def run(ground, *ways, claim=()):
        land, was = lay(ground)
        if claim:
            land.heights = height_owners.Heights(land)
            land.heights.claim(claim)
        city = SimpleNamespace(land=land, buildings=Layer([Feature('b1', HOUSE, {})]), counts={}, ways=Layer(ways))
        with land.writing('passages', height_owners.STREET):
            return house_ground.passages(city), was, land.h
    return run


def way(*points, name='w1', **tags):
    return Feature(name, sh.LineString(points), dict(highway='footway', tunnel='building_passage') | tags)


PASS = way((20, 35), (60, 35))


def test_a_passage_goes_straight_from_end_to_end(through):
    changed, was, h = through(mound(6.)+.05*X, PASS)
    assert changed == 1 and h[35, 21:60] == pytest.approx(3+.05*X[35, 21:60], abs=.2)
    # What the house hides beside it stays.
    assert (h[Z < 32] == was[Z < 32]).all() and (h[Z > 38] == was[Z > 38]).all()


def test_a_passage_above_the_foot_of_its_house_stays(through):
    # The house stands on a slope across the way. Its ground is lower on one side, the passage is not.
    changed, was, h = through(3+.3*Z, PASS)
    assert changed == 0 and (h == was).all()


def test_two_pieces_of_a_passage_are_one(through):
    changed, _, h = through(mound(6.), way((20, 35), (40, 35)), way((40, 35), (60, 35), name='w2'))
    assert changed == 1 and h[35].max() < 3.2


@pytest.mark.parametrize('other', [
    way((20, 35), (45, 35)),  # ends inside: a garage, or stairs to another floor
    way((20, 35), (60, 35), tunnel='yes', layer='-1'), way((20, 35), (60, 35), indoor='yes'),
    way((20, 35), (60, 35), level='1'), way((20, 35), (60, 35), tunnel='no'), way((0, 65), (70, 65))])
def test_other_ways_keep_their_ground(through, other):
    changed, was, h = through(mound(6.), other)
    assert changed == 0 and (h == was).all()


def test_a_track_and_an_authored_place_keep_their_ground(through):
    claim = [(sh.box(29.6, 0, 34.4, 80), height_owners.TRACK), (sh.box(44.6, 0, 48.4, 80), height_owners.AUTHORED)]
    changed, was, h = through(mound(6.), PASS, claim=claim)
    assert changed == 1 and h[35, 40] < 3.2
    assert (h[:, 30:35] == was[:, 30:35]).all() and (h[:, 45:49] == was[:, 45:49]).all()
