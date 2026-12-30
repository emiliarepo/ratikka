import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {blank,createCalm,tiny,type Built} from '../web/render/calm.js'
import {shapeKey} from '../web/render/hold.js'
import type {Order} from '../web/render/gpu/display.js'

const box=()=>new T.BoxGeometry()
function setup(shapes:T.Mesh[],tick=0){
  const scene=new T.Scene(),orders:{shape:T.Mesh;order:{done:boolean}}[]=[],known=new Set<T.Material>(),got:string[]=[],log:Built[]=[],sending={speed:0},eye=new T.Vector3()
  let time=1000
  scene.add(...shapes)
  scene.updateMatrixWorld()
  const calm=createCalm({holds:()=>false},{scene,still:()=>sending.speed<.5,skips:()=>false,got:m=>{got.push(m.name)},name:(m,key)=>m.name+key,has:m=>known.has(m),
    note:line=>{log.push(line)},distance:o=>o.getWorldPosition(new T.Vector3()).distanceTo(eye),
    order:shape=>{const order={done:false,ready:Promise.resolve(),dropped:()=>false};orders.push({shape,order});return order as Order}},()=>time+=tick)
  const step=(ms=16)=>{time+=ms;calm.step(eye)}
  return {scene,orders,known,got,log,sending,eye,calm,step}
}
const named=(name:string,x:number,more:T.MeshBasicMaterialParameters={})=>{
  const o=new T.Mesh(box(),new T.MeshBasicMaterial({name,...more}))
  o.position.x=x
  return o
}
const names=(orders:{shape:T.Mesh}[])=>orders.map(({shape})=>(shape.material as T.Material).name)

test('while the tram stands, shaders are built one at a time, the nearest first and hidden things too',()=>{
  const hidden=named('hidden',20),{orders,step}=setup([named('far',300),named('near',5),hidden])
  hidden.visible=false
  step()
  assert.deepEqual(names(orders),['near'])
  step()
  assert.equal(orders.length,1,'the next one waits for it')
  orders[0].order.done=true
  step(50)
  step()
  assert.equal(orders.length,1,'the picture goes on for a moment')
  step(200)
  assert.deepEqual(names(orders),['near','hidden'])
})

test('a shader that took long is followed by a longer rest',()=>{
  const {orders,step}=setup([named('one',5),named('two',9)])
  step()
  step(1000)
  orders[0].order.done=true
  step()
  step(1000)
  assert.equal(orders.length,1)
  step(600)
  assert.equal(orders.length,2)
})

test('nothing is built while the tram moves',()=>{
  const {orders,sending,step}=setup([named('one',5)])
  sending.speed=8
  for(let i=0;i<20;i++)step(200)
  assert.equal(orders.length,0)
  sending.speed=0
  step(200)
  assert.equal(orders.length,1)
})

test('what is there already, has gone or has the shader of another one is not built',()=>{
  const ready=named('ready',5),gone=named('gone',50),{scene,orders,known,step}=setup([ready,named('same',10),named('same',11),gone,named('last',90)])
  known.add(ready.material as T.Material)
  step()
  scene.remove(gone)
  for(let i=0;i<9;i++){orders.at(-1)!.order.done=true;step(500)}
  assert.deepEqual(names(orders),['same','last'])
})

test('a stand-in has three points and asks for the same shader',()=>{
  const packed=new T.BufferGeometry()
  packed.setAttribute('position',new T.BufferAttribute(new Int16Array(4*900),4,true))
  const together=new T.InterleavedBuffer(new Float32Array(6*900),6)
  packed.setAttribute('normal',new T.InterleavedBufferAttribute(together,3,0))
  packed.setAttribute('color',new T.InterleavedBufferAttribute(together,3,3))
  packed.setIndex([0,1,2,2,1,3])
  const mirrored=new T.Mesh(packed,new T.MeshBasicMaterial())
  mirrored.scale.x=-1
  mirrored.receiveShadow=true
  mirrored.updateMatrixWorld()
  const copies=new T.InstancedMesh(box(),new T.MeshBasicMaterial(),500)
  copies.setColorAt(0,new T.Color(1,0,0))
  for(const o of [mirrored,copies]){
    const small=tiny(o,o.material)!
    assert.equal(shapeKey(small),shapeKey(o))
    assert.equal(small.geometry.attributes.position.count,3)
  }
  assert.equal((tiny(copies,copies.material) as T.InstancedMesh).count,1)
  const bending=new T.Mesh(box(),new T.MeshBasicMaterial())
  bending.geometry.morphAttributes.position=[bending.geometry.attributes.position as T.BufferAttribute]
  assert.equal(tiny(bending,bending.material),undefined)
})

test('pictures that are not on the card are not painted for it',()=>{
  const map=new T.CanvasTexture({width:2048,height:2048} as never),there=new T.Texture()
  map.colorSpace=T.SRGBColorSpace
  there.needsUpdate=true
  const material=new T.MeshStandardMaterial({map,emissiveMap:map,roughnessMap:there}),own=blank({holds:one=>one===there},material) as T.MeshStandardMaterial
  assert.notEqual(own,material)
  assert.equal(material.map,map)
  assert.equal((own.map!.image as {width:number}).width,1)
  assert.equal(own.map!.colorSpace,T.SRGBColorSpace)
  assert.equal(own.emissiveMap,own.map)
  assert.equal(own.roughnessMap,there)
  assert.equal(blank({holds:()=>true},material),material)
})

test('a shader that had been built before costs no rest',()=>{
  const {orders,step}=setup([named('one',5),named('two',9)])
  step()
  orders[0].order.done=true
  step()
  assert.equal(orders.length,2)
})

test('once the phone turns out to have kept its shaders, none counts as slow',()=>{
  const all=Array.from({length:8},(_,i)=>named('m'+i,i+1)),{orders,calm,step}=setup(all),other=new T.MeshBasicMaterial({name:'other'})
  step()
  assert.equal(calm.slow(other,''),true,'nobody knows yet')
  for(let i=0;i<6;i++){orders.at(-1)!.order.done=true;step()}
  assert.equal(calm.slow(other,''),false)
  step(400)
  orders.at(-1)!.order.done=true
  step()
  assert.equal(calm.slow(other,''),true)
  calm.add(other,'')
  assert.equal(calm.slow(other,''),false)
})

test('the rest follows the time a build took, not the number of pictures, so a slow phone gets on as well',()=>{
  const {orders,step}=setup([named('one',5),named('two',9)])
  step(300)
  step(300)
  orders[0].order.done=true
  step(300)
  assert.equal(orders.length,1)
  // It took 0.6 s, so the picture has 0.9 s: three slow pictures.
  step(300);step(300)
  assert.equal(orders.length,1)
  step(300)
  assert.equal(orders.length,2)
})

test('a build that never reports back stops the quiet list and nothing else',()=>{
  const {orders,calm,step}=setup([named('stuck',5),named('two',9)])
  for(let i=0;i<200;i++)step(500)
  assert.deepEqual(names(orders),['stuck'],'the display builds one after the other, so another order would wait behind it')
  assert.equal(calm.left,1)
})

test('the list goes on while a new place is searched, the nearest to it first',()=>{
  // Every look at the clock takes a hundredth of a millisecond, so the search needs many pictures.
  const {scene,orders,eye,step}=setup([named('near',5),named('middle',200),named('far',400)],.01)
  for(let i=0;!orders.length&&i<9;i++)step()
  orders[0].order.done=true
  scene.add(...Array.from({length:3000},()=>new T.Object3D()),named('new',391))
  scene.updateMatrixWorld()
  eye.x=390
  step()
  step(300)
  assert.deepEqual(names(orders),['near','far'])
})

test('the log says when each shader was asked for, ordered and there, and why',()=>{
  const {orders,log,step}=setup([named('one',5)])
  step()
  step(200)
  orders[0].order.done=true
  step()
  assert.equal(log.length,1)
  const {name,asked,began,ready,moving,why}=log[0]
  assert.match(name,/^one of /)
  assert.ok(asked<=began&&began+200<=ready)
  assert.equal(moving,false)
  assert.equal(why,'at a halt')
})
