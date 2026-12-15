"""Contract checks for the optional, locally built metro corridor."""
from copy import deepcopy
import gzip
import json

import numpy as np
import pytest
from shapely import LineString, Point, Polygon

from compiler.metro import OUTPUT, compile_metro, validate


@pytest.fixture(scope='module')
def metro():
    if not OUTPUT.exists():
        pytest.skip('Build the pinned corridor with python -m compiler.metro')
    data = json.loads(gzip.decompress(OUTPUT.read_bytes()))
    validate(data)
    return data


def test_rebuild_is_identical(metro):
    assert compile_metro() == OUTPUT.read_bytes()


def test_through_service(metro):
    assert metro['week'] == '2026-12-14'
    assert [(s['fi'], s['sv']) for s in metro['stations']] == [
        ('Kamppi', 'Kampen'), ('Rautatientori', 'Järnvägstorget'),
        ('Helsingin yliopisto', 'H:fors universitet')]
    east, west = metro['directions']
    assert [s['code'] for s in east['stops']] == ['H0017', 'H0019', 'H0021']
    assert [s['code'] for s in west['stops']] == ['H0020', 'H0018', 'H0016']
    assert east['trips'][0]['departures'] == [19080, 19140, 19200]
    assert len(east['trips']) == len(west['trips']) == 1919
    assert sum(' ' in t['id'] for d in (east, west) for t in d['trips']) == 154
    assert {(t['line'], t['fi'], t['sv']) for d in (east, west) for t in d['trips']} == {
        ('M1', 'Kivenlahti', 'Stensvik'), ('M1', 'Vuosaari', 'Nordsjö'),
        ('M2', 'Tapiola', 'Hagalund'), ('M2', 'Mellunmäki', 'Mellungsbacka')}


def test_train_fits_both_edges(metro):
    assert metro['train']['length'] == 88.22
    assert len(metro['train']['doors']) == 12
    for station, height in zip(metro['stations'], [-15, -22, -22]):
        island = Polygon(np.array(station['platform'])[:, [0, 2]])
        assert len(station['entrances']) == 2
        for direction in metro['directions']:
            stop = next(c for c in direction['stops'] if c['station'] == station['id'])
            samples = np.array(direction['points'])
            path = LineString(samples[:, [1, 3]])
            for offset in np.linspace(-44.11, 44.11, 91):
                s = stop['s']+offset
                assert path.interpolate(s).distance(island) == pytest.approx(1.68, abs=.002)
                assert np.interp(s, samples[:, 0], samples[:, 2]) == pytest.approx(height-1.1)
            for entry in station['entrances']:
                x, y, z = entry['landing']
                assert y == height and island.buffer(-3).contains(Point(x, z))


def test_reject_broken_service_and_displaced_island(metro):
    broken = deepcopy(metro)
    broken['directions'][0]['trips'][0]['departures'][1] += 180
    with pytest.raises(ValueError):
        validate(broken)
    broken = deepcopy(metro)
    for point in broken['stations'][0]['platform']:
        point[0] += 1
    with pytest.raises(ValueError):
        validate(broken)
