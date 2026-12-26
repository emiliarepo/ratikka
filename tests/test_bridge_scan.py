import numpy as np
import shapely as sh

from compiler.bridge_scan import Scan


def deck(height=12., *, length=100, offset=0):
    return [(x, z+offset, height) for x in range(1, length, 2) for z in (-2, 0, 2)]


def fit(points, clearance=()):
    line = sh.LineString([(0, 0), (100, 0)])
    return Scan(np.array(points).reshape(-1, 3)).profile(
        line, line.buffer(3), np.arange(0., 101., 10.), np.full(11, 10.), .12, (True, True), clearance)


def test_laser_returns_raise_the_middle_and_limit_the_climb_at_both_approaches():
    y = fit(deck()+deck(8., offset=6)+[(50, 0, 14.)])
    np.testing.assert_allclose(y[[0, 5, -1]], [10.6, 12, 10.6])
    assert abs(np.diff(y)).max() <= 1.20001


def test_a_mapped_lower_crossing_keeps_its_room_when_the_scan_is_lower():
    y = fit(deck(8.), [(45, 9.8)])
    assert np.interp(45, np.arange(0, 101, 10), y) >= 9.8
    assert y[7] == 8
    assert abs(np.diff(y)).max() <= 1.20001


def test_another_level_a_short_crossing_or_an_empty_sheet_cannot_move_a_deck():
    for points in (deck(16), deck(length=30), deck(offset=10), []):
        np.testing.assert_array_equal(fit(points), np.full(11, 10.))


def test_survey_sheet_names_include_both_sides_of_a_grid_edge(tmp_path):
    import gzip
    import json
    from compiler.sources.bridge_scan.build import sheets
    deck = dict(source='road', outline=[[3486, -8950], [3501, -8950], [3486, -8955]])
    (tmp_path/'paths.rc').write_bytes(gzip.compress(json.dumps(dict(crossings=[deck])).encode()))
    assert set(sheets(tmp_path)) == {'681500b', '681500d'}


def test_malmi_scan_distinguishes_the_road_from_the_track_below():
    from compiler.bridge_scan import survey
    points = survey().inside(sh.Point(3486, -8950).buffer(6))
    assert len(points) > 10
    assert 25.3 < np.median(points[:, 2]) < 25.6


def test_a_partial_lower_crossing_cannot_take_room_from_a_train_at_the_next_joint():
    y = fit(deck(8.), [(45, 10.1), (55, 10.1)])
    np.testing.assert_array_equal(y[4:7], [10, 10, 10])


def test_side_path_meets_the_measured_deck_without_moving_an_underpass():
    from compiler.bridge_scan import Span, join

    def span(line, original, measured):
        return Span(line, line.buffer(2, cap_style='flat'), np.array([0., line.length]),
                    np.full(2, original), np.full(2, measured), .12, [False, False], [])
    main = span(sh.LineString([(0, 0), (50, 0)]), 10., 12.)
    ramp = span(sh.LineString([(25, 2), (25, 22)]), 10., 10.)
    under = span(sh.LineString([(25, 0), (25, 25)]), 3., 3.)
    join([main, ramp, under])
    assert abs(main.heights.mean()-ramp.heights[0]) < .1
    assert ramp.heights[0] > 11.8
    np.testing.assert_array_equal(under.heights, [3, 3])


def test_three_clipped_outlines_share_a_street_end_even_at_a_banked_limit():
    from compiler.bridge_scan import Span, join

    def approach(start, measured, banked):
        line = sh.LineString([start, (0, 0)])
        return Span(line, line.buffer(2, cap_style='flat').difference(sh.Point(0, 0).buffer(4)),
                    np.array([0., line.length]), np.full(2, 10.), np.full(2, measured),
                    .12, [False, banked], [])
    spans = [approach((-20, 0), 10.6, True), approach((20, 0), 11., False), approach((0, 20), 11.2, False)]
    join(spans)
    assert np.ptp([s.heights[-1] for s in spans]) < .02
    assert spans[0].heights[-1] <= 10.6
