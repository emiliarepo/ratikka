"""X54 doorway, crossing and swept-envelope regression checks."""
import gzip
import json

import numpy as np
import pytest
import shapely as sh

from compiler.geo import CACHE, OUT, xz
from compiler.vitolaiturit import x54_flat_length
from compiler.vehicle_fit import VALMET, X54, boarding, long_routes
from qa.long_trams import survey


def test_straight_jamb_margins():
    route = dict(length=100, points=[[0, 0, 0], [100, 0, 0]])
    stop = dict(s=50, side=1, code='H0411')
    p = dict(start=34, end=66, width=2.5, side=1, points=[[34, 0, 0, 1, 0], [66, 0, 0, 1, 0]])
    assert boarding(route, stop, p, X54)['flatM'] < 0
    assert boarding(route, stop, p, VALMET)['flatM'] > 0
    assert boarding(route, stop, p, X54, x54_flat_length('H0411'))['flatM'] == .092
    assert x54_flat_length('H0148') is None
    assert boarding(route, dict(stop, s=52), p, X54)['landings'] == 4


def test_both_directions_need_actual_usable_edges():
    stops = [dict(s=s, side=1, code=code) for s, code in ((30, 'A'), (80, 'B'))]
    platforms = [dict(code=t['code'], start=t['s']-16, end=t['s']+16, flatLength=30.4,
                      width=2.5, side=1, points=[[t['s']+d, 0, 0, 1, 0] for d in (-16, 16)]) for t in stops]
    routes = {key: dict(length=110, first=30, last=80, points=[[0, 0, 0], [110, 0, 0]],
                        stops=[t.copy() for t in stops]) for key in ('4-0', '4-1', '5T-0', '5T-1')}
    turns = {k: dict(to=k[:-1]+str(1-int(k[-1])), reverse=False) for k in routes}
    paths = dict(routes=routes, turns=turns, platforms=platforms)
    long_routes(paths)
    assert {key for key, route in routes.items() if route.get('longTram')} == {'4-0', '4-1'}
    routes['4-1']['stops'][0]['s'] += 2
    long_routes(paths)
    assert not any(route.get('longTram') for route in routes.values())
    routes['4-1']['stops'][0]['s'] -= 2
    del platforms[1]['flatLength']
    long_routes(paths)
    assert not any(route.get('longTram') for route in routes.values())


def test_candidate():
    if not (OUT/'paths.rc').exists():
        pytest.skip('Needs packed central city')
    with gzip.open(OUT/'paths.rc') as stream:
        paths = json.load(stream)
    if '4-0' not in paths['routes'] or not any('flatLength' in p for p in paths['platforms']):
        pytest.skip('Needs lines 4 and 5 with measured ramp lengths')
    report = survey(OUT)
    for key in ('4-0', '4-1', '5-0', '5-1'):
        assert paths['routes'][key]['longTram'] is True
        assert report[key]['handoffM'] < .025
        for stock in ('X54', 'Valmet'):
            for call in report[key][stock]['calls']:
                assert call['wallHits'] == 0, (key, call)
                assert call['walk'] and call['landings'] == 5, (key, stock, call)
                assert call['flatM'] > 0 and call['gapM'] < .41, (key, stock, call)
                if call['rampM'] < 2.3:
                    assert x54_flat_length(call['code']) == 30.4
        hits = report[key]['X54']['sweep']
        assert not [code for code in hits if code.startswith('H')], (key, hits)
    for key in ('5T-0', '5T-1', '10-0', '10-1'):
        assert 'X54' not in report[key]
        assert all(t['walk'] and t['landings'] == 5 for t in report[key]['Valmet']['calls'])


def test_x54_crossings():
    source = CACHE/'kaari/osm/features.jsonl'
    if not source.exists() or not (OUT/'paths.rc').exists():
        pytest.skip('Needs OSM and packed central city')
    with gzip.open(OUT/'paths.rc') as stream:
        routes = json.load(stream)['routes']
    if '4-0' not in routes:
        pytest.skip('Needs lines 4 and 5')
    crossings = []
    with source.open() as stream:
        for ident, tags, coords in map(json.loads, stream):
            if 'crossing' not in tags.values() and 'crossing' not in tags.get('railway', ''):
                continue
            if ident.startswith('n'):
                crossings.append(sh.Point(xz(coords)))
            elif ident.startswith('w'):
                crossings.append(sh.LineString(xz(coords)))
    tree = sh.STRtree(crossings)
    for key in ('4-0', '4-1', '5-0', '5-1'):
        route = routes[key]
        points = np.array(route['points'])
        stations = np.linspace(0, route['length'], len(points))
        for stop in route['stops']:
            mask = abs(stations-stop['s']) < 30
            line = sh.LineString(points[mask][:, [0, 2]])
            for i in tree.query(line, predicate='dwithin', distance=2):
                near = sh.shortest_line(line, crossings[i])
                at = line.project(sh.Point(near.coords[0])) + stations[mask][0]
                assert abs(at-stop['s']) > 17+1.5, (key, stop['code'], at)
