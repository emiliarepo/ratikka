"""East Pasila walking and rail regressions without a city bake."""
import json
import subprocess
from types import SimpleNamespace

import numpy as np
import pytest
import shapely as sh

from compiler import kansi, landings, terrain
from compiler.geo import CACHE, ROOT, Feature, Layer, read, xz
from compiler.rail import Alignment


def test_southern_subset():
    city = SimpleNamespace(routes=[SimpleNamespace(key='12-0')])
    kansi.prepare(city)
    assert city.kansi_blocks == []


@pytest.fixture
def district(monkeypatch):
    north = CACHE/'north'
    osm = north/'osm/features.jsonl'
    streets = north/'helsinki/normalized/streets.geojson'
    matched = CACHE/'rails/routes.json'
    if not all(path.exists() for path in (osm, streets, matched)):
        pytest.skip('Requires north city and matched route caches')
    for module in (landings, terrain):
        for key, value in dict(X0=-576, X1=-1, Z0=-3456, Z1=-2880).items():
            monkeypatch.setattr(module, key, value)
    land = terrain.Land.__new__(terrain.Land)
    land.h = np.full((577, 577), 30., dtype=np.float32)
    land.water = np.zeros_like(land.h, dtype=bool)

    ids = {key for _,key,*_ in kansi.SPANS}
    ids.update(f'w{k}' for _,_,members,*_ in kansi.SPANS for k in members)
    with osm.open() as stream:
        ways = Layer(Feature(key, sh.LineString(xz(c)), p)
                     for key,p,c in map(json.loads, stream) if key in ids)
    inventory = {k for _,_,_,items,*_ in kansi.SPANS for k in items}
    shapes = Layer(Feature('s'+str(p['source_id']), sh.transform(sh.geometry.shape(f['geometry']),xz), p)
                   for f in read(streets)['features']
                   if (p:=f['properties'])['source_id'] in inventory)
    routes = read(matched)['routes']
    controls = read(ROOT/'compiler/overrides/13.json')['projected']
    rails = []
    for key in ('13-0','13-1','11-0','11-1'):
        r = Alignment(key,dict(stops=[]),xz(routes[key]['points']),0)
        s,h = np.array([(row[0], row[3]) for row in controls[key]]).T
        r.h = np.interp(r.station,s,h)
        r.finish()
        rails.append(r)
    city = SimpleNamespace(land=land, routes=rails, streets=shapes, ways=ways,
                           crossings=Layer([ways.by_id['w16361025']]), shore=SimpleNamespace(by_way={}))
    kansi.prepare(city)
    return city


def test_clearance_and_walks(district):
    city = district
    assert len(city.crossings) == 4
    for deck in city.crossings:
        assert all(city.shore.by_way[k] is deck for k in deck.get('members'))
        for rail in city.routes:
            xy = sh.get_coordinates(rail.line.intersection(deck.g).segmentize(.2))
            y = terrain.project_rail(rail,xy)[2]
            assert len(y) > 10
            assert np.max(abs(city.land.height(xy)-y)) < .12
            soffit = kansi.grade(deck.get('axis'), xy)-deck.get('depth')
            assert np.min(soffit-y) > (5.8 if deck.id == 'w24424772' else 4.93)
            assert all(g.distance(rail.line) > 2.5 for g in city.kansi_blocks)

    # Use the client triangle lookup, metre-grid diagonals and wall sweep.
    cells = {}
    for i in range(3):
        for j in range(2):
            h = city.land.h[j*192:j*192+193, i*192:i*192+193]
            cells[f'{i-3}_{j-18}'] = np.rint(h*100).astype(int).ravel().tolist()
    sample = dict(crossings=[d.p for d in city.crossings], bridges=[], platforms=[],
                  walls=[[i,[list(g.exterior.coords)]] for i,g in enumerate(city.kansi_blocks)],
                  cells=cells)
    subprocess.run(['node','--input-type=module','-e',"""
        import assert from 'node:assert/strict'
        import {readFileSync} from 'node:fs'
        import {kansiWires} from './web/town/ground/decks/index.js'
        import {Ground} from './web/town/ground/spatial.js'
        const data=JSON.parse(readFileSync(0,'utf8'))
        const g=new Ground({cells:[],materials:['pavement'],sea:.2},data)
        for(const [key,h] of Object.entries(data.cells)){
          const [i,k]=key.split('_').map(Number)
          g.tiles.set(key,{key,i,k,x:i*192,z:k*192,h,ground:new Uint8Array(195*195),
                           blocked:[],factor:1,dim:195,walls:data.walls})
        }
        const wires=kansiWires(data)
        for(const d of data.crossings){
          const [x,z,u,v,L,y]=d.axis
          const mid={x:x+u*L/2,z:z+v*L/2}
          assert(wires.covered(mid))
          assert.equal(wires.contactHeight(mid),d.name==='Kirjurinkatu'?5.5:4.78)
          for(const t of d.flanks.length?[-3.8,3.8]:[0]){
            const p=g.surface(x-14*u-t*v,z-14*v+t*u)
            assert(!p.blocked)
            for(const sign of [1,-1]){
              const dist=sign*(L+24)
              assert(g.move(p,dist*u,dist*v),d.name+' '+t+' '+sign)
            }
            assert.equal(g.levels.secondary(x+u*L/2-v*t,z+v*L/2+u*t,y-5),null)
          }
        }
    """],input=json.dumps(sample),text=True,cwd=ROOT,check=True)
