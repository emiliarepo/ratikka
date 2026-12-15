"""Audit the optional western bores against the expanded city and through service."""
from base64 import b64decode
from collections import Counter
import gzip
import hashlib
import json

import numpy as np
import pytest
import shapely as sh
from scipy.ndimage import label

from compiler.geo import xz
from compiler.metro import CACHE, KULOSAARI_OUTPUT, ROOT, compile_metro, validate
from compiler.metro_survey import terrain


@pytest.fixture(scope='module', params=['lauttasaari', 'koivusaari'])
def pack(request):
    path = ROOT/f'.local/metro-{request.param}/metro.rc'
    if not path.exists():
        pytest.skip(f'Build python -m compiler.metro --west {request.param}')
    with gzip.open(path) as file:
        data = json.load(file)
    validate(data)
    return request.param, data


@pytest.fixture(scope='module')
def water():
    source = CACHE/'extent/helsinki/normalized/water.geojson'
    assert hashlib.sha256(source.read_bytes()).hexdigest() == (
        'ab1ceceb4184a73442c6d42e525633b97a11d06c518870d869c542e09bec51ac')
    sea = sh.union_all(sh.transform(sh.from_geojson(source.read_text()), xz))
    sh.prepare(sea)
    return sea


def test_rebuild(pack):
    name, _ = pack
    assert compile_metro(west=name) == (ROOT/f'.local/metro-{name}/metro.rc').read_bytes()


def test_calls_and_service(pack):
    name, data = pack
    count = 2 if name == 'koivusaari' else 1
    assert hashlib.sha256(KULOSAARI_OUTPUT.read_bytes()).hexdigest() == (
        '3766b8a113af66479459b350cbf6e7176a3cce17cfbd9474df528fbc69ee97ee')
    with gzip.open(KULOSAARI_OUTPUT) as file:
        previous = json.load(file)
    assert [(s['id'], s['fi'], s['sv']) for s in data['stations'][:-8]] == [
        ('1000119', 'Koivusaari', 'Björkholmen'), ('1000118', 'Lauttasaari', 'Drumsö')][-count:]
    for i, d in enumerate(data['directions']):
        stops = d['stops']
        expected = [[('1310603', 'H0011'), ('1310601', 'H0013')],
                    [('1310604', 'H0010'), ('1310602', 'H0012')]][i][-count:]
        assert [(s['stopId'], s['code']) for s in stops[::1-2*i][:-8]] == expected
        section = slice(None, -count) if i else slice(count, None)
        for trip, old in zip(d['trips'], previous['directions'][i]['trips'], strict=True):
            assert dict(trip, arrivals=trip['arrivals'][section], departures=trip['departures'][section]) == old
        times = np.array([t['departures'] for t in d['trips']])
        intervals = abs(np.diff(times[:, ::1-2*i]))
        assert Counter(intervals[:, -8]) == [{120: 661, 180: 1258}, {120: 1213, 180: 706}][i]
        if count == 2:
            assert np.all(intervals[:, 0] == 120)

        # Fit outward from the middle call with the host's whole-leg speed bound.
        minimum = []
        for a, b in zip(stops, stops[1:]):
            limit = [v for s, v in d['limits'] if s <= a['s']][-1]
            top = min([limit]+[v for s, v in d['limits'] if a['s'] < s < b['s']])/3.6
            minimum.append(int(np.ceil((b['s']-a['s'])/top+top/1.2))+12)
        times += np.array([np.datetime64(t['date']).astype(int)*86400 for t in d['trips']])[:, None]
        middle = len(minimum)//2
        for j in range(middle, len(minimum)):
            times[:, j+1] = np.maximum(times[:, j+1], times[:, j]+minimum[j])
        for j in range(middle-1, -1, -1):
            times[:, j] = np.minimum(times[:, j], times[:, j+1]-minimum[j])
        assert minimum[::1-2*i][:count] == [100, 156+i][-count:]
        assert np.diff(times, axis=0).min() >= 120


def test_street_access(pack, water):
    _, data = pack
    city = json.loads((ROOT/'web/city/city.json').read_text())
    assert water.covers(sh.box(-2880, 576, -2688, 768))
    for station in data['stations'][:-8]:
        expected = ['n4107592801'] if station['id'] == '1000119' else ['n4169114696', 'n4709018766']
        assert [e['id'] for e in station['entrances']] == expected
        for entry in station['entrances']:
            x, z = entry['x'], entry['z']
            i, k = x//192, z//192
            key = f'{i}_{k}'
            assert key in city['cells']
            with gzip.open(ROOT/f'web/city/tiles/{key}.rc') as file:
                tile = json.load(file)
            blocked = np.unpackbits(np.frombuffer(b64decode(tile['blocked']), 'u1'), bitorder='little')
            height = np.frombuffer(b64decode(tile['h']), '<i2').reshape(193, 193)*.01
            v, u = np.mgrid[:193, :193]
            dry = ~sh.intersects_xy(water, u+192*i, v+192*k) & (height > city['sea'])
            area, _ = label(dry & (blocked[:193**2].reshape(193, 193) == 0))
            component = area[z%192, x%192]
            assert component and abs(height[z%192, x%192]-entry['y']) < .001
            assert np.count_nonzero(area == component) > 20000
            assert sh.Point(x, z).distance(water) > 20


def test_tunnel_cover_and_islands(pack, water):
    name, data = pack
    axes = []
    for i, d in enumerate(data['directions']):
        s, x, y, z = np.array(d['points'])[::1-2*i].T
        end = next(t['s'] for t in d['stops'] if t['station'] == '1000101')
        keep = (s-end)*(1-2*i) <= 0
        axis = sh.LineString(np.column_stack((x[keep], z[keep])))
        axes.append(axis)
        grade = abs(np.diff(y[keep])/np.diff(s[keep]))
        assert grade.max() < .025
        assert min(y[keep]) == pytest.approx(-40, abs=.001)
        for station in data['stations'][:-8]:
            island = sh.Polygon(np.array(station['platform'])[:, [0, 2]])
            assert island.minimum_clearance > 15
            assert axis.distance(island) == pytest.approx(1.68, abs=.001)

        # Probe both sides and the centre of the M300 at one-metre intervals.
        distance = np.arange(0, axis.length)
        points = sh.get_coordinates(sh.line_interpolate_point(axis, distance))
        tangent = np.gradient(points, axis=0)
        normal = tangent[:, ::-1]*[-1, 1]
        roof = np.interp(distance, abs(s[keep]-s[0]), y[keep])+3.7
        for offset in (-1.6, 0, 1.6):
            probes = points+offset*normal
            wet = sh.intersects_xy(water, *probes.T)
            # The compiler sets sea terrain to -1.6 m and omits open water tiles.
            ground = np.array([-1.6 if sea else terrain(*p) for sea, p in zip(wet, probes)])
            assert wet.sum() > 350
            assert (ground-roof)[wet].min() > (25 if name == 'koivusaari' else 33)
            assert (ground-roof).min() > 22
    assert axes[0].distance(axes[1]) > 16
