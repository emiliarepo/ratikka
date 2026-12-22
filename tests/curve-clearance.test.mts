import test from 'node:test'
import assert from 'node:assert/strict'
import {Route} from '../web/core/route.js'
import {bodySections} from '../web/travel/duties.js'
import {lengths} from '../web/vehicles/saloon/layout.js'
import {createClearance} from '../web/life/traffic/clearance.js'
import {overlaps} from '../web/life/traffic/index.js'
import {x34Sections,x34Spec} from '../web/vehicles/x34/spec.js'

// Three-metre rail samples around two crossings, flattened to street level.
// Each car is at the closest point of its turn to a tram or its tangent.
function crossing(samples:number[][]){
  const length=3*(samples.length-1)
  const route=new Route('bend',{length,first:0,last:length,stops:[],
    points:samples.map(([x,z])=>[x,0,z]),speed:samples.map(()=>15)})
  const sim=createClearance({bend:route},lengths,bodySections,overlaps,actor=>actor.p)
  return {route,sim}
}
function car(x:number,z:number,tx:number,tz:number){
  return {x,z,tx,tz,y:0,h:2.4,w:.97}
}

test('a stopped Valmet leaves the road outside its curved cab clear',()=>{
  const {sim}=crossing([
    [-915.985,398.097],[-913.523,396.383],[-911.061,394.669],[-908.598,392.955],
    [-906.136,391.241],[-903.67,389.533],[-901.156,387.897],[-898.555,386.404],
    [-895.841,385.13],[-892.988,384.211],[-890.048,383.623],[-887.081,383.177],[-884.112,382.752]
  ])
  const p=car(-886.413,377.118,-.97896,.20404)
  for(const s of [18,17.97,18.03]){
    const train={key:'bend',s,parked:true}
    assert.equal(sim.occupied(train,p),true,'unknown fleet retains tangent')
    const valmet={...train,stock:'valmet' as const}
    assert.equal(sim.occupied(valmet,p),false)
    assert.equal(sim.protect(valmet)(p)?.(p,.15),false)
  }
})

test('X34 through lane clears the cab while a tighter turn strikes it',()=>{
  const {route,sim}=crossing([
    [-124.412,-2630.208],[-126.312,-2627.887],[-128.213,-2625.566],[-130.113,-2623.245],
    [-132.014,-2620.924],[-133.914,-2618.602],[-135.754,-2616.233],[-137.382,-2613.715],
    [-138.758,-2611.052],[-139.8,-2608.241],[-140.432,-2605.312],[-140.731,-2602.329],[-140.679,-2599.332]
  ])
  const straight=car(-141.505,-2601.229,-.77801,-.62825)
  const turn=car(-144.085,-2602.7,-.97253,.23279)
  for(const s of [18,17.9,18.1]){
    const t={key:'bend',s,stock:'x34' as const,claim:1}
    const nose=x34Sections(route,s)[0]
    const cab={...nose,tx:-Math.sin(nose.yaw),tz:-Math.cos(nose.yaw),
      w:x34Spec.width/2,h:x34Spec.lengths[0]/2}
    assert.ok(overlaps(turn,cab))
    assert.ok(!overlaps(straight,cab,.4))
    sim.refresh([{p:turn,prev:turn}])
    assert.equal(sim.room(t),0)
    const test=sim.protect(t)(turn,true)
    assert.ok(test?.(turn,.15),'a committed vehicle still respects physical contact')
    assert.equal(test?.(straight,.15),false)
    assert.equal(sim.occupied(t,straight),false)
    assert.equal(sim.occupied({...t,stock:'x54'},straight),true)
  }
})

test('moving trams reserve the approach in the direction of travel',()=>{
  const {sim}=crossing(Array.from({length:61},(_,i)=>[3*i,0]))
  const p=car(110,0,0,1)
  const t={key:'bend',s:90,stock:'sparakoff' as const}
  sim.refresh([{p,prev:p}])
  assert.equal(sim.room({...t,stock:'x54'}),0)
  assert.ok(sim.room(t)>7)
  assert.equal(sim.occupied({...t,speed:-14},p),false)
  assert.equal(sim.occupied({...t,speed:14},p),true)
  assert.equal(sim.protect({...t,speed:4})(p)?.(p,.15),false,'a driver already ahead can leave')
  const approach=sim.protect({...t,speed:4})(car(110,10,0,1))
  assert.ok(approach?.(p,.15))
})

test('the safety margin and the exact body stay distinct as the tram moves',()=>{
  const {sim}=crossing(Array.from({length:61},(_,i)=>[3*i,0]))
  const t={key:'bend',s:90,stock:'sparakoff' as const,parked:true}
  const p=car(90+6.75+.97+.08,0,0,1)
  assert.ok(sim.protect(t)(p)?.(p,.13))
  assert.equal(sim.contactAtRest(t,p),false)
  t.s+=.1
  assert.ok(sim.contactAtRest(t,p),'the cab reaches the car within the same sample')
  t.s-=.1
  assert.equal(sim.contactAtRest(t,p),false)
})
