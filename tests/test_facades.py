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


def test_kiasma_shell_cannot_own_generic_coverage_after_render_replacement():
    replacement = building('b740121', panel(0, 900))
    untouched = building('adjacent', panel(100, 300))
    before = [replacement.copy(), untouched.copy()]
    assert consolidate({(0, 0): [replacement, untouched]}, {}) == 0
    assert [replacement, untouched] == before


def test_ground_bay_reservation_is_local():
    subprocess.run(['node','--input-type=module','-e',"""
      import assert from 'node:assert/strict'
      import {occupiedBays} from './web/town/buildings/solid/fronts.js'
      const p={x:0,z:0,dx:1,dz:0,lo:0,hi:15,spans:5}
      const rows=[{wall:[96,96,111,96],shops:[{x:4.5,width:2}],doors:[{x:10.5}]}]
      assert.equal(occupiedBays(p,rows,96,96),0b01010)
      assert.equal(occupiedBays({...p,z:-.2},rows,96,96),0)
      assert.equal(occupiedBays(p,null,96,96),0)
    """],check=True,cwd=Path(__file__).resolve().parents[1])


def test_horizon_cold_load_visibility_and_fallback():
    subprocess.run(['node','--input-type=module','-e',"""
      import assert from 'node:assert/strict'
      import {makeHorizon} from './web/town/buildings/index.js'
      import {replacements} from './web/town/landmarks/replacements.js'
      const items=['b740009','b739621','b881279','b881280','ordinary'].map(id=>
        [0,20,'office',[0,0,10,0,10,10,0,10],id,5])
      const h=makeHorizon({skyline:{'0_0':items}},{u:{}},{},false,replacements)
      const city={active:new Map()}
      function check(expected){
        h.update(0,0,city.active,1500)
        h.syncModels(city)
        assert.deepEqual(h.root.children.map(m=>m.visible),expected)
      }
      // The station and theatre are authored and always resident. Only
      // the paired zoo and ordinary batch may participate in this swap.
      check([true,true])
      city.zoo={group:{visible:true}}
      check([false,true])
      city.active.set('0_0',{})
      check([false,false])
      city.active.clear()
      city.zoo.group.visible=false
      check([true,true])
    """],check=True,cwd=Path(__file__).resolve().parents[1])


def test_west_harbour_scale_keeps_centimetres_during_mesh_repair():
    from compiler.objects import building_data
    origin = np.array([96.,0,96.])
    # A single covered walkway is over 630 m long in the southern extract.
    wide = panel(-24938,38131,283,1980)
    small = panel(-314,600)
    records = [dict(id=str(i),mesh=True,**building_data(t/100+origin,origin))
               for i,t in enumerate((wide,small+np.array([0,0,5000])))]
    assert records[0]['wide'] and 'wide' not in records[1]
    consolidate({(0,0):records},{})
    for b,a,kind in zip(records,(wide,small+np.array([0,0,5000])),('<i4','<i2')):
        raw = np.frombuffer(b64decode(b['tri']),kind).reshape(a.shape)
        np.testing.assert_array_equal(raw,a)


def rendered(b):
    kind='<i4' if b.get('wide') else '<i2'
    src=np.frombuffer(b64decode(b['tri']),kind).reshape(-1,3,3)
    cuts={i:np.array(coords).reshape(-1,3,3) for i,*coords in b.get('cuts',[])}
    return np.concatenate([cuts.get(i,src[i:i+1]) for i in range(len(src))])


def test_render_registry_matches_independent_runtime_replacements():
    import json
    from compiler.facades import RENDER_EXCLUDED
    ids=subprocess.check_output(['node','--input-type=module','-e',"""
      import {cityReplacements} from './web/town/landmarks/replacements.js'
      console.log(JSON.stringify([...cityReplacements(true)]))
    """],cwd=Path(__file__).resolve().parents[1])
    assert RENDER_EXCLUDED==set(json.loads(ids))|{'b881279','b881280','b831889'}


def test_cross_tile_wide_fractional_wall_keeps_source_yaw_and_raw_skyline():
    from compiler.facades import supplement
    # In a common frame the wall follows z=x/2. Neither winding is expendable
    # outside the overlap. One tile owns a long, 32-bit surveyed triangle.
    def wall(points):
        return np.array([[[x,y,x//2] for x,y in points]])
    left=wall([(9400,0),(9800,0),(9400,603)])
    right=wall([(9520,500),(41000,500),(9520,0)])
    a=building('a',left)
    local=right-[19200,0,0]
    b=dict(id='b',mesh=True,wide=True,tri=b64encode(local.astype('<i4')).decode())
    originals=a['tri'],b['tri']
    sky=[[0,6,'office',[],k,0,None,None,t,None,k=='b'] for k,t in zip('ab',originals)]
    supplement({(1,0):[b],(0,0):[a]},{'sky':sky})
    assert (a['tri'],b['tri'])==originals
    assert b['cuts']==sky[1][11] and sky[1][8]==b['tri']
    cut=rendered(b)+[19200,0,0]
    assert np.any(cut!=np.rint(cut))
    assert np.allclose(cut[:,:,0],2*cut[:,:,2])
    n=np.cross(cut[:,1]-cut[:,0],cut[:,2]-cut[:,0])
    assert np.all(n[:,2]<0) and np.allclose(n[:,0],-n[:,2]/2)
    effective=sh.polygons(np.concatenate([rendered(a),cut])[:,:,:2])
    before=sh.union_all(sh.polygons(np.concatenate([left,right])[:,:,:2]))
    assert before.symmetric_difference(sh.union_all(effective)).area<1e-6
    assert abs(sh.area(effective).sum()-before.area)<1e-6
    old=a.copy(),b.copy()
    supplement({(0,0):[a],(1,0):[b]},{'sky':sky})
    assert old==(a,b)


def test_cuts_in_the_skyline_leave_the_register_facts_in_their_place():
    from compiler.facades import supplement
    facts = [1921, 5]
    a, b = building('a', panel(0, 400)), building('b', np.concatenate([panel(100, 300), panel(0, 400, z=-300)]))
    lone = building('c', panel(0, 400, z=900))
    sky = [[0, 6, 'office', [], q['id'], 0, None, None, q['tri'], None, False, None, facts] for q in (a, b, lone)]
    sky[2][11] = [[0]]
    for _ in range(2):
        supplement({(0, 0): [a, b, lone]}, {'sky': sky})
        assert [len(r) for r in sky] == [13]*3 and all(r[12] == facts for r in sky)
        assert [r[11] for r in sky] == [q.get('cuts') for q in (a, b, lone)]
    assert any(r[11] for r in sky) and sky[2][11] is None


def test_same_plane_fractional_cuts_leave_hole_and_recess():
    from compiler.facades import supplement
    # A skew overlap at the head of the arch must not close the opening.
    surround=sh.box(0,0,800,600).difference(sh.box(200,100,500,450))
    wall=lift(surround,2,np.array([0,0,1,0]),1)
    peak=np.array([[[0,475,0],[800,495,0],[331,713,0]]])
    b=building('b',np.concatenate([wall,peak,panel(0,800,z=-1)]))
    consolidate({(0,0):[b]}, {})
    supplement({(0,0):[b]}, {})
    assert 'cuts' in b
    faces=rendered(b)
    assert np.allclose(faces[faces[:,0,2]==-1],panel(0,800,z=-1))
    parts=sh.polygons(faces[faces[:,0,2]==0,:,:2])
    shape=sh.union_all(parts)
    assert not shape.covers(sh.Point(350,200))
    assert shape.symmetric_difference(surround.union(sh.Polygon(peak[0,:,:2]))).area<1e-6
    assert abs(sh.area(parts).sum()-shape.area)<1e-6


def test_cut_reader_preserves_source_and_distant_geometry():
    subprocess.run(['node','--input-type=module','-e',"""
      import assert from 'node:assert/strict'
      import {hydrate,renderTriangles} from './web/town/ground/spatial.js'
      import {makeHorizon} from './web/town/buildings/index.js'
      const bytes=n=>Buffer.alloc(n).toString('base64')
      const a=[0,0,0,400,0,0,0,600,0],b=[0,0,0,400,0,0,0,600,1]
      const tri=new Int32Array([...a,...b,...a])
      const raw=Buffer.from(tri.buffer).toString('base64')
      const cuts=[[0],[1,...b,0,0,0,399.25,0,0,0,600,1]]
      const buildings=[{id:'a',tri:raw,rings:[],wide:true,cuts},{id:'old',tri:raw,rings:[],wide:true}]
      const tile=hydrate({version:1,i:0,k:0,factor:1,h:bytes(193**2*2),ground:bytes(194**2),
        blocked:bytes(Math.ceil(193**2/8)),props:[],plants:[],buildings})
      const [patched,legacy]=tile.buildings
      assert.deepEqual(patched.tri,tri)
      assert.deepEqual([...patched.renderSource],[1,1,2])
      assert.equal(patched.renderTri[12],399.25)
      assert.equal(legacy.renderTri,undefined)
      for(const invalid of [[],[[1],[1]],[[2],[0]],[[3]],[[.5]],[[0,1]],[[0,...a.slice(1),NaN]]])
        assert.throws(()=>renderTriangles(tri,invalid,96,96))
      // A sub-millimetre sliver reverses when uploaded at x=4128 m.
      const narrow=[0,0,0,100,0,100,10,0,10.001]
      const upload=renderTriangles(new Int16Array([0,0,0,100,0,100,0,0,100]),[[0,...narrow]],4128,96)
      const [x,,z,a1,,b1,c1,,d1]=Float32Array.from(upload.renderTri,(v,i)=>v*.01+[4128,0,96][i%3])
      assert.ok((a1-x)*(d1-z)-(b1-z)*(c1-x)>0)
      const row=[0,6,'office',[],'a',5,null,null,raw,null,true,cuts]
      for(const stream of [false,true]){
        const h=makeHorizon({skyline:{'0_0':[row]}},{u:{}},{},stream)
        h.update(0,0,new Map(),1500)
        // Equal corners may be shared, so read the triangles through the index.
        const {index,attributes:{position}}=h.root.children[0].geometry
        const corner=i=>index?index.getX(i):i
        assert.equal(index?index.count:position.count,9)
        assert.equal(position.getX(corner(4)),Math.fround(96+399.25*.01))
      }
    """],check=True,cwd=Path(__file__).resolve().parents[1])


def test_packed_gate_detects_uncut_duplicate_across_two_blocks_and_mirror_drift():
    from qa.mesh_audit import measure
    from compiler.facades import supplement
    import pytest
    wall = np.array([[[9400,0,4700],[9800,0,4900],[9400,603,4700]]])
    a = building("a",wall)
    b = building("b",wall-[19200,0,0])
    tiles = {(0,0):[a],(1,0):[b]}
    sky = dict(all=[[0,6,'office',[],f['id'],0,None,None,f['tri'],None,False] for f in (a,b)])
    raw = measure(tiles,sky)
    assert not raw['valid'] and raw['renderExcessM2']>13 and raw['skylineExcessM2']>13
    supplement(tiles,sky)
    out = measure(tiles,sky)
    assert out['valid'] and out['effectiveFaces']==1 and out['float32Collapsed']==0
    assert out['renderExcessM2']==out['skylineExcessM2']==out['coverageChangeM2']==0
    mirror, = [r for r in sky['all'] if len(r)>11]
    cuts = mirror.pop()
    with pytest.raises(ValueError,match='Different skyline mesh'):
        measure(tiles,sky)
    mirror.append(cuts)
    sky['all'][0][10] = True
    with pytest.raises(ValueError,match='Different skyline mesh'):
        measure(tiles,sky)
    with pytest.raises(ValueError,match='Different skyline mesh'):
        supplement(tiles,sky)
    sky['all'][0][10] = False
    sky['all'][0][8] = 'invalid'
    with pytest.raises(ValueError,match='Different skyline mesh'):
        measure(tiles,sky)
    # Only a house from the finest model may look different from afar.
    owner = next(f for f in (a,b) if f['id']==sky['all'][0][4])
    owner['refined'] = True
    del sky['all'][0][11:]
    assert measure(tiles,sky)['valid']


def test_hertsi_doorways_are_detail_only_and_exact():
    import gzip
    import json
    import os
    import pytest
    from compiler import far_view
    from qa.mesh_audit import measure
    from qa.metro_hertsi_portals import SHELL, TILE

    city = Path(os.environ.get('RATIKKA_MESH_CITY', 'web/city'))
    path = city/f'tiles/{TILE}.rc'
    if not path.exists():
        pytest.skip('Herttoniemi tile unavailable')
    with gzip.open(path) as source:
        shell, = [b for b in json.load(source)['buildings'] if b['id']==SHELL]
    if 'cuts' not in shell:
        pytest.skip('City predates the Herttoniemi doorways')
    row, = [r for r in far_view.whole(city)['skyline'][TILE] if r[4]==SHELL]
    tiles = {(24,-15):[shell]}
    sky = {TILE:[row]}
    report = measure(tiles,sky)
    assert report['valid'] and report['doorwayFaces']==2
    assert report['effectiveFaces']==report['sourceFaces']+12
    assert report['skylineMirrors']==0
    with pytest.raises(ValueError,match='Different skyline mesh'):
        measure(tiles,{TILE:[[*row,False,shell['cuts']]]})
    shell['cuts'][0][1] += .01
    with pytest.raises(ValueError,match='Different skyline mesh'):
        measure(tiles,sky)
