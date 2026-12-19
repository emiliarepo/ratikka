import numpy as np

from qa.street_relief import extrema


def test_constant_climb_and_grade_change_are_not_humps():
    assert not list(extrema(np.r_[np.arange(15)*20, np.full(10,300)]))


def test_reports_one_signed_peak_per_excursion():
    h = [0]*5 + [24,36,19] + [0]*9 + [-28] + [0]*6
    assert sorted(extrema(h)) == [(6,36.),(17,-28.)]


def test_missing_ground_and_one_sided_step_do_not_create_a_peak():
    assert not list(extrema([np.nan]*4 + [40] + [0]*4))
    assert not list(extrema([0]*4 + [40] + [30]*4))
