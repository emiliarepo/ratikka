import numpy as np
import pytest
from shapely import LineString

from qa.terrain_sections import sections


def test_parallel_drop_is_visible_even_with_level_centre():
    line = LineString([(-8, -3), (2, -3)])
    for way in (line, line.reverse()):
        report = sections(way, lambda p: np.where(p[:, 1] < -5, 1920, 3200))
        assert report['centre_range_m'] == [32, 32]
        assert report['max_along_step_m'] == 0
        assert report['max_across_step_m'] == 12.8
        assert report['sections_over_1m'] == report['sections'] == 11


def test_climb_and_distant_wall_stay_out_of_cross_slope_count():
    line = LineString([(0, 0), (0, 9.5)])
    report = sections(line, lambda p: 10*p[:, 1] + 800*(p[:, 0] > 5))
    assert report['centre_range_m'] == [0, .95]
    assert report['max_along_step_m'] == .1
    assert report['sections_over_1m'] == report['max_across_step_m'] == 0


def test_missing_shoulder_is_not_a_clean_section():
    with pytest.raises(ValueError, match='Missing terrain'):
        sections(LineString([(1, 0), (3, 0)]), lambda p: np.where(p[:, 1] == 5, np.nan, 0))


def test_mapped_bridge_and_packed_deck_are_distinct(tmp_path, monkeypatch):
    from compiler.geo import pack
    from qa import terrain_sections

    class FlatCity:
        def __init__(self, path):
            pass

        def sample(self, points):
            return np.zeros(len(points)), None

    monkeypatch.setattr(terrain_sections, 'PackedCity', FlatCity)
    pack(tmp_path/'paths.rc', dict(crossings=[dict(way='w10', members=['w1'])]))
    source = tmp_path/'features.jsonl'
    source.write_text(''.join(
        f'["w{i}",{{"bridge":"yes"}},[[25497000,6673000],[25497010,6673000]]]\n'
        for i in (1, 2)))
    report = terrain_sections.audit(tmp_path, source, ['w1', 'w2'])
    assert report['w1']['crossing'] == 'w10'
    assert report['w2']['crossing'] is None
    assert report['w2']['tags'] == {'bridge': 'yes'}
    with pytest.raises(ValueError, match='w3'):
        terrain_sections.audit(tmp_path, source, ['w3'])
