import test from 'node:test'
import assert from 'node:assert/strict'
import {Display} from '../web/gpu/display.js'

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
