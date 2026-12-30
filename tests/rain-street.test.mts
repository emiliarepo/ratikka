import test from 'node:test'
import assert from 'node:assert/strict'
import {DataTexture,Scene,Vector3} from 'three'
import {float,vec3} from 'three/tsl'
import {createWake} from '../web/life/winter/wake.js'
import {random} from '../web/core/random.js'
import {createSpray} from '../web/render/rain/spray.js'
import {skyUniforms} from '../web/render/weather.js'

test('only vehicles on a wet street drag spray, and one that stands has none',t=>{
  t.mock.method(Math,'random',random(3))
  const hung=(speed:number,wet:number,z=0)=>{
    const over={scene:new Scene,veil:new Scene,clear:()=>float(1),rest:()=>float(1),eyeAt:()=>vec3(0),picture:()=>vec3(0)},sky={u:{...skyUniforms(),grains:{value:new DataTexture(new Uint8Array(4),1,1)}}}
    const spray=createSpray(sky,over),wake=createWake(new Map,{},sky,undefined,undefined,spray),life=spray.mesh.geometry.getAttribute('motion')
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
