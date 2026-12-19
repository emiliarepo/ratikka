"""Matinkylä supplement against the pinned sources and 16-station city."""
from collections import Counter
import gzip
import json
import os
from pathlib import Path

import numpy as np
import pytest
from shapely import LineString, Point, Polygon

from compiler.metro import CACHE, TRAIN
from compiler.metro_west_extension import compile_west_extension, service_patterns


@pytest.fixture(scope='module')
def extension():
    local = Path(os.environ.get('METRO_LOCAL', CACHE.parent))
    city = local/'geometry20/metro.rc'
    if 'METRO_LOCAL' not in os.environ and not city.exists():
        pytest.skip('Set METRO_LOCAL to the directory containing geometry20 and sources')
    with gzip.open(city) as file:
        pack = json.load(file)
    before = json.dumps(pack)
    plan = compile_west_extension(pack, local/'sources')
    assert json.dumps(pack) == before
    assert plan['week'] == pack['week']
    assert [t['id'] for t in plan['tracks']] == [0, 1]
    return pack, plan


def test_directed_splice_and_platforms(extension):
    pack, plan = extension
    tracks = plan['tracks']
    axes = []
    for i, track in enumerate(tracks):
        route = pack['directions'][i]
        points = np.asarray(track['points'])
        assert points.shape[1] == 4
        assert abs(np.diff(points[:, 2])/np.diff(points[:, 0])).max() < .032
        lengths = np.linalg.norm(np.diff(points[:, [1, 3]], axis=0), axis=1)
        assert np.diff(points[:, 0]) == pytest.approx(lengths, abs=.00003)
        old = np.asarray(route['points'])
        assert np.array_equal(points[i-1], old[-i])
        joined = np.vstack((old[-2:], points[1:])) if i else np.vstack((points[:-1], old[:2]))
        delta = np.diff(joined[:, [1, 3]], axis=0)
        unit = delta / np.linalg.norm(delta, axis=1)[:, None]
        assert unit[-1 if not i else 0] == pytest.approx(unit[-2 if not i else 1], abs=.00001)
        spacing = (joined[2:, 0]-joined[:-2, 0])/2
        assert (np.linalg.norm(np.diff(unit, axis=0), axis=1)/spacing).max() < 1/190
        stops = track['stops']
        assert abs(stops[i-1]['s']-route['stops'][-i]['s']) == pytest.approx((1256.75, 1244.29)[i], abs=.1)
        assert abs(stops[-i]['s']-points[-i, 0]) >= 350
        axes.append(LineString(points[:, [1, 3]]))
        assert [station['fi'] for station in plan['stations']] == ['Matinkylä', 'Niittykumpu', 'Urheilupuisto']
        for station, stop in zip(plan['stations'], stops[::-1] if i else stops, strict=True):
            assert stop['station'] == station['id'] and stop['side'] == 'left'
            deck = np.array(station['platform'])
            assert np.all(deck[:, 1] == (-25 if station['fi'] == 'Niittykumpu' else -20))
            island = Polygon(deck[:, [0, 2]])
            assert island.is_valid and island.area > 90*13
            assert axes[i].distance(island) > TRAIN['width']/2
            edge = deck[2*i:2*i+2, [0, 2]]
            assert np.linalg.norm(edge[1]-edge[0]) == pytest.approx(90, abs=.001)
            for door in TRAIN['doors']:
                for offset in (-TRAIN['doorWidth']/2, TRAIN['doorWidth']/2):
                    s = stop['s']+door+offset
                    x, y, z = [np.interp(s, points[:, 0], points[:, k]) for k in (1, 2, 3)]
                    assert y+TRAIN['floor'] == pytest.approx(deck[0, 1], abs=.001)
                    assert island.distance(Point(x, z))-TRAIN['width']/2 == pytest.approx(.08, abs=.001)
                    # Local z increases south. Check left relative to the moving train.
                    dx, dz = [np.interp(s+1, points[:, 0], points[:, k])-v
                              for k, v in ((1, x), (3, z))]
                    assert dz*(island.centroid.x-x)-dx*(island.centroid.y-z) > 0
    assert axes[0].distance(axes[1]) > TRAIN['width']


def test_through_trips_and_turnbacks(extension):
    pack, plan = extension
    tracks = plan['tracks']
    for i, track in enumerate(tracks):
        old = {(t['date'], t['id']): t for t in pack['directions'][i]['trips']}
        assert len({pattern['sourceStopIds'] for pattern in track['patterns']}) == 3
        counts = Counter()
        for pattern in track['patterns']:
            stops = pattern['stops']
            for trip in pattern['trips']:
                previous = old.pop((trip['date'], trip['id']))
                counts[trip['tapiolaCall']] += 1
                if trip['tapiolaCall'] != 'through':
                    assert stops == pack['directions'][i]['stops']
                    assert trip == previous
                    continue
                assert len(stops) == len(trip['arrivals']) == len(trip['departures']) == 19
                added = stops[-3:] if i else stops[:3]
                assert added == track['stops']
                expected = ['2214602', '2214604', '2314602'] if i else ['2314601', '2214603', '2214601']
                assert [s['stopId'] for s in added] == expected
                assert all(a['s'] < b['s'] for a, b in zip(stops, stops[1:]))
                for j, times in enumerate(((120,), (60, 120), (120, 180)), start=0):
                    k = -4+j if i else 2-j
                    assert trip['arrivals'][k+1]-trip['departures'][k] in times
                trunk = slice(None, -3) if i else slice(3, None)
                assert dict(trip, arrivals=trip['arrivals'][trunk], departures=trip['departures'][trunk]) == previous
        assert not old
        assert counts == {'through': 1043, ('drop-off only' if i else 'pick-up only'): 876}


def test_turnback_cannot_claim_a_through_call():
    ids = tuple(map(str, range(16)))
    stops = [dict(stopId=k, station='2000103' if k == '0' else k) for k in ids]
    run = dict(date='2026-12-14', id='short', arrivals=list(range(16)), departures=list(range(16)))
    route = dict(id=0, stops=stops, trips=[dict(run, tapiolaCall='pick-up only')])
    patterns = {ids: dict(direction=0, calls=stops, runs=[run])}
    assert service_patterns(route, patterns, []) == [
        dict(sourceStopIds=ids, stops=stops, trips=route['trips'])]
    route['trips'][0]['tapiolaCall'] = 'through'
    with pytest.raises(ValueError):
        service_patterns(route, patterns, [])
