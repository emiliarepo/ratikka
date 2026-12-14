"""Directed running rail contracts, with an optional local six-path sweep."""
import gzip
import json
from types import SimpleNamespace

import numpy as np
import pytest
from scipy.spatial import cKDTree

from compiler import nihti
from compiler.geo import CACHE, OUT, read, xz
from compiler.sharing import compile_routes


def path(key, x, z=0, h=0):
    x, z, h = np.broadcast_arrays(x, z, h)
    xy = np.column_stack((x, z))
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(xy, axis=0), axis=1))]
    return SimpleNamespace(key=key, station=s, xy=xy, h=h)


def test_offset_endpoints_and_order():
    a, b = path('13-1', [-3.187, 20]), path('11-1', [0, 40])
    assert compile_routes([a, b]) == dict(version=1, spans=[
        dict(owner=a.key, other=b.key, knots=[[3.187, 0], [23.187, 20]])])
    assert compile_routes([b, a])['spans'][0]['knots'] == [[0, 3.187], [20, 23.187]]
    with pytest.raises(ValueError, match='Duplicate'):
        compile_routes([a, a])


@pytest.mark.parametrize('other', [
    path('reverse', [100, 0]), path('higher', [0, 100], h=4),
    path('parallel', [0, 100], .05), path('cross', [50, 50], [-10, 10]),
    path('shallow', [0, 100], [-.05, .05]), path('touch', [99, 120]),
])
def test_unshared(other):
    assert not compile_routes([path('a', [0, 100]), other])['spans']


def test_separate_runs_and_tangent_switch():
    x = np.arange(101)
    z = np.maximum(0, 1-((x-50)/20)**2)**3
    a, b = path('a', x), path('b', x, z)
    first, last = compile_routes([a, b])['spans']
    assert 30 <= first['knots'][-1][0] <= 31
    assert 69 <= last['knots'][0][0] <= 70
    b = path('b', x, h=np.where((x > 40) & (x < 60), 4, 0))
    assert len(compile_routes([a, b])['spans']) == 2


def local_paths():
    root = CACHE/'rails'
    if not all(p.exists() for p in (OUT/'paths.rc', root/'routes.json', root/'tracks.geojson')):
        pytest.skip('Requires compiled 12 and matched OSM rail cache')
    with gzip.open(OUT/'paths.rc') as f:
        compiled = json.load(f)['routes']
    routes = read(root/'routes.json')['routes']
    nihti.connect(routes['13-1'], routes['13-0'])
    paths = []
    for key in ('12-0', '12-1'):
        route = compiled[key]
        xyz = np.asarray(route['points'])
        paths.append(SimpleNamespace(key=key, station=np.linspace(0, route['length'], len(xyz)),
                                     xy=xyz[:, [0,2]], h=xyz[:,1]))
    for key in ('13-0', '13-1', '11-0', '11-1'):
        raw = path(key, *xz(routes[key]['points']).T)
        s = np.linspace(0, raw.station[-1], int(np.ceil(raw.station[-1]))+1)
        xy = np.column_stack([np.interp(s, raw.station, x) for x in raw.xy.T])
        # Temporary profiles inherit 12 on coincident rail and are flat elsewhere.
        h = np.zeros(len(s))
        for a in paths[:2]:
            d, i = cKDTree(a.xy).query(xy)
            h[d < 1] = a.h[i[d < 1]]
        paths.append(SimpleNamespace(key=key, station=s, xy=xy, h=h))
    return paths


def test_local_contacts_and_stations():
    paths = local_paths()
    data = json.loads(json.dumps(compile_routes(paths), allow_nan=False))
    expected = {
        ('12-0','12-1'): [0,7539.064,65,7604.064],
        ('12-0','13-0'): [2414.449,0,2490.25,75.801],
        ('12-0','13-1'): [2266.5,6186.365,2419.955,6339.82],
        ('12-0','11-1'): [2553,5769.062,5334.5,8550.562],
        ('12-1','13-1'): [5195,5775.555,5314.25,5894.805],
        ('12-1','11-0'): [2338.75,808.009,5122.75,3592.008],
        ('13-0','13-1'): [0,6334.314,5.506,6339.82],
        ('13-0','11-0'): [139.75,3646.085,5871.464,9377.825],
        ('13-1','11-1'): [0,0,5708,5707.99],
    }
    by_key = {r.key: r for r in paths}
    tables = {}
    for span in data['spans']:
        pair = span['owner'], span['other']
        knots = np.array(span['knots'])
        assert knots[[0,-1]].ravel() == pytest.approx(expected.pop(pair), abs=.002)
        assert np.all(np.diff(knots, axis=0) > 0)
        # Sweep the encoded table at 10 cm steps, including both seam contacts.
        x, y = knots.T
        s = np.linspace(x[0], x[-1], int(np.ceil((x[-1]-x[0])*10))+1)
        t = np.interp(s, x, y)
        a, b = (by_key[key] for key in pair)
        p = np.column_stack([np.interp(s, a.station, u) for u in a.xy.T])
        q = np.column_stack([np.interp(t, b.station, u) for u in b.xy.T])
        gap = np.linalg.norm(p-q, axis=1)
        assert gap.max() < .05
        assert gap[[0,-1]].max() < .004
        assert np.max(abs(np.interp(s,a.station,a.h)-np.interp(t,b.station,b.h))) < .02
        tables[pair] = knots.T
        tables[pair[::-1]] = knots.T[::-1]
    assert not expected

    def mapped(a, b, s):
        if (a,b) in tables:
            x,y = tables[a,b]
            if x[0] <= s <= x[-1]:
                return np.interp(s,x,y)
        return None

    # Pasila station, Sompasaari, Korkeasaari and the Nihti departure.
    for a,b,s,t in [('13-0','11-0',4984,8490), ('13-1','11-1',872,872),
                    ('11-0','13-0',3907,401), ('12-0','11-1',2902,6118),
                    ('12-0','11-1',2700,5916),  # Finkensilta
                    ('12-1','11-0',4799,3268), ('13-1','12-0',6309.82,2389.86)]:
        assert mapped(a,b,s) == pytest.approx(t, abs=1)
    for a,b,s in [('13-0','11-1',4984), ('13-1','13-0',872),
                  ('11-0','11-1',0), ('11-1','12-0',9246),
                  ('12-0','11-0',2700), ('12-0','13-0',2700),
                  ('13-1','11-1',5870)]:
        assert mapped(a,b,s) is None


def test_only_at_grade_transverse_diamonds():
    main=path('east',[-10,0,10])
    crossing=path('south',[0,0,0],[-10,0,10])
    upper=path('high',[0,0,0],[-10,0,10],h=6)
    assert compile_routes([main,crossing,upper])['crossings']==[['east','south',10,10]]
    crossing.stops=[{'s':11},{'s':18}]
    assert 'crossings' not in compile_routes([main,crossing])
