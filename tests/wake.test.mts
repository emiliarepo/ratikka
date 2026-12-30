import test from 'node:test'
import assert from 'node:assert/strict'
import {Mesh,InstancedBufferGeometry,Vector3} from 'three'
import {createWake,puddle} from '../web/life/winter/wake.js'
import {random} from '../web/core/random.js'
import {skyUniforms} from '../web/render/weather.js'

type Weather=Parameters<ReturnType<typeof createWake>['update']>[2]
const rain:Weather={weather:'rain',wet:1,season:'summer',night:0},dry:Weather={weather:'clear',wet:0,season:'summer',night:0}

/** What one car at this speed throws up within a second: how many things, and how high they start to fly. */
function thrown(speed:number,weather:Weather,z=0){
  const wake=createWake(new Map,{},{u:skyUniforms()}),{mesh}=wake
  assert(mesh instanceof Mesh&&mesh.geometry instanceof InstancedBufferGeometry)
  const life=mesh.geometry.getAttribute('motion')
  for(let i=1;i<=30;i++)wake.update(i/30,1/30,weather,new Vector3,[{id:1,x:0,y:0,z,yaw:0,speed}],[])
  let count=0
  for(let i=0;i<life.count;i++)if(life.getW(i)>0)count++
  const shown=mesh.visible
  wake.dispose()
  return {count,shown}
}

test('wheels throw up more water the faster they roll, and none from a dry street',t=>{
  t.mock.method(Math,'random',random(42))
  const town=thrown(8,rain),fast=thrown(17,rain)
  assert(town.shown&&town.count>15,String(town.count))
  assert(fast.count>town.count*1.3,`${fast.count} at speed, ${town.count} in town`)
  assert.deepEqual(thrown(17,dry),{count:0,shown:false})
  assert.deepEqual(thrown(1,rain),{count:0,shown:false})
  assert.deepEqual(thrown(17,rain,90),{count:0,shown:false},'too far away to see')
})

test('puddles stay in their places and dry up with the street',()=>{
  let deep=0
  for(let x=0;x<60;x++)for(let z=0;z<60;z++){
    const wet=puddle(x,z,1)
    assert(wet>=0&&wet<=1&&puddle(x,z,.4)<=wet&&puddle(x,z,0)===0)
    if(wet>.35)deep++
  }
  assert(deep>36&&deep<1800,`${deep} of 3600 m² under water`)
})
