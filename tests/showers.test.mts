import assert from 'node:assert/strict'
import {test} from 'node:test'
import {Mesh,Scene} from 'three'
import {float,vec3} from 'three/tsl'
import {showers} from '../web/render/showers.js'

test('rain and snow fall on the street and not deep under the ground',()=>{
  const scene=new Scene(),update=showers(scene),drops=scene.getObjectByName('Sade')!
  const falls=(weather:'rain'|'snow'|'clear',below?:number)=>{
    update({time:9,night:0,weather,below},{view:'walk'})
    return drops.visible
  }
  for(const weather of ['rain','snow'] as const){
    assert.ok(falls(weather)&&falls(weather,0))
    assert.ok(falls(weather,.5),'the drops fade on the way down')
    assert.ok(!falls(weather,1))
  }
  assert.ok(!falls('clear',0))
})

test('on Ultra rain falls over the rebuilt picture and elsewhere in the city itself',()=>{
  const scene=new Scene(),above=new Scene(),update=showers(scene,undefined,undefined,undefined,false,undefined,{scene:above,veil:new Scene(),clear:()=>float(1),rest:()=>float(1),eyeAt:()=>vec3(0),normalAt:()=>vec3(0,1,0),picture:()=>vec3(0)})
  const drops=scene.getObjectByName('Sade') as Mesh,plain=drops.material
  const fall=(quality:number)=>update({time:9,night:0,weather:'rain'},{view:'walk'},quality)
  fall(3)
  assert.ok(drops.parent===above&&drops.material!==plain)
  fall(2)
  assert.ok(drops.parent===scene&&drops.material===plain)
})
