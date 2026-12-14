import test from 'node:test'
import assert from 'node:assert/strict'
import {BufferAttribute,BufferGeometry,Color,Group,Mesh,MeshStandardMaterial} from 'three'
import {Batch,group,paint,linePose,xyz,lerp3} from '../web/view/mesh.js'
import {batch,frame} from '../web/bridges/mesh.js'
import {fitBridges,section} from '../web/bridges/index.js'
import {deck} from '../web/bridges/deck.js'
import {supports} from '../web/bridges/supports.js'
import {tower} from '../web/bridges/tower.js'
import {studyWeather,deckFinish} from '../web/bridges/finish.js'
import type {RenderBridge} from '../web/bridges/profile.js'

test('scene batches keep precision until packing and dispose only owned geometry',()=>{
  const root=group('street'),child=group('fittings'),m=new Batch(),mat=paint()
  root.add(child)
  assert.equal(m.add(child,mat,'empty'),null)
  const p=linePose(1823.12893,5.07,-183.27,0)
  const a=xyz(p,2,.1,3),b=xyz(p,2,.1,7)
  assert.deepEqual(a,[p.x+3,p.y+.1,p.z+2])
  assert.deepEqual(lerp3(a,b,.5),xyz(p,2,.1,5))
  m.beam(a,a,.2,.3,0xffffff)
  assert.equal(m.i.length,0)
  m.quad(a,b,xyz(p,3,.1,7),xyz(p,3,.1,3),new Color(.25,.5,.75))
  assert.equal(m.p[0],a[0])
  assert.deepEqual(m.i,[0,1,2,0,2,3])
  m.beam(a,xyz(p,2,3,3),.2,.3,'#222222')
  m.post(b,.25,2,0xffffff,.1,6)
  m.wire(a,b,.01,0x444444)
  m.axis(p,0,0,0,1,2,3,0xffffff)
  m.stripe(p,linePose(1825,5,-183,0),0,1,0,0x999999,.1)
  const mesh=m.add(child,mat,'fittings',true)
  assert.ok(mesh)
  const {geometry:g}=mesh
  assert.ok(g.index)
  assert.equal(mesh.material,mat)
  assert.ok(mesh.castShadow&&mesh.receiveShadow)
  assert.equal(g.attributes.position.count,22*4)
  assert.equal(g.index.count,22*6)
  assert.equal(g.attributes.position.getX(0),Math.fround(a[0]))
  assert.deepEqual([...g.attributes.color.array.slice(0,3)],[.25,.5,.75])
  assert.ok(g.attributes.normal.array.every(Number.isFinite))
  let releases=0
  g.addEventListener('dispose',()=>releases++)
  mat.addEventListener('dispose',()=>releases++)
  root.userData.dispose()
  root.userData.dispose()
  assert.equal(releases,1)
  assert.equal(child.children.length+root.children.length,0)
  mat.dispose()
  assert.equal(releases,2)
})

const span:RenderBridge & {s0:number;s1:number;r0:number;r1:number}={way:'fixture',name:'span',piers:[],a:0,b:10,left:5,right:9,kind:'slab',points:[[0,2,0,1,0],[10,2,0,1,0]],s0:1,s1:11,r0:1,r1:11}
test('station offsets use unit tangents and both rails fit by plane intersection',()=>{
  const p=frame({...span,points:[[0,2,0,1,0],[10,2,0,0,1]]},5)
  const [x,y,z]=p(3,2,4)
  assert.ok(Math.abs(Math.hypot(x-5,z)-5)<1e-12)
  assert.equal(y,4)
  const [fitted]=fitBridges([span],{
    '12-0':{length:12,points:[[-1,1.9,1],[4,2.4,1],[11,3.1,1]]},
    '12-1':{length:12,points:[[11,4.1,-1],[7,3.7,-1],[-1,2.9,-1]]}
  })
  assert.equal(fitted.heights.length,41)
  for(const [i,[reverse,forward]] of fitted.heights.entries()){
    assert.ok(Math.abs(forward-i/40)<1e-12)
    assert.ok(Math.abs(reverse-1-i/40)<1e-12)
    assert.ok(Math.abs(section(fitted,i/4,0).y-(i/40+.465))<1e-12)
  }
  assert.equal(fitBridges([Object.freeze(fitted)],{})[0],fitted)
})

test('cable deck, supports and tower pack matching vertex channels and valid indices',()=>{
  const b:RenderBridge={...span,name:'span',kind:'cable',left:4.5,right:13,b:520,pylon:260,piers:[55,465],
    points:Array.from({length:53},(_,i)=>[i*10,8,0,1,0])}
  const group=new Group(),mat=new MeshStandardMaterial()
  const materials={plain:mat,grain:mat,pave:mat,stone:mat,fins:mat,tower:mat,pier:mat,beacon:mat,lamp:mat}
  assert.ok(b.pylon!==undefined)
  const m=batch(b.name,group,materials,frame(b,b.pylon)(0))
  deck(b,m);supports(b,m);tower(b,m);m.finish()
  const parts=new Map(group.children.map(mesh=>{
    assert.ok(mesh instanceof Mesh)
    const geometry:unknown=mesh.geometry
    assert.ok(geometry instanceof BufferGeometry)
    return [mesh.name,geometry]
  }))
  assert.ok(parts.get('span / tower')?.attributes.uv)
  assert.ok(parts.get('span / pave')?.attributes.uv1)
  assert.ok(parts.get('span / grain')?.attributes.uv1)
  for(const g of parts.values()){
    const position:unknown=g.attributes.position
    assert.ok(position instanceof BufferAttribute)
    const n=position.count
    for(const a of Object.values(g.attributes)){
      assert.ok(a instanceof BufferAttribute)
      assert.equal(a.count,n)
      assert.ok(a.array.every(Number.isFinite))
    }
    assert.ok(g.index&&g.index.array.every(i=>i<n))
    g.dispose()
  }
  mat.dispose()
})

test('secondary paving shares weather uniforms and retains its Lambert material',()=>{
  const u=studyWeather(),mat=paint()
  assert.equal(deckFinish(mat,'SECONDARY',u),mat)
  assert.equal(mat.userData.deckFinish,u)
  assert.equal(mat.defines?.SECONDARY,1)
  assert.equal(u.grains.value.image.data?.length,256*256*4)
  mat.dispose();u.grains.value.dispose()
})
