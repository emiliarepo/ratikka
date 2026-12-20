import json
from pathlib import Path

import pytest

from compiler.ring_rail import join


def test_reverse_segment_and_reject_broken_rail():
    ways = {7: ([(2, 25497000, 6673010), (1, 25497000, 6673000)], 20, None),
            8: ([(3, 25497000, 6673020), (2, 25497000, 6673010)], None, 'yes')}
    track = join([7, 8], ways)
    assert track['points'] == [[0, 0], [0, -10], [0, -20]]
    assert track['segments'][1] == dict(way=8, start=1, speed=None, tunnel='yes')
    with pytest.raises(ValueError, match='Disconnected'):
        join([8, 7], ways)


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
    for key, tracks in {'I-0': ['1', '2'], 'I-1': ['10', '18'],
                        'P-0': ['17', '11'], 'P-1': ['1', '2']}.items():
        route = paths['routes'][key]
        for _ in route['stops'][2:]:
            extra = {'I-0': '3', 'I-1': '3', 'P-0': '4', 'P-1': '4'}[key]
            tracks.insert(0 if key.endswith('1') else len(tracks), extra)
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
