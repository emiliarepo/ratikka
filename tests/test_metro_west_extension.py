"""Plan-only west extension against the pinned sources and 16-station city."""
from collections import Counter
import gzip
import json
import os
from pathlib import Path

import numpy as np
import pytest
from shapely import LineString, Polygon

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
    assert not plan['playable']
    assert [t['id'] for t in plan['tracks']] == [0, 1]
    return pack, plan['tracks']


def test_directed_splice_and_platforms(extension):
    pack, tracks = extension
    axes = []
    for i, track in enumerate(tracks):
        route = pack['directions'][i]
        points = np.asarray(track['points'])
        assert points.shape[1] == 3
        assert np.diff(points[:, 0]) == pytest.approx(np.linalg.norm(np.diff(points[:, 1:], axis=0), axis=1))
        old = np.asarray(route['points'])[:, [0, 1, 3]]
        assert np.array_equal(points[i-1], old[-i])
        joined = np.vstack((old[-2:], points[1:])) if i else np.vstack((points[:-1], old[:2]))
        delta = np.diff(joined[:, 1:], axis=0)
        unit = delta / np.linalg.norm(delta, axis=1)[:, None]
        assert unit[-1 if not i else 0] == pytest.approx(unit[-2 if not i else 1])
        spacing = (joined[2:, 0]-joined[:-2, 0])/2
        assert (np.linalg.norm(np.diff(unit, axis=0), axis=1)/spacing).max() < 1/190
        assert abs(track['stopS']-route['stops'][-i]['s']) == pytest.approx((1256.75, 1244.29)[i], abs=.1)
        axis = LineString(points[:, 1:])
        axes.append(axis)
        platform = Polygon(track['platform'])
        assert platform.is_valid and platform.exterior.length == pytest.approx((224.632, 224.058)[i], abs=.002)
        assert axis.distance(platform) > TRAIN['width']/2
        assert platform.centroid.x == pytest.approx(-9128, abs=1)
        assert platform.centroid.y == pytest.approx((-536.4, -543.3)[i], abs=1)
        # HSL's 11 Aug 2025 map shows one island, Helsinki on its south side.
        x, z = axis.interpolate(track['stopS']-points[0, 0]).coords[0]
        assert abs(x-platform.centroid.x) < 1
        assert z > platform.bounds[3] if i == 0 else z < platform.bounds[1]
    assert Polygon(tracks[0]['platform']).touches(Polygon(tracks[1]['platform']))
    assert axes[0].distance(axes[1]) > TRAIN['width']


def test_through_trips_and_turnbacks(extension):
    pack, tracks = extension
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
                assert len(stops) == len(trip['arrivals']) == len(trip['departures']) == 17
                assert stops[-i]['station'] == '2000104'
                assert stops[-i]['stopId'] == ('2214601', '2214602')[i]
                assert stops[-i]['s'] == track['stopS']
                assert trip['arrivals'][-1 if i else 1]-trip['departures'][-2 if i else 0] == 120
                trunk = slice(None, -1) if i else slice(1, None)
                assert dict(trip, arrivals=trip['arrivals'][trunk], departures=trip['departures'][trunk]) == previous
        assert not old
        assert counts == {'through': 1043, ('drop-off only' if i else 'pick-up only'): 876}


def test_turnback_cannot_claim_a_through_call():
    ids = tuple(map(str, range(16)))
    stops = [dict(stopId=k, station='2000103' if k == '0' else k) for k in ids]
    run = dict(date='2026-12-14', id='short', arrivals=list(range(16)), departures=list(range(16)))
    route = dict(id=0, stops=stops, trips=[dict(run, tapiolaCall='pick-up only')])
    patterns = {ids: dict(direction=0, calls=stops, runs=[run])}
    assert service_patterns(route, patterns, 'E0007', -900) == [
        dict(sourceStopIds=ids, stops=stops, trips=route['trips'])]
    route['trips'][0]['tapiolaCall'] = 'through'
    with pytest.raises(ValueError):
        service_patterns(route, patterns, 'E0007', -900)
