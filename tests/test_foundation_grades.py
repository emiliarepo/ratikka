import numpy as np
import pytest

from qa.foundation_grades import conflicts


def test_disputed_steps_on_both_axes_across_tile_seam():
    points = np.array([[-193,-108], [-192,-108], [-192,-107]])
    packed = np.array([4.1, 3.8, 4.75])
    municipal = np.array([4.1, 3.6, 4.9])
    national = np.array([4.1, 4.1, 4.11])
    assert conflicts(points, packed, municipal, national) == [
        dict(start=[-192,-108], end=[-192,-107],
             riseM=dict(packed=.95, municipal=1.3, national=.01)),
        dict(start=[-193,-108], end=[-192,-108],
             riseM=dict(packed=-.3, municipal=-.5, national=0)),
    ]


def test_shared_slope_smooth_paving_and_gap_are_excluded():
    points = np.array([[0,0], [1,0], [3,0], [4,0]])
    packed = np.array([2., 2.7, 4., 4.02])
    municipal = np.array([2., 2.7, 3., 4.02])
    national = np.array([2.1, 2.8, 4., 4.02])
    assert conflicts(points, packed, municipal, national) == []
    np.testing.assert_array_equal(packed, [2., 2.7, 4., 4.02])


def test_missing_survey_is_not_a_clean_result():
    with pytest.raises(ValueError, match='coverage'):
        conflicts(np.array([[0,0]]), np.array([4.]), np.array([np.nan]), np.array([4.]))
