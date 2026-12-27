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
    used = sh.STRtree([sh.Point(7, 0)])
    def clear(x, z):
        return 2. if x >= 6 else None
    end, pole = anchor(Walls([]), np.zeros(2), np.array([1., 0.]), 10., 4., clear, used)
    assert pole[0] > 10 and pole[1] == 2.
    assert end == [pole[0], 10., pole[2]]


def test_a_turn_is_part_of_the_lane_even_between_two_road_tiles():
    from scripts.wire_anchors import traffic_lanes
    edge = {'p': [[0, 0, 0], [1, 0, 0]], 'next': [[1, [[1, 0, 0], [4, 0, 2]]]]}
    _, _, (lanes, radius) = traffic_lanes({'cycle': [], 'bus': [], 'car': [edge]})
    assert lanes.query(sh.Point(4, 3), predicate='dwithin', distance=radius).size == 1
    assert not lanes.query(sh.Point(4, 4), predicate='dwithin', distance=radius).size


def test_on_a_bridge_and_underneath_use_different_attachments():
    from scripts.wire_anchors import deck_at
    decks = [{'axis': [-5, 0, 1, 0, 10, 9, 9, 0], 'depth': .7, 'faces': []}]
    tree = sh.STRtree([sh.box(-5, -5, 5, 5)])
    assert deck_at({}, np.zeros(2), 2., tree, decks) == (8.3, None)
    roof, surface = deck_at({}, np.zeros(2), 9., tree, decks)
    assert roof is None and surface(1, 2) == 9
    assert surface(1, 6) is None


def test_an_oblique_span_also_stops_at_the_first_wall():
    walls = Walls([(sh.box(8, 1, 10, 2), 0, 20)])
    end, pole = anchor(walls, np.zeros(2), np.array([1., 0.]), 10., 0.,
                       lambda x, z: None, sh.STRtree([]))
    assert pole is None and end[0] == 8 and 1 < end[2] < 2


def test_a_finished_stage_does_not_acquire_more_poles_on_a_second_pass(tmp_path):
    from scripts.wire_anchors import fit
    paths = {'contact': [{'bases': [[1, 0, 0]]}, {'bases': [], 'anchors': [[1, 8, 0], [-1, 8, 0]]}],
             'routes': {'12-0': {}, '12-1': {}},
             'contactNetwork': {'rows': [{'bases': [], 'roof': 8}]}}
    assert fit(tmp_path, paths) == 0


def test_packed_roads_keep_poles_out_of_the_full_width_and_the_access_road():
    from scripts.wire_anchors import traffic_lanes
    main = [3, 0, 2, 1, 50, 900, 100, -200, 100, 0, 0, 200]
    access = [1, 1, 1, 0, 20, 15, -100, 100, 50, 0]
    lanes = list(traffic_lanes({'cycle': []}, [main], [access]))

    def blocked(x, z):
        return any(tree.query(sh.Point(x, z), predicate='dwithin', distance=r).size for tree, r in lanes)

    assert blocked(24.9, -10) and not blocked(26, -10)
    assert blocked(-7, 11.5) and not blocked(-7, 12.5)
