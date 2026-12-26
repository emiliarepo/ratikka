"""Contract checks against the live local OSM extract, without a city bake."""
import json
from types import SimpleNamespace
import numpy as np
import pytest
from compiler.geo import CACHE, X0, Z0, osm
from compiler.height_owners import Ground
from compiler.yard import C, S, on, prepare


@pytest.fixture(scope='module')
def yard():
    if not (CACHE/'osm/features.jsonl').exists():
        pytest.skip('local OSM extract unavailable')
    ways,nodes = osm()
    h = np.full((-140-Z0,-160-X0),5.,dtype='float32')
    data = prepare(SimpleNamespace(ways=ways,nodes=nodes,land=Ground(h=h)))
    return json.loads(json.dumps(data,allow_nan=False)), h


def test_trace_and_straight_train_pads(yard):
    data,h = yard
    assert len(data['tracks']) == len(data['pads']) == 19
    assert len(data['branches']) == 4
    for n,(track,pad) in enumerate(zip(data['tracks'],data['pads']),1):
        p = track['points']
        assert p[-1][1] == -500 and track['stop'] in p
        assert all(a[1]>b[1] for a,b in zip(p,p[1:]))
        assert pad['ref'] == str(n) and pad['track'] == n
        assert pad['side'] == (-1 if n%2 else 1)
        assert pad['bufferZ']-pad['z'] == pytest.approx(42)
        for dz in np.linspace(-37.6,37.6,17):
            assert abs(on(p,pad['z']+dz)-pad['x']-dz*np.tan(pad['yaw'])) < .03
        x,z = pad['x'],pad['z']
        assert h[round(z*C-x*S-100)-Z0,round(x*C+z*S-200)-X0] == pytest.approx(3.14)
    assert h[0,0] == 5


def test_continuous_cross_sections(yard):
    data,_ = yard
    for z in np.arange(-499.91,-53.3,.25):
        row = []
        for kind,n,a,b,l,m,r,t in data['spans']:
            if b<z<=a:
                f = (a-z)/(a-b)
                row.append((l+(m-l)*f,r+(t-r)*f,kind))
        row.sort()
        assert row and all(l<r for l,r,k in row)
        assert all(abs(q[1]-p[0])<.003 for q,p in zip(row,row[1:]))
        for tr in data['tracks']:
            if tr['points'][0][1] < z:
                continue
            x = on(tr['points'],z)
            assert any(l<x<r and k=='bed' for l,r,k in row)
            if z > tr['end']+.2:
                u = x+tr['side']*2.7
                assert any(l<u<r and k=='deck' for l,r,k in row)
