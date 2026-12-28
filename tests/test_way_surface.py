"""A road can have a grade, but no cone on top of it."""
import shapely as sh

from qa.way_surface import check


def test_surface_profile_checks_the_sides_of_a_way_and_respects_the_wall():
    line = sh.LineString([(0, 0), (12, 0)])

    def at(p):
        return 10+.1*p[:, 0]+((p[:, 0] == 6) & (p[:, 1] == 1))*1.4
    assert check(line, 1.75, [6, 0], at) == dict(point=[6, 1], above=1.4, high=True)
    assert not check(line, .95, [6, 0], at)['high']
    assert not check(line, 1.75, [6, 0], at, [sh.box(5, .9, 7, 1.1)])['high']


def test_one_step_is_allowed_and_a_larger_rise_needs_an_explanation():
    line = sh.LineString([(0, 0), (12, 0)])

    def step(height):
        return lambda p: 10+(p[:, 0] == 6)*height

    assert not check(line, 1, [6, 0], step(.25))['high']
    assert check(line, 1, [6, 0], step(.26))['high']
    assert check(line, 1, [6, 0], step(.26), [sh.box(3, -2, 9, 2)]) is None
