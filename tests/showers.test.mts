import assert from 'node:assert/strict'
import {test} from 'node:test'
import {Scene} from 'three'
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
