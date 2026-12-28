import assert from 'node:assert/strict'
import {test} from 'node:test'
import {Grooves} from '../web/travel/bike-surface.js'
import {Bicycle} from '../web/core/cycling.js'
import {tramSession} from './fixtures/tram-session.mjs'
import {stations} from '../web/travel/city-bikes.js'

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
  bike.contact('crossing',1/60,false)
  bike.step(p,{},1/60,ground)
  bike.contact('crossing',1/60,false)
  assert.equal(bike.railHits,1)
  assert.ok(bike.shake>0)
  assert.equal(bike.crank,crank)
  assert.equal(bike.pedalling,false)
  bike.contact(undefined,1/60,false)
  for(let i=0;i<10;i++)bike.step(p,{},1/60,ground)
  assert.equal(bike.shake,0)
  bike.contact('crossing',1/60,false)
  assert.equal(bike.railHits,2)
})

function approach(degrees:number,speed:number,wet=false){
  const game=tramSession('walk'),p=game.walker!
  game.grooves=new Grooves(()=>[{a:{x:0,y:p.y,z:-100},b:{x:0,y:p.y,z:100}}])
  game.wetSetts=wet
  Object.assign(p,{bearing:degrees*Math.PI/180,x:3,z:10})
  game.hire.use({label:'Take a bike',station:{...stations[0]},near:0},p)
  const bike=game.bicycle!
  function ride(seconds:number,right=0){
    for(let i=0;i<seconds*120&&!bike.fallen;i++){
      bike.speed=speed
      game.stride(1/120,{right})
    }
  }
  ride(1.1)
  p.x=.446-.54*Math.sin(p.bearing)
  return {bike,ride,p}
}

for(const wet of [false,true]){
  test(`a rider can steer out of a wobble on a ${wet?'wet':'dry'} rail`,()=>{
    const {bike,ride,p}=approach(0,5,wet)
    ride(.15)
    assert.ok(!bike.fallen&&Math.abs(bike.bar)>.06&&Math.abs(bike.lean)>.04)
    ride(1,1)
    assert.ok(!bike.fallen&&p.x>1)
  })
  test(`only sustained shallow contact can throw a rider on a ${wet?'wet':'dry'} rail`,()=>{
    for(const angle of [5,10,15,30,60,90])for(const speed of [2,3,5,7]){
      const {bike,ride}=approach(angle,speed,wet)
      ride(2)
      assert.ok(!bike.fallen,`${angle}° at ${speed} m/s`)
    }
    const slow=approach(0,2,wet)
    slow.ride(3)
    assert.ok(!slow.bike.fallen)
    const {bike,ride,p}=approach(0,5,wet)
    ride(1)
    assert.ok(bike.fallen)
    bike.recover()
    ride(4)
    assert.ok(!bike.fallen)
    p.x=2
    ride(2)
    p.x=.5
    ride(1)
    assert.ok(bike.fallen)
  })
}

test('at 5 m/s the tyre clears a two-degree crossing in time only on dry rails',()=>{
  for(const wet of [false,true]){
    const {bike,ride}=approach(2,5,wet)
    ride(.5)
    assert.ok(!bike.fallen)
    ride(.5)
    assert.equal(bike.fallen,wet)
  }
})
