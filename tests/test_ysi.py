"""Line 9 horizontal and timetable checks without a city build."""
import gzip
import json

import numpy as np
import pytest
import shapely as sh
from shapely.ops import substring

from compiler import kierros, kolmonen, laiturit, layout, vitolaiturit, vitoset, ysi
from compiler.geo import CACHE, ORIGIN, OUT, read, xz
from compiler.terrain import Land
from test_kolmonen import jambs


@pytest.fixture(scope='module')
def services():
    if not all((CACHE/'rails'/f).exists() for f in ('routes.json', 'tracks.geojson')):
        pytest.skip('Needs matched rails')
    return read(CACHE/'rails/routes.json')['routes']


def flat(routes, correct=None):
    for key, r in routes.items():
        r.h = np.zeros_like(r.station)
        r.finish()
        if correct is None or key in ysi.CALLS:
            continue
        for t, original in zip(r.stops, r.props['stops']):
            estimate = original['s'] + r.lead
            lo = max(0, estimate-65)
            raw = lo + substring(r.line, lo, estimate+65).project(sh.Point(t['x'], t['z']))
            side, s = correct(key, t['code'], -1, raw, r.lead)
            assert side == 1 and min(abs(t['s']-raw), abs(t['s']-s)) < .003
            t['side'], t['s'] = side, round(s, 3)
    return routes


@pytest.fixture(scope='module')
def circuit(services):
    return flat(ysi.routes(services), vitolaiturit.correct)


def test_handoffs(circuit):
    assert vitoset.turns({}, True)['7-1']['connector']
    assert set(vitoset.turns({})) == {'5-0', '5-1'}
    links = ysi.turns({})
    assert links['7-1'] == dict(to='9-0', reverse=False)
    assert links['9-1'] == dict(to='7-0', reverse=False)
    assert links['9-0'] == dict(to='9-1', reverse=False, connector=True)
    assert circuit.keys() == links.keys()
    for key, turn in links.items():
        a, b = circuit[key], circuit[turn['to']]
        assert not turn['reverse']
        assert np.all(np.diff([t['s'] for t in a.stops]) > 0)
        assert a.stops[-1]['id'] == b.stops[0]['id']
        d = np.arange(-30, 30.01, .25)
        p = a.pose(a.stops[-1]['s']+d)
        q = b.pose(b.stops[0]['s']+d)
        assert np.max(np.linalg.norm(p[:, :3]-q[:, :3], axis=1)) < .02, key
        assert max(kierros._angle(u, v) for u, v in zip(p[:, 3:], q[:, 3:])) < .5, key
    r = circuit['9-0']
    assert [t['code'] for t in r.stops[-2:]] == ['H0623', 'H0622']
    assert r.stops[-1]['s']-r.stops[-2]['s'] == pytest.approx(119.773, abs=.005)
    assert 119 <= r.loop.sum() <= 121


def test_week(circuit, services):
    if not (CACHE/'hsl/schedule.json').exists():
        pytest.skip('Needs HSL service week')
    schedule, lines = (read(CACHE/'hsl'/f) for f in ('schedule.json', 'lines.json'))
    assert lines['week'] == schedule['week'] == '2026-12-14'
    for key, total in [('7-0', 690), ('7-1', 690), ('9-0', 724), ('9-1', 701)]:
        r = circuit[key]
        shape, trips = lines['routes'][key], schedule['routes'][key]
        count = {**vitoset.CALLS, **ysi.CALLS}[key][0]
        assert r.props['shape_id'] == shape['shape_id']
        assert len(services[key]['stops']) == count
        assert len(r.stops) == count + (key == '9-0')
        assert [t['id'] for t in r.stops[:count]] == [t['id'] for t in shape['stops']]
        assert len(trips) == total
        assert {t['date'] for t in trips} == {f'2026-12-{day}' for day in range(14, 21)}
        for trip in trips:
            assert len(trip['arrivals']) == len(trip['departures']) == count
            assert np.all(np.diff(np.column_stack((trip['arrivals'], trip['departures'])).ravel()) >= 0)


def test_doors(circuit, services, monkeypatch):
    existing = flat(kierros.routes(services), kolmonen.correct)
    land = Land.__new__(Land)
    land.routes = [*existing.values(), *circuit.values()]
    monkeypatch.setattr(layout, 'BOUND', sh.box(-2880, -4224, 7104, 2496))
    monkeypatch.setattr(laiturit, 'PLATFORMS',
                        {**laiturit.PLATFORMS, **kolmonen.PLATFORMS,
                         **vitolaiturit.PLATFORMS, **ysi.PLATFORMS})
    tracks = layout.City.collect_tracks(land)
    spans = layout.platform_geometry(land, [], tracks)
    found = set()
    for key in ysi.CALLS:
        r = circuit[key]
        for t in r.stops:
            c, s = t['code'], t['s']
            found.add(c)
            assert t['side'] == 1 and 30 < s < r.line.length-30
            f = spans.by_id[c]
            assert f.g.is_valid and not f.g.is_empty
            path = substring(r.line, s-20, s+20)
            doors = list(jambs(r, s, f.g))
            assert len(doors) == 10
            for point in doors:
                d = path.project(point)-20
                assert f.get('start') <= f.get('s')+d <= f.get('end'), (c, d)
                assert point.distance(f.g) < .41, c
    assert found == ysi.PLATFORMS.keys()


def test_sources_and_crossings(circuit):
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
    ids = {row[1] for row in ysi._EDGES.values()}
    parts = {f['properties']['source_id']: sh.geometry.shape(f['geometry'])
             for f in read(streets)['features'] if f['properties']['source_id'] in ids}
    for key in ysi.CALLS:
        r = circuit[key]
        for t in r.stops:
            c, s = t['code'], t['s']
            path = substring(r.line, s-25, s+25)
            for j in tree.query(path, predicate='dwithin', distance=2):
                near = sh.shortest_line(path, crossings[j])
                d = path.project(sh.Point(near.coords[0])) - 25
                assert abs(d) > 13.26 + 1.5, (c, d)
            if c not in ysi._EDGES:
                continue
            way, part, *_ = ysi._EDGES[c]
            source = ways[f'w{way}'] if way else nodes[c]
            assert source.distance(substring(path, 12, 38)) < 8, c
            q = sh.Point(sh.shortest_line(path.interpolate(25), source).coords[-1])
            at = path.project(q)
            a, b = path.interpolate(at-1), path.interpolate(at+1)
            assert (b.x-a.x)*(q.y-a.y) > (b.y-a.y)*(q.x-a.x), c
            if part:
                hsl = sh.Point(ORIGIN + np.array([t['x'], -t['z']]))
                assert parts[part].distance(hsl) < 7, c


def test_prior_bake(circuit):
    if not (OUT/'paths.rc').exists():
        pytest.skip('Needs local 2/3 bake')
    with gzip.open(OUT/'paths.rc') as stream:
        city = json.load(stream)
    if '3-1' not in city['routes']:
        pytest.skip('Needs local 2/3 bake')
    prior = {p['code']: p for p in city['platforms']}
    for key in ysi.CALLS:
        r = circuit[key]
        for t in r.stops:
            c = t['code']
            if c not in prior:
                continue
            f = prior[c]
            assert f['width'] == ysi.PLATFORMS[c]['width'], c
            route = city['routes'][f['track']]
            p = np.array(route['points'])
            stations = np.linspace(0, route['length'], len(p))
            at = sh.Point([np.interp(f['s'], stations, col) for col in p[:, [0, 2]].T])
            assert r.line.interpolate(t['s']).distance(at) < .025, c


def test_weekend_berths():
    if not (CACHE/'hsl/schedule.json').exists():
        pytest.skip('Needs HSL service week')
    schedule, lines = (read(CACHE/'hsl'/f)['routes'] for f in ('schedule.json', 'lines.json'))

    def events(key, code):
        arrival = key.endswith('-1')
        index = -1 if arrival else 0
        assert lines[key]['stops'][index]['code'] == code
        return {(int(t['date'][-2:])-19)*86400 +
                t['arrivals' if arrival else 'departures'][index] for t in schedule[key]}

    for code, a, b, t, u, n, m in (
            ('H0238', '7-1', '9-0', '1T-1', '5T-0', 22, 43),
            ('H0239', '9-1', '7-0', '5T-1', '1T-0', 31, 47)):
        arr, dep, other_arr, other_dep = (events(k, code) for k in (a, b, t, u))
        assert not arr & other_arr and not dep & other_dep
        assert len(arr & other_dep) == n
        assert len(dep & other_arr) == m


def test_north_extent(circuit):
    previous = sh.box(-2880, -4032, 7104, 2496)
    enlarged = sh.box(-2880, -4224, 7104, 2496)
    for key, outside in [('9-0', 241.277), ('9-1', 294.849)]:
        rail = circuit[key].line
        assert enlarged.covers(rail)
        assert rail.difference(previous).length == pytest.approx(outside, abs=.005)
        assert rail.bounds[1] == pytest.approx(-4197.22, abs=.01)
