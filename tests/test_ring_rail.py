import json
from pathlib import Path

import numpy as np
import pytest
import shapely as sh

from compiler.ring_rail import join


def test_reverse_segment_and_reject_broken_rail():
    ways = {7: ([(2, 25497000, 6673010), (1, 25497000, 6673000)], 20, None),
            8: ([(3, 25497000, 6673020), (2, 25497000, 6673010)], None, 'yes')}
    track = join([7, 8], ways)
    assert track['points'] == [[0, 0], [0, -10], [0, -20]]
    assert track['segments'][1] == dict(way=8, start=1, speed=None, tunnel='yes')
    with pytest.raises(ValueError, match='Disconnected'):
        join([7, 8], ways | {8: ([(3, 25497000, 6673020), (4, 25497000, 6673030)], None, 'yes')})


def test_december_walks():
    path = Path('.local/ring.json')
    if not path.exists():
        pytest.skip('Compile the December Ring Rail week first')
    data = json.loads(path.read_text())
    for line, count in [('I', 728), ('P', 747)]:
        track = data['routes'][line]
        stops = track['stops']
        assert len(track['runs']) == count
        assert len({r['date'] for r in track['runs']}) == 7
        assert len(stops) == 26
        assert stops[0]['name'] == stops[-1]['name'] == 'Helsinki'
        assert stops[1]['name'] == stops[-2]['name'] == 'Pasila'
        assert stops[11 if line == 'I' else 14]['name'] == 'Lentoasema'
        assert all(a['s'] < b['s'] for a, b in zip(stops, stops[1:]))
        assert max(s['offset'] for s in stops) < 41
        if line == 'I':
            stop = stops[8]
            assert stop['name'] == 'Tikkurila' and stop['platform'] == '5'
            assert stop['offset'] < 3
        assert 50300 < track['length'] < 50400
        assert all(len(run['departures']) == len(run['arrivals']) == 26 for run in track['runs'])


def test_packed_corridor():
    import gzip
    import numpy as np
    import shapely as sh

    path = Path('web/city/paths.rc')
    if not path.exists():
        pytest.skip('Build the local Ring Rail city first')
    with gzip.open(path) as stream:
        paths = json.load(stream)
    if 'I-0' not in paths['routes']:
        pytest.skip('This city has no Ring Rail overlay')
    loop = 'I-1' not in paths['routes']
    western = ('P-0', 'I-0' if loop else 'I-1')
    islands = [sh.Polygon(np.array(i['points'])[:, ::2]) for i in paths['rata']['islands']]
    if len(paths['routes']['I-0']['stops']) >= 3:
        halves = [i for i in paths['rata']['islands'] if 'seams' in i]
        assert len(halves) == 2 and all(i['seams'] for i in halves)
        deck = sh.union_all([sh.Polygon(np.array(i['points'])[:, ::2]) for i in halves])
        assert len(deck.interiors) == 2
        canopy, = [i['canopy'] for i in halves if 'canopy' in i]
        assert canopy['id'] == 'w1555932130'
        assert canopy['width'] == pytest.approx(6.29, abs=.01)
        assert sh.LineString(np.array(canopy['axis'])[:, ::2]).length == pytest.approx(90.94, abs=.01)
    if any(s['name'] == 'Malminkartano' for s in paths['routes']['P-0']['stops']):
        rock = np.array(paths['rata']['rockStation'])
        assert 230 < np.linalg.norm(rock[1]-rock[0]) < 234
        assert np.allclose(rock[:, 1], 23.36)
        for key in western:
            points = np.array(paths['routes'][key]['points'])
            for portal in rock:
                assert np.min(np.linalg.norm(points-portal, axis=1)) < 3.2
    if any(s['name'] == 'Kivistö' for s in paths['routes']['P-0']['stops']):
        west, hall = [np.array(a) for a in paths['rata']['kivisto']]
        assert 138 < sh.LineString(west[:, ::2]).length < 145
        assert 465 < sh.LineString(hall[:, ::2]).length < 480
        for key in western:
            route = paths['routes'][key]
            stop, = [s for s in route['stops'] if s['name'] == 'Kivistö']
            assert stop['side'] == 1
            assert sh.LineString(hall[:, ::2]).distance(sh.Point(stop['x'], stop['z'])) < 6
            rails = sh.LineString(np.array(route['points'])[:, ::2])
            for roof in [west, hall]:
                assert sh.distance(rails, sh.points(roof[:, ::2])).max() < 10
    if any(s['name'] == 'Myyrmäki' for s in paths['routes']['P-0']['stops']):
        station = paths['rata']['myyrmaki']
        access = {a['id']: a for a in paths['rata']['access']}
        corridor = access['w332298824']['points']
        for roof, wing, stair, landing, end in [('one', 'west', 'w332298828', 'w332298823', -1),
                                              ('two', 'east', 'w332301133', 'w332301132', 0)]:
            assert station[roof]['length'] == pytest.approx(105, abs=.5)
            flight = access[stair]['points']
            assert flight[0] == corridor[end]
            assert flight[-1] == access[landing]['points'][-1]
            assert 5.5 < station[wing]['deck']-flight[0][1] < 6
            assert flight[-1][1] == station[wing]['deck']
            assert any(g.contains(sh.Point(access[landing]['points'][0][::2])) for g in islands)
    if any(s['name'] == 'Tikkurila' for s in paths['routes']['I-0']['stops']):
        station = paths['rata']['dixi']
        flights = paths['rata']['dixiFlights']
        assert len(flights) == 4
        east, landing = flights[-2:]
        assert np.allclose(east['points'][0], landing['points'][0], atol=.001, rtol=0)
        deck6, = [g for g, i in zip(islands, paths['rata']['islands']) if 'w479885609' in i['ids']]
        assert deck6.distance(sh.Point(east['points'][0][::2])) > 2
        assert deck6.contains(sh.Point(landing['points'][-1][::2]))
        assert all(abs(f['points'][-1][1]-flights[0]['points'][-1][1]) < .01 for f in flights[:3])
        bridge = station['hall']
        assert bridge['id'] == 'w369130582'
        assert (bridge['width'], bridge['length']) == pytest.approx((79.08, 26.86), abs=.02)
        for key in ['I-0', 'P-0' if loop else 'P-1']:
            rail = np.array(paths['routes'][key]['points'])
            center = np.array(bridge['center'])
            distance = np.linalg.norm(rail[:, ::2]-center[::2], axis=1)
            assert distance.min() < 15
            assert center[1]+bridge['bottom']-rail[distance.argmin(), 1] > 9
            for name in ['north23', 'north45', 'east6', 'east']:
                tower = station[name]
                x, _, z = tower['center']
                tx, tz = tower['dir']
                r = (rail[:, 2]-z)*tx-(rail[:, 0]-x)*tz
                s = (rail[:, 0]-x)*tx+(rail[:, 2]-z)*tz
                assert np.min(np.abs(r[np.abs(s) < tower['length']/2])) > tower['width']/2+1.8
    if loop:
        tunnel = paths['rata']['airportTunnel']
        ends = [tuple(p) for line in paths['rata']['lines'] for p in (line['points'][0], line['points'][-1])
                if not line.get('scenic') and p[2] < -16000]
        assert len(ends) == 4 and len(set(ends)) == 2
        assert len(tunnel['tubes']) == 6
        for line in ['I', 'P']:
            route = paths['routes'][line+'-0']
            points = np.array(route['points'])
            axis = sh.LineString(points[:, ::2])
            for name, length, level in [('Lentoasema', 250, 8.01), ('Aviapolis', 300, 7.26)]:
                stop, = [s for s in route['stops'] if s['name'] == name]
                hall = np.array(tunnel['airport' if name == 'Lentoasema' else 'aviapolis'])
                assert sh.LineString(hall[:, ::2]).length == pytest.approx(length, abs=2)
                assert sh.distance(axis, sh.points(hall[:, ::2])).max() < 10
                rail = np.interp(stop['s'], np.linspace(0, route['length'], len(points)), points[:, 1])
                assert rail+.55 == pytest.approx(level, abs=.02)
    expected = {
        'I': ['1','2', *['3']*6, '5','3', *['2']*12, '3','3','10','18'],
        'P': ['17','11','4','4', *['1']*12, '4','6', *['4']*6, '1','2'],
    }
    keys = ['I-0', 'P-0'] if loop else ['I-0', 'P-0', 'I-1', 'P-1']
    for key in keys:
        route = paths['routes'][key]
        n = len(route['stops'])
        tracks = expected[key[0]][-n:] if key.endswith('1') else expected[key[0]][:n]
        if loop:
            assert n == 26 and route['length'] > 50300
            assert route['stops'][0]['name'] == route['stops'][-1]['name'] == 'Helsinki'
            assert len(route['speed']) == len(route['points'])
            assert np.max(np.linalg.norm(np.diff(np.array(route['points'])[:, ::2], axis=0), axis=1)) < 2.01
        assert [s['platform'] for s in route['stops']] == tracks
        assert route['first'] >= 41.99 and route['length']-route['last'] >= 41.99
        points = np.array(route['points'])
        assert np.max(abs(np.diff(points[:, 1]))) < .04
        axis = sh.LineString(points[:, ::2])
        for stop in route['stops']:
            if stop['name'] == 'Helsinki':
                continue
            for door in [-27.55, -12.45, -4.95, 4.95, 12.45, 27.55]:
                s = stop['s']-door
                p = axis.interpolate(s)
                dx, dz = np.subtract(axis.interpolate(s+1).coords[0], p.coords[0])
                outward = np.array([-dz, dx])*stop['side']
                landing = sh.Point(p.coords[0]+outward*2.39)
                island, = [i for i in islands if i.contains(landing)]
                assert p.distance(island) == pytest.approx(1.8, abs=.02)
                deck = paths['rata']['islands'][islands.index(island)]
                if stop['name'] == 'Pasila':
                    continue
                xyz = np.array(deck['points'])
                triangles = xyz[np.array(deck['faces'])]
                face, = [f for f in triangles if sh.Polygon(f[:, ::2]).covers(landing)]
                weights = np.linalg.solve(np.vstack((face[:, ::2].T, np.ones(3))), [landing.x, landing.y, 1])
                y = np.interp(s, np.linspace(0, route['length'], len(points)), points[:, 1])
                assert weights @ face[:, 1] == pytest.approx(y+.55, abs=.035)


def test_ground_survey_keeps_portals_and_stops_between_probes(monkeypatch):
    from compiler.sources import ring_ground
    import numpy as np

    track = dict(points=[[0, 0], [0, -13], [0, -30]],
                 segments=[dict(start=0, way=2, tunnel=None), dict(start=1, way=3, tunnel='yes')],
                 stops=[dict(s=17.25, name='Lentoasema')])
    monkeypatch.setattr(ring_ground, 'surface', lambda sheets, xz: (np.full(len(xz), 51.), ['sheet']*len(xz)))
    rows = list(ring_ground.survey(track, []))
    assert [r[0] for r in rows] == [0, 10, 13, 17.25, 20, 30]
    assert rows[1][-3:] == (2, '', '')
    assert rows[2][-3:] == (3, 'yes', '')
    assert rows[3][-3:] == (3, 'yes', 'Lentoasema')


def test_missing_ring_terrain_fails_closed():
    from compiler.sources.ring_ground import surface
    import numpy as np

    with pytest.raises(ValueError, match='missing MML samples'):
        surface([], np.array([[0., 0.], [2., 2.]]))


def test_local_ground_strip_has_continuous_edges_and_no_unsurveyed_paths():
    import base64
    import gzip
    import numpy as np
    from functools import lru_cache

    root = Path('web/city')
    if not (root/'city.json').exists():
        pytest.skip('Build the local Ring Rail terrain overlay first')
    meta = json.loads((root/'city.json').read_text())
    if not meta['partial'] or meta['bounds'][1] >= -7488:
        pytest.skip('No local northern terrain strip')
    with gzip.open(root/'horizon.rc') as stream:
        horizon = json.load(stream)
    west, north, east, south = meta['bounds']
    step = horizon['step']
    count = ((east-west)//step+1)*((south-north)//step+1)
    assert len(base64.b64decode(horizon['ground'])) == count
    assert len(base64.b64decode(horizon['h'])) == count*2
    cells = set(meta['cells'])

    @lru_cache(maxsize=32)
    def grid(i, k):
        with gzip.open(root/'tiles'/f'{i}_{k}.rc') as stream:
            tile = json.load(stream)
        if k < -39:
            blocked = np.frombuffer(base64.b64decode(tile['blocked']), 'u1')
            assert np.unpackbits(blocked, bitorder='little')[:193**2].all()
        return np.frombuffer(base64.b64decode(tile['h']), '<i2').reshape(193, 193)

    for cell in sorted(cells):
        i, k = map(int, cell.split('_'))
        if k >= -39:
            continue
        h = grid(i, k)
        if f'{i+1}_{k}' in cells:
            np.testing.assert_array_equal(h[:, -1], grid(i+1, k)[:, 0], err_msg=cell)
        if f'{i}_{k+1}' in cells:
            np.testing.assert_array_equal(h[-1], grid(i, k+1)[0], err_msg=cell)


def test_coverage_counts_unique_stations_with_both_lines():
    from qa.ring_coverage import coverage

    def stop(name, track):
        return dict(name=name, platform=track)

    calls = [stop('Helsinki', '1'), stop('Pasila', '2'), stop('Malmi', '3'),
             stop('Pasila', '10'), stop('Helsinki', '18')]
    ring = {'routes': {'I': dict(stops=calls)}}
    paths = {'routes': {'I-0': dict(vehicle='sm5', line='I', stops=calls),
                        'P-1': dict(vehicle='sm5', line='P', stops=[stop('Pasila', '1'), stop('Helsinki', '2')]),
                        '15-0': dict(line='15', stops=[stop('Malmi', '1')])}}
    assert coverage(ring, paths) == ([('Helsinki', ['1', '18'], ['2']), ('Pasila', ['2', '10'], ['1'])], ['Malmi'])


def test_tikkurila_rejects_an_unrecognised_switch_layout():
    from compiler.ring_rail import tikkurila_track_five

    original = [25546934, 401430269, 401430285, 1325290839, 30743901, 1325290838]
    corrected = tikkurila_track_five(original)
    assert corrected == [25546934, 30743894, 45787552, 401430321, 396926288, 1325290838]
    assert tikkurila_track_five(corrected) == corrected
    with pytest.raises(ValueError, match='switch sequence'):
        tikkurila_track_five(original[:3] + original[4:])


def test_railway_bed_leaves_the_tram_underpass_open(tmp_path):
    import base64
    import gzip
    import numpy as np
    from compiler import ring_north
    from compiler.geo import pack

    def bed(routes):
        (tmp_path/'tiles').mkdir(exist_ok=True)
        flat = np.full((193, 193), 500, '<i2')
        pack(tmp_path/'tiles/0_-25.rc', dict(h=base64.b64encode(flat.tobytes()).decode()))
        rails = np.array([[x, 12., -4700.] for x in np.arange(10., 180., 1.5)])
        kept = ring_north.lower_tracks(dict(routes=routes), [rails])
        ring_north.grade(tmp_path, [rails], [], [], preserved=kept)
        with gzip.open(tmp_path/'tiles/0_-25.rc') as f:
            return np.frombuffer(base64.b64decode(json.load(f)['h']), '<i2').reshape(193, 193)/100

    def tram(y):
        return dict(points=[[90., y, z] for z in np.arange(-4760., -4640., 2.)])

    row = -4700+25*192
    under = bed({'15-0': tram(5.)})
    assert np.all(under[row, 84:97] == 5) and under[row, 60] == pytest.approx(11.62, abs=.01)
    level = bed({'15-0': tram(11.9)})
    assert np.all(level[row, 20:170] == pytest.approx(11.62, abs=.01))


def test_doors_reach_the_whole_mapped_platform():
    from compiler import ring_north
    axis = sh.LineString([(0, 0), (600, 0)])
    # Two pieces of one platform whose mapped edge lies up to 3.6 m from the middle of the track.
    pieces = [sh.Polygon([(130, 3.6), (300, 3), (300, 9), (130, 9)]), sh.Polygon([(300, 3), (480, 3), (480, 9), (300, 9)])]
    platforms = dict(zip(ring_north.PLATFORMS['Tapanila', '3'], pieces, strict=True))
    railway = dict(islands=[])
    end = dict(name='Tapanila', platform='3', s=300, side=1)
    ring_north.fit_platform(end, platforms, railway, axis, np.array([0, 600]), np.array([10., 16.]))
    island, = railway['islands']
    deck = sh.Polygon([(x, z) for x, _, z in island['points']])
    gaps = [deck.distance(sh.Point(x, 0)) for x in range(132, 480, 4)]
    assert min(gaps) >= 1.79 and max(gaps) < 1.82
    # The far edge and both ends stay where they are mapped.
    assert np.allclose(deck.bounds, (130, 1.8, 480, 9), atol=.01)
    assert all(abs(y-10.55-x/100) < .01 for x, y, _ in island['points'])
