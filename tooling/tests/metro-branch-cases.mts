import assert from 'node:assert/strict'
import {PassageWalk,type Layout} from '../web/metro/passage/walk.js'

function inHall(route:Layout,inbound:boolean){
  assert.ok(route.hall)
  const p={...route.sample(0),pitch:-.04}
  const walk=new PassageWalk(route,route.entrance,inbound,p)
  walk.s=(route.hall.start+route.hall.end)/2
  walk.offset=inbound?.48:-.48
  const pose=route.sample(walk.s,walk.offset)
  Object.assign(p,pose,{bearing:pose.bearing+(inbound?0:Math.PI)})
  return {walk,p}
}

export function checkHallRoutes(routes:Layout[]){
  for(const a of routes)for(const b of routes){
    if(a===b)continue
    for(const hz of [15,60])for(const inbound of [true,false]){
      const {walk,p}=inHall(a,inbound),dt=1/hz
      for(let i=0;i<5;i++)walk.step(p,{forward:1},dt)
      const before={...p},next=walk.branch(b,b.entrance)
      assert.ok(next,a.label+' → '+b.label)
      assert.equal(next.entrance,b.entrance)
      assert.equal(next.inbound,false)
      assert.equal(next.offset,walk.offset)
      assert.deepEqual(p,before)
      // No yaw snap, speed reset, camera pop or side-step on the very next tick.
      walk.step(before,{forward:1},dt)
      next.step(p,{forward:1},dt)
      assert.ok(Math.hypot(p.x-before.x,p.y-before.y,p.z-before.z,
        p.pitch-before.pitch,p.bearing-before.bearing)<1e-8)
      if(inbound)p.bearing+=Math.PI
      for(let tick=0;!next.reached&&tick<hz*240;tick++)next.step(p,{forward:1},dt)
      assert.equal(next.reached,'street')
      const exit=b.sample(0,next.offset)
      assert.ok(Math.hypot(p.x-exit.x,p.y-exit.y,p.z-exit.z)<1e-8)
    }
  }
  const [a,b]=routes,{walk}=inHall(a,true)
  const choose=(target:Layout)=>walk.branch(target,b.entrance)
  const base=walk.s
  assert.ok(a.hall&&b.hall)
  for(const edge of [a.hall.start+.99,a.hall.end-.99]){
    walk.s=edge
    assert.equal(choose(b),undefined)
  }
  walk.s=base
  assert.equal(walk.branch(a,a.entrance),undefined)
  assert.equal(walk.branch(b,'not-a-door'),undefined)
  assert.equal(choose({...b,station:{...b.station,id:'1000103'}}),undefined)
  assert.equal(choose({...b,sample:(s,o)=>{
    const p=b.sample(s,o)
    return {...p,y:p.y+.041}
  }}),undefined)
  assert.equal(choose({...b,sample:(s,o)=>{
    const p=b.sample(s,o)
    return {...p,bearing:p.bearing+Math.PI}
  }}),undefined)
  const mid=b.hall.start+(walk.s-a.hall.start)
  assert.equal(choose({...b,hall:{...b.hall,obstacles:[
    {s:mid,offset:walk.offset,halfS:.15,halfOffset:.25}
  ]}}),undefined)
  assert.ok(choose(b))
  walk.reached='street'
  assert.equal(choose(b),undefined)
}
