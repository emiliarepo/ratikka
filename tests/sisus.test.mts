import test from 'node:test'
import assert from 'node:assert/strict'
import {Route} from '../web/core/route.js'
import {Cab,FixedClock,STEP} from '../web/travel/drive.js'
import {sideOf} from '../web/vehicles/saloon/index.js'
import {x54} from '../web/vehicles/artic/interior.js'

const route=new Route('12-0',{length:100,first:20,last:80,
  points:Array.from({length:101},(_,i)=>[i,2,0]),speed:Array(101).fill(40),
  stops:[{s:20,side:-1},{s:80,side:1}]})

test('fixed clock limits long frames and carries a fractional tick',()=>{
  const clock=new FixedClock()
  let calls=0
  const tick=(dt:number)=>{assert.equal(dt,STEP);calls++}
  assert.equal(clock.add(-1,tick),0)
  assert.equal(clock.add(STEP/2,tick),.5)
  assert.ok(Math.abs(clock.add(2,tick)-.5)<1e-8)
  assert.equal(calls,60)
  clock.add(STEP/2,tick)
  assert.equal(calls,61)
  assert.equal(clock.ticks,calls)
})

test('restoring an open cab keeps the same doors and entrance in either orientation',()=>{
  const fresh=new Cab(route,20)
  assert.equal(Object.hasOwn(fresh,'flip'),false)
  for(const flip of [false,true]){
    const cab=new Cab(route,20,{flip})
    assert.equal(cab.toggleDoors(),'opening')
    for(let i=0;i<180;i++)cab.step(STEP)
    const snapshot=cab.save()
    const saved:unknown=JSON.parse(JSON.stringify(snapshot))
    assert.deepEqual(saved,snapshot)
    const copy=new Cab(route,saved.s,saved)
    assert.deepEqual(copy.save(),saved)
    assert.equal(sideOf(copy),flip?1:-1)
    for(const door of x54.portals(route,cab)){
      const p={...door.point(1.2),y:door.y}
      const hit=x54.entrance(route,copy,p)
      assert.equal(hit?.d.z,door.z)
      assert.ok(hit.distance<1e-10)
    }
  }
})
