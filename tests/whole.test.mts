import test from 'node:test'
import assert from 'node:assert/strict'
import {BoxGeometry,Mesh,MeshBasicMaterial,PerspectiveCamera,Scene} from 'three'
import {bePage,createCard} from './fixtures/gpu-card.mjs'
import {untilWhole} from '../web/render/whole.js'

test('a picture that lacks a shape says so, and the cover waits for it',async()=>{
  bePage()
  const card=createCard()
  card.plug()
  const {Display}=await import('../web/render/gpu/display.js')
  const adapter=await (navigator as unknown as {gpu:GPU}).gpu.requestAdapter(),display=new Display(card.canvas,await adapter!.requestDevice())
  await display.init()
  display.adjust()
  const scene=new Scene(),camera=new PerspectiveCamera(),passenger=new Mesh(new BoxGeometry(),new MeshBasicMaterial())
  camera.position.z=5
  scene.add(passenger)
  let built=()=>{},pictures=0
  card.slow(new Promise<void>(resolve=>{built=resolve}))
  const draw=()=>{pictures++;display.beginFrame();display.render(scene,camera)}
  const order=display.ahead(scene,camera,[passenger],null)
  await new Promise(resolve=>setTimeout(resolve,100))
  draw()
  assert.equal(order.done,false)
  assert.equal(display.missed,1)
  setTimeout(built,100)
  await untilWhole(display,draw)
  assert.equal(display.missed,0)
  assert.ok(pictures>2)
  const before=pictures
  await untilWhole(display,draw)
  assert.equal(pictures,before)
})

test('a shader that never comes does not keep the cover up',async()=>{
  let now=0,pictures=0
  await untilWhole({missed:1,drawn:()=>Promise.resolve()},()=>{pictures++;now+=1000},3000,()=>now)
  assert.equal(pictures,3)
})

test('the cover waits for a graphics card that is behind, but not for ever',async()=>{
  let drawn=()=>{},done=false
  const card={missed:0,drawn:()=>new Promise<void>(resolve=>{drawn=resolve})}
  const waiting=untilWhole(card,()=>{}).then(()=>{done=true})
  await new Promise(resolve=>setTimeout(resolve,30))
  assert.equal(done,false)
  drawn()
  await waiting
  await untilWhole(card,()=>{},20)
})
