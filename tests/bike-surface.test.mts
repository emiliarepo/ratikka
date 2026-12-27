import assert from 'node:assert/strict'
import {test} from 'node:test'
import {Grooves} from '../web/travel/bike-surface.js'
import {Bicycle} from '../web/core/cycling.js'

test('only a shallow approach to a groove on the same level catches the front tyre',()=>{
  const track=new Grooves(()=>[{a:{x:0,y:0,z:-5},b:{x:0,y:0,z:5}}])
  const p={x:.5,y:0,z:0}
  assert.equal(track.contact(p,0),'groove')
  assert.equal(track.contact({...p,x:-.5},Math.PI),'groove')
  assert.equal(track.contact({...p,x:0},0),undefined)
  assert.equal(track.contact({...p,y:5},0),undefined)
  assert.equal(track.contact({...p,x:-.04},Math.PI/2),'crossing')
  assert.equal(track.contact({...p,z:12},0),undefined)
})

test('snow costs grip, a fall lasts two seconds and the rider can start again',()=>{
  const p={x:0,z:0,y:0,bearing:0},bike=new Bicycle(0)
  const ground={move(q:typeof p,x:number,z:number){q.x+=x;q.z+=z;return true}}
  bike.speed=5
  bike.step(p,{forward:-1},1/60,ground,1)
  assert.ok(!bike.fallen)
  bike.step(p,{forward:-1},1/60,ground,.52)
  assert.ok(!bike.fallen)
  for(let i=0;i<60;i++)bike.step(p,{forward:1,right:1},1/60,ground,.52)
  assert.ok(!bike.fallen)
  for(let i=0;i<15&&!bike.fallen;i++)bike.step(p,{forward:1,right:1},1/60,ground,.52)
  assert.ok(bike.fallen)
  for(let i=0;i<60;i++)bike.step(p,{forward:1},1/60,ground)
  assert.ok(bike.drop>.95)
  assert.equal(bike.speed,0)
  for(let i=0;i<60;i++)bike.step(p,{},1/60,ground)
  assert.ok(!bike.fallen)
  bike.step(p,{forward:1},1/60,ground)
  assert.ok(bike.speed>0)
})

test('full straight braking never throws the rider, even at speed in snow',()=>{
  function stop(grip:number){
    const p={x:0,z:0,y:0,bearing:0},bike=new Bicycle(0)
    const ground={move(q:typeof p,x:number,z:number){q.x+=x;q.z+=z;return true}}
    bike.speed=10
    for(let i=0;i<600&&bike.speed>0;i++){
      bike.step(p,{forward:-1},1/60,ground,grip)
      assert.equal(bike.fallen,false)
    }
    assert.equal(bike.speed,0)
    return -p.z
  }
  assert.ok(stop(.52)>stop(.75)&&stop(.75)>stop(1))
})

test('each rail gives one short bump and the chain stops with the pedals',()=>{
  const bike=new Bicycle(0),p={x:0,y:0,z:0,bearing:0}
  const ground={move(q:typeof p,x:number,z:number){q.x+=x;q.z+=z;return true}}
  bike.speed=4
  bike.step(p,{forward:1},1/60,ground)
  assert.ok(bike.pedalling)
  const crank=bike.crank
  bike.contact(true)
  bike.step(p,{},1/60,ground)
  bike.contact(true)
  assert.equal(bike.railHits,1)
  assert.ok(bike.shake>0)
  assert.equal(bike.crank,crank)
  assert.equal(bike.pedalling,false)
  bike.contact(false)
  for(let i=0;i<10;i++)bike.step(p,{},1/60,ground)
  assert.equal(bike.shake,0)
  bike.contact(true)
  assert.equal(bike.railHits,2)
})
