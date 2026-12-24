"""Small north-cache fixture. No compiled tiles required."""
import json
import subprocess
from types import SimpleNamespace

import numpy as np
import pytest
import shapely as sh

from compiler import landings, terrain, pasilansilta as ps
from compiler.geo import CACHE, ROOT, Layer, Feature, read, xz
from compiler.rail import Alignment


def test_optional():
    city = SimpleNamespace(routes=[])
    ps.prepare(city)
    assert city.pasila is None and not city.pasila_blocks


@pytest.fixture
def station(monkeypatch):
    north = CACHE/'north/osm/features.jsonl'
    if not north.exists() or not (CACHE/'rails/routes.json').exists():
        pytest.skip('requires north OSM and matched route caches')
    for module in (landings,terrain):
        for k,v in dict(X0=-1000,X1=-550,Z0=-3300,Z1=-2950).items():
            monkeypatch.setattr(module,k,v)
    land = terrain.Land.__new__(terrain.Land)
    land.h = np.full((351,451),32.,dtype=np.float32)
    land.water = np.zeros_like(land.h,dtype=bool)
    ids = {'w'+str(i) for group in (ps.TRACKS,ps.ROADS,ps.PATHS,ps.TUNNEL,ps.ISLANDS)
           for row in group for i in row}
    ids.update(ps.CROSSINGS)
    ways = []
    with north.open() as source:
        for record in source:
            if record.split('"',2)[1] in ids:
                key,props,coords = json.loads(record)
                ways.append(Feature(key,sh.LineString(xz(coords)),props))
    routes = read(CACHE/'rails/routes.json')['routes']
    controls = read(ROOT/'compiler/overrides/13.json')['projected']
    rails = []
    for key in ('13-0','13-1','11-0','11-1'):
        r = Alignment(key,dict(stops=[]),xz(routes[key]['points']),0)
        s,_,_,h = np.array([p[:4] for p in controls[key]]).T
        r.h = np.interp(r.station,s,h)
        r.finish()
        rails.append(r)
    city = SimpleNamespace(land=land,ways=Layer(ways),routes=rails)
    ps.prepare(city)
    return city


def test_grade(station):
    city = station
    assert city.pasila_outline.is_valid
    for r in city.routes:
        ground = city.land.height(r.xy)
        h = ps.deck_heights(city.land,r,ground)
        mask = sh.contains_xy(city.pasila_outline,*r.xy.T)
        assert mask.sum()>300
        assert np.max(abs(h[mask]-r.h[mask]))<.065
        assert np.array_equal(h[~mask],ground[~mask])
    assert len(city.pasila_blocks)>15
    rails = [f for f in city.pasila['lines'] if f['kind']=='rail']
    assert len(rails)==12
    assert len({tuple(f['ids']) for f in city.pasila['islands']})==5
    for f in city.pasila['lines']:
        samples = np.array(sh.segmentize(sh.LineString(f['points']),1).coords)
        delta = city.land.height(ps.world(samples[:,::2]))-samples[:,1]
        if f['kind']=='tunnel':
            assert min(delta)>5.4
        else:
            assert max(abs(delta))<.07
    for f in rails:
        g = sh.LineString(ps.world(np.array(f['points'])[:,::2]))
        for r in city.routes:
            p = g.intersection(r.line)
            assert p.geom_type=='Point' and not p.is_empty
            yard = city.land.at(p.x,p.y)
            assert 22.7<yard<22.9
            h = np.interp(r.line.project(p),r.station,r.h)
            assert h-.035-1.215-(yard+.232)>6.5
        assert min(b.distance(g) for b in city.pasila_blocks)>1.2


def test_walk_and_mesh(station):
    subprocess.run(['node','--input-type=module','-e',"""
        import assert from 'node:assert/strict'
        import {readFileSync} from 'node:fs'
        import {Raycaster,Vector3} from 'three'
        import {createPasilansilta} from './web/town/bridges/pasila/index.js'
        assert.equal(createPasilansilta({}),null)
        const data=JSON.parse(readFileSync(0,'utf8'))
        const p=createPasilansilta({pasila:data})
        assert.equal(p.group.children.length,3)
        p.group.updateMatrixWorld()
        for(const m of p.group.children)
          assert(m.geometry.attributes.position.array.every(Number.isFinite))
        const get=(u,v,h=NaN)=>{
          const {x,z}=p.group.localToWorld(new Vector3(u,0,v))
          return p.surface(x,z,h)
        }
        for(const fps of [15,60]){
          for(const sign of [-1,1]){
            let prev
            for(let t=.001;t<306.999;t+=3/fps){
              const d=sign>0?t:307-t,i=Math.floor(d)
              const row=data.rows[i],next=data.rows[i+1]
              const v=row[13]+(next[13]-row[13])*(d-i)-1.4
              const hit=get(d-228,v,prev)
              assert(hit&&!hit.blocked)
              if(prev!==undefined)assert(Math.abs(hit.y-prev)<.08)
              prev=hit.y
            }
          }
        }
        for(const [u,v] of [[-90,-41],[-6,-61],[6,24],[33.5,-25],[-202,1],[-25.1,14.4]]){
          const hit=get(u,v)
          assert(hit&&!hit.blocked)
          const ray=new Raycaster(new Vector3(hit.x,40,hit.z),new Vector3(0,-1,0))
          const mesh=ray.intersectObject(p.group.children[0])[0]
          assert(Math.abs(mesh.point.y-hit.y)<.03)
        }
        assert.equal(get(-90,-41).y,32.3)
        assert.equal(get(-6,-61).y,31.94)
        assert(get(12,26.9).blocked)
        assert.equal(get(-54,2,17),null)
        for(const [u,v,y] of data.piers){
          assert(get(u,v,y+.4).blocked)
          assert(!get(u,v).blocked)
        }
        p.update(1)
        p.dispose()
        assert.equal(p.group.children.length,0)
    """],input=json.dumps(station.pasila),text=True,cwd=ROOT,check=True)


def test_open_streets(monkeypatch):
    for module in (landings,terrain):
        for k,v in dict(X0=-1000,X1=-550,Z0=-3300,Z1=-2950).items():
            monkeypatch.setattr(module,k,v)
    road = dict(highway='primary')
    ways = []
    for n,(ids,x) in enumerate(zip(ps.TUNNEL,(-769,-783))):
        ways += [Feature(f'w{ids[0]}',sh.LineString([(x+14,-3180),(x+14,-3108)]),road|dict(tunnel='yes')),
                 Feature(f'w{ids[1]}',sh.LineString([(x+14,-3108),(x,-3042)]),road|dict(tunnel='yes')),
                 Feature(f'w{n}',sh.LineString([(x,-3042),(x-14,-2960)]),road)]
    streets = list(ps.ramps(Layer(ways)))
    assert len(streets)==2
    rows = np.zeros((2,28))
    rows[:,0],rows[:,19] = (-235,90),30
    ground = []
    for ramps in ((),streets):
        land = terrain.Land.__new__(terrain.Land)
        land.h = np.full((351,451),10.,dtype=np.float32)
        land.water = np.zeros_like(land.h,dtype=bool)
        ps.terrain(land,rows,ramps=ramps)
        ground.append(land)
    hill,cut = ground
    before = [(x-14*t,-3042+82*t) for x in (-769,-783) for t in (.02,.05,.1)]
    assert max(hill.at(*p) for p in before)>12
    assert max(cut.at(*p) for p in before)<10.1
    # The hill over the tunnel stays.
    inside = [(-765,-3061),(-762,-3075)]
    assert [cut.at(*p) for p in inside]==[hill.at(*p) for p in inside]
