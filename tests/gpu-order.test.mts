import test from 'node:test'
import assert from 'node:assert/strict'
import {Display,keepWhileLinking,reusePrograms} from '../web/render/gpu/display.js'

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

test('the first ride can reuse a menu module on its own device, then release it',()=>{
  type Program={code:string;stage:string}
  const modules=new Map<Program,{module?:GPUProgrammableStage}>()
  let built=0
  const backend={
    get(p:Program){if(!modules.has(p))modules.set(p,{});return modules.get(p)!},
    createProgram(p:Program){this.get(p).module={module:{label:String(++built)} as GPUShaderModule}},
    destroyProgram(p:Program){modules.delete(p)}
  }
  const release=reusePrograms(backend)
  const menu={code:'fn main() {}',stage:'fragment'},ride={...menu}
  backend.createProgram(menu)
  const first=backend.get(menu).module
  backend.destroyProgram(menu)
  assert.ok(!modules.has(menu))
  backend.createProgram(ride)
  assert.equal(backend.get(ride).module,first)
  backend.destroyProgram(ride)
  for(let i=0;i<34;i++){
    const p={...menu,code:'fn main'+i+'() {}'}
    backend.createProgram(p)
    backend.destroyProgram(p)
  }
  backend.createProgram(menu)
  assert.notEqual(backend.get(menu).module,first)
  backend.destroyProgram(menu)
  release()
  const before=built
  backend.createProgram(ride)
  assert.equal(built,before+1)
})
