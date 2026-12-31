import test from 'node:test'
import assert from 'node:assert/strict'
import {DataTexture,Scene,Vector3} from 'three'
import {float,vec2,vec3} from 'three/tsl'
import {createWake} from '../web/life/winter/wake.js'
import {middleOf,pointOf} from '../web/render/optics/space.js'
import {valueOf} from './tsl-value.mjs'
import {random} from '../web/core/random.js'
import {createSpray} from '../web/render/rain/spray.js'
import {skyUniforms} from '../web/render/weather.js'

test('only vehicles on a wet street drag spray, and one that stands has none',t=>{
  t.mock.method(Math,'random',random(3))
  const hung=(speed:number,wet:number,z=0,weather:'rain'|'clear'=wet?'rain':'clear')=>{
    const over={scene:new Scene,veil:new Scene,clear:()=>float(1),rest:()=>float(1),eyeAt:()=>vec3(0),normalAt:()=>vec3(0,1,0),picture:()=>vec3(0)},sky={u:{...skyUniforms(),grains:{value:new DataTexture(new Uint8Array(4),1,1)}}}
    const spray=createSpray(sky,over),wake=createWake(new Map,{},sky,undefined,undefined,spray),life=spray.mesh.geometry.getAttribute('motion'),shape=spray.mesh.geometry.getAttribute('look')
    spray.update(0,0,true)
    for(let i=1;i<=30;i++)wake.update(i/30,1/30,{weather,wet,season:'autumn',night:0},new Vector3,[{id:1,x:0,y:0,z,yaw:0,speed}],[])
    let count=0,veil=0,longest=0
    for(let i=0;i<life.count;i++)if(life.getW(i)>0){
      count++
      if(shape.getZ(i)!==1)continue
      veil+=shape.getW(i)
      longest=Math.max(longest,life.getW(i))
    }
    spray.dispose();wake.dispose()
    return {count,veil,longest}
  }
  // No puddle lies four metres away.
  const town=hung(9,1,4),fast=hung(16,1,4),damp=hung(9,.8,4,'clear')
  assert(town.count>15&&fast.count>town.count*1.3,`${town.count} in town, ${fast.count} at speed`)
  assert(hung(9,1,100).count>0,'it hangs over the far end of the street as well')
  assert(fast.veil>town.veil*4,`a veil of ${town.veil} in town and ${fast.veil} at speed`)
  assert(damp.veil<town.veil*.35&&damp.longest<1.7,`after the rain a veil of ${damp.veil} still hangs for ${damp.longest} s`)
  assert.equal(hung(9,0).count,0)
  assert.equal(hung(0,1).count,0)
})

test('what lies over the finished picture asks three different metres which way the ground faces',()=>{
  // The city is drawn at 1080 rows. With a step of one row of the screen, level ground had a dark line in every fourth row.
  for(const screen of [1080,1440,1664,2160]){
    const size=vec2(1920,1080),row=(k:number,by:number)=>Math.floor(valueOf(middleOf(vec2(.5,(k+.5)/screen),size).add(pointOf(size).mul(by)))[1]*1080)
    for(let k=0;k<screen;k+=7)assert.deepEqual([-1,0,1].map(by=>row(k,by)),[-1,0,1].map(by=>Math.floor((k+.5)/screen*1080)+by),screen+' rows, row '+k)
  }
})
