import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {createTrace,describe} from '../web/core/trace.js'
import {heldBy} from '../web/render/held.js'
import {storeStationPanels} from '../web/render/packed.js'

function memory(){
  const values=new Map<string,string>()
  return {getItem:(k:string)=>values.get(k)??null,setItem:(k:string,v:string)=>void values.set(k,v)}
}
const date=()=>new Date('2026-12-22T10:00:00Z')

test('a page hidden while it closes still counts as closed',()=>{
  const a=createTrace(memory())
  a.end('closed');a.end('background')
  assert.equal(a.current.ended,'closed')
})

test('the next visit reads the last step of a page that was cut off',()=>{
  const store=memory(),first=createTrace(store,()=>1200,date)
  assert.deepEqual(first.past,[])
  first.step('page opened',{version:'2'})
  first.step('city tiles',{'peak pictures MB':90})
  first.step('shaders',{'peak pictures MB':40})
  const next=createTrace(store,()=>0,date)
  assert.equal(next.past[0].ended,'open')
  assert.equal(next.past[0].steps.at(-1),'1.2 shaders')
  assert.equal(next.past[0].facts['peak pictures MB'],90)
  assert.match(describe(next.past[0]),/stopped without warning[^]*version: 2[^]*1\.2 shaders$/)
  next.step('page opened')
  assert.equal(createTrace(store).past[0].steps.length,1,'one session is kept')
})

test('a goodbye is recorded, but does not hide a failure',()=>{
  const store=memory(),a=createTrace(store)
  a.end('background');a.end('open');a.end('closed')
  assert.equal(createTrace(store).past[0].ended,'closed')
  const b=createTrace(store)
  b.end('graphics lost');b.end('closed')
  assert.equal(createTrace(store).past[0].ended,'graphics lost')
})

test('a long session keeps its beginning and end within a bound',()=>{
  const store=memory(),a=createTrace(store)
  for(let i=0;i<200;i++)a.step('step '+i)
  const steps=createTrace(store).past[0].steps
  assert.equal(steps.length,40)
  assert.match(steps[0],/step 0$/)
  assert.match(steps[39],/step 199$/)
})

test('blocked or damaged storage leaves the game alone',()=>{
  const blocked=()=>{throw Error('blocked')}
  createTrace({getItem:blocked,setItem:blocked}).step('page opened')
  for(const text of ['{','[]','{"steps":[1]}'])
    assert.equal(createTrace({getItem:()=>text,setItem(){}}).past.length,0)
})

test('shared geometry and pictures count once',()=>{
  const scene=new T.Scene(),geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.BufferAttribute(new Float32Array(1e6),3))
  const image={width:1000,height:500},material=new T.MeshBasicMaterial({map:new T.Texture(image as never)})
  scene.add(new T.Mesh(geometry,material),new T.Mesh(geometry,material))
  assert.deepEqual(heldBy(scene),{mesh:4,picture:2,canvas:0})
})

test('a map of the land weighs one byte for each point',()=>{
  const scene=new T.Scene(),map=new T.DataTexture(new Uint8Array(2e6),2000,1000,T.RedFormat)
  scene.add(new T.Mesh(new T.BufferGeometry(),new T.MeshBasicMaterial({map})))
  assert.equal(heldBy(scene).picture,2)
})

test('weighing the scene leaves packed shapes packed',()=>{
  const scene=new T.Scene(),geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.BufferAttribute(new Float32Array(9000),3))
  scene.add(new T.Mesh(geometry,new T.MeshBasicMaterial()))
  storeStationPanels(geometry)
  const packed=()=>!!Object.getOwnPropertyDescriptor(geometry.attributes.position,'array')?.get
  assert.ok(packed())
  heldBy(scene)
  assert.ok(packed())
})

test('pictures the page drew itself are told apart from loaded ones',()=>{
  const scene=new T.Scene(),drawn={width:1000,height:1000,getContext(){}},loaded={width:1000,height:500}
  for(const image of [drawn,loaded])
    scene.add(new T.Mesh(new T.BufferGeometry(),new T.MeshBasicMaterial({map:new T.Texture(image as never)})))
  assert.deepEqual(heldBy(scene),{mesh:0,picture:6,canvas:4})
})

test('a run of speed changes takes one line, and the last second of play is kept',()=>{
  const store=memory(),a=createTrace(store,()=>5000,date)
  a.step('speed 1x to 2x at 40 m');a.extend(', 4x');a.extend(', 8x')
  a.latest('9 s into the journey, 8x');a.latest('10 s into the journey, 8x')
  const {steps,latest}=createTrace(store).past[0]
  assert.deepEqual(steps,['5.0 speed 1x to 2x at 40 m, 4x, 8x'])
  assert.equal(latest,'5.0 10 s into the journey, 8x')
  assert.match(describe({opened:'',ended:'open',facts:{},steps,latest}),/8x\nLast seen: 5\.0 10 s into the journey, 8x$/)
})

test('the ride before a crashed reload is still there',()=>{
  const store=memory()
  for(const name of ['oldest','older','ride','reload 1','reload 2','reload 3','crashed reload'])createTrace(store,()=>0,date).step(name)
  const names=()=>createTrace(store,()=>0,date).past.map(r=>r.steps[0]?.slice(4))
  assert.deepEqual(names(),['crashed reload','reload 3','reload 2','reload 1','ride','older'])
  // Editions before this one kept a single session.
  const old=memory()
  old.setItem('ratikka.v1.trace',JSON.stringify({opened:'2026',ended:'open',steps:['0.0 menu'],facts:{}}))
  old.setItem('ratikka.v1.trace.past','{"not":"a list"}')
  assert.deepEqual(createTrace(old).past.map(r=>r.steps),[['0.0 menu']])
})

test('an error that turns out to be lost graphics is told as that',()=>{
  const kept=new Map<string,string>()
  const store={getItem:(k:string)=>kept.get(k)??null,setItem:(k:string,v:string)=>{kept.set(k,v)}}
  const page=createTrace(store)
  page.step('shaders')
  page.end('error');page.end('graphics lost');page.end('error');page.end('closed')
  assert.equal(createTrace(store).past[0].ended,'graphics lost')
})
