import numpy as np
import shapely as sh

from scripts.wire_anchors import Walls, anchor


def test_the_first_wall_at_span_height_wins_even_with_a_courtyard():
    walls = Walls([(sh.box(2, -1, 4, 1), 0, 7), (sh.box(5, -1, 7, 1), 9, 20),
                   (sh.box(10, -5, 25, 5).difference(sh.box(12, -3, 20, 3)), 0, 20)])
    assert walls.hit([0, 0], np.array([1, 0]), 8) == 10
    assert walls.hit([15, 0], np.array([1, 0]), 8) == 5
    assert walls.hit([0, 0], np.array([-1, 0]), 8) is None


def test_a_pole_clears_the_other_track_and_rejects_an_occupied_site():
    used = [sh.Point(7, 0)]
    def clear(x, z):
        return 2. if x >= 6 else None
    end, pole = anchor(Walls([]), np.zeros(2), np.array([1., 0.]), 10., 4., clear, used)
    assert pole[0] > 10 and pole[1] == 2.
    assert end == [pole[0], 10., pole[2]]
