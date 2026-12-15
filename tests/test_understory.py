"""Planting clearance against the full vector shoreline."""
import numpy as np
import shapely as sh

from compiler.geo import Feature, Layer
from compiler.space import near_water


def test_water_margin_includes_boundary_and_respects_islands():
    coast = sh.box(-192, -192, -2, 0).difference(sh.box(-100, -100, -80, -80))
    sea = Layer([Feature('sea', coast, {}), Feature('pond', sh.box(-95, -95, -94, -94), {}),
                 Feature('pool', sh.box(-1, -1, 0, 0), {})])
    points = sh.points([[1.15, 0], [np.nextafter(1.15, np.inf), 0],
                        [-150, -15], [-90, -90], [-93, -95], [1, 1]])
    assert near_water(sea, points).tolist() == [True, False, True, False, True, False]
    assert not near_water(Layer([]), points).any()


def test_repeated_water_checks_match_point_queries_on_both_sides_of_a_seam():
    sea = Layer([Feature('inlet', sh.Polygon([(-200, -50), (-180, -10), (-200, 0)]), {})])
    rng = np.random.default_rng(42)
    for x in (-204, -192):
        points = sh.points(rng.uniform([x, -55], [x+12, 5], (500, 2)))
        expected = np.zeros(len(points), dtype=bool)
        expected[sea.index.query(points, predicate='dwithin', distance=1.15)[0]] = True
        np.testing.assert_array_equal(near_water(sea, points), expected)
