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


def test_tapiola_turnback_plan_enforces_articulated_clearance():
    from qa.metro_tapiola_turnback import geometry

    pbf = CACHE/'osm/Helsinki.osm.pbf'
    if not pbf.is_file():
        pytest.skip('Tapiola turnback requires the pinned OSM')
    result = geometry(pbf)
    assert 'no y values' in result['coordinates']
    assert result['status'] == 'plan-only-unverified-height-no-public-access'
    assert result['facts']['westSwitchFromBerth'] == pytest.approx(161.82, abs=.05)
    assert result['facts']['eastSwitchFromBerth'] == pytest.approx(190.93, abs=.05)
    assert result['facts']['behindFork'] > 20
    assert result['facts']['aheadOfBuffer'] > 189
    assert result['clearance']['entryAgainstEntireEast'] > 3.2
    assert result['clearance']['reverseAfterEastRelease'] > 3.5
    # West hold at 315 m has enough chainage to clear the main but
    # scrapes the opposite direction. East moving past 151.3 m has
    # reached its main conflict strip without clearing the acute fork.
    with pytest.raises(ValueError, match='articulated envelopes'):
        geometry(pbf,west_wait=315.)
    with pytest.raises(ValueError, match='articulated envelopes'):
        geometry(pbf,east_release=155.)


def test_tapiola_section_is_informative_not_a_national_datum():
    from qa.metro_tapiola_levels import section

    bounds = section()
    assert bounds['platform'][0] < -25 < -24 < -23 < bounds['platform'][2]
    assert -24.2 < bounds['platform'][1] < -23.6
    assert -25.5 < bounds['rail'][1] < -24.5
    assert 1.0 < bounds['platform'][1]-bounds['rail'][1] < 1.4
    assert bounds['mid'][0] < 7.8 < bounds['mid'][2]
    assert bounds['parkingLink'][1] > bounds['platform'][1]+2


def test_tapiola_paired_vertical_profile_screen_does_not_relax_game_grade():
    import rasterio

    from qa.metro_tapiola_levels import inspect

    pbf = CACHE/'osm/Helsinki.osm.pbf'
    terrain = Path(os.environ.get('METRO_TERRAIN', CACHE/'extent/helsinki/raw/terrain.tif'))
    pocket = Path(os.environ.get('TAPIOLA_TERRAIN', CACHE/'extent/raw/L4131H.tif'))
    if not all(p.is_file() for p in (pbf,terrain,pocket)):
        pytest.skip('Tapiola profile QA requires pinned rail and both N2000 terrain controls')
    with rasterio.open(terrain) as city,rasterio.open(pocket) as outside:
        results = inspect(pbf,city,outside)
    assert results['statedVerticalDatum'] is False
    assert results['existingGameGradeLimitPermille'] == 32
    assert results['topology']['commonForkFeasibility'] == pytest.approx([-26.191,-24.609], abs=.01)
    assert results['topology']['hypotheticalMinimumRoofCover'] > 24
    for approach in results['approaches']:
        assert 1680 < approach['centreToCentre'] < 1700
        for opt in approach['candidates'].values():
            assert opt['smoothBlend'][0]['fitsWholeEnvelope']
            assert not opt['smoothBlend'][1]['fitsWholeEnvelope']
            assert opt['genericCubicPeakPermille'][0] > 35


def test_tapiola_on_source_cannot_pack_but_render_berth_is_checked():
    from qa.metro_tapiola_fixture import compile_fixture

    pbf = CACHE/'osm/Helsinki.osm.pbf'
    if not pbf.is_file():
        pytest.skip('Tapiola render fixture requires the pinned OSM')
    fixture = compile_fixture(pbf)
    assert fixture['schema'] == 'ratikka:tapiola-render-only:v1'
    assert not fixture['playable'] and not fixture['geometryAcceptedForRuntime']
    assert 'version' not in fixture and 'directions' not in fixture
    assert fixture['stationFixture']['entrances'] == []
    gate = fixture['refusal']
    assert gate['requiredMappedResidualMetres'] == 3.5
    assert [s['bestStraightResidualMetres'] for s in gate['stationFit']] == pytest.approx([8.128,5.069],abs=.01)
    assert all(s['anyOrientationEvenAtMinimumRadiusLowerBoundMetres']>4.5 for s in gate['stationFit'])
    for c in fixture['fitChecks']:
        assert c['testedJambs']==72
        assert c['doorGapRangeMetres']==pytest.approx([.08,.08],abs=.001)
    assert all(h['islandEdgeMarginMetres']>5 for h in fixture['hallAnchors'].values())


def test_tapiola_foot_and_feed_controls_do_not_register_a_station():
    from qa.metro_tapiola_endpoints import inspect

    pbf,feed = CACHE/'osm/Helsinki.osm.pbf', CACHE/'hsl/hsl.zip'
    if not pbf.is_file() or not feed.is_file():
        pytest.skip('Tapiola independent-control audit requires pinned OSM and HSL')
    evidence = inspect(pbf,feed)
    assert 'no playable pack' in evidence['status']
    assert evidence['reusedFootNodeIds'] == [4683865933,4683865912]
    assert evidence['bankFeet'] == [[559493968],[559493968,474426739]]
    assert not evidence['gtfsIncludesPathways']
    maps = evidence['schematics']
    assert not maps['metricGeoregistration']
    assert maps['hslFigurativeProjectionAtNominal90m'][1] < 70
    assert maps['adTreadOrApronAtNominal90m'][0] < 79.87 < maps['adTreadOrApronAtNominal90m'][1]
    assert maps['adLowerTreadGlyphWidths'] == [252.,253.]
    assert maps['osmLowerWayLengthMetres'] == pytest.approx([14.062,16.583],abs=.004)
    for record in evidence['byDirection']:
        assert 10.1 < record['footOnlyUncertaintyMetres'] < 10.2
        assert record['maxCentreOffsetIfFeetAnywhere'] > record['cappedDoorCentreInterval'][1]
        assert 1.3 < record['adApparentCentreIntervalIfDiagramScaled'][1] < 1.4
        assert record['gtfsLocationType'] == '0'
        assert -26 < record['gtfsAlongTrackFromCandidate'] < -24
        assert record['osmGtfsDistance'] > 12
