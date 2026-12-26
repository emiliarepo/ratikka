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
  let built=()=>{},pictures=0,holes=0
  card.slow(new Promise<void>(resolve=>{built=resolve}))
  display.kept={again(){holes++},whole:()=>pictures>3}
  // No picture behind the cover waits for a shader, not even for that of the ground.
  display.urgent=()=>true
  const draw=()=>{pictures++;display.beginFrame();display.render(scene,camera)}
  const whole=untilWhole(display,draw)
  await new Promise(resolve=>setTimeout(resolve,100))
  assert.equal(pictures,1)
  assert.equal(display.missed,2,'the passenger, and the last pass over the whole canvas')
  assert.equal(holes,1,'what this picture left behind has to be drawn again')
  built()
  await whole
  assert.equal(display.missed,0)
  assert.equal(holes,1)
  assert.equal(pictures,4,'the cover also waits for a map that takes several pictures')
  await untilWhole(display,draw)
  assert.equal(pictures,5)
})

test('the ground is in every picture, also while its shader is being built ahead',async()=>{
  bePage()
  const card=createCard()
  card.plug()
  const {Display}=await import('../web/render/gpu/display.js')
  const adapter=await (navigator as unknown as {gpu:GPU}).gpu.requestAdapter(),display=new Display(card.canvas,await adapter!.requestDevice())
  await display.init()
  display.adjust()
  const scene=new Scene(),camera=new PerspectiveCamera(),ground=new Mesh(new BoxGeometry(),new MeshBasicMaterial()),tree=new Mesh(new BoxGeometry(),new MeshBasicMaterial({transparent:true}))
  camera.position.z=5
  scene.add(ground,tree)
  display.urgent=o=>o===ground
  card.slow(new Promise(()=>{}))
  void display.together(()=>{display.beginFrame();display.render(scene,camera)})
  assert.equal(display.missed,3)
  const shapes=()=>card.take().filter(note=>note.includes('uint16 36')).length
  shapes()
  display.beginFrame();display.render(scene,camera)
  assert.equal(shapes(),1)
  assert.equal(display.missed,1,'only the tree')
})

test('a patient picture builds only what is urgent, and a patient reflection nothing at all',async()=>{
  bePage()
  const card=createCard()
  card.plug()
  const {Display}=await import('../web/render/gpu/display.js')
  const adapter=await (navigator as unknown as {gpu:GPU}).gpu.requestAdapter(),display=new Display(card.canvas,await adapter!.requestDevice())
  await display.init()
  display.adjust()
  const scene=new Scene(),camera=new PerspectiveCamera(),near=new Mesh(new BoxGeometry(),new MeshBasicMaterial()),far=new Mesh(new BoxGeometry(),new MeshBasicMaterial({transparent:true}))
  camera.position.z=5
  scene.add(near,far)
  display.beginFrame();display.render(new Scene(),camera)
  display.urgent=o=>o===near
  card.slow(new Promise(()=>{}))
  const shapes=()=>card.take().filter(note=>note.includes('uint16 36')).length
  const picture=()=>{shapes();display.beginFrame();display.render(scene,camera);return shapes()}
  display.patient='all'
  assert.equal(picture(),0)
  assert.equal(display.missed,2)
  display.patient=true
  assert.equal(picture(),1)
  assert.equal(display.missed,1)
  assert.equal(display.built.length,1)
  assert.equal(picture(),1)
  assert.equal(display.built.length,0,'asked for once')
})

const together=async(draw:()=>void)=>{draw();return false}
test('a shader that never comes does not keep the cover up',async()=>{
  let now=0,pictures=0
  await untilWhole({missed:1,missedOwn:0,progress:0,together,drawn:()=>Promise.resolve()},()=>{pictures++;now+=1000},3000,9000,()=>now)
  assert.equal(pictures,3)
})

test('the cover stays up longer for the vehicle of the player, but not for ever',async()=>{
  let now=0,pictures=0
  const display={missed:2,missedOwn:1,progress:0,together,drawn:()=>Promise.resolve()},draw=()=>{pictures++;now+=1000}
  await untilWhole(display,draw,3000,9000,()=>now)
  assert.equal(pictures,9)
  now=pictures=0
  await untilWhole(display,()=>{draw();if(pictures===5)display.missedOwn=0},3000,9000,()=>now)
  assert.equal(pictures,5,'a bush does not keep it up any longer')
})

test('the cover waits for a graphics card that is behind, but not for ever',async()=>{
  let drawn=()=>{},done=false
  const card={missed:0,missedOwn:0,progress:0,together,drawn:()=>new Promise<void>(resolve=>{drawn=resolve})}
  const waiting=untilWhole(card,()=>{}).then(()=>{done=true})
  await new Promise(resolve=>setTimeout(resolve,30))
  assert.equal(done,false)
  drawn()
  await waiting
  await untilWhole(card,()=>{},20)
})

test('one lost shader does not keep the cover up for as long as many that arrive may take',async()=>{
  let now=0
  const display={missed:4,missedOwn:0,progress:0,together,drawn:()=>Promise.resolve()}
  await untilWhole(display,()=>{
    now+=1000
    // Three arrive five seconds apart, and the fourth never does.
    if(now<=15000&&now%5000===0){display.missed--;display.progress++}
  },30000,20000,()=>now)
  assert.equal(display.missed,1)
  assert.equal(now,23000,'eight seconds after the last one')
})

test('a shader that fails holds nothing up, and the others arrive',async()=>{
  bePage()
  const card=createCard()
  card.plug()
  const {Display}=await import('../web/render/gpu/display.js')
  const adapter=await (navigator as unknown as {gpu:GPU}).gpu.requestAdapter(),device=await adapter!.requestDevice(),build=device.createRenderPipelineAsync
  let orders=0
  device.createRenderPipelineAsync=plan=>orders++?build.call(device,plan):Promise.reject(Error('no such shader'))
  const display=new Display(card.canvas,device)
  await display.init()
  display.adjust()
  const scene=new Scene(),camera=new PerspectiveCamera()
  camera.position.z=5
  scene.add(new Mesh(new BoxGeometry(),new MeshBasicMaterial()),new Mesh(new BoxGeometry(),new MeshBasicMaterial({transparent:true})))
  let pictures=0
  const began=performance.now()
  await untilWhole(display,()=>{pictures++;display.beginFrame();display.render(scene,camera)},30000)
  assert.ok(orders>1)
  assert.equal(display.progress,2*orders)
  assert.equal(display.missed,0)
  assert.equal(pictures,2)
  assert.ok(performance.now()-began<8000)
})
