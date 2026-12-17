"""Rail-only audits for the private 11- and 12-stop West Metro prototypes."""
import gzip
import hashlib
import json
import os
from pathlib import Path

import numpy as np
import pytest
import shapely as sh

from compiler.metro import CACHE, ROOT, TRAIN, validate
from qa.metro_tapiola import berth, source


def packed(name):
    file = ROOT/f'.local/metro-{name}/metro.rc'
    if not file.exists():
        pytest.skip(f'Build python -m compiler.metro --west {name}')
    with gzip.open(file) as data:
        return json.load(data)


@pytest.mark.parametrize('name,count', [('keilaniemi',1), ('aalto',2)])
def test_extension_retains_ten_existing_calls(name, count):
    original = packed('koivusaari')
    candidate = packed(name)
    validate(candidate)
    assert hashlib.sha256((ROOT/'.local/metro-koivusaari/metro.rc').read_bytes()).hexdigest() == (
        'b65439346ef02b6a25dea874063e8db73be4dc296565225b9de0f9e4d9a9b7e1')
    assert [s['id'] for s in candidate['stations'][:count]] == ['2000102','2000101'][-count:]
    assert [s['id'] for s in candidate['stations'][count:]] == [s['id'] for s in original['stations']]
    for new, old in zip(candidate['directions'], original['directions'], strict=True):
        i = new['id']
        previous = slice(count, None) if i == 0 else slice(None, -count)
        old_stops = new['stops'][previous]
        delta = old_stops[0]['s']-old['stops'][0]['s']
        for before, after in zip(old['stops'], old_stops, strict=True):
            assert dict(after, s=before['s']) == before
            assert after['s']-before['s'] == pytest.approx(delta, abs=.0025)
        for before, after in zip(old['trips'], new['trips'], strict=True):
            assert dict(after,arrivals=after['arrivals'][previous],
                        departures=after['departures'][previous]) == before


@pytest.mark.parametrize('name,count', [('keilaniemi',1), ('aalto',2)])
def test_platforms_nominal_jambs_and_estimated_grade(name, count):
    data = packed(name)
    for station in data['stations'][:count]:
        deck = np.asarray(station['platform'])
        expected_level = -16.5 if station['id'] == '2000102' else -20
        assert np.all(deck[:,1] == expected_level)
        assert np.linalg.norm(deck[1,[0,2]]-deck[0,[0,2]]) == pytest.approx(90, abs=.04)
        assert np.linalg.norm(deck[3,[0,2]]-deck[2,[0,2]]) == pytest.approx(90, abs=.04)
        island = sh.Polygon(deck[:, [0,2]])
        for direction in data['directions']:
            stop = next(s for s in direction['stops'] if s['station'] == station['id'])
            samples = np.asarray(direction['points'])
            for jamb in TRAIN['doors']:
                at = stop['s']+jamb
                x,y,z = [np.interp(at,samples[:,0],samples[:,k]) for k in (1,2,3)]
                gap = island.distance(sh.Point(x,z))-TRAIN['width']/2
                assert gap == pytest.approx(.08, abs=.006)
                assert y+TRAIN['floor'] == pytest.approx(deck[0,1], abs=.001)
            assert all(island.contains(sh.Point(e['landing'][0],e['landing'][2])) for e in station['entrances'])
    for direction in data['directions']:
        points = np.asarray(direction['points'])
        start = next(s['s'] for s in direction['stops'] if s['station'] == '1000119')
        span = points[(points[:,0]<=start) if direction['id']==0 else (points[:,0]>=start)]
        assert abs(np.diff(span[:,2])/np.diff(span[:,0])).max() < .032
        assert span[:,2].min() == pytest.approx(-39, abs=.001)


def test_tapiola_floor_plan_analysis_does_not_hide_source_disagreement():
    pbf = CACHE/'osm/Helsinki.osm.pbf'
    if not pbf.exists() or not (ROOT/'web/city/tiles').is_dir():
        pytest.skip('Tapiola requires the pinned OSM and expanded city')
    _, _, ways = source(pbf)
    findings = berth(ways)
    assert findings['platformLength'] == 90
    assert min(findings['candidateWidth']) > 16
    assert max(findings['candidateWidth']) < 17
    assert max(d['alignmentError'] for d in findings['directions']) < .2
    assert all(min(d['oldPlatformEndErrors']) > 4 for d in findings['directions'])
    assert all(d['minimumRoofCover'] > 30 for d in findings['directions'])
    assert not findings['exactWidthFromSource']



def test_aalto_datum_stays_provisional_under_independent_controls():
    import rasterio

    from qa.metro_aalto_levels import inspect

    pbf = CACHE/'osm/Helsinki.osm.pbf'
    terrain = Path(os.environ.get('METRO_TERRAIN', CACHE/'extent/helsinki/raw/terrain.tif'))
    if not pbf.is_file() or not terrain.is_file():
        pytest.skip('Aalto datum QA requires pinned OSM and METRO_TERRAIN')
    with rasterio.open(terrain) as elevation:
        levels = inspect(pbf,elevation)
    assert not levels['datumProven']
    assert 8.5 < levels['n2000RawGround']['B door'] < 9
    assert 0 < levels['bDoorResidualIfN60'] < .35
    assert abs(levels['aLowerAt30DesignExtra']) < 1
    assert levels['aLowerAt30OldExtra'] > 6
    assert 24 < levels['platformDepthDesignMinMedianMax'][1] < 27
    assert levels['platformDepthOldMinMedianMax'][1] > 28
    assert levels['roofClearanceMinAtWorstPlusHalfMetre'] > 20
