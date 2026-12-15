"""Line 15 vertical controls, including the two real tunnel groups."""
import numpy as np
import pytest

from compiler.geo import CACHE, compact
from compiler.jokeri import load
from compiler.jokeri_grade import _bounded, _merge, fit, terrain
from qa.jokeri_grade import audit


def test_switch_follows_vertical_curve_between_opposing_tracks():
    from types import SimpleNamespace
    from compiler.jokeri import crossing_heights
    incoming = SimpleNamespace(xy=np.array([[0, 0], [10, 0], [20, 0]]), h=[8., 8.04, 8.])
    outgoing = SimpleNamespace(xy=np.array([[20, 4], [10, 4], [0, 4]]), h=[8., 8.02, 8.])
    line = np.array([[0, 0], [10, 2], [20, 4]])
    heights = crossing_heights(line, np.array([0., 10., 20.]), (incoming, outgoing))
    np.testing.assert_allclose(heights, [8., 8.03, 8.])


def test_variable_grade_bound():
    limits = np.array([.05, .01, .01, .05])
    target = np.array([0., .04, .045, .05, .08])
    np.testing.assert_allclose(_bounded(target, limits), target, atol=1e-12)
    target[2] = 4
    assert np.all(abs(np.diff(_bounded(target, limits))) <= limits + 1e-12)


def test_adjacent_ways_merge_only_within_level():
    assert _merge({'tunnel': [(20, 40, 'w2'), (0, 20, 'w1')],
                   'bridge': [(40, 50, 'w3')]}) == [
        dict(kind='tunnel', start=0, end=40, ways=['w1', 'w2']),
        dict(kind='bridge', start=40, end=50, ways=['w3'])]


@pytest.fixture(scope='module')
def fitted():
    for path in ('osm/Helsinki.osm.pbf', 'rails/network.json', 'rails/routes.json',
                 'hsl/schedule.json', 'extent/helsinki/raw/terrain.tif', 'extent/osm/features.jsonl'):
        if not (CACHE/path).exists():
            pytest.skip(f'Needs {path}')
    profile = load()
    return profile, fit(profile), terrain(profile)


def test_both_running_surfaces(fitted):
    profile, inventory, ground = fitted
    compact(inventory)
    for metrics in audit(*fitted).values():
        assert metrics['max_grade'] < .0502
        assert metrics['max_platform_grade'] < .015
        assert metrics['max_grade_change_per_m'] < .004
        assert metrics['max_nearest_track_difference_m'] < .05
        assert metrics['p95_m'] < .7
    for route in profile.routes.values():
        route.finish()
        np.testing.assert_allclose(route.pose(route.station)[:, 1], route.h)
    for turn in profile.turns().values():
        via = np.array(turn['via'])
        assert np.isfinite(via).all()
        assert abs(np.diff(via[:, 1])).max() < .03


def test_crossing_levels(fitted):
    profile, inventory, ground = fitted
    for key, rows in inventory.items():
        route = profile.routes[key]
        assert all(0 <= row['start'] < row['end'] <= route.line.length for row in rows)
        assert sum(row['kind'] == 'bridge' for row in rows) == 9
        assert sum(row['kind'] == 'underpass' for row in rows) == 10
        tunnels = [row for row in rows if row['kind'] == 'tunnel']
        assert sorted(len(row['ways']) for row in tunnels) == [1, 3]
        for row in tunnels:
            i = np.searchsorted(route.station, (row['start'] + row['end'])/2)
            assert ground[key][i] - route.h[i] > 5
        for way, kind, sign in [('w19854624', 'underpass', -1), ('w30280821', 'lower', 1),
                                ('w691661886' if key == '15-1' else 'w691661900', 'bridge', 1)]:
            row, = [row for row in rows if way in row['ways']]
            assert row['kind'] == kind
            i = np.searchsorted(route.station, (row['start'] + row['end'])/2)
            assert sign * (route.h[i] - ground[key][i]) > 3
