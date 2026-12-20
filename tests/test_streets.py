"""Ground profiles on the metre lattice used by the tile compiler."""
from types import SimpleNamespace

import numpy as np
import pytest
import shapely as sh

from compiler import streets, terrain
from compiler.geo import Feature, Layer


@pytest.fixture
def street(monkeypatch):
    for module in (terrain, streets):
        for key, value in dict(X0=-24, Z0=-24, X1=24, Z1=24, GRID=(49,49)).items():
            monkeypatch.setattr(module, key, value)
    land = terrain.Land.__new__(terrain.Land)
    land.routes = []
    land.water = np.zeros(terrain.GRID, bool)
    land.h = np.full(terrain.GRID, 6., dtype=np.float32)
    path = Feature('walk', sh.LineString([(-17,0),(17,0)]), dict(highway='footway'))
    return SimpleNamespace(land=land, ways=Layer([path]), nodes=Layer([]), streets=Layer([]),
                           buildings=Layer([]), bridges=Layer([]), tracks=Layer([]),
                           mainline=sh.LineString([(-17,23),(17,23)]), counts={})


@pytest.mark.parametrize('kind,delta', [('footway', -.65), ('footway', .5), ('service', -1.), ('service', 1.)])
def test_short_reversal_on_pavement(street, delta, kind):
    street.ways.by_id['walk'].p['highway'] = kind
    h = street.land.h
    h += delta*np.maximum(0, 1-abs(np.arange(-24,25))/4)
    streets.road_bed(street)
    assert abs(h[24,24] - (h[24,20]+h[24,28])/2) < .16
    assert h[24,3] == pytest.approx(6., abs=.01)


def test_continuous_grade(street):
    h = street.land.h
    h += .09*np.arange(-24,25)
    streets.road_bed(street)
    assert h[24,28]-h[24,20] == pytest.approx(.72, abs=.02)


@pytest.mark.parametrize('layer,tags', [
    ('ways', dict(highway='steps')),
    ('ways', dict(highway='footway', incline='up')),
    ('ways', dict(highway='service', bridge='yes')),
    ('ways', dict(highway='footway', tunnel='yes')),
    ('nodes', dict(entrance='yes')),
    ('streets', dict(alatyyppi='Reunatuet')),
    ('bridges', {}),
    ('tracks', dict(railway='tram')),
    ('water', {}),
])
def test_protected_reversal(street, layer, tags):
    if layer == 'water':
        street.land.water[24,24] = True
    else:
        shape = sh.Point(0,0) if layer == 'nodes' else sh.LineString([(0,-5),(0,5)])
        feature = Feature('protected', shape, tags)
        setattr(street, layer, Layer([*getattr(street, layer), feature]))
    h = street.land.h
    h += .5*np.maximum(0, 1-abs(np.arange(-24,25))/4)
    streets.road_bed(street)
    assert h[24,24] > 6.4


@pytest.mark.parametrize('sign', [-1, 1])
def test_sustained_six_percent_grade_change_keeps_its_shape(street, sign):
    h = street.land.h
    h += sign*.06*np.maximum(0,10-abs(np.arange(-24,25)))
    streets.road_bed(street)
    assert sign*(h[24,24]-6) > .55
    assert sign*(h[24,24]-h[24,20]) > .15
    assert np.abs(np.diff(h[:,24])).max() < .03


@pytest.mark.parametrize('kind', ['footway', 'service', 'cycleway', 'path'])
@pytest.mark.parametrize('delta', [-.65, .65])
def test_isolated_reversal_far_from_rail(street, kind, delta):
    street.mainline = sh.LineString([(-17,500),(17,500)])
    street.ways.by_id['walk'].p['highway'] = kind
    h = street.land.h
    h += delta*np.maximum(0, 1-abs(np.arange(-24,25))/4)
    before = h.copy()
    streets.road_bed(street)
    assert abs(h[24,24]-6) < .16
    np.testing.assert_array_equal(h[:22], before[:22])
    np.testing.assert_array_equal(h[26:], before[26:])


@pytest.mark.parametrize('layer', ['buildings', 'bridges', 'tracks', 'ways'])
def test_remote_reversal_at_structure(street, layer):
    street.mainline = sh.LineString([(-17,500),(17,500)])
    feature = Feature('protected', sh.box(-1,1,1,3), dict(highway='steps'))
    setattr(street, layer, Layer([*getattr(street, layer), feature]))
    h = street.land.h
    h += .65*np.maximum(0, 1-abs(np.arange(-24,25))/4)
    before = h.copy()
    streets.road_bed(street)
    np.testing.assert_array_equal(h, before)


def test_remote_crest_with_steeper_approaches(street):
    street.mainline = sh.LineString([(-17,500),(17,500)])
    h = street.land.h
    distance = abs(np.arange(-24,25))
    h += np.interp(distance, [0, 3.4, 5.1, 10], [.65, .38, .08, 0])
    before = h.copy()
    streets.road_bed(street)
    np.testing.assert_array_equal(h, before)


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
