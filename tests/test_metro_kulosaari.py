"""Read the eight-stop pack against independent terrain, structures and service."""
from base64 import b64decode
from collections import Counter
from copy import deepcopy
import gzip
import hashlib
import json

import numpy as np
import pytest
import shapely as sh

from compiler.metro import DAYLIGHT_OUTPUT, KULOSAARI_OUTPUT, ROOT, compile_metro, validate
from compiler.metro_survey import terrain


@pytest.fixture(scope='module')
def pack():
    if not KULOSAARI_OUTPUT.exists():
        pytest.skip('Build python -m compiler.metro --kulosaari')
    with gzip.open(KULOSAARI_OUTPUT) as file:
        data = json.load(file)
    validate(data)
    return data


def test_rebuild(pack):
    assert compile_metro(kulosaari=True) == KULOSAARI_OUTPUT.read_bytes()


def test_preserve_earlier_ride(pack):
    assert hashlib.sha256(DAYLIGHT_OUTPUT.read_bytes()).hexdigest() == (
        '92d905be780ea3cb73f9f3de3489bf6ddfae3863e192d8c0aad2d48e0d2d16fb')
    with gzip.open(DAYLIGHT_OUTPUT) as file:
        previous = json.load(file)
    assert pack['stations'][:-1] == previous['stations']
    for i, d in enumerate(pack['directions']):
        old = previous['directions'][i]
        sign = 1-2*i
        points = np.array(d['points'])[::sign]
        prior = np.array(old['points'])[::sign]
        np.testing.assert_array_equal(points[:len(prior), 1:], prior[:, 1:])
        section = slice(1, None) if i else slice(None, -1)
        intervals = Counter()
        for trip, before in zip(d['trips'], old['trips'], strict=True):
            assert dict(trip, arrivals=trip['arrivals'][section], departures=trip['departures'][section]) == before
            a, b = trip['departures'][::sign][-2:]
            intervals[abs(b-a)] += 1
        assert intervals == [{120: 1919}, {120: 1716, 180: 203}][i]
        # Fit the same acceleration, dwell and speed bounds as the host.
        minimum = []
        stops = [stop['s'] for stop in d['stops']]
        for a, b in zip(stops, stops[1:]):
            limit = [v for s, v in d['limits'] if s <= a][-1]
            top = min([limit]+[v for s, v in d['limits'] if a < s < b])/3.6
            minimum.append(np.ceil((b-a)/top+top/1.2)+12)
        assert minimum[0 if i else -1] == 112
        fitted = np.array([t['departures'] for t in d['trips']], dtype=float)
        fitted += np.array([np.datetime64(t['date']).astype(int)*86400 for t in d['trips']])[:, None]
        for j in range(3, 7):
            fitted[:, j+1] = np.maximum(fitted[:, j+1], fitted[:, j]+minimum[j])
        for j in range(2, -1, -1):
            fitted[:, j] = np.minimum(fitted[:, j], fitted[:, j+1]-minimum[j])
        assert np.diff(fitted, axis=0).min() >= 90


def test_transfer_and_doors(pack):
    station = pack['stations'][-1]
    assert (station['id'], station['fi'], station['sv']) == ('1000108', 'Kulosaari', 'Brändö')
    deck = sh.Polygon(np.array(station['platform'])[:, [0, 2]])
    entry, = station['entrances']
    assert (entry['id'], entry['label']) == ('n733672112', 'A')
    x, y, z = entry['landing']
    assert y == 14.45 and deck.buffer(-3).contains(sh.Point(x, z))
    i, u = divmod(entry['x'], 192)
    k, v = divmod(entry['z'], 192)
    with gzip.open(ROOT/f'web/city/tiles/{i}_{k}.rc') as file:
        tile = json.load(file)
    mask = np.unpackbits(np.frombuffer(b64decode(tile['blocked']), 'u1'), bitorder='little')
    assert not any(mask[193*v+u+j] for j in (0, 1, -1, 193, -193))
    assert entry['y'] == terrain(entry['x'], entry['z'])
    for i, d in enumerate(pack['directions']):
        call = d['stops'][0 if i else -1]
        assert (call['code'], call['stopId']) == [('H0029', '1420601'), ('H0028', '1420602')][i]
        s, x, height, z = np.array(d['points']).T
        for door in pack['train']['doors']:
            for jamb in (-.65, .65):
                at = call['s']+door+jamb
                p = sh.Point(np.interp(at, s, x), np.interp(at, s, z))
                assert deck.distance(p) == pytest.approx(1.68, abs=.001)
                assert np.interp(at, s, height)+1.1 == pytest.approx(y)


def test_sweep(pack):
    with gzip.open(ROOT/'web/city/paths.rc') as file:
        rows = np.array(next(span['rows'] for span in json.load(file)['metrosilta']
                             if span['way'] == 'w731943690'))
    walls = {}
    for i in range(13, 21):
        for k in range(-13, -9):
            path = ROOT/f'web/city/tiles/{i}_{k}.rc'
            if path.exists():
                with gzip.open(path) as file:
                    for name, rings, *_ in json.load(file)['walls']:
                        if name.startswith('b'):
                            walls[name] = sh.Polygon(rings[0])
    assert {'b771667', 'b786151', 'b834905'} <= walls.keys()
    deck = sh.Polygon(np.array(pack['stations'][-1]['platform'])[:, [0, 2]])
    assert sh.distance(deck, list(walls.values())).min() > 2.3
    cars = []
    for i, d in enumerate(pack['directions']):
        sign = 1-2*i
        s, x, y, z = np.array(d['points'])[::sign].T
        s = (s-d['underpass'][i])*sign

        def pose(at):
            return np.column_stack([np.interp(at, s, q) for q in (x, z)])

        a = np.arange(-610, s[-1], .5)
        p = pose(a)
        source = rows[:, :2]+sign*rows[:, [3, 2]]*[-1, 1]*rows[:, 4, None]
        knots = np.r_[0, np.cumsum(np.linalg.norm(np.diff(source[::-1], axis=0), axis=1))]
        assert sh.distance(sh.points(p[a <= 0]), sh.LineString(source)).max() < .024
        assert abs(np.interp(a[a <= 0], s, y)-np.interp(-a[a <= 0], knots, rows[::-1, 5])).max() < .002
        tangent = pose(a+1)-pose(a-1)
        side = tangent[:, ::-1]*[-1, 1]/np.linalg.norm(tangent, axis=1)[:, None]
        grid = p[:, None, :]+side[:, None, :]*np.linspace(-1.85, 1.85, 9)[None, :, None]
        gap = np.interp(a, s, y)-np.array([[terrain(*q) for q in row] for row in grid]).max(axis=1)
        assert gap[a <= 0].min() > .38
        assert gap[a >= 175].min() > .35
        assert gap[(a > 0) & (a < 175)].min() < -4.7
        assert a[gap <= 0].max() < (85 if not i else 165)
        span = sorted((np.array(d['bridge'])-d['underpass'][i])*sign)
        assert gap[(a > span[0]+8) & (a < span[1]-8)].min() > 5

        centres = a[a < s[-1]-11.1]
        front, back = pose(centres+7.85), pose(centres-7.85)
        forward = (front-back)/np.linalg.norm(front-back, axis=1)[:, None]
        right = forward[:, ::-1]*[-1, 1]
        body = sh.polygons(np.stack([(front+back)/2+u*forward+v*right for u, v in
                            [(-11.055, -1.6), (11.055, -1.6), (11.055, 1.6), (-11.055, 1.6)]], axis=1))
        cars.append(body)
        assert sh.distance(body, deck).min() > .075
        _, gaps = sh.STRtree(list(walls.values())).query_nearest(body, return_distance=True)
        assert gaps.min() > .55
        origin, axis = rows[-1, :2], rows[-1, 2:4]
        wall = sh.LineString([origin+u*axis+sign*3.91*axis[::-1]*[-1, 1] for u in (-2, 1.1)])
        assert sh.distance(body, wall).min() > .039
    _, gaps = sh.STRtree(cars[0]).query_nearest(cars[1], return_distance=True)
    assert gaps.min() > .38


def test_reject_shifted_tunnel(pack):
    bad = deepcopy(pack)
    bad['directions'][0]['underpass'][0] += 1
    with pytest.raises(ValueError):
        validate(bad)
