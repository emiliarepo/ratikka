import assert from 'node:assert/strict'
import {test} from 'node:test'
import {BoxGeometry,Mesh,MeshLambertMaterial,PerspectiveCamera,Scene} from 'three'
import {vec4} from 'three/tsl'
import {bePage,createCard} from './fixtures/gpu-card.mjs'
import {number} from '../web/render/gpu/nodes.js'
import {Display} from '../web/render/gpu/display.js'
import {Pass,passPicture,pictureNode} from '../web/render/gpu/passes.js'
import {createOptics} from '../web/render/optics/index.js'
import {createSky} from '../web/render/weather.js'

bePage()

async function setUp(){
  const card=createCard()
  card.plug()
  const device=await (await navigator.gpu.requestAdapter())!.requestDevice(),counts={submits:0,encoders:0},{submit}=device.queue,open=device.createCommandEncoder
  device.queue.submit=work=>{counts.submits++;submit.call(device.queue,work)}
  device.createCommandEncoder=how=>{counts.encoders++;return open.call(device,how)}
  const display=new Display(card.canvas,device)
  await display.init()
  display.adjust(false)
  display.setSize(320,180,false)
  /** What the chip was given to draw, with the numbers as they were then. */
  const seen=(draw:()=>void)=>{
    Object.assign(counts,{submits:0,encoders:0})
    card.take()
    display.beginFrame()
    draw()
    return {notes:card.take(),...counts}
  }
  return {display,seen}
}

test('steps that follow each other go to the chip together',async()=>{
  const {display,seen}=await setUp(),a=passPicture(),b=passPicture(),bright=number(.5)
  const first=new Pass('First',vec4(bright)),second=new Pass('Second',pictureNode(a.texture).mul(2)),film=new Pass('Film',pictureNode(b.texture))
  const chain=()=>{first.draw(display,a);second.draw(display,b);film.finish(display)}
  chain()
  for(const value of [.25,.75]){
    bright.value=value
    const apart=seen(chain)
    bright.value=0
    chain()
    bright.value=value
    const together=seen(()=>{display.together(chain)})
    assert.deepEqual(together.notes,apart.notes)
    assert.equal(apart.submits,3)
    assert.deepEqual([together.submits,together.encoders],[1,3])
  }
  assert.equal(seen(chain).submits,3,'Nothing else waits')
  assert.deepEqual(display.faults,[])
})

test('a step goes first when a later one sends other numbers in its place',async()=>{
  const {display,seen}=await setUp(),a=passPicture(),bright=number(.5),step=new Pass('Step',vec4(bright))
  const twice=()=>{for(const value of [.25,.75]){bright.value=value;step.draw(display,a)}}
  twice()
  const apart=seen(twice),together=seen(()=>{display.together(twice)})
  assert.equal(new Set(apart.notes).size,2)
  assert.deepEqual(together.notes,apart.notes)
  assert.equal(together.submits,2)
})

test('what waited is sent although a step fails',async()=>{
  const {display,seen}=await setUp(),step=new Pass('Step',vec4(1)),a=passPicture()
  const {submits}=seen(()=>{assert.throws(()=>{display.together(()=>{step.draw(display,a);throw Error('no')})},/no/)})
  assert.equal(submits,1)
})

test('the light and film of a picture are one turn after the city',async()=>{
  const {display,seen}=await setUp(),scene=new Scene(),camera=new PerspectiveCamera(60,16/9,.1,2000),sky=createSky(scene,display),shown={visible:true}
  scene.add(new Mesh(new BoxGeometry(),new MeshLambertMaterial()))
  camera.position.z=5
  scene.updateMatrixWorld()
  camera.updateMatrixWorld()
  const city={layers:{landmarks:shown,buildings:shown,objects:shown},square:[],active:new Map(),rata:{lamps:[[0,3,-4,12,1,1,.8,.6]]}} as unknown as Parameters<typeof createOptics>[4]
  const optics=createOptics(display,scene,camera,sky,city),ctx={weather:'rain',night:1,hour:23,time:0} as unknown as Parameters<typeof optics.render>[0]
  for(const film of [0,1]){
    sky.u.film.value=film
    const paint=()=>{optics.render(ctx,film?2:1)}
    for(let i=0;i<3;i++)seen(paint)
    const {submits,encoders,notes}=seen(paint)
    assert.ok(encoders>=(film?12:8),String(encoders))
    assert.equal(submits,2)
    // The same steps one by one.
    display.together=draw=>{draw()}
    const apart=seen(paint)
    Reflect.deleteProperty(display,'together')
    assert.equal(apart.submits,encoders)
    assert.deepEqual(notes,apart.notes)
  }
  assert.deepEqual(display.faults,[])
})
