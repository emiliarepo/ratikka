import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Bicycle} from '../web/core/cycling.js'
import {FixedClock} from '../web/travel/drive.js'
import type {WalkInput} from '../web/core/stride.js'

function ride(hz:number,slope=0){
  const clock=new FixedClock(),bike=new Bicycle(0)
  const p={x:0,y:0,z:0,bearing:0}
  const ground={move(q:typeof p,x:number,z:number){
    q.x+=x;q.z+=z;q.y=-slope*q.z
    return true
  }}
  function run(seconds:number,input:WalkInput){
    for(let i=0;i<seconds*hz;i++)clock.add(1/hz,dt=>bike.step(p,input,dt,ground))
  }
  return {bike,p,run}
}

test('riding the same bend and stopping agrees at 15 and 60 Hz',()=>{
  function trip(hz:number){
    const {bike,p,run}=ride(hz)
    run(5,{forward:1})
    assert.ok(bike.speed>5&&bike.speed<6)
    assert.equal(p.x,0)
    run(1,{right:1,forward:1})
    assert.ok(bike.lean>.3&&p.x>1)
    const {crank,wheel}=bike
    run(1,{})
    assert.equal(bike.crank,crank)
    assert.ok(bike.wheel>wheel)
    assert.ok(bike.speed>4)
    run(2,{forward:-1})
    assert.equal(bike.speed,0)
    assert.ok(Math.abs(bike.lean)<.001)
    return p
  }
  assert.deepEqual(trip(15),trip(60))
})

test('turn in place, climb under load and coast downhill',()=>{
  const level=ride(60),up=ride(60,.08),down=ride(60,-.08)
  level.run(1,{right:1})
  assert.ok(level.p.bearing>1.8)
  assert.equal(level.p.x,0)
  assert.equal(level.p.z,0)
  for(const trip of [up,down])trip.run(4,{forward:1})
  assert.ok(up.bike.speed<down.bike.speed)
  const speed=down.bike.speed
  down.run(2,{})
  assert.ok(down.bike.speed>speed)
})

test('steering follows a look across north and stops on a blocked surface',()=>{
  const bike=new Bicycle(Math.PI-.02)
  const p={x:0,y:0,z:0,bearing:-Math.PI+.02}
  bike.speed=4
  bike.step(p,{},1/60,{move:()=>false})
  assert.ok(bike.heading>Math.PI-.02)
  assert.equal(bike.speed,0)
  assert.equal(bike.crank,0)
  assert.deepEqual([p.x,p.z],[0,0])
})

test('a slight sideways drift of the thumb keeps the bicycle straight',()=>{
  const {p,run}=ride(60)
  run(4,{forward:.95,right:.065})
  assert.equal(p.x,0)
  run(1,{forward:.9,right:.25})
  assert.ok(p.x>0&&p.x<1)
})

test('a stopped rider can turn and push off again on a steep hill',()=>{
  const hill=ride(60,.22)
  hill.run(3,{forward:1})
  assert.ok(hill.p.z<-.8)
  hill.run(1,{forward:-1})
  const z=hill.p.z
  hill.run(2,{})
  assert.equal(hill.p.z,z)
  hill.run(1,{forward:1})
  assert.ok(hill.p.z<z)
  const down=ride(60,-.18)
  down.run(1,{forward:1})
  down.run(2,{forward:-1})
  down.run(2,{})
  assert.equal(down.bike.speed,0)
})

test('the bell opens a temporary gap ahead and never sends pedestrians into traffic',()=>{
  const bike=new Bicycle(0),p={x:.15,z:-5}
  const ground={surface:()=>({y:1,blocked:false,kind:'pavement'})}
  bike.ring({x:0,y:1,z:0},10)
  assert.equal(bike.detour(p,1,10,ground),p)
  bike.heading=Math.PI
  assert.ok(bike.detour(p,1,10.4,ground).x>p.x)
  assert.equal(bike.detour(p,1,11,ground).x,1.2)
  assert.equal(bike.detour(p,5,11,ground),p)
  assert.equal(bike.detour({...p,z:4},1,11,ground).x,p.x)
  for(const kind of ['asphalt','crossing','roadsetts','platform'])
    assert.equal(bike.detour(p,1,11,{surface:()=>({y:1,blocked:false,kind})}),p)
  assert.equal(bike.detour(p,1,13,ground),p)
})
