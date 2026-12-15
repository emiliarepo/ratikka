"""Regression checks against the pinned central import and the prepared city."""
from base64 import b64decode
from copy import deepcopy
import gzip
import hashlib
import json

import numpy as np
import pytest

from compiler.metro import EXTENDED_OUTPUT, OUTPUT, ROOT, compile_metro, validate


@pytest.fixture(scope='module')
def extended():
    if not EXTENDED_OUTPUT.exists():
        pytest.skip('Run python -m compiler.metro --extended')
    with gzip.open(EXTENDED_OUTPUT) as file:
        data = json.load(file)
    validate(data)
    return data


def test_rebuild_extension(extended):
    assert compile_metro(extended=True) == EXTENDED_OUTPUT.read_bytes()


def test_preserve_central_section(extended):
    if not OUTPUT.exists():
        pytest.skip('Run python -m compiler.metro')
    payload = OUTPUT.read_bytes()
    assert hashlib.sha256(payload).hexdigest() == 'a88a8c96a5b7c830f58cd53aeb941936c79e9103fff8675438a8f39f9e520f14'
    central = json.loads(gzip.decompress(payload))
    assert extended['train'] == central['train']
    for old, new in zip(central['stations'], extended['stations'][1:-1], strict=True):
        assert old['entrances'] == new['entrances']
        np.testing.assert_allclose(old['platform'], new['platform'], atol=.001, rtol=0)
    for old, new in zip(central['directions'], extended['directions'], strict=True):
        for trip, full in zip(old['trips'], new['trips'], strict=True):
            assert trip == dict(full, arrivals=full['arrivals'][1:-1], departures=full['departures'][1:-1])
        shift = new['stops'][1]['s']-old['stops'][0]['s']
        p, q = np.array(old['points']), np.array(new['points'])
        xyz = np.column_stack([np.interp(p[:, 0]+shift, q[:, 0], column) for column in q[:, 1:].T])
        displacement = xyz-p[:, 1:]
        central_track = (p[:, 0] >= old['stops'][0]['s']-60) & (p[:, 0] <= old['stops'][-1]['s']+60)
        assert np.linalg.norm(displacement[central_track], axis=1).max() < .001
        # The old level tails now join sloping approaches with longer smoothing windows.
        assert np.linalg.norm(displacement[:, [0, 2]], axis=1).max() < .3
        assert abs(displacement[:, 1]).max() < 1.4


def test_full_service_and_limits(extended):
    east, west = extended['directions']
    assert [s['id'] for s in extended['stations']] == ['1000101', '1000102', '1000103', '1000104', '1000105']
    assert east['limits'] == [[0, 80], [249.809, 60], [430.193, 60], [1469.702, 70]]
    assert west['limits'] == [[0, 70], [2385.167, 60], [3556.991, 80]]
    for direction, ends, short in (
        (east, [('1201601', 'H0015'), ('1111601', 'H0023')], [0, 1728, 1449, 661]),
        (west, [('1111602', 'H0022'), ('1201602', 'H0014')], [1213, 900, 1222, 503]),
    ):
        stops = direction['stops']
        assert [(s['stopId'], s['code']) for s in (stops[0], stops[-1])] == ends
        assert min(stops[0]['s'], direction['points'][-1][0]-stops[-1]['s']) >= 350
        assert len(direction['trips']) == 1919
        times = np.array([t['departures'] for t in direction['trips']])
        assert (np.diff(times, axis=1) == 60).sum(axis=0).tolist() == short


def test_street_anchors_on_city(extended):
    for station in extended['stations']:
        assert len(station['entrances']) == 2
        for entry in station['entrances']:
            i, x = divmod(entry['x'], 192)
            k, z = divmod(entry['z'], 192)
            with gzip.open(ROOT/f'web/city/tiles/{i}_{k}.rc') as file:
                tile = json.load(file)
            h = np.frombuffer(b64decode(tile['h']), dtype='<i2').reshape(193, 193)
            assert h[z, x]/100 == entry['y']
            blocked = np.unpackbits(np.frombuffer(b64decode(tile['blocked']), dtype='u1'), bitorder='little')
            for dx, dz in ((0, 0), (1, 0), (-1, 0), (0, 1), (0, -1)):
                assert 0 <= x+dx <= 192 and 0 <= z+dz <= 192
                assert not blocked[(z+dz)*193+x+dx]


@pytest.mark.parametrize('index', [0, 1])
def test_reject_outer_platform_and_chronology_errors(extended, index):
    broken = deepcopy(extended)
    direction = broken['directions'][index]
    stop = direction['stops'][0]
    station = next(s for s in broken['stations'] if s['id'] == stop['station'])
    station['platform'][2*index][1] += .02
    with pytest.raises(ValueError):
        validate(broken)
    station['platform'][2*index][1] -= .02
    direction['trips'].reverse()
    with pytest.raises(ValueError):
        validate(broken)


def test_tunnel_below_city(extended):
    heights = {}
    for direction in extended['directions']:
        for _, x, rail, z in direction['points']:
            i, u = divmod(round(x), 192)
            k, v = divmod(round(z), 192)
            if (i, k) not in heights:
                with gzip.open(ROOT/f'web/city/tiles/{i}_{k}.rc') as file:
                    heights[i, k] = np.frombuffer(b64decode(json.load(file)['h']), dtype='<i2').reshape(193, 193)
            assert heights[i, k][v, u]/100-rail > 20
