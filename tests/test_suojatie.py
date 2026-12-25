"""Kerb extents, source precedence, level and tile ownership of zebra paint."""
from collections import Counter, defaultdict
from types import SimpleNamespace

import numpy as np
import pytest
import shapely as sh

from compiler.geo import Feature, Layer, OUT, T
from compiler.layout import City, ROAD
from compiler.suojatie import resolve
from compiler.validate import unpack


def junction():
    road=Feature('w1',sh.LineString([(0,20),(10,20),(30,20)]),dict(highway='secondary',lanes='1'))
    path=Feature('w2',sh.LineString([(6,12),(10,20),(14,28)]),
                 dict(highway='footway',footway='crossing',crossing='traffic_signals'))
    node=Feature('n1',sh.Point(10,20),dict(highway='crossing',crossing='marked'))
    street=Feature('s1',sh.box(0,14,30,26),dict(priority=14,material=ROAD,alatyyppi='Ajorata'))
    land=SimpleNamespace(obsolete=set(),height=lambda p:np.full(len(p),5.),at=lambda x,z:5.)
    city=SimpleNamespace(ways=Layer([road,path]),nodes=Layer([node]),counts=Counter(),issues=[],
                         land=land,streets=Layer([street]),surfaces=Layer([street]),tracks=Layer([]),
                         buildings=Layer([]),platforms=Layer([]),bridges=Layer([]),crossings=Layer([]))
    city.issue=City.issue.__get__(city)
    return city


def test_angle_signal_full_width_and_half_metre_bars():
    city=junction()
    props=defaultdict(list)
    way,road,signal,rings=resolve(city,props)[0,0]['n1']
    assert (way,road,signal)==('w2','w1',True)
    assert len(rings)==12
    bars=[sh.Polygon(np.reshape(r,(-1,2))*.01) for r in rings]
    assert all(abs(g.area-1.5)<.001 for g in bars)
    assert bars[0].centroid.x==pytest.approx(7.25)
    assert bars[-1].centroid.x==pytest.approx(12.75)
    assert props[0,0][0][5]==pytest.approx(13.42)


@pytest.mark.parametrize('tags',[{'layer':'1'},{'tunnel':'yes'},{'bridge':'yes'},{'foot':'no'},
                                  {'access':'private'},{'crossing:markings':'no'},
                                  {'crossing':'unmarked'},{'highway':'cycleway'}])
def test_veto(tags):
    city=junction()
    city.ways.by_id['w2'].p.update(tags)
    assert not resolve(city,defaultdict(list))


def test_way_only_needs_through_vertex_and_evidence():
    city=junction()
    city.nodes=Layer([])
    assert 'w2-w1' in resolve(city,defaultdict(list))[0,0]
    way=city.ways.by_id['w2']
    way.g=sh.LineString([(10,20),(14,28)])
    city.ways=Layer(city.ways)
    assert not resolve(city,defaultdict(list))
    assert city.counts['crossing_endpoint']==1


def test_refuge_and_separate_rail_bed():
    city=junction()
    road=Feature('w3',sh.LineString([(0,30),(15,30),(30,30)]),dict(highway='secondary'))
    city.ways.by_id['w2'].g=sh.LineString([(6,12),(10,20),(15,30),(19,38)])
    city.ways=Layer([*city.ways,road])
    city.tracks=Layer([Feature('t',sh.LineString([(0,25),(30,25)]),{})])
    city.surfaces=Layer([Feature('s',sh.box(0,16,30,34),dict(priority=14,material=ROAD,
                                                              alatyyppi='Ajorata, muu'))])
    props=defaultdict(list)
    cell=resolve(city,props)[0,0]
    assert set(cell)=={'n1','w2-w3'}
    for *_,rings in cell.values():
        for ring in rings:
            assert all(abs(z-2500)>=146 for z in ring[1::2])
    city.ways=Layer([city.ways.by_id['w2']])
    assert not resolve(city,defaultdict(list))


def test_height_break_and_duplicate():
    city=junction()
    city.nodes=Layer([*city.nodes,Feature('n2',sh.Point(10,20),city.nodes.by_id['n1'].p)])
    assert len(resolve(city,defaultdict(list))[0,0])==1
    assert city.counts['crossing_overlap']==1
    city.land.height=lambda points:np.where(points[:,1]<20,5.,7.)
    assert not resolve(city,defaultdict(list))
    assert city.counts['crossing_level']==2


def test_cell_split_keeps_one_prop_and_area():
    city=junction()
    for layer in ('ways','nodes','streets','surfaces'):
        setattr(city,layer,Layer(Feature(f.id,sh.transform(f.g,lambda xy:xy+[182,0]),f.p)
                                 for f in getattr(city,layer)))
    props=defaultdict(list)
    tiles=resolve(city,props)
    assert set(tiles)=={(0,0),(1,0)}
    assert sum(map(len,props.values()))==1
    rings=[r for tile in tiles.values() for r in tile['n1'][3]]
    assert all(0<=min(r)<=max(r)<=T*100 for r in rings)
    assert sum(sh.Polygon(np.reshape(r,(-1,2))).area for r in rings)==pytest.approx(180000)


@pytest.mark.skipif(not (OUT/'city.json').exists(),reason='needs city bake')
def test_line12_mapped_passages():
    east=unpack('tiles/20_0.rc')
    if 'crosswalks' not in east:
        pytest.skip('old or partial bake')
    for key in ('n9515044402','n10771305007'):
        assert east['crosswalks'][key][0]=='w1158219144'
        assert len(east['crosswalks'][key][3])>=5
    west=unpack('tiles/1_-3.rc')
    assert west['crosswalks']['n1514631289'][:3]==['w87097491','w17000361',True]
    assert len(west['crosswalks']['n1514631289'][3])>=10
    assert 'n13061563547' in unpack('tiles/10_-5.rc')['crosswalks']


def test_one_node_on_surveyed_refuge_preserves_both_halves():
    city=junction()
    island=Feature('s2',sh.box(0,19,30,21),dict(priority=14,material=10,alatyyppi='Koroke'))
    city.surfaces=city.streets=Layer([*city.streets,island])
    props=defaultdict(list)
    rings=resolve(city,props)[0,0]['n1'][3]
    assert len(props[0,0])==1
    assert len(rings)==10
    assert all(max(r[1::2])<=1900 or min(r[1::2])>=2100 for r in rings)
    assert min(min(r[1::2]) for r in rings)<1450
    assert max(max(r[1::2]) for r in rings)>2550


def test_cycle_crossing_requires_mapped_footway_and_municipal_bike_path():
    from compiler.layout import ASPHALT_CYCLE
    city=junction()
    city.ways.by_id['w1'].p.update(highway='cycleway',foot='no')
    assert not resolve(city,defaultdict(list))
    city.streets.by_id['s1'].p.update(material=ASPHALT_CYCLE,alatyyppi='Erotettu pyörätie')
    assert 'n1' in resolve(city,defaultdict(list))[0,0]
    city.ways=Layer([city.ways.by_id['w1']])
    assert not resolve(city,defaultdict(list))


def test_paint_follows_both_terrain_diagonals():
    import subprocess
    from compiler.geo import ROOT
    subprocess.run(['node','--input-type=module','-e',"""
        import assert from 'node:assert/strict'
        import {crosswalks} from './web/town/streets/crosswalks/index.js'
        import {elevation} from './web/town/ground/spatial.js'
        const h=Int16Array.from({length:193**2},(_,i)=>500+(i*61)%87)
        const tile={x:192,z:-192,h,crosswalks:{n1:['w2','w1',true,[[0,0,320,0,320,50,0,50]]]}}
        for(const level of [0,1]){
          const batch={p:[],i:[],vertex(v){this.p.push(...v)}}
          crosswalks(tile,level,batch)
          const step=1<<level
          const grid=h.filter((_,i)=>!(i%193%step)&&!(Math.floor(i/193)%step))
          let area=0
          for(let j=0;j<batch.i.length;j+=3){
            const [a,b,c]=batch.i.slice(j,j+3).map(u=>batch.p.slice(3*u,3*u+3))
            const [x,y,z]=a.map((v,k)=>(v+b[k]+c[k])/3)
            const ground=elevation(grid,(x-tile.x)/step,(z-tile.z)/step,192/step+1)
            assert.ok(Math.abs(y-ground-.004)<1e-8)
            area+=Math.abs((a[0]-b[0])*(c[2]-b[2])-(a[2]-b[2])*(c[0]-b[0]))/2
          }
          assert.ok(Math.abs(area-1.6)<1e-8)
        }
    """],cwd=ROOT,check=True)


def test_a_bridge_high_above_leaves_the_paint_and_a_slab_on_the_street_takes_it():
    def bridge(top,**more):
        axis=[0.,20.,1.,0.,30.,top,top,0.]
        return Layer([Feature('deck',sh.box(0,16,30,24),dict(axis=axis,depth=1.,**more))])
    city=junction()
    for top,painted in ((11.,True),(8.5,True),(7.,False),(5.,False)):
        city.crossings=bridge(top)
        assert bool(resolve(city,defaultdict(list)))==painted
    city.crossings=bridge(11.,meshLevels=True)  # Its height is not known from the axis
    assert not resolve(city,defaultdict(list))
