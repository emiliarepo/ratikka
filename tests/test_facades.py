"""Centimetre shell ownership, including partial party walls and protected details."""
from base64 import b64decode, b64encode
from pathlib import Path
import subprocess

import numpy as np
import shapely as sh

from compiler.facades import consolidate, conflicts, lift, redundant


def panel(x0,x1,y0=0,y1=600,z=0):
    a,b,c,d = [x0,y0,z],[x1,y0,z],[x1,y1,z],[x0,y1,z]
    return np.array([[a,b,c],[a,c,d]],dtype='int64')


def building(name,tri,**fields):
    packed=b64encode(tri.astype('<i2')).decode('ascii')
    return dict(id=name,mesh=True,tri=packed,**fields)


def unpack(b):
    return np.frombuffer(b64decode(b['tri']),'<i2').astype('int64').reshape(-1,3,3)


def test_party_wall_across_tiles_and_residual_upper_floor():
    a=building('a',panel(9400,9800))
    b=building('b',panel(-9800,-9400,200,900)[:,::-1])
    horizon=[0,0,'office',[],b['id'],0,None,None,b['tri']]
    tiles={(1,0):[b],(0,0):[a]}
    consolidate(tiles,{'1_0':[horizon]})
    assert horizon[8]==b['tri']
    wall=np.concatenate([unpack(a),unpack(b)+[19200,0,0]])
    assert not list(conflicts(wall))
    assert sh.union_all(sh.polygons(wall[:,:,:2])).equals(sh.box(9400,0,9800,900))
    assert unpack(b)[:,:,1].min()==600
    assert consolidate(tiles,{})==0


def test_recess_and_adjoining_wall_are_not_duplicate_cladding():
    tri=np.concatenate([panel(0,400),panel(400,800),panel(0,400,z=-1)])
    assert not list(conflicts(tri))
    assert not redundant(tri).any()


def test_reversed_winding_and_collapsed_edge():
    a=panel(0,200)
    tri=np.concatenate([a,a[:,::-1],[[a[0,0],a[0,1],a[0,1]]]])
    b=building('b',tri)
    assert consolidate({(0,0):[b]}, {})==-3
    assert len(unpack(b))==2
    assert not list(conflicts(unpack(b)))


def test_aperture_survives_retriangulation_and_fractional_cuts_are_refused():
    region=sh.box(0,0,400,600).difference(sh.box(55,70,100,200))
    plane=np.array([0,0,1,15])
    faces=lift(region,2,plane,1)
    assert sh.union_all(sh.polygons(faces[:,:,:2])).equals(region)
    assert np.all(faces[:,:,2]==15)
    assert lift(sh.box(0,0,100.25,200),2,plane,1) is None


def test_landmark_never_owns_generic_coverage():
    a=building('a',panel(0,900),landmark='station')
    b=building('b',panel(100,300))
    before=[a.copy(),b.copy()]
    assert consolidate({(0,0):[a,b]}, {})==0
    assert [a,b]==before


def test_ground_bay_reservation_is_local():
    subprocess.run(['node','--input-type=module','-e',"""
      import assert from 'node:assert/strict'
      import {occupiedBays} from './web/solid/fronts.js'
      const p={x:0,z:0,dx:1,dz:0,lo:0,hi:15,spans:5}
      const rows=[{wall:[96,96,111,96],shops:[{x:4.5,width:2}],doors:[{x:10.5}]}]
      assert.equal(occupiedBays(p,rows,96,96),0b01010)
      assert.equal(occupiedBays({...p,z:-.2},rows,96,96),0)
      assert.equal(occupiedBays(p,null,96,96),0)
    """],check=True,cwd=Path(__file__).resolve().parents[1])


def test_horizon_cold_load_visibility_and_fallback():
    subprocess.run(['node','--input-type=module','-e',"""
      import assert from 'node:assert/strict'
      import {distantCity} from './web/view/distant.js'
      const items=['b740009','b739621','b881279','b881280','ordinary'].map(id=>
        [0,20,'office',[0,0,10,0,10,10,0,10],id,5])
      const h=distantCity({skyline:{'0_0':items}},{u:{}},{},()=>0,()=>0)
      const city={active:new Map(),surveys:[]}
      function check(expected){
        h.update(0,0,city.active,1500)
        h.syncModels(city)
        assert.deepEqual(h.root.children.map(m=>m.visible),expected)
      }
      check([true,true,true,true])
      city.surveys.push({userData:{ratu:310},visible:true})
      city.zoo={group:{visible:true}}
      check([false,true,false,true])
      city.surveys.push({userData:{ratu:324},visible:true})
      check([false,false,false,true])
      city.active.set('0_0',{})
      check([false,false,false,false])
      city.active.clear()
      city.surveys[0].visible=false
      city.zoo.group.visible=false
      check([true,false,true,true])
    """],check=True,cwd=Path(__file__).resolve().parents[1])
