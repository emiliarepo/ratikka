"""District architectural profile classification checks."""
from compiler.districts import DISTRICT_PROFILES, ORDERED_DISTRICTS, classify_district


def test_representative_helsinki_districts():
    cases = [
        (300, 200, {'kind': 'classic', 'year': 1905, 'floors': 5}, 'central'),
        (400, -1200, {'kind': 'jugend', 'year': 1928, 'floors': 6}, 'kallio'),
        (700, -2800, {'kind': 'timber', 'year': 1925, 'floors': 3}, 'vallila'),
        (-600, -3000, {'kind': 'office', 'year': 1978, 'floors': 8}, 'pasila'),
        (1650, -1100, {'kind': 'modern', 'year': 2022, 'floors': 7}, 'harbour'),
        (-1800, 1200, {'kind': 'waterfront', 'year': 2019, 'floors': 6}, 'harbour'),
        (-6500, 100, {'kind': 'campus', 'year': 1966, 'floors': 4}, 'otaniemi'),
        (5200, 600, {'kind': 'apartment', 'year': 1974, 'floors': 3}, 'laajasalo'),
    ]
    for x, z, kwargs, expected in cases:
        assert classify_district(x, z, **kwargs) == expected


def test_all_ordered_districts_have_distinct_window_styles():
    assert set(ORDERED_DISTRICTS) == set(DISTRICT_PROFILES.keys())
    styles = [DISTRICT_PROFILES[d].window_style for d in ORDERED_DISTRICTS]
    assert len(styles) == len(set(styles))


def test_fallback_classification_outside_boxes():
    assert classify_district(20000, 20000, kind='campus') == 'otaniemi'
    assert classify_district(20000, 20000, kind='office') == 'pasila'
    assert classify_district(20000, 20000, kind='timber') == 'vallila'
    assert classify_district(20000, 20000, kind='jugend') == 'central'
    assert classify_district(20000, 20000, kind='apartment', floors=2) == 'laajasalo'
    assert classify_district(20000, 20000, sompa=True) == 'harbour'
