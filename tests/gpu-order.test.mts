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
