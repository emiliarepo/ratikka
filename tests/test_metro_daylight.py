"""Read back the daylight pack against the independent six-stop edition and city."""
from base64 import b64decode
from copy import deepcopy
import gzip
import hashlib
import json

import numpy as np
import pytest
from shapely import LineString, Polygon

from compiler.metro import (DAYLIGHT_OUTPUT, EAST_OUTPUT, EXTENDED_OUTPUT, OUTPUT, ROOT,
                            compile_metro, validate)
from compiler.metro_survey import survey


@pytest.fixture(scope='module')
def daylight():
    if not DAYLIGHT_OUTPUT.exists():
        pytest.skip('Run python -m compiler.metro --daylight')
    with gzip.open(DAYLIGHT_OUTPUT) as file:
        data = json.load(file)
    validate(data)
    return data


def test_rebuild_daylight(daylight):
    assert compile_metro(daylight=True) == DAYLIGHT_OUTPUT.read_bytes()


def test_preserved_editions_and_through_service(daylight):
    for path, digest in [
        (OUTPUT, 'a88a8c96a5b7c830f58cd53aeb941936c79e9103fff8675438a8f39f9e520f14'),
        (EXTENDED_OUTPUT, '8ec6f2047d46a87a87108c605c9403f5e4c989bf1b8c937c03b9c58cdbc34268'),
        (EAST_OUTPUT, '4e1302686085dd53f5d6656300a2f64392fe6fb17bb428366f8282ecbda91f05'),
    ]:
        if not path.exists():
            pytest.skip('Build the three, five and six stop packs')
        assert hashlib.sha256(path.read_bytes()).hexdigest() == digest
    with gzip.open(EAST_OUTPUT) as file:
        east = json.load(file)
    assert daylight['stations'][:-1] == east['stations']
    for i, d in enumerate(daylight['directions']):
        section = slice(1, None) if i else slice(None, -1)
        assert len(d['trips']) == 1919
        for trip, old in zip(d['trips'], east['directions'][i]['trips'], strict=True):
            assert dict(trip, arrivals=trip['arrivals'][section], departures=trip['departures'][section]) == old


def test_side_decks_and_street(daylight):
    station = daylight['stations'][-1]
    assert (station['id'], station['fi'], station['sv']) == ('1000107', 'Kalasatama', 'Fiskehamnen')
    assert [entry['id'] for entry in station['entrances']] == ['n1110673069', 'n1721173720']
    for entry in station['entrances']:
        i, x = divmod(entry['x'], 192)
        k, z = divmod(entry['z'], 192)
        with gzip.open(ROOT/f'web/city/tiles/{i}_{k}.rc') as file:
            tile = json.load(file)
        mask = np.unpackbits(np.frombuffer(b64decode(tile['blocked']), 'u1'), bitorder='little')
        assert not any(mask[z*193+x+j] for j in (0, 1, -1, 193, -193))
        assert np.frombuffer(b64decode(tile['h']), '<i2')[z*193+x]/100 == entry['y']
    for i, d in enumerate(daylight['directions']):
        call = d['stops'][0 if i else -1]
        assert (call['code'], call['stopId']) == [('H0027', '1100601'), ('H0026', '1100602')][i]
        deck = Polygon(np.array(station['platforms'][i])[:, [0, 2]])
        rail = LineString(np.array(d['points'])[:, [1, 3]])
        for offset in daylight['train']['doors']:
            for jamb in (-.65, .65):
                assert rail.interpolate(call['s']+offset+jamb).distance(deck) == pytest.approx(1.68, abs=.001)


def test_seams_and_envelopes(daylight):
    report = survey(daylight)
    assert report['bodyGap'] > .25
    for i, name in enumerate('EW'):
        m = report[name]
        assert m['seconds'] == [{60: 470, 120: 1449}, {60: 203, 120: 1716}][i]
        assert m['borePeakGrade'] < .032 and m['outsidePeakGrade'] < (.0382 if i else .032)
        assert m['planError'] < .032 and m['railHeightError'] < .003
        assert m['bodyDeckGap'] > .03 and m['surfaceRailMargin'] > .38 and m['boreRoofMargin'] > 2
        assert all(-6 < s < -1 for s in m['portalTerrain'])
    assert report['W']['cutMeanGrade'] > .032


def test_reject_wrong_deck_or_boundary(daylight):
    bad = deepcopy(daylight)
    bad['stations'][-1]['entrances'][0]['landings'].reverse()
    with pytest.raises(ValueError, match='side transfers'):
        validate(bad)
    bad = deepcopy(daylight)
    bad['directions'][1]['surface'][1] += 2
    with pytest.raises(ValueError, match='daylight boundary'):
        validate(bad)
