"""Local matched GTFS, horizontal handoff and platform checks."""
import json
import numpy as np
import pytest
import shapely as sh
from shapely.ops import substring

from compiler import kierros, kolmonen, laiturit, layout, vitolaiturit, vitoset
from compiler import viikonloppu as week
from compiler.geo import CACHE, ORIGIN, read, xz
from compiler.terrain import Land
from test_kolmonen import jambs


def test_scope():
    table = {'other': 1}
    assert week.turns(table) is table
    assert table == {'other': 1, '5T-0': dict(to='5T-1', reverse=False)}
    assert week.correct('7-1', 'H0238', -1, 150., 65.) == (-1, 150.)
    assert {k: t['to'] for k, t in week.turns({}, True).items()} == {
        '5T-0': '5T-1', '5T-1': '1T-0', '1T-0': '1T-1', '1T-1': '5T-0',
        '1-0': '1-1', '1-1': '1-0'}


@pytest.fixture(scope='module')
def services():
    if not (CACHE/'rails/routes.json').exists():
        pytest.skip('Needs local matched rails')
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


@pytest.fixture(scope='module')
def circuit(services):
    return flat(week.routes(services, True), week.correct)


def test_alone(services, circuit):
    solo = flat(week.routes(services), week.correct)
    assert list(solo) == ['5T-0', '5T-1']
    for k, r in solo.items():
        assert r.line.equals_exact(circuit[k].line, .001)
        assert r.stops == circuit[k].stops


def test_handoffs(circuit):
    assert list(circuit) == list(week.CALLS)
    positions = {}
    for key, turn in week.turns({}, True).items():
        a, b = circuit[key], circuit[turn['to']]
        assert not turn['reverse']
        assert np.all(np.diff([t['s'] for t in a.stops]) > 0)
        for t in a.stops:
            assert t['side'] == 1 and 30 < t['s'] < a.line.length-30
            p = a.line.interpolate(t['s'])
            assert p.distance(positions.setdefault(t['code'], p)) < .035, t['code']
        assert a.stops[-1]['id'] == b.stops[0]['id']
        d = np.arange(-30, 30.01, .25)
        p = a.pose(a.stops[-1]['s']+d)
        q = b.pose(b.stops[0]['s']+d)
        assert np.max(np.linalg.norm(p[:, :3]-q[:, :3], axis=1)) < .02, key
        assert max(kierros._angle(u, v) for u, v in zip(p[:, 3:], q[:, 3:])) < .5, key
    assert positions.keys() == week.PLATFORMS.keys()


def test_doors(circuit, services, monkeypatch):
    earlier = flat(kierros.routes(services), kolmonen.correct)
    earlier.update(flat(vitoset.routes(services, True), vitolaiturit.correct))
    land = Land.__new__(Land)
    land.routes = [*earlier.values(), *circuit.values()]
    monkeypatch.setattr(layout, 'BOUND', sh.box(-4000, -5568, 7500, 3000))
    monkeypatch.setattr(laiturit, 'PLATFORMS', laiturit.PLATFORMS | kolmonen.PLATFORMS |
                        vitolaiturit.PLATFORMS | week.PLATFORMS)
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
                assert point.distance(f.g) < (1.1 if c == "H0285" else .41), c
            if c == "H0285":
                for d in np.arange(-30, 30.01, .25):
                    list(jambs(r, s+d, f.g))  # body wall assertion through the bend


def test_calendar_and_through_times(circuit, services):
    if not (CACHE/'hsl/schedule.json').exists():
        pytest.skip('Needs HSL service week')
    schedule, lines = (read(CACHE/'hsl'/f) for f in ('schedule.json', 'lines.json'))
    assert lines['week'] == schedule['week'] == '2026-12-14'
    trips = schedule['routes']
    counts = {'1-0': 450, '1-1': 445, '5-0': 490, '5-1': 490,
              '1T-0': 154, '1T-1': 151, '5T-0': 170, '5T-1': 169}
    for key, n in counts.items():
        days = range(19, 21) if 'T' in key else range(14, 19)
        assert {t['date'] for t in trips[key]} == {f'2026-12-{day}' for day in days}
        assert len(trips[key]) == n
        shape = lines['routes'][key]
        assert services[key]['shape_id'] == shape['shape_id']
        if key in circuit:
            assert [t['id'] for t in circuit[key].stops] == [t['id'] for t in shape['stops']]
        for t in trips[key]:
            assert len(t['arrivals']) == len(t['departures']) == len(shape['stops'])
            assert np.all(np.diff(np.column_stack((t['arrivals'], t['departures'])).ravel()) >= 0)
    for a, b, typical, missing in [('1T-1', '5T-0', 101, 2), ('5T-1', '1T-0', 105, 18)]:
        gaps = []
        for t in trips[a]:
            gaps.append(min((u['departures'][0]-t['arrivals'][-1] for u in trips[b]
                             if t['date'] == u['date'] and u['departures'][0] >= t['arrivals'][-1]),
                            default=None))
        assert gaps.count(None) == missing
        assert gaps.count(240) + gaps.count(300) == typical


def test_stops_and_crossings(circuit, tmp_path, monkeypatch):
    # Etelä's normal extract ends before Pohjolanaukio. Reclip the same PBF.
    pbf = CACHE/'etela/osm/Helsinki.osm.pbf'
    streets = CACHE/'etela/helsinki/normalized/streets.geojson'
    if not pbf.exists() or not streets.exists():
        pytest.skip('Needs local Etelä source files')
    from compiler.sources.osm import extract
    (tmp_path/pbf.name).symlink_to(pbf)
    monkeypatch.setattr(extract, 'ROOT', tmp_path)
    bounds = extract.TO_GK.transform_bounds(25494000, 6670200, 25499000, 6679000, direction='INVERSE')
    for key, value in zip(('WEST', 'SOUTH', 'EAST', 'NORTH'), bounds):
        monkeypatch.setattr(extract, key, value)
    extract.extract()
    osm = tmp_path/'features.jsonl'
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
    ids = {row[1] for row in week._EDGES.values()}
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
            if c not in week._EDGES:
                continue
            way, part, *_ = week._EDGES[c]
            source = ways[f'w{way}'] if way else nodes[c]
            assert source.distance(substring(path, 12, 38)) < 8, c
            q = sh.Point(sh.shortest_line(path.interpolate(25), source).coords[-1])
            at = path.project(q)
            a, b = path.interpolate(at-1), path.interpolate(at+1)
            assert (b.x-a.x)*(q.y-a.y) > (b.y-a.y)*(q.x-a.x), c
            if part:
                hsl = sh.Point(ORIGIN + np.array([t['x'], -t['z']]))
                assert parts[part].distance(hsl) < 7, c


@pytest.mark.parametrize('direction,centre', [('0', (-850.748, 370.508)), ('1', (-851.226, 365.028))])
def test_kampintori(circuit, services, direction, centre):
    r = circuit['5T-'+direction]
    near = np.linalg.norm(r.xy-centre, axis=1) < 14
    xy = r.xy[near].round(4)
    assert len(xy) >= 27
    delta = np.diff(xy, axis=0)
    turn = np.diff(np.unwrap(np.arctan2(delta[:, 1], delta[:, 0])))
    assert max(abs(turn)) < .1
    assert max(abs(np.linalg.norm(delta, axis=1)-np.diff(r.station[near]))) < .01
    for line in ('5T', '5', '7', '9'):
        original = sh.LineString(xz(services[line+'-'+direction]['points']))
        assert max(sh.distance(sh.points(xy), original)) < .06
