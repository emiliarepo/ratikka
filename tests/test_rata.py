"""North extract contract without a city build."""
import json
import subprocess
from types import SimpleNamespace

import numpy as np
import pytest
import shapely as sh

from compiler import geo, landings, pasilansilta as ps, rata, terrain, yard


def test_optional():
    city = SimpleNamespace(pasila=None)
    rata.prepare(city)
    assert city.rata is None and not city.rata_blocks and city.rata_outline is None


@pytest.fixture(scope='module')
def scene():
    source = geo.CACHE/'north/osm/features.jsonl'
    if not source.exists():
        pytest.skip('north OSM unavailable')
    ways,nodes = [],[]
    area = sh.box(-1000,-3600,-100,-100)
    for record in source.open():
        if not any(k in record for k in ('"railway"','"bridge"','"highway"')):
            continue
        key,tags,en = json.loads(record)
        if key.startswith('n'):
            if tags.get('railway')=='buffer_stop':
                nodes.append(geo.Feature(key,sh.Point(geo.xz(en)),tags))
        elif len(en)>1:
            line = sh.LineString(geo.xz(en))
            if line.intersects(area):
                ways.append(geo.Feature(key,line,tags))
    land = terrain.Land.__new__(terrain.Land)
    land.h = np.full((3501,901),3.14,dtype='float32')
    land.water = np.zeros_like(land.h,dtype=bool)
    city = SimpleNamespace(land=land,pasila=True,ways=geo.Layer(ways),nodes=geo.Layer(nodes))
    with pytest.MonkeyPatch.context() as mp:
        for module in (landings,terrain,yard):
            mp.setattr(module,'X0',-1000)
            mp.setattr(module,'Z0',-3600)
        city.yard = yard.prepare(city)
        rata.prepare(city)
        yield city


def test_joins(scene):
    data = scene.rata
    assert len(data['points'])>=60 and len(data['islands'])==5
    ends = np.array([p for f in data['lines'] for p in (f['points'][0],f['points'][-1])])
    def joined(x,y,z):
        assert np.min(np.linalg.norm(ends-[x,y,z],axis=1))<.003
    for f in scene.yard['tracks']+scene.yard['branches']:
        x,z = yard.frame(*f['points'][-1])
        joined(x,3.55,z)
    for ids in ps.TRACKS:
        line = ps.way(scene,ids,'rail')['points']
        for u,y,v in (line[0],line[-1]):
            x,z = ps.world([u,v])
            joined(x,y+.232,z)
    for f in data['lines']:
        p = np.array(f['points'])
        assert np.max(np.abs(np.diff(p[:,1]))/np.linalg.norm(np.diff(p[:,::2],axis=0),axis=1))<.02
        assert np.all((ps.local(p[:,::2])[:,1]>=59.999)|(ps.local(p[:,::2])[:,1]<=-97.999))
        assert np.max(sh.distance(sh.points(p[:,::2]),scene.ways.by_id[f['id']].g))<.001


def test_crossings(scene):
    assert scene.rata_outline.is_valid
    for x,z,h in [(-519,-1729,3.04),(-690,-2581,9.14),(-576,-1975,7.57)]:
        assert scene.land.at(x,z)==pytest.approx(h)
        assert not any(b.contains(sh.Point(x,z)) for b in scene.rata_blocks)
    for s in scene.rata['spans'][:3]:
        assert min(y for x,y,z in s['points'])-s['thickness']-s['road']>5.4
    cache = geo.CACHE/'rails/routes.json'
    if not cache.exists():
        pytest.skip('matched routes unavailable')
    routes = geo.read(cache)['routes']
    for key in ('11-0','11-1','13-0','13-1'):
        line = sh.LineString(geo.xz(routes[key]['points']))
        assert line.distance(scene.rata_outline)>40
        assert all(line.distance(sh.LineString(np.array(f['points'])[:,::2]))>40
                   for f in scene.rata['lines'])


def test_mesh(scene):
    subprocess.run(['node','tests/rata.test.mjs','--live'],cwd=geo.ROOT,check=True,
                   input=geo.compact(scene.rata))


@pytest.mark.parametrize('missing', [None, 'bank', 'upper clearance', 'lower clearance', 'approach'])
def test_intermediate_railway_uses_banks_and_preserves_street(missing):
    def rail(key, z, a, b, **tags):
        return geo.Feature(key, sh.LineString([(a,z),(b,z)]), dict(railway='rail', **tags))

    bridge = dict(layer='1', bridge='yes')
    ways = [rail('split', 0, -9, -1, **bridge), rail('continued', 0, -1, 9, **bridge),
            rail('reverse', 6, 9, -9, **bridge),
            geo.Feature('street', sh.LineString([(0,-12),(0,12)]), dict(highway='tertiary'))]
    for z in (0,6):
        ways.append(rail(f'west{z}', z, -32, -9))
        if z or missing != 'approach':
            ways.append(rail(f'east{z}', z, 32, 9))
    upper = 30 if missing == 'upper clearance' else 35
    pair = [SimpleNamespace(poly=sh.box(-5,z,5,z+6), axis=[0,-3,0,1,12,upper,upper,0])
            for z in (-3,3)]
    street = 21 if missing == 'lower clearance' else 17

    def height(xy):
        x,z = xy.T
        bank = abs(x) > 20
        if missing == 'bank':
            bank &= (x < 0) | (z < 3)
        return np.where(bank, 24+x*.01, street)

    land = SimpleNamespace(height=height, at=lambda x,z: street)
    result = rata.intermediate(geo.Layer(ways), land, pair)
    if missing:
        assert result is None
        return
    span, lines = result
    assert {line['id'] for line in lines} == {'split', 'reverse'}
    assert span['direction'] == [1,0]
    assert span['road'] == street
    assert min(y for x,y,z in span['points'])-span['thickness'] > street+5
    footprint = sh.Polygon(np.array(span['points'])[:,::2])
    for line in lines:
        x,y,z = np.array(line['points']).T
        assert footprint.covers(sh.LineString(np.column_stack((x,z))))
        assert y == pytest.approx(24+.385+.01*x, abs=.011)
