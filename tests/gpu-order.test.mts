import test from 'node:test'
import assert from 'node:assert/strict'
import {Display,keepWhileLinking} from '../web/render/gpu/display.js'

test('shaders are built ahead for one caller at a time, also after one has failed',async()=>{
  const display={orders:Promise.resolve()},steps:string[]=[]
  const build=(name:string,fails=false)=>Display.prototype.alone.call(display as unknown as Display,async()=>{
    steps.push(name+' starts')
    await undefined
    steps.push(name+' ends')
    if(fails)throw new Error(name)
  })
  const cover=build('cover',true),tile=build('tile')
  await assert.rejects(cover)
  await tile
  assert.deepEqual(steps,['cover starts','cover ends','tile starts','tile ends'])
})

test('a program that still links is deleted only afterwards',async()=>{
  const gone:object[]=[],tile={},car={}
  let linked=()=>{}
  const backend={
    createRenderPipeline(_drawn:{pipeline:object},links:Promise<unknown>[]|null){links?.push(new Promise<void>(done=>{linked=done}))},
    destroyPipeline(pipeline:object){gone.push(pipeline)},
  }
  keepWhileLinking(backend)
  const links:Promise<unknown>[]=[]
  backend.createRenderPipeline({pipeline:tile},links)
  backend.createRenderPipeline({pipeline:car},null)
  assert.equal(links.length,1)
  backend.destroyPipeline(tile)
  backend.destroyPipeline(car)
  assert.deepEqual(gone,[car])
  linked()
  await new Promise(setImmediate)
  assert.deepEqual(gone,[car,tile])
})

test('a WebGL street keeps its program when the display orders it during a frame',async()=>{
  const {bePage,createCard}=await import('./fixtures/gpu-card.mjs')
  bePage()
  const card=createCard()
  card.plug()
  const device=await (await navigator.gpu.requestAdapter())?.requestDevice()
  const display=new Display(card.canvas,device)
  await display.init()
  const gone:object[]=[],pipeline={}
  let linked=()=>{}
  const backend=Object.assign(display.backend,{
    gl:{},
    createRenderPipeline(_drawn:{pipeline:object},links:Promise<unknown>[]|null){
      assert.ok(links)
      links.push(new Promise<void>(done=>{linked=done}))
    },
    destroyPipeline(program:object){gone.push(program)}
  })
  display.adjust()
  display.patient=true
  backend.createRenderPipeline({pipeline},null)
  backend.destroyPipeline(pipeline)
  assert.deepEqual(gone,[])
  linked()
  await new Promise(setImmediate)
  assert.deepEqual(gone,[pipeline])
  assert.equal(display.progress,2)
})

test('what may come late orders its shader and never builds it in the picture',async()=>{
  const {bePage,createCard}=await import('./fixtures/gpu-card.mjs')
  bePage()
  const card=createCard()
  card.plug()
  const device=await (await navigator.gpu.requestAdapter())?.requestDevice()
  const display=new Display(card.canvas,device)
  await display.init()
  const ways:boolean[]=[],object={name:'leaf'},pipeline={}
  const backend=Object.assign(display.backend,{createRenderPipeline(_drawn:object,links:Promise<unknown>[]|null){ways.push(!!links)}})
  display.adjust()
  display.urgent=()=>true
  const drawn={pipeline,object,context:{},material:{name:'leaves'}} as unknown as Parameters<typeof backend.createRenderPipeline>[0],build=()=>{backend.createRenderPipeline(drawn,null)}
  build()
  display.unhurried(build)
  assert.deepEqual(ways,[false,true],'built at once, and ordered')
  assert.throws(()=>{display.unhurried(()=>{throw new Error('lost')})})
  build()
  assert.deepEqual(ways,[false,true,false],'the next picture insists again')
})
