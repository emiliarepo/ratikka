import test from 'node:test'
import assert from 'node:assert/strict'
import {Vector3} from 'three'
import {float} from 'three/tsl'
import {createMarine,navigation} from '../web/town/water/boats/index.js'
import {APART,POINTS,WAKES,wakes} from '../web/render/wakes.js'
import type {Weather} from '../web/render/weather.js'

const ring=(id:string,x:number)=>({id,kind:'ferry',speed:4,segments:[
  [45,-45,-145,-10,0,155,100+x,0],[45,45,10,-145,-155,0,x,100],
  [-45,45,145,10,0,-155,-100+x,0],[-45,-45,-10,145,155,0,x,-100]]} as const)
const ctx={time:0,clock:43200,hour:12,season:'summer',weather:'clear' as Weather,night:0}
const eye=new Vector3()

test('the water gets the boats under way, and their wakes lie along the course they took',()=>{
  const course=ring('a',0),layer=createMarine({version:1,sea:.2,routes:[course]},()=>float(0)),locate=navigation(course)
  const pose={x:0,z:0,heading:0,phase:0}
  for(let clock=43200;clock<43400;clock+=20){
    layer.update({...ctx,clock},eye)
    assert.equal(wakes.live.value,1)
    const [now,before]=wakes.course,{x,y:z,z:east,w:south}=now
    locate(clock+.5,pose)
    assert.ok((pose.x-x)*east+(pose.z-z)*south>1,'it points the way it goes')
    locate(clock-APART,pose)
    assert.ok(Math.hypot(pose.x-before.x,pose.z-before.y)<1e-6)
    // The circle holds the whole wake, or it would end along a line.
    const {x:u,y:v,z:reach}=wakes.areas[0]
    for(let j=0;j<POINTS;j++)assert.ok(Math.hypot(wakes.course[j].x-u,wakes.course[j].y-v)<reach)
  }
  layer.update({...ctx,season:'winter'},eye)
  assert.equal(wakes.live.value,0)
  layer.dispose()
})

test('only the nearest boats get waves, and none do without the real sea',()=>{
  const routes=[0,1,2,3,4,5].map(i=>ring('b'+i,i*300)),layer=createMarine({version:1,sea:.2,routes},()=>float(0))
  layer.update(ctx,eye)
  assert.equal(wakes.live.value,WAKES)
  assert.ok(wakes.course.every(place=>place.x<300*WAKES))
  layer.dispose()
  assert.equal(wakes.live.value,0)
  const plain=createMarine({version:1,sea:.2,routes})
  plain.update(ctx,eye)
  assert.equal(wakes.live.value,0)
  plain.dispose()
})
