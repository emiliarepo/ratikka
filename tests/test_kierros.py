"""Geometry, timetable and city evidence for the 2/3 through service."""
import hashlib
import json

import numpy as np
import pytest
from shapely import LineString, Point
from shapely.ops import substring

from compiler import kierros, rail
from compiler.geo import CACHE, read, xz


def test_cycle():
    assert kierros.turns({'other': 1}) == {
        'other': 1,
        '2-0': dict(to='2-1', reverse=False),
        '2-1': dict(to='3-0', reverse=False),
        '3-0': dict(to='3-1', reverse=False, connector=True),
        '3-1': dict(to='2-0', reverse=False),
    }


def test_reject_gap_and_reverse():
    a = LineString([(0, 0), (10, 0)])
    for b in (LineString([(10.1, 0), (20, 0)]), a.reverse()):
        with pytest.raises(ValueError, match='misdirected'):
            kierros._check_join(a, b)


@pytest.fixture(scope='module')
def circuit():
    # Measure the source projection here, before the physical kerb adjustment.
    # test_kolmonen checks the final boarding stations separately.
    real_south = rail.SOUTH
    if not all((CACHE/'rails'/f).exists() for f in ('routes.json', 'tracks.geojson')):
        pytest.skip('Requires local matched rails')
    services = read(CACHE/'rails/routes.json')['routes']
    try:
        rail.SOUTH = False
        routes = kierros.routes(services)
    finally:
        rail.SOUTH = real_south
    assert len(services['3-0']['stops']) == 26
    assert services['3-0']['points'][-1] != services['3-1']['points'][0]
    return routes


def test_mapped_markers(circuit):
    shared = {}
    for key, first, last in zip(kierros.ORDER, [58.105, 59.906, 60.104, 57.623],
                                [6714.965, 6322.259, 8722.689, 8572.332]):
        r = circuit[key]
        assert r.line.is_simple
        assert r.lead == pytest.approx(65)
        assert r.stops[0]['s'] == pytest.approx(first, abs=.002)
        assert r.stops[-1]['s'] == pytest.approx(last, abs=.002)
        assert np.min(np.linalg.norm(np.diff(r.xy, axis=0), axis=1)) > .99
        for stop in r.stops:
            s = stop['s']
            assert 17 <= s <= r.line.length-17
            p = r.line.interpolate(s)
            assert p.distance(shared.setdefault(stop['code'], p)) < .002
    a = circuit['3-0']
    assert [s['code'] for s in a.stops[-2:]] == ['H0137', 'H0132']
    assert a.stops[-1]['s']-a.stops[-2]['s'] == pytest.approx(152.227, abs=.002)
    assert 151 <= a.loop.sum() <= 153


def test_week(circuit):
    if not (CACHE/'hsl/schedule.json').exists():
        pytest.skip('Requires HSL service week')
    schedule = read(CACHE/'hsl/schedule.json')
    lines = read(CACHE/'hsl/lines.json')
    assert lines['week'] == schedule['week'] == '2026-12-14'
    for key, calls, runs in zip(kierros.ORDER, (18, 17, 26, 25), (709, 704, 710, 701)):
        shape = lines['routes'][key]
        route = circuit[key]
        assert route.props['shape_id'] == shape['shape_id']
        assert [p['id'] for p in route.stops[:calls]] == [p['id'] for p in shape['stops']]
        assert len(route.stops) == calls + (key == '3-0')
        assert len(schedule['routes'][key]) == runs
        assert all(len(t['arrivals']) == len(t['departures']) == calls
                   for t in schedule['routes'][key])


def test_etela_platforms(circuit):
    path = CACHE/'etela/osm/features.jsonl'
    if not path.exists():
        pytest.skip('Requires southern city extract')
    with (CACHE/'rails/routes.json').open('rb') as f:
        assert hashlib.file_digest(f, 'sha256').hexdigest() == read(CACHE/'etela/audit.json')['route_sha256']
    targets = {'w28588838': ('2-0', 0), 'w37700354': ('2-1', 0),
               'w28588839': ('3-0', 0), 'w28549556': ('3-0', -2), 'w710877423': ('3-1', 0)}
    with path.open() as f:
        for line in f:
            if '"platform"' not in line:
                continue
            way, tags, coords = json.loads(line)[:3]
            if way not in targets:
                continue
            assert tags['public_transport'] == 'platform'
            key, i = targets.pop(way)
            r = circuit[key]
            s = r.stops[i]['s']
            rail = substring(r.line, s-50, s+50)
            edge = LineString(xz(coords))
            assert 1 < rail.distance(edge) < 3
            along = [rail.project(Point(p))-50 for p in edge.coords]
            assert min(along) < -7 and max(along) > 7
    assert not targets


def test_reject_broken_loop(circuit):
    tracks = read(CACHE/'rails/tracks.geojson')
    loop = next(f for f in tracks['features'] if f['properties']['id'] == 327000231)
    loop['geometry']['coordinates'].reverse()
    with pytest.raises(ValueError, match='Disconnected Kuusitie'):
        kierros.routes(read(CACHE/'rails/routes.json')['routes'], tracks)
