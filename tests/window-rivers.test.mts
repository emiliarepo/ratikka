import test from 'node:test'
import assert from 'node:assert/strict'
import {random} from '../web/core/random.js'
import {STROKES,createRivers} from '../web/render/rain/rivers.js'

/** How far the water on both sides of a car moves on average, in metres a second along `x` and down, after it has run for a while. */
function drift(speed:number,rain=1){
  const rivers=createRivers(4,2,random(7)),side=[{x:0,y:0,n:0},{x:0,y:0,n:0}]
  let most=0
  for(let i=0;i<1200;i++){
    let strokes=0
    rivers.step(1/60,rain,speed,(x0,y0,x1,y1,_half,bed)=>{
      strokes++
      if(!bed||i<300)return
      const sum=side[y0>=2?1:0]
      sum.x+=(x1-x0)*60;sum.y+=(y0-y1)*60;sum.n++
    })
    most=Math.max(most,strokes)
  }
  return {most,left:{x:side[0].x/side[0].n,down:side[0].y/side[0].n},right:{x:side[1].x/side[1].n,down:side[1].y/side[1].n}}
}

test('water on a window runs down at a stop and is blown backwards on both sides at speed',()=>{
  const still=drift(0),fast=drift(13),back=drift(-13)
  for(const side of [still.left,still.right])assert(side.down>.02&&Math.abs(side.x)<side.down*.4,JSON.stringify(still))
  // Metres count forwards on the left and backwards on the right.
  assert(fast.left.x>.1&&fast.right.x< -.1,JSON.stringify(fast))
  assert(fast.left.down>0&&fast.right.down>0,'it never climbs')
  assert(back.left.x< -.1&&back.right.x>.1,JSON.stringify(back))
  assert(Math.max(still.most,fast.most)*1.5<=STROKES,'the picture has room for all strokes')
})

test('once the tram stands, the water turns from its slant to straight down',()=>{
  const rivers=createRivers(6,1.4,random(7))
  let aside=0,down=0
  const run=(seconds:number,speed:(t:number)=>number)=>{
    aside=down=0
    for(let i=0;i<seconds*30;i++)rivers.step(1/30,1,speed(i/30),(x0,y0,x1,y1,_half,bed)=>{
      if(!bed||Math.abs(x1-x0)+y0-y1<.0008)return
      aside+=Math.abs(x1-x0);down+=y0-y1
    })
    return Math.atan2(aside,down)*180/Math.PI
  }
  run(20,()=>12)
  const fast=run(2,()=>12)
  run(8,t=>12-1.5*t)
  const still=run(2,()=>0)
  assert(fast>35&&still<16,`${fast.toFixed()}° at speed and ${still.toFixed()}° at the stop`)
})
