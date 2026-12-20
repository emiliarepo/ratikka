"""Offline Kivenlahti splice against the pinned Matinkylä supplement."""
import json
import os
from pathlib import Path

import numpy as np
import pytest
from shapely import LineString, Point, Polygon

from compiler.metro import CACHE, TRAIN
from compiler.metro_kivenlahti import compile_kivenlahti, extend_patterns


@pytest.fixture(scope='module')
def extension():
    if 'MATINKYLA_JSON' not in os.environ:
        pytest.skip('Set MATINKYLA_JSON to the pinned Matinkylä supplement')
    raw = Path(os.environ['MATINKYLA_JSON']).read_bytes()
    base = json.loads(raw)
    plan = compile_kivenlahti(base, Path(os.environ.get('METRO_LOCAL', CACHE.parent))/'sources')
    assert base == json.loads(raw)
    assert plan['week'] == base['week']
    return base, json.loads(json.dumps(plan, allow_nan=False))


def test_berths_and_continuations(extension):
    base, plan = extension
    assert [s['fi'] for s in plan['stations']] == ['Kivenlahti', 'Espoonlahti', 'Soukka', 'Kaitaa', 'Finnoo']
    axes = []
    for i, track in enumerate(plan['tracks']):
        points = np.asarray(track['points'])
        old = np.asarray(base['tracks'][i]['points'])
        assert np.array_equal(points[i-1], old[-i])
        joined = np.vstack((old[-2:], points[1:])) if i else np.vstack((points[:-1], old[:2]))
        delta = np.diff(joined[:, 1::2], axis=0)
        lengths = np.linalg.norm(delta, axis=1)
        assert np.diff(joined[:, 0]) == pytest.approx(lengths, abs=.00003)
        unit = delta/lengths[:, None]
        assert max(np.linalg.norm(np.diff(unit, axis=0), axis=1)*2/(lengths[:-1]+lengths[1:])) < 1/190
        assert max(abs(np.diff(joined[:, 2]))/lengths) < .032
        assert abs(points[-i, 0]-track['stops'][-i]['s']) >= 350
        axes.append(LineString(points[:, 1::2]))
        stops = track['stops'][::-1] if i else track['stops']
        levels = [-24, -13.5, -13.7, -14.7, -35.7]
        for station, stop, level in zip(plan['stations'], stops, levels, strict=True):
            assert stop['station'] == station['id'] and stop['side'] == 'left'
            deck = np.array(station['platform'])
            assert np.all(deck[:, 1] == level)
            island = Polygon(deck[:, ::2])
            assert island.is_valid
            for door in TRAIN['doors']:
                for jamb in (-.65, .65):
                    s = stop['s']+door+jamb
                    x, y, z = [np.interp(s, points[:, 0], points[:, k]) for k in (1, 2, 3)]
                    assert y+TRAIN['floor'] == pytest.approx(level, abs=.001)
                    assert island.distance(Point(x, z))-TRAIN['width']/2 == pytest.approx(.08, abs=.001)
                    dx, dz = [np.interp(s+1, points[:, 0], points[:, k])-v for k, v in ((1, x), (3, z))]
                    assert dz*(island.centroid.x-x) > dx*(island.centroid.y-z)
    assert axes[0].distance(axes[1]) > TRAIN['width']


def test_all_dated_patterns(extension):
    base, plan = extension
    for i, track in enumerate(plan['tracks']):
        patterns = track['patterns']
        assert sorted(len(p['trips']) for p in patterns) == ([67, 876, 976], [87, 876, 956])[i]
        for old, new in zip(base['tracks'][i]['patterns'], patterns, strict=True):
            assert old['sourceStopIds'] == new['sourceStopIds']
            if len(old['stops']) == 16:
                assert old == new
                continue
            assert len(new['stops']) == 24
            assert new['stops'][-i]['stopId'] == ('2413601', '2413602')[i]
            assert all(a['s'] < b['s'] for a, b in zip(new['stops'], new['stops'][1:]))
            keep = slice(None, -5) if i else slice(5, None)
            assert new['stops'][keep] == old['stops']
            for prior, trip in zip(old['trips'], new['trips'], strict=True):
                assert len(trip['arrivals']) == len(trip['departures']) == 24
                assert dict(trip, arrivals=trip['arrivals'][keep], departures=trip['departures'][keep]) == prior


def test_rejects_wrong_platform_or_time():
    calls = [dict(stopId='a', station='2000106', code='E0012')]
    extra = [dict(stopId='b', station='2000107', code='E0014')]
    run = dict(date='2026-12-14', id='trip', arrivals=[100, 220], departures=[100, 220])
    trip = dict(run, arrivals=[100], departures=[100], tapiolaCall='through')
    route = dict(id=1, patterns=[dict(sourceStopIds=['a', 'b'], stops=calls, trips=[trip])])
    feed = {('a', 'b'): dict(direction=1, calls=calls+extra, runs=[run])}
    assert extend_patterns(route, feed, extra)[0]['trips'][0]['arrivals'] == [100, 220]
    with pytest.raises(ValueError):
        extend_patterns(route, feed, [dict(extra[0], code='E0013')])
    trip['arrivals'][0] += 1
    with pytest.raises(ValueError):
        extend_patterns(route, feed, extra)
