"""Single wrong cells in the ground survey are mended, and real steps stay."""
import numpy as np

from compiler import terrain


def test_survey_outliers_on_a_grade_across_strip_and_tile_boundaries():
    z, x = np.indices((260, 200))
    reference = (6 + x*.04 - z*.015).astype(np.float32)
    survey = reference.copy()
    survey[128, 192] += .9
    survey[129, 12] -= 1.2
    terrain.repair_outliers(survey, reference)
    np.testing.assert_allclose(survey, reference, atol=1e-5)
    once = survey.copy()
    terrain.repair_outliers(survey, reference)
    np.testing.assert_array_equal(survey, once)


def test_preserve_ridges_paired_peaks_shore_and_uncertain_levels():
    survey = np.full((20, 20), 6., dtype=np.float32)
    reference = survey.copy()
    survey[2, 2:8] += 1
    survey[5, 5] = reference[5, 5] = 7
    survey[8, 8] = 7
    reference[8, 8] = 6.35
    survey[11, 11] = 0
    survey[14, 14] = 12
    survey[16, 16] = 7
    survey[17, 17] = 5
    before = survey.copy()
    terrain.repair_outliers(survey, reference)
    np.testing.assert_array_equal(survey, before)


def test_resampled_pit_requires_the_whole_ring_and_second_survey():
    # A 2 by 2 depression in the Helsinki raster, with MML at 7.37 m.
    pit = np.array([[7.33, 7.32, 7.31, 7.32],
                    [7.43, 6.95, 6.89, 7.29],
                    [7.41, 6.93, 6.87, 7.27],
                    [7.37, 7.31, 7.26, 7.27]], dtype=np.float32)
    reference = np.full_like(pit, 7.37)
    for sign in (-1, 1):
        survey = reference + sign*(pit-reference)
        expected = survey.copy()
        expected[1:3, 1:3] = np.mean(np.r_[survey[0], survey[-1], survey[1:3, ::3].ravel()])
        terrain.repair_outliers(survey, reference)
        np.testing.assert_allclose(survey, expected, atol=1e-5)
    for z, x in [(1, 1), (3, 2)]:
        survey, ground = pit.copy(), reference.copy()
        if z == 1:
            ground[z, x] = pit[z, x]
        else:
            survey[z, x] = 6.9
        before = survey.copy()
        terrain.repair_outliers(survey, ground)
        np.testing.assert_array_equal(survey, before)
