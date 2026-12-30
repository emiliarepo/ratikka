import assert from 'node:assert/strict'
import {test} from 'node:test'
import {render} from '../qa/midnight_sound.mjs'
import {createThunderEars} from '../web/scene/ears/thunder.js'
import {createRoofs} from '../web/scene/ears/survey.js'
import {SOUND,StormPlan} from '../web/scene/storm/plan.js'
import type {Strike} from '../web/core/storm.js'

const RATE=48000,HZ=30
const peak=(x:Float32Array,a=0,b=x.length/2/RATE)=>x.subarray(Math.floor(a*RATE)*2,Math.floor(b*RATE)*2).reduce((top,v)=>Math.max(top,Math.abs(v)),0)
const level=(x:Float32Array,a:number,b:number)=>10*Math.log10(x.subarray(a*RATE*2,b*RATE*2).reduce((sum,v)=>sum+v*v,0)/((b-a)*RATE*2)+1e-14)
/** One strike so many metres away, one second after the beginning, over a town without houses. */
function strike(far:number,seconds:number){
  const plan=new StormPlan({x:0,z:0},{x:-.8,y:.5,z:.1},4),one:Strike={id:3,at:101,x:far,z:0,top:700,power:1,great:true}
  Object.defineProperty(plan,'strikesSoFar',{get:()=>[one]})
  const ears=createThunderEars(createRoofs(new Map())),eye={x:0,y:2,z:0},ahead={x:0,y:0,z:-1}
  return render(seconds,t=>({view:'walk',dt:1/HZ,time:t,hour:17,city:0,wind:0,weather:'clear',placed:[],rockets:ears.listen({plan,t:100+t,eye,ahead,dt:1/HZ})}))
}
test('Thunder comes as late as its way through the air is long',()=>{
  for(const far of [300,1700]){
    const x=strike(far,far/SOUND+3),top=peak(x),heard=x.findIndex(v=>Math.abs(v)>top*.12)/2/RATE-1
    assert.ok(Math.abs(heard-far/SOUND)<.35,`${far} m: ${heard} s and not ${far/SOUND}`)
  }
})
test('It cracks nearby, rolls for seconds, and never clips',()=>{
  const near=strike(250,14),far=strike(3500,24)
  assert.ok(near.every(Number.isFinite))
  assert.ok(peak(near)<1&&peak(near)>1.7*peak(far),`${peak(near)} ${peak(far)}`)
  // Its way inside the cloud is kilometres long, and all of that is heard one after another.
  assert.ok(level(near,6,8)>level(near,0,1)+15,`${level(near,6,8)} ${level(near,0,1)}`)
  assert.ok(level(far,15,17)>level(far,0,1)+12)
})
