"""CPU-only Etelä service, handoff, source and stationary door checks."""
import gzip
import json

import numpy as np
import pytest
import shapely as sh
from shapely.ops import substring

from compiler import kierros, kolmonen, laiturit, layout, vitolaiturit as edges, vitoset
from compiler.geo import CACHE, ORIGIN, OUT, read, xz
from compiler.terrain import Land
from test_kolmonen import jambs


def test_scope():
    table = {'other': 1}
    assert vitoset.turns(table) is table
    assert table == {'other': 1, '5-0': dict(to='5-1', reverse=False),
                     '5-1': dict(to='5-0', reverse=False)}
    assert vitoset.turns({}, True)['7-1'] == dict(to='7-0', reverse=False, connector=True)
    with pytest.raises(ValueError):
        vitoset.turns({}, through9=True)
    assert edges.correct('12-0', 'H0301', -1, 150., 65.) == (-1, 150.)
    for code, p in edges.PLATFORMS.items():
        assert p['midOffset'] - p['length']/2 <= -12.56
        assert p['midOffset'] + p['length']/2 >= 12.41
        for other in (kolmonen, laiturit):
            if code in other.PLATFORMS:
                assert p == other.PLATFORMS[code]


@pytest.fixture(scope='module')
def services():
    if not all((CACHE/'rails'/f).exists() for f in ('routes.json', 'tracks.geojson')):
        pytest.skip('Needs matched rails')
    return read(CACHE/'rails/routes.json')['routes']


def flat(routes, correct):
    for key, r in routes.items():
        r.h = np.zeros_like(r.station)
        r.finish()
        for t, original in zip(r.stops, r.props['stops']):
            # Works both before and after the host enables its Alignment hook.
            estimate = original['s'] + r.lead
            lo = max(0, estimate-65)
            raw = lo + substring(r.line, lo, estimate+65).project(sh.Point(t['x'], t['z']))
            side, s = correct(key, t['code'], -1, raw, r.lead)
            assert side == 1 and min(abs(t['s']-raw), abs(t['s']-s)) < .003
            t['side'], t['s'] = side, round(s, 3)
    return routes


@pytest.fixture(scope='module', params=[False, True], ids=['5', '5+7'])
def circuit(request, services):
    include7 = request.param
    selected = {k: services[k] for k in vitoset.turns({}, include7)}
    return flat(vitoset.routes(selected, include7), edges.correct)


def test_handoffs(circuit):
    include7 = '7-0' in circuit
    assert circuit.keys() == vitoset.turns({}, include7).keys()
    positions = {}
    for key, turn in vitoset.turns({}, include7).items():
        a, b = circuit[key], circuit[turn['to']]
        assert not turn['reverse']
        assert np.all(np.diff([t['s'] for t in a.stops]) > 0)
        for t in a.stops:
            assert t['side'] == 1 and 30 < t['s'] < a.line.length-30
            p = a.line.interpolate(t['s'])
            assert p.distance(positions.setdefault(t['code'], p)) < .012
        assert a.stops[-1]['id'] == b.stops[0]['id']
        d = np.arange(-30, 30.01, .25)
        p = a.pose(a.stops[-1]['s']+d)
        q = b.pose(b.stops[0]['s']+d)
        assert np.max(np.linalg.norm(p[:, :3]-q[:, :3], axis=1)) < .02
        assert max(kierros._angle(u, v) for u, v in zip(p[:, 3:], q[:, 3:])) < .5
    if include7:
        assert positions.keys() == edges.PLATFORMS.keys()
        r = circuit['7-1']
        assert [p['code'] for p in r.stops[-2:]] == ['H0238', 'H0239']
        assert r.stops[-1]['s']-r.stops[-2]['s'] == pytest.approx(1252.584, abs=.005)
        assert 1251 <= r.loop.sum() <= 1254


def test_through_seam(services):
    routes = vitoset.routes(services, True, through9=True)
    links = vitoset.turns({}, True, through9=True)
    assert links['7-1'] == dict(to='9-0', reverse=False)
    assert links['9-1'] == dict(to='7-0', reverse=False)
    assert len(routes['7-1'].stops) == len(services['7-1']['stops']) == 29
    assert routes['7-1'].stops[-1]['code'] == 'H0238'
    assert routes['7-0'].stops[0]['code'] == 'H0239'
    assert routes.keys() == vitoset.CALLS.keys()


def test_week(circuit):
    if not (CACHE/'hsl/schedule.json').exists():
        pytest.skip('Needs HSL service week')
    schedule, lines = (read(CACHE/'hsl'/f) for f in ('schedule.json', 'lines.json'))
    assert lines['week'] == schedule['week'] == '2026-12-14'
    for key, r in circuit.items():
        shape, trips = lines['routes'][key], schedule['routes'][key]
        count = vitoset.CALLS[key][0]
        assert r.props['shape_id'] == shape['shape_id']
        assert len(r.stops) == count + (key == '7-1')
        assert [t['id'] for t in r.stops[:count]] == [t['id'] for t in shape['stops']]
        assert len(trips) == (490 if key.startswith('5') else 690)
        assert {t['date'] for t in trips} == {
            f'2026-12-{day}' for day in range(14, 19 if key.startswith('5') else 21)}
        for trip in trips:
            assert len(trip['arrivals']) == len(trip['departures']) == count
            assert np.all(np.diff(np.column_stack((trip['arrivals'], trip['departures'])).ravel()) >= 0)


@pytest.fixture(scope='module')
def existing(services):
    return flat(kierros.routes(services), kolmonen.correct)


def test_doors(circuit, existing, monkeypatch):
    land = Land.__new__(Land)
    land.routes = [*existing.values(), *circuit.values()]
    monkeypatch.setattr(layout, 'BOUND', sh.box(-4000, -5000, 7500, 3000))
    monkeypatch.setattr(laiturit, 'PLATFORMS',
                        {**laiturit.PLATFORMS, **kolmonen.PLATFORMS, **edges.PLATFORMS})
    tracks = layout.City.collect_tracks(land)
    spans = layout.platform_geometry(land, [], tracks)
    for r in circuit.values():
        for t in r.stops:
            c, s = t['code'], t['s']
            f = spans.by_id[c]
            assert f.g.is_valid and not f.g.is_empty
            path = substring(r.line, s-20, s+20)
            doors = list(jambs(r, s, f.g))
            assert len(doors) == 10
            for point in doors:
                d = path.project(point)-20
                assert f.get('start') <= f.get('s')+d <= f.get('end'), (c, d)
                assert point.distance(f.g) < .41, c


def test_ten_route_baseline(circuit):
    if not (OUT/'paths.rc').exists():
        pytest.skip('Needs ten-route local bake')
    with gzip.open(OUT/'paths.rc') as stream:
        city = json.load(stream)
    if '3-1' not in city['routes']:
        pytest.skip('Needs 2/3 local bake')
    prior = {p['code']: p for p in city['platforms']}
    found = set()
    for r in circuit.values():
        for t in r.stops:
            c = t['code']
            if c not in prior:
                continue
            f = prior[c]
            if f['track'] in vitoset.CALLS:
                continue
            found.add(c)
            assert f['width'] == edges.PLATFORMS[c]['width']
            p = np.array(city['routes'][f['track']]['points'])
            stations = np.linspace(0, city['routes'][f['track']]['length'], len(p))
            at = sh.Point([np.interp(f['s'], stations, col) for col in p[:, [0, 2]].T])
            assert r.line.interpolate(t['s']).distance(at) < .025, c
    assert len(found) == (18 if '7-0' in circuit else 6)


def test_sources_and_crossings(circuit):
    if '7-1' not in circuit:
        return  # Both lines checked together in one pass through the city.
    osm = CACHE/'etela/osm/features.jsonl'
    streets = CACHE/'etela/helsinki/normalized/streets.geojson'
    if not osm.exists() or not streets.exists():
        pytest.skip('Needs local Etelä caches')
    ways, nodes, crossings = {}, {}, []
    with osm.open() as stream:
        for ident, tags, coords in map(json.loads, stream):
            if ident.startswith('n'):
                if tags.get('railway') == 'tram_stop':
                    nodes[tags.get('ref')] = sh.Point(xz(coords))
                if tags.get('highway') == 'crossing' or 'crossing' in tags.get('railway', ''):
                    crossings.append(sh.Point(xz(coords)))
            elif ident.startswith('w'):
                if 'platform' in tags.values():
                    ways[ident] = sh.LineString(xz(coords))
                if 'crossing' in tags.values():
                    crossings.append(sh.LineString(xz(coords)))
    tree = sh.STRtree(crossings)
    ids = {row[1] for row in edges._EDGES.values()}
    parts = {f['properties']['source_id']: sh.geometry.shape(f['geometry'])
             for f in read(streets)['features'] if f['properties']['source_id'] in ids}
    for r in circuit.values():
        for t in r.stops:
            c, s = t['code'], t['s']
            path = substring(r.line, s-25, s+25)
            for j in tree.query(path, predicate='dwithin', distance=2):
                near = sh.shortest_line(path, crossings[j])
                d = path.project(sh.Point(near.coords[0])) - 25
                assert abs(d) > 13.26 + 1.5, (c, d)
            if c not in edges._EDGES:
                continue
            way, part, *_ = edges._EDGES[c]
            source = ways[f'w{way}'] if way else nodes[c]
            assert source.distance(substring(path, 12, 38)) < 8, c
            q = sh.Point(sh.shortest_line(path.interpolate(25), source).coords[-1])
            at = path.project(q)
            a, b = path.interpolate(at-1), path.interpolate(at+1)
            assert (b.x-a.x)*(q.y-a.y) > (b.y-a.y)*(q.x-a.x), c
            if part:
                hsl = sh.Point(ORIGIN + np.array([t['x'], -t['z']]))
                assert parts[part].distance(hsl) < 7, c


def test_diamond(services):
    r = vitoset.routes(services, True)['7-1']
    diamond = sh.Point(-1973.274, 1919.686)
    for s in (11641.219, 12039.901):
        assert r.line.interpolate(s).distance(diamond) < .002
