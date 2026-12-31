import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import test from 'node:test'
import {gunzipSync} from 'node:zlib'
import {complete} from '../web/core/works.js'
import {readModel} from '../web/render/models.js'
import {SCULPTS} from '../web/vehicles/cars/coachwork.js'
import {KIND,sculptSteps,type Sculpted} from '../web/vehicles/cars/sculpted.js'

test('a car body is made shape by shape, so that no picture waits for all of it',async()=>{
  const [cars,more]=await Promise.all(['cars','cars_more'].map(async name=>{
    const {buffer,byteOffset,byteLength}=gunzipSync(await readFile(new URL(`../web/models/${name}.bin`,import.meta.url)))
    return complete(readModel(buffer.slice(byteOffset,byteOffset+byteLength) as ArrayBuffer))
  }))
  for(let shape=0;shape<SCULPTS;shape++){
    const steps=sculptSteps(shape<5?cars:more,shape)
    let count=0,made:Sculpted|undefined
    for(;;){
      const step=steps.next()
      if(step.done){made=step.value;break}
      count++
    }
    assert.ok(made)
    assert.equal(count,made.driven.length+made.glass.length+made.wheel.length+made.parked.length)
    for(const body of [...made.driven,...made.parked]){
      const {position,normal,finish}=body.attributes,kinds=new Set(Array.from({length:finish.count},(_,i)=>Math.round(finish.getX(i)*255)))
      for(const kind of [KIND.enamel,KIND.plate,KIND.headlamp])assert.ok(kinds.has(kind),`car ${shape} has kind ${kind}`)
      let left=0,right=0
      for(let i=0;i<position.count;i++){
        assert.ok(Math.abs(Math.hypot(normal.getX(i),normal.getY(i),normal.getZ(i))-1)<1e-3)
        left=Math.min(left,position.getX(i));right=Math.max(right,position.getX(i))
      }
      // One half of the car is the other in a mirror.
      assert.ok(Math.abs(left+right)<.02)
    }
    // Tyres have a kind of their own, and only a parked body brings its wheels.
    const tyres=(body:typeof made.parked[number])=>Array.from({length:body.attributes.finish.count},(_,i)=>Math.round(body.attributes.finish.getX(i)*255)).includes(KIND.tyre)
    assert.ok(tyres(made.parked[0])&&tyres(made.wheel[0])&&!tyres(made.driven[0]))
  }
})
