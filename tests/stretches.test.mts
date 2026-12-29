import test from 'node:test'
import assert from 'node:assert/strict'
import {BoxGeometry,Group,Mesh,MeshStandardMaterial,PerspectiveCamera,Scene,type Material} from 'three'
import {drawInStretches,sortAlong} from '../web/render/stretches.js'
import {Display} from '../web/render/gpu/display.js'
import {freezeStaticSubtree,markStaticLayer,updateVisibleOnly} from '../web/render/gpu/still.js'
import {bePage,createCard} from './fixtures/gpu-card.mjs'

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

test('Display prepared draws keep changing drawInStretches drawRange for each eye',async()=>{
  bePage()
  const card=createCard()
  card.plug()
  const device=await (await navigator.gpu.requestAdapter())?.requestDevice()
  const display=new Display(card.canvas,device)
  await display.init()
  display.adjust(true)
  display.setSize(320,180,false)

  const scene=new Scene()
  scene.matrixAutoUpdate=false
  updateVisibleOnly(scene)
  const bridges=new Group()
  const deck=bridge()
  deck.name='long-bridge'
  bridges.add(deck)
  scene.add(bridges)
  markStaticLayer(bridges)
  freezeStaticSubtree(deck)

  const ranges:Array<{start:number;count:number}>=[]
  const backend=display.backend as unknown as {draw(drawn:{object:unknown;drawRange:{start:number;count:number}},info:unknown):void}
  const origDraw=backend.draw.bind(backend)
  backend.draw=(drawn,info)=>{
    if(drawn.object===deck)ranges.push({start:drawn.drawRange.start,count:drawn.drawRange.count})
    return origDraw(drawn,info)
  }

  const east=new PerspectiveCamera(60,1,.1,3000)
  east.position.set(0,4,0)
  east.rotation.y=-Math.PI/2
  east.updateMatrixWorld(true)

  const west=new PerspectiveCamera(60,1,.1,3000)
  west.position.set(0,4,0)
  west.rotation.y=Math.PI/2
  west.updateMatrixWorld(true)

  // Render past Recorder's CALM threshold on the east eye, then switch eyes and back.
  for(let i=0;i<14;i++){
    display.beginFrame()
    display.render(scene,east)
  }
  const eastRange=ranges.at(-1)!
  assert.ok(eastRange.count>0&&eastRange.count<deck.geometry.index!.count,'east eye draws a strict subset of the bridge')

  display.beginFrame()
  display.render(scene,west)
  const westRange=ranges.at(-1)!
  assert.ok(westRange.count>0&&westRange.count<deck.geometry.index!.count,'west eye draws a strict subset of the bridge')
  assert.notEqual(westRange.start,eastRange.start,'switching eyes updates drawRange instead of freezing the earlier range')

  display.beginFrame()
  display.render(scene,east)
  assert.deepEqual(ranges.at(-1),eastRange,'returning to the east eye restores its drawRange')
  assert.deepEqual(deck.geometry.drawRange,{start:0,count:Infinity},'onAfterRender restores the whole drawRange')
  assert.equal(display.recorder?.repeated??0,0,'stretched bridge with onBeforeRender is never frozen into a render bundle')
})
