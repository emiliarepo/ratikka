import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {createTraffic} from '../web/life/traffic/index.js'
import {Route,type Point} from '../web/core/route.js'

// Drivers out of sight are looked at only now and then. The sum was made while all were looked at in every step.
test('drivers who sleep out of sight coast, stay at home and wake as if somebody looked at each of them all the time',()=>{
  const key='11-0',route=new Route(key,{length:2400,first:40,last:2385,
    points:Array.from({length:2401},(_,i)=>[i,0,0]),speed:Array(2401).fill(45),
    stops:[40,2385].map(s=>({s,side:1}))})
  function street(z:number):NonNullable<Parameters<typeof createTraffic>[0]['modes']['car']>[number]{
    const p=(x:number,d=0):Point=>[x,0,z+d]
    return {v:12,w:1,p:[p(0),p(2400)],next:[[0,[p(2400),p(2405,4),p(2405,16),p(0,16),p(-5,8),p(0)]]]}
  }
  const cars=Array.from({length:30},(_,i)=>street(20+i*24))
  const ground:Parameters<typeof createTraffic>[1]={surface:(_x,_z,y)=>({y})}
  const sim=createTraffic({version:1,modes:{car:cars}},ground,{[key]:route},undefined,3)
  const hash=createHash('sha256'),most=[]
  // The town goes to bed, gets up, and has its day.
  for(const hour of [22,4,12]){
    sim.begin()
    let seen=0
    for(let i=0;i<300;i++){
      const focus={x:100+i*6,z:150}
      sim.advance(.1,[],focus,hour*3600+i*30)
      const rows=sim.update({dt:0,focus,limit:Infinity})
      seen=Math.max(seen,rows.length)
      hash.update(JSON.stringify(rows.map(a=>[a.id,a.x,a.z,a.speed])))
    }
    most.push(seen)
  }
  assert.ok(most[2]>80&&most[0]<most[2],'cars in view: '+most)
  assert.equal(hash.digest('hex'),'5ec74f274ecb997dc85aabfb70b6dd94d305dae9ec54c1147bd9b5c6c3a044ed')
})
