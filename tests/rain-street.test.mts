import test from 'node:test'
import assert from 'node:assert/strict'
import {DataTexture,Scene,Vector3} from 'three'
import {float,vec3} from 'three/tsl'
import {createWake} from '../web/life/winter/wake.js'
import {random} from '../web/core/random.js'
import {STROKES,createRivers} from '../web/render/rain/rivers.js'
import {createSpray} from '../web/render/rain/spray.js'
import {skyUniforms} from '../web/render/weather.js'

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

test('only vehicles on a wet street drag spray, and one that stands has none',t=>{
  t.mock.method(Math,'random',random(3))
  const hung=(speed:number,wet:number,z=0)=>{
    const over={scene:new Scene,veil:new Scene,clear:()=>float(1),rest:()=>float(1),eyeAt:()=>vec3(0),picture:()=>vec3(0)},sky={u:{...skyUniforms(),grains:{value:new DataTexture(new Uint8Array(4),1,1)}}}
    const spray=createSpray(sky,over),wake=createWake(new Map,{},sky,undefined,spray),life=spray.mesh.geometry.getAttribute('motion')
    spray.update(0,0,true)
    for(let i=1;i<=30;i++)wake.update(i/30,1/30,{weather:wet?'rain':'clear',wet,season:'autumn',night:0},new Vector3,[{id:1,x:0,y:0,z,yaw:0,speed}],[])
    let count=0
    for(let i=0;i<life.count;i++)if(life.getW(i)>0)count++
    spray.dispose();wake.dispose()
    return count
  }
  const town=hung(9,1),fast=hung(16,1)
  assert(town>15&&fast>town*1.3,`${town} in town, ${fast} at speed`)
  assert(hung(9,1,100)>0,'it hangs over the far end of the street as well')
  assert.equal(hung(9,0),0)
  assert.equal(hung(0,1),0)
})
