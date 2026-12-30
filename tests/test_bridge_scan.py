import numpy as np
import shapely as sh

from compiler.bridge_scan import Scan, Span, fit as solve


def deck(height=12., *, length=100, offset=0):
    return [(x, z+offset, height) for x in range(1, length, 2) for z in (-2, 0, 2)]


def fit(points, clearance=()):
    line = sh.LineString([(0, 0), (100, 0)])
    span = Span(line, line.buffer(3), np.arange(0., 101., 10.), np.full(11, 10.), .12, (True, True), clearance)
    return solve([span], Scan(np.array(points).reshape(-1, 3)))[0]


def test_laser_returns_raise_the_middle_and_limit_the_climb_at_both_approaches():
    y = fit(deck()+deck(8., offset=6)+[(50, 0, 14.)])
    np.testing.assert_allclose(y[[0, 5, -1]], [11.8, 12, 11.8])
    assert abs(np.diff(y)).max() <= 1.20001


def test_a_mapped_lower_crossing_keeps_its_room_when_the_scan_is_lower():
    y = fit(deck(8.), [(45, 9.8)])
    assert np.interp(45, np.arange(0, 101, 10), y) >= 9.8
    assert y[7] == 8
    assert abs(np.diff(y)).max() <= 1.20001


def test_a_long_crest_respects_approach_grades_and_needs_a_continuous_scan():
    line = sh.LineString([(0, 0), (100, 0)])
    span = Span(line, line.buffer(3), np.array([0., 100.]), np.array([10., 10.]), .04,
                (True, True), [(50., 10.9)], shared=True)
    points = np.array([(x, z, 10+6*x*(100-x)/100**2) for x in range(100) for z in (-1, 0, 1)])
    y, = solve([span], Scan(points))
    np.testing.assert_array_equal(y, [10., 10.])
    assert .9 <= span.rise <= 1.  # A metre at midspan gives a 4% grade at each bank.
    solve([span], Scan(points[points[:, 0] < 65]))
    assert span.rise == 0.
    solve([span], Scan(points[abs(points[:, 0]-50) > 20]))
    assert span.rise == 0.


def test_another_level_an_isolated_return_or_an_empty_sheet_cannot_move_a_deck():
    for points in (deck(16), deck(length=2), deck(offset=10), []):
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

    def span(line, original):
        return Span(line, line.buffer(2, cap_style='flat'), np.array([0., line.length]),
                    np.full(2, original), .12, [False, False], [])
    main = span(sh.LineString([(0, 0), (50, 0)]), 10.)
    ramp = span(sh.LineString([(25, 2), (25, 22)]), 10.)
    under = span(sh.LineString([(25, 0), (25, 25)]), 3.)
    main, ramp, under = solve([main, ramp, under], Scan(np.array(deck(length=50))))
    assert abs(main.mean()-ramp[0]) < .1
    assert ramp[0] > 11.8
    np.testing.assert_array_equal(under, [3, 3])


def test_three_clipped_outlines_share_a_street_end_even_at_a_banked_limit():

    def approach(start, banked):
        line = sh.LineString([start, (0, 0)])
        return Span(line, line.buffer(2, cap_style='flat').difference(sh.Point(0, 0).buffer(4)),
                    np.array([0., line.length]), np.full(2, 10.),
                    .12, [False, banked], [])
    spans = [approach((-20, 0), True), approach((20, 0), False), approach((0, 20), False)]
    heights = solve(spans, Scan(np.array(deck(length=20))))
    assert np.ptp([s[-1] for s in heights]) < .02
    assert 11.7 < heights[0][-1] <= 11.8


def test_quarter_sheets_run_north_then_east_in_the_helsinki_grid():
    from compiler.sources.bridge_scan.build import quarter
    assert quarter('681500b').contains(sh.Point(25497000+3486, 6673000+8950))
    assert quarter('672495c').contains(sh.Point(25497000-1318, 6673000-572))


def test_city_target_counts_every_surveyed_slab_and_rejects_a_missing_one(tmp_path, monkeypatch):
    from qa import bridge_heights as audit
    import csv
    import pytest
    import sys

    rows = {str(i): ([i, 2], .5 if i < 9 else 2.) for i in range(10)}
    old = rows.copy()
    monkeypatch.setattr(audit, 'survey', lambda: None)
    monkeypatch.setattr(audit, 'errors', lambda city, _: old if city.name == 'old' else rows)
    file = tmp_path/'heights.csv'
    monkeypatch.setattr(sys, 'argv', ['audit', 'new', '--before', 'old', '--strict', '--csv', str(file)])
    audit.main()
    with file.open() as stream:
        assert len(list(csv.DictReader(stream))) == 10
    rows['8'] = ([8, 2], -.501)
    with pytest.raises(SystemExit):
        audit.main()
    del rows['9']
    rows['8'] = ([8, 2], -.5)
    with pytest.raises(SystemExit):
        audit.main()


def test_a_measured_side_path_cannot_lift_the_tram_deck_it_joins():
    def span(a, b, fixed):
        line = sh.LineString([a, b])
        return Span(line, line.buffer(2, cap_style='flat'), np.array([0., line.length]),
                    np.full(2, 10.), .12, [False, False], [], fixed)
    tram = span((0, -20), (0, 20), True)
    walk = span((2, 0), (52, 0), False)
    rails, path = solve([tram, walk], Scan(np.array(deck(length=50))))
    np.testing.assert_array_equal(rails, tram.original)
    assert abs(path[0]-rails.mean()) < .06
    assert path[1] > 11.5


def test_a_partial_survey_does_not_move_the_far_bank():
    y = fit(deck(length=30))
    assert y[1] > 11.5
    np.testing.assert_array_equal(y[-3:], [10., 10., 10.])


def test_a_long_apron_holds_the_end_even_when_its_returns_scatter():
    line = sh.LineString([(0, 0), (40, 0)])
    span = Span(line, sh.box(0, -4, 120, 4), np.array([0., 20., 40.]),
                np.full(3, 10.), .12, (True, True), [])
    # Beyond the last point the deck uses its end height. The last short,
    # level section does not represent that whole sloping apron.
    returns = deck(11., length=40)+[(x, z, 10.+(70-x)*.05) for x in range(41, 120, 2) for z in (-2, 0, 2)]
    y, = solve([span], Scan(np.array(returns)))
    assert y[0] > 10.7 and y[-1] < 10.6


def test_a_shared_deck_keeps_both_approaches_while_the_middle_can_rise():
    line = sh.LineString([(0, 0), (100, 0)])
    span = Span(line, line.buffer(3), np.arange(0., 101., 10.), np.full(11, 10.), .12,
                (True, True), [], shared=True)
    heights, = solve([span], Scan(np.array(deck())))
    np.testing.assert_allclose(heights[[0, 5, -1]], [10., 12., 10.])
    assert abs(np.diff(heights)).max() <= 1.20001
