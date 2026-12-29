import test from 'node:test'
import assert from 'node:assert/strict'
import {BoxGeometry,Group,Mesh,MeshStandardMaterial,PerspectiveCamera,type Material} from 'three'
import {drawInStretches,sortAlong} from '../web/render/stretches.js'

/** A deck of 900 m along x with a railing's worth of triangles. */
function bridge(material:Material=new MeshStandardMaterial(),lean=false){
  const root=new Group(),deck=new Mesh(new BoxGeometry(900,.35,10,900,1,2),material)
  deck.geometry.clearGroups()
  root.add(deck)
  root.updateMatrixWorld(true)
  drawInStretches(root,lean)
  return deck
}
const triangles=(g:BoxGeometry)=>Array.from({length:g.index!.count/3},(_,i)=>[0,1,2].map(k=>g.index!.getX(i*3+k)).join()).sort()
/** Which part of its index an eye draws. */
function drawn(deck:Mesh,camera:PerspectiveCamera){
  camera.updateProjectionMatrix()
  camera.updateMatrixWorld()
  const {geometry}=deck,args=[{domElement:{height:1000}},undefined,camera,geometry,deck.material,undefined] as unknown as Parameters<Mesh['onBeforeRender']>
  deck.onBeforeRender(...args)
  const {start,count}=geometry.drawRange
  deck.onAfterRender(...args)
  assert.deepEqual(geometry.drawRange,{start:0,count:Infinity},'whoever reads it later finds it whole')
  const xs=Array.from({length:count},(_,i)=>geometry.attributes.position.getX(geometry.index!.getX(start+i)))
  return {count,low:Math.min(...xs),high:Math.max(...xs)}
}

test('sorting keeps every triangle and its corners in order',()=>{
  const g=new BoxGeometry(900,1,10,900,1,2),before=triangles(g),rows=sortAlong(g)
  assert.deepEqual(triangles(g),before)
  assert.equal(rows.length,15)
  assert.equal(rows.at(-1)!.end,g.index!.count)
  assert.ok(rows.every(({box},k)=>box.min.x>=-450+60*k-1.1&&box.max.x<=-390+60*k+1.1))
})

test('an eye in the middle draws what lies ahead of it',()=>{
  const deck=bridge(),camera=new PerspectiveCamera(60,1,.1,3000)
  camera.position.set(0,4,0)
  camera.rotation.y=-Math.PI/2
  const {low,high}=drawn(deck,camera)
  assert.ok(low>=-62&&low<=0)
  assert.equal(high,450)
  camera.rotation.y=0
  camera.position.set(0,4,-50)
  assert.equal(drawn(deck,camera).count,0,'it looks away')
})

test('a phone leaves out the far end where it is thinner than a pixel, unless it glows',()=>{
  const camera=new PerspectiveCamera(60,1,.1,3000)
  camera.position.set(-1000,1,0)
  camera.rotation.y=-Math.PI/2
  const far=drawn(bridge(undefined,true),camera)
  assert.equal(far.low,-450)
  assert.ok(far.high<450)
  assert.equal(drawn(bridge(),camera).high,450)
  assert.equal(drawn(bridge(new MeshStandardMaterial({emissive:0xffffff,emissiveIntensity:0}),true),camera).high,450)
})

test('a short bridge stays as it is',()=>{
  const root=new Group(),deck=new Mesh(new BoxGeometry(200,1,10,900,1,2),new MeshStandardMaterial())
  deck.geometry.clearGroups()
  root.add(deck)
  drawInStretches(root)
  assert.ok(!Object.hasOwn(deck,'onBeforeRender'))
})
