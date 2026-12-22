"""Reviewed ground junctions, the street above Kluuvi and its independent ramp."""
from functools import lru_cache
from types import SimpleNamespace

import numpy as np
import pytest
from shapely import LineString, box

from compiler.ajotie import hallituskatu, throats
from compiler.geo import Feature, Layer, OUT, T, X0, Z0
from compiler.layout import GRASS, ROAD, SETT, ROADSETTS, CAST_ROAD
from compiler.validate import decode, unpack


def test_survey_blend_preserves_high_ground_and_window_boundary():
    h = np.full((14-Z0, 603-X0), 1.8, dtype='float32')
    h[-26-Z0, 550-X0] = 10.1
    hallituskatu(h, np.broadcast_to(9.1, h.shape))
    assert h[-22-Z0, 581-X0] == pytest.approx(9.1)
    assert h[-26-Z0, 550-X0] == pytest.approx(10.1)
    assert h[-22-Z0, 528-X0] == pytest.approx(1.8)
    assert 1.8 < h[-22-Z0, 532-X0] < 9.1


def test_refuse_new_levels_and_water():
    f = Feature('s70487', box(5780,-940,5790,-916), dict(material=SETT))
    way = Feature('w949511623', LineString([(5770,-927),(5791,-928)]),
                  dict(highway='tertiary', surface='asphalt'))
    empty = Layer([])
    city = SimpleNamespace(streets=Layer([f]), ways=Layer([way]), bridges=empty,
                           platforms=empty, crossings=empty, land=SimpleNamespace(sea=empty))
    assert next(throats(city)).get('material') == ROAD
    for key in ('tunnel', 'bridge', 'covered', 'level', 'layer'):
        way.p[key] = '1' if key in ('level','layer') else 'yes'
        with pytest.raises(ValueError):
            next(throats(city))
        del way.p[key]
    city.land.sea = Layer([f])
    with pytest.raises(ValueError):
        next(throats(city))


@lru_cache(None)
def tile(i, k):
    data = unpack(f'tiles/{i}_{k}.rc')
    n = data['factor']
    return (decode(data['ground'],'u1').reshape(T*n+2,-1), n,
            decode(data['h'],'<i2').reshape(T+1,-1).astype(float)*.01)


def surface(x, z):
    i, k = int(x//T), int(z//T)
    g, n, h = tile(i,k)
    x, z = x-i*T, z-k*T
    a, b = int(x), int(z)
    u, v = x-a, z-b
    (p,q),(r,s) = h[b:b+2,a:a+2]
    y = p+(q-p)*u+(r-p)*v if u+v <= 1 else s+(r-s)*(1-u)+(q-s)*(1-v)
    return g[int(z*n)+1,int(x*n)+1], y


compiled = pytest.mark.skipif(not (OUT/'city.json').exists(), reason='compile the city first')


@compiled
def test_divided_road_and_t_junction():
    for a,b in [((5784,-928),(5816,-925)), ((5784,-939),(5816,-935.6)),
                ((5536,-553.5),(5541.3,-554.2)), ((5541.3,-554.2),(5546.15,-550.4)),
                ((5536.6,-554),(5546.15,-550.4))]:
        for x,z in np.linspace(a,b,101):
            assert surface(x,z)[0] == ROAD, (x,z)
    assert surface(5811,-910)[0] == GRASS
    assert surface(5543,-545)[0] == GRASS


@compiled
def test_hallituskatu_continuity_across_tile_boundary_and_mariankatu():
    for a,b in [((536,-18.4),(598.6,-22.2)), ((598.3,-29),(599.2,-9.6))]:
        profile = [surface(x,z) for x,z in np.linspace(a,b,101)]
        assert all(m == ROAD and 8.3 < y < 9.6 for m,y in profile)
        assert np.max(abs(np.diff([y for _,y in profile]))) < .08*np.linalg.norm(np.subtract(a,b))/100


@compiled
def test_fabianinkatu_portal_cross_sections():
    for a,b,material in [((164.949,-272.388),(163.816,-300.086),ROADSETTS),
                         ((169.762,-272.083),(168.527,-298.456),CAST_ROAD)]:
        dx,dz = np.subtract(b,a)
        side = 1.4*np.array([-dz,dx])/np.hypot(dx,dz)
        for p in np.linspace(a,b,101):
            assert surface(*p)[0] == material
            assert abs(surface(*(p-side))[1]-surface(*(p+side))[1]) < 2.8*.08
    assert surface(164.788,-276.328)[1] == pytest.approx(6.,abs=.08)
    assert surface(164,-276)[1]-surface(169,-276)[1] > 2.8


@compiled
def test_ground_moves_both_ways_but_cannot_enter_the_portal():
    import subprocess
    from compiler.geo import ROOT

    subprocess.run(['node', '--input-type=module', '-e', """
        import assert from 'node:assert/strict'
        import {readFileSync} from 'node:fs'
        import {gunzipSync} from 'node:zlib'
        import {Ground,hydrate} from './web/town/ground/spatial.js'
        const read=f=>JSON.parse(gunzipSync(readFileSync('web/city/'+f+'.rc')))
        const g=new Ground(JSON.parse(readFileSync('web/city/city.json')),read('paths'))
        for(const key of ['30_-5','28_-3','0_-2','2_-1','3_-1']){
          g.tiles.set(key,hydrate(read('tiles/'+key)))
        }
        const paths=[
          [[5784,-928],[5816,-925]], [[5816,-935],[5784,-939]],
          [[5532,-553],[5547,-550]], [[536,-18],[599,-22]],
          [[164,-298],[164.95,-272.4]], [[599,-30],[599,-12]]
        ]
        for(const [a,b] of paths)for(const hz of [10,60])for(const [p,q] of [[a,b],[b,a]]){
          const pos=g.surface(...p), n=Math.ceil(Math.hypot(p[0]-q[0],p[1]-q[1])*hz/5)
          assert(!pos.blocked)
          for(let i=0;i<n;i++)assert(g.move(pos,(q[0]-p[0])/n,(q[1]-p[1])/n),JSON.stringify(pos))
        }
        assert(g.surface(169,-276).blocked)
        assert(!g.move(g.surface(164,-276),10,0))
        assert(!g.move(g.surface(174,-276),-10,0))
    """], cwd=ROOT, check=True)
