import numpy as np
import pytest
import shapely as sh

from compiler.rail_depot import edges, ground, vents


def test_parallel_siding_does_not_open_wash_hall():
    hall = sh.box(0, 0, 12, 40)
    lines = sh.MultiLineString([[(6, -5, 21), (6, 45, 22)],
                                [(-1, -5, 20), (-1, 45, 20)]])
    walls = list(edges(hall, lines))
    doors = [w for w in walls if w[-1]]
    assert sorted(w[-1] for w in doors) == [21.1, 21.9]
    for x, z, u, v, _ in doors:
        assert z == v
        assert sorted([x, u]) == [3.55, 8.45]
    assert sum(sh.LineString([w[:2], w[2:4]]).length for w in walls) == pytest.approx(hall.length)


def test_service_path_samples_both_tile_triangles():
    grid = np.zeros((193, 193), dtype=np.int16)
    grid[-2:, -2:] = [[2100, 2200], [2300, 2500]]
    assert ground(grid, -.75, -.75) == pytest.approx(21.75)
    assert ground(grid, -.25, -.25) == pytest.approx(23.75)


def test_roof_plant_stays_on_stepped_roof():
    shape = sh.box(0, 0, 30, 120).difference(sh.box(8, 70, 32, 90))
    items = list(vents(shape))
    assert items
    for x, z, *_ in items:
        assert shape.contains(sh.Point(x, z).buffer(3))
