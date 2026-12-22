"""Small northern sample. No city bake or other service's overrides required."""
import json
from types import SimpleNamespace
import subprocess

import numpy as np
import pytest
import shapely as sh

from compiler import landings, terrain, vallila
from compiler.geo import CACHE, ROOT, Layer, Feature, read, xz
from compiler.rail import Alignment


def test_brook_cycle_lane_keeps_its_width_on_both_banks():
    # The measured bridge surface extends 2.1 m beyond the western slab.
    # At the east end a piece of dry-road inventory lies inside the slab.
    deck = Feature(vallila.PURO,sh.box(.4,0,16.2,7),{})
    streets = Layer([
        Feature('s644851',sh.box(-5,0,.91,4.2),{}),
        Feature('s644858',sh.box(.91,0,18.3,4.2),
                dict(paatyyppi='Silta',alatyyppi='Pyörätie')),
        Feature('s644866',sh.box(.94,4.5,18.3,7),
                dict(paatyyppi='Silta',alatyyppi='Jalkakäytävä')),
    ])
    pieces = list(vallila.stream_lanes(deck.g,streets,[]))
    cycle = sh.union_all([g for kind,_,g in pieces if kind==vallila.CYCLE])
    assert cycle.covers(sh.box(.4,.1,16.2,4.1))
    assert sum(g.area for _,_,g in pieces)==pytest.approx(deck.g.area)
    land = {f.get('material'):f.g for f in vallila.stream_landings(streets,deck)}
    assert land[vallila.CYCLE].covers(sh.box(16.1,.1,18.3,4.1))
    assert land[vallila.ASPHALT_WALK].covers(sh.box(16.1,4.6,18.3,6.9))
    assert all(not g.intersects(sh.box(5,1,11,6)) for g in land.values())


def test_contact_transition():
    subprocess.run(['node','--input-type=module','-e',"""
        import assert from 'node:assert/strict'
        import {contactHeight,covered} from './web/town/places/vallila/index.js'
        for(const [x,z] of [[152,-3436],[185,-3414],[908,-3461],[938,-3452]])
          assert(covered({x,z}))
        assert.equal(contactHeight({x:168,z:-3425}),4.81)
        assert.equal(contactHeight({x:923,z:-3458}),5.5)
        assert(!covered({x:335,z:-3412}))
    """], cwd=ROOT, check=True)


@pytest.fixture
def valley(monkeypatch):
    north = CACHE/'north/osm/features.jsonl'
    if not north.exists() or not (CACHE/'rails/routes.json').exists():
        pytest.skip('requires north OSM and matched route caches')
    for module in (landings,terrain):
        for k,v in dict(X0=50,X1=1100,Z0=-3600,Z1=-3250).items():
            monkeypatch.setattr(module,k,v)
    land = terrain.Land.__new__(terrain.Land)
    land.h = np.full((351,1051),18.,dtype=np.float32)
    land.water = np.zeros_like(land.h,dtype=bool)
    ways = []
    with north.open() as source:
        for record in source:
            if not record.startswith('["w'):
                continue
            key,props,coords = json.loads(record)
            x,z = coords[0]
            if 25497065<x<25498080 and 6676250<z<6676600:
                ways.append(Feature(key,sh.LineString(xz(coords)),props))
    routes = read(CACHE/'rails/routes.json')['routes']
    controls = read(ROOT/'compiler/overrides/13.json')['levels']
    levels = np.array([p for row in controls if row['route']=='13-0' for p in row['points']])
    rails = []
    for key in ('13-0','13-1','11-0','11-1'):
        r = Alignment(key,dict(stops=[]),xz(routes[key]['points']),0)
        r.h = (terrain.project_rail(rails[0],r.xy)[2] if rails
               else np.interp(r.station,*levels.T))
        r.finish()
        rails.append(r)
    city = SimpleNamespace(land=land,ways=Layer(ways),routes=rails,surfaces=Layer([]),
        streets=Layer([]),crossings=Layer([]),shore=SimpleNamespace(by_way={}))
    vallila.prepare(city)
    return city


def test_corridor(valley):
    city = valley
    decks = city.crossings.by_id
    assert set(decks)=={vallila.PURO,vallila.KUMPU,vallila.HAME}
    assert set(decks[vallila.HAME].get('tramway'))=={'w17101260','w28557303'}
    assert city.land.at(330,-3414)<3.55
    assert decks[vallila.PURO].get('brook')
    for r in city.routes:
        ground = city.land.height(r.xy)
        resolved = vallila.deck_heights(city.land,r,ground)
        for key,d in decks.items():
            inside = sh.contains_xy(d.g,*r.xy.T)
            assert inside.sum()>12
            assert np.max(abs(resolved[inside]-r.h[inside]))<.1
            if key!=vallila.PURO:
                bottom = vallila.grade(d.get('axis'),r.xy[inside])-d.get('depth')
                assert min(bottom-r.h[inside])>(5.08 if key==vallila.KUMPU else 6)
        for shape in city.vallila_blocks:
            # The water and abutments deliberately sit beneath the stream deck.
            if not shape.intersects(decks[vallila.PURO].g):
                assert shape.distance(r.line)>1.3
    for d in decks.values():
        for key in d.get('members'):
            g = city.ways.by_id[key].g
            pts = sh.get_coordinates(g.intersection(d.g.boundary))
            if len(pts):
                assert max(abs(city.land.height(pts)-vallila.grade(d.get('axis'),pts)))<.15


def test_walk_and_wire_levels(valley):
    probes = []
    for deck in valley.crossings:
        for r in valley.routes:
            section = r.line.intersection(deck.g)
            points = sh.get_coordinates(section.segmentize(.2))[1:-1]
            y = terrain.project_rail(r,points)[2]
            probes.append([deck.id,np.column_stack((points,y)).tolist()])
    subprocess.run(['node','--input-type=module','-e',"""
        import assert from 'node:assert/strict'
        import {readFileSync} from 'node:fs'
        import {Levels} from './web/town/ground/spatial.js'
        import {contactHeight,covered} from './web/town/places/vallila/index.js'
        const data=JSON.parse(readFileSync(0,'utf8'))
        const levels=new Levels(data)
        for(const [key,pts] of data.probes){
          assert(pts.length>60)
          for(const [x,z,y] of pts){
            const hit=levels.secondary(x,z,y)
            if(key==='w1184171057'){
              assert.equal(hit?.source,key)
              assert(!hit.blocked && Math.abs(hit.y-y)<.09)
            }else{
              assert(!hit && covered({x,z}))
              const deck=levels.secondary(x,z)
              assert.equal(deck?.source,key)
              assert(deck.y-deck.object.depth-y-contactHeight({x,z})>.25)
            }
          }
        }
        assert.equal(levels.secondary(167.76,-3422.55,15.4).id,8)
        assert.equal(levels.secondary(166,-3426.7,15.4).id,6)
    """],input=json.dumps(dict(crossings=[d.p for d in valley.crossings],probes=probes,
                               bridges=[],platforms=[])),text=True,cwd=ROOT,check=True)
