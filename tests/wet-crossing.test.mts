import test from 'node:test'
import assert from 'node:assert/strict'
import {levels,startGraphics} from '../web/render/levels.js'

// The page chooses its level before it loads the lamps.
startGraphics(levels.findIndex(({passes})=>passes===3))
const {Lamplight}=await import('../web/render/gpu/lamplight.js')

test('a wide crossing keeps all its lamps in the wet road, and one too many fades before it goes',()=>{
  const strength=(count:number)=>{
    const lamps=new Lamplight()
    lamps.wet.value=1
    lamps.begin({x:0,y:1.5,z:0})
    for(let i=0;i<count;i++)lamps.add(0,8,30+i*4,15,60,1,1,1,1)
    lamps.end()
    const {data}=lamps.picture.image as {data:Float32Array},first=data.findIndex((v,i)=>i%4===0&&v===0&&data[i+1]===8&&data[i+2]===30)
    return Array.from({length:count},(_,i)=>data[first+i*8+3]%1/.9)
  }
  for(const one of strength(8))assert.ok(one>.99,'a short street is as it was')
  // The furthest that still has a place is nearly out, and the near ones have all their light.
  const full=strength(20)
  assert.ok(full[0]>.99&&full[5]>.99,full.join())
  assert.ok(full[15]<.25&&full[13]>full[15],full.join())
})
