import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createSite} from '../web/life/traffic/flow/site.js'
import {build} from '../web/life/traffic/flow/net.js'
import {course,laneLine,type Site} from '../web/life/traffic/flow/lanes.js'
import type {Ground} from '../web/town/ground/spatial.js'

test('traffic does not count the road under parked cars as free',()=>{
  const dim=194,tile={x:0,z:0,factor:1,dim,ground:new Uint8Array(dim*dim).fill(7),
    props:[['parked_car',50,5,100,0,1,'bay:1.0:0'],['parked_car',150,5,60,0,1,'bay:3.0:2'],['parked_car',137.6,5,60,0,1,'bay:3.0:0'],['parked_car',150,5,64,0,1,'bay:4.0:0'],['parked_car',90,5,100,Math.PI/2,1,'bay:2.0:0'],['bin',70,5,100,0,1,'b'],['parked_car',120,5,100,0,1,'offroute-car:w1:12']]}
  const ground={tiles:new Map([['0_0',tile]])} as unknown as Ground
  const site=createSite(ground,{step:1000,h:[0,0,0,0]},[0,0,1000])
  const free=(x:number,z:number)=>site.paving(x,z)===7
  assert.ok(!free(50,100)&&!free(52.5,100.5),'under a car and in front of it')
  assert.ok(free(50,101.5)&&free(54,100),'beside it and beyond')
  assert.ok(!free(90,102.5)&&free(92.5,100),'a car across the kerb')
  assert.ok(!free(143.8,60)&&free(143.8,64),'an empty bay between two cars of one row, and the road beside it')
  assert.ok(free(70,100),'a bin takes no road')
  assert.ok(free(120,100),'a guessed car, which can stand in the lane itself')
  assert.equal(site.paving(500,100),undefined)
})

test('a lone parked car on a wide road does not end up in a lane, and other roads keep theirs',()=>{
  // Paved from 3 m on one side of the line to 9 m on the other, where one car stands by itself.
  const make=(car:boolean):Site=>{
    const at=(x:number,z:number)=>car&&Math.abs(x-100)<2.15&&Math.abs(z-103.6)<.875
    return {surface:(x,z)=>({y:0,kind:'asphalt'}),deck:()=>undefined,relief:()=>0,parked:at,
      paving:(x,z)=>at(x,z)?10:z>97&&z<109?7:10}
  }
  const net=build([{p:[0,100,200,100],rank:1,speed:8,daily:500,oneway:false,forward:1,back:1,bridge:false,ring:false}],[],[0,0,200,200])
  const off=(site:Site,back:boolean)=>{
    const line=laneLine(net,0,course(net,0,site),back,0,0,0)
    let near=Infinity
    for(let i=0;i<line.x.length-1;i++)for(let t=0;t<1;t+=.05){
      const x=line.x[i]+(line.x[i+1]-line.x[i])*t,z=line.z[i]+(line.z[i+1]-line.z[i])*t
      near=Math.min(near,Math.hypot(Math.max(0,Math.abs(x-100)-2.15),Math.max(0,Math.abs(z-103.6)-.875)))
    }
    return near
  }
  assert.ok(Math.min(off(make(false),false),off(make(false),true))<.5,'the case needs a lane that runs there')
  for(const back of [false,true])assert.ok(off(make(true),back)>.9,'half a car clear')
  const [a,b]=[make(false),{...make(false),parked:undefined}].map(site=>course(net,0,site))
  assert.deepEqual([...a.shift],[...b.shift])
})
