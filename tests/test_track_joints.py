"""CPU checks for bounded joint repairs, independent of elevation and city tiles."""
import numpy as np
import pytest
import shapely as sh
from scipy.spatial import cKDTree

from compiler import arabia, track_joints, ysi
from compiler.geo import CACHE, points_at, read


def corner(angle=.125):
    heading = np.r_[np.zeros(22), np.full(22, angle)]
    return np.vstack(([0., 0.], np.cumsum(np.column_stack((np.cos(heading), np.sin(heading))), axis=0)))


def test_local_and_reversible(monkeypatch):
    monkeypatch.setattr(track_joints, '_switches', lambda: cKDTree([[500, 500]]))
    a = corner()
    s = np.arange(len(a))
    b = track_joints.repair(s, a, [])
    assert 0 < np.linalg.norm(a-b, axis=1).max() < .22
    assert np.array_equal(a[:14], b[:14]) and np.array_equal(a[-14:], b[-14:])
    assert np.max(abs(np.linalg.norm(np.diff(b, axis=0), axis=1)-1)) < .005
    assert np.array_equal(b.round(4), track_joints.repair(s, a[::-1], [])[::-1].round(4))
    assert np.array_equal(b, track_joints.repair(s, b, []))


def test_keep_uncertain_joins(monkeypatch):
    a = corner()
    s = np.arange(len(a))
    monkeypatch.setattr(track_joints, '_switches', lambda: cKDTree([a[19]]))
    assert np.array_equal(a, track_joints.repair(s, a, []))
    monkeypatch.setattr(track_joints, '_switches', lambda: cKDTree([[500, 500]]))
    assert np.array_equal(a, track_joints.repair(s, a, [25]))
    for raw in (corner(.4), corner(.03), a[17:], a * 2):
        assert np.array_equal(raw, track_joints.repair(s[:len(raw)], raw, []))


def test_matched_joints():
    if not (CACHE/'rails/routes.json').exists():
        pytest.skip('Needs matched rails')
    service = read(CACHE/'rails/routes.json')['routes']
    routes = {**ysi.routes(service), **arabia.routes(service)}
    expected = {'7-0': [2169, 8558], '7-1': [6884, 9097], '9-0': [1088, 2718, 7676],
                '9-1': [2331], '8-0': [83], '8-1': [5967]}
    for key, route in routes.items():
        raw = points_at(route.line, route.station)
        delta = np.linalg.norm(route.xy-raw, axis=1)
        assert delta.max() < .22
        touched = np.flatnonzero(delta)
        groups = np.split(touched, np.flatnonzero(np.diff(touched) > 1)+1)
        assert [int(g.mean()) for g in groups if len(g)] == expected.get(key, [])
        for group in groups:
            assert len(group) <= 31
        if key in expected:
            turn, curvature = track_joints._measure(route.xy.round(4), route.station[1])
            assert turn.max() < .1 and curvature.max() < 1/14
    # Compare perpendicular distances, since each service has its own metre grid.
    for a, i, b, j in [('7-0', 2169, '9-0', 2718), ('8-0', 83, '8-1', 5967)]:
        points = sh.points(routes[a].xy[i-8:i+9])
        rail = sh.LineString(routes[b].xy[j-11:j+12])
        assert sh.distance(points, rail).max() < .011
