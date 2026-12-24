import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {createTraffic} from '../web/life/traffic/index.js'
import {Route,type Point} from '../web/core/route.js'

test('road traffic matches original seeding, tram clearance, stepping and reset',()=>{
  const key='11-0'
  const route=new Route(key,{length:540,first:40,last:485,
    points:Array.from({length:541},(_,i)=>[i,0,0]),speed:Array(541).fill(45),
    stops:[40,485].map(s=>({s,side:1}))})
  function street(z:number,v:number):NonNullable<Parameters<typeof createTraffic>[0]['modes']['car']>[number]{
    const p=(x:number,d=0):Point=>[x,0,z+d]
    return {v,w:1,p:[p(0),p(530)],next:[[0,[p(530),p(535,4),p(535,22),p(0,22),p(-5,8),p(0)]]]}
  }
  const modes={car:[street(0,7)],cycle:[street(3,4)],bus:[street(71,10)]}
  const ground:Parameters<typeof createTraffic>[1]={surface:(_x,_z,y)=>({y})},routes={[key]:route}
  const sim=createTraffic({version:1,modes},ground,routes)
  const hash=createHash('sha256')
  let count=0,cars=0,cycles=0,buses=0
  for(const start of [20,85]){
    sim.begin()
    for(let i=0;i<200;i++){
      const s=start+i*.5,speed=i<75?5:0
      const tram={key,...route.pose(s),s,speed}
      const focus={x:i<160?290:420,z:14}
      sim.advance(i%3===0?.033:.082,[tram],focus)
      const rows=sim.update({dt:0,focus,trams:[tram],limit:Infinity})
      count+=rows.length
      cars+=rows.filter(a=>a.kind==='car').length
      cycles+=rows.filter(a=>a.kind==='cycle').length
      buses+=rows.filter(a=>a.kind==='bus').length
      // The indicator is only for the eye.
      hash.update(JSON.stringify([rows.map(a=>({...a,signal:undefined})),sim.room(tram,1),sim.room(tram,-1)]))
    }
  }
  assert.ok(count>400&&cars>0&&cycles>0)
  assert.ok(buses>0)
  assert.equal(hash.digest('hex'),'c93b36d0024033473cbf6c302dfb71ec862cb6d16c9ca6e29373accd43674e1a')
})
