import test from 'node:test'
import assert from 'node:assert/strict'
import {Group,Mesh,InstancedBufferGeometry,Vector3} from 'three'
import {createWake} from '../web/life/winter/wake.js'
import {puddle} from '../web/life/winter/puddle.js'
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

test('drops fall from the roof of a tram at a stop in the rain, on the side of the eye, and none do in winter',t=>{
  t.mock.method(Math,'random',random(7))
  const group=new Group
  group.position.set(3,0,0)
  group.userData.eaves=[1.2,2.7]
  group.updateMatrixWorld()
  const tram={entry:{uid:1,key:'none',s:0,speed:0},train:{sections:[{length:9,group}]}}
  const falls=(weather:Weather,at:Vector3)=>{
    const wake=createWake(new Map,{},{u:skyUniforms()},undefined,undefined,{live:true,add(){}}),{mesh}=wake
    assert(mesh instanceof Mesh&&mesh.geometry instanceof InstancedBufferGeometry)
    for(let i=1;i<=30;i++)wake.update(i/30,1/30,weather,at,[],[tram])
    const {born,motion,look}=mesh.geometry.attributes,found=[]
    for(let i=0;i<born.count;i++)if(motion.getW(i)>0&&look.getZ(i)===5)found.push([born.getX(i),born.getY(i),born.getZ(i)])
    wake.dispose()
    return found
  }
  const drops=falls(rain,new Vector3(0,1.7,0))
  assert(drops.length>15&&drops.length<100,String(drops.length))
  for(const [x,y,z] of drops)assert(Math.abs(x-1.78)<.01&&Math.abs(y-2.7)<.01&&Math.abs(z)<=4.5,`${x} ${y} ${z}`)
  assert.equal(falls({...rain,season:'winter'},new Vector3(0,1.7,0)).length,0)
  assert.equal(falls(rain,new Vector3(-30,1.7,0)).length,0,'too far away to see')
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
