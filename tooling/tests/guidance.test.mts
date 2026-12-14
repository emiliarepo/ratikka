import test from 'node:test'
import assert from 'node:assert/strict'
import {journey,relativeDoor} from '../web/ui/guidance.js'
import {Route,type Routes,type Point} from '../web/core/route.js'
import {Cab} from '../web/core/drive.js'
import {Session,type JourneyGround,type JourneyMode} from '../web/core/session.js'
import {Timetable} from '../web/core/service.js'

function fixture(mode: JourneyMode='drive'){
  const routes: Routes={},week='2026-12-14'
  type Times = {date: string; trip_id: string; arrivals: number[]; departures: number[]}
  const times: {week: string; routes: Record<string,Times[]>}={week,routes:{}}
  for(const key of ['13-0','12-0']){
    routes[key]=new Route(key,{length:350,first:25,last:325,line:key.split('-')[0],destination:'Terminus',
      points:Array.from({length:351},(_,x): Point=>[x,0,0]),speed:Array(351).fill(30),
      stops:[{code:'H0870',s:25,side:1,name:'Nihti'},{code:'NEXT',s:225,side:1,name:'Asemapäällikönkatu'},{code:'END',s:325,side:1,name:'Terminus'}]})
    times.routes[key]=[{date:week,trip_id:'same',arrivals:[100,160,220],departures:[100,160,220]}]
  }
  const spawn: Pick<JourneyGround,'spawn'>={spawn:(x,z)=>({x,z,y:.27})}
  const game=new Session(routes,new Timetable(routes,times),spawn as JourneyGround)
  game.start({mode,key:'13-0',time:70})
  return game
}
test('door arrow follows the camera through a full turn and wraparound',()=>{
  const player={x:7,z:-3,bearing:0}
  for(const [x,z,angle] of [[7,-10,0],[12,-3,90],[2,-3,-90],[7,2,180]]){
    assert.equal(relativeDoor(player,{x,z}),angle)
  }
  player.bearing=Math.PI*2+Math.PI/2
  assert.equal(relativeDoor(player,{x:7,z:-4}),-90)
  player.bearing=-Math.PI*.98
  assert.ok(Math.abs(relativeDoor(player,{x:7,z:3}))<=4)
})
test('a stopped tram shows the actual stop and interlock, then the next distance',()=>{
  const g=fixture()
  assert.equal(journey(g).name,'Nihti')
  assert.equal(journey(g).doors,true)
  assert.equal(journey(g).warning,'')
  assert(g.train instanceof Cab)
  g.train.toggleDoors()
  for(let i=0;i<170;i++)g.advance(1/60,{})
  assert.equal(journey(g).action,'exit')
  assert.equal(journey(g).status,'Doors right')
  assert(g.train instanceof Cab)
  g.train.toggleDoors()
  assert.equal(journey(g).closing,true)
  assert.equal(journey(g).locking,true)
  for(let i=0;i<170;i++)g.advance(1/60,{})
  assert.equal(journey(g).locking,false)
  Object.assign(g.train,{s:75,speed:5})
  const moving=journey(g)
  assert.equal(moving.name,'Asemapäällikönkatu')
  assert.equal(moving.status,'Next · 150 m')
  assert.equal(moving.progress,.25)
  assert.equal(moving.doors,false)
  assert.equal(moving.warning,'')
})
test('warnings have one priority and never instruct a stopped driver to brake',()=>{
  const g=fixture()
  Object.assign(g.train,{s:211,speed:7})
  assert.equal(journey(g).warning,'Brake for stop')
  g.train.speed=10
  assert.equal(journey(g).warning,'Slow to 30 km/h')
  g.train.emergency=true
  assert.equal(journey(g).warning,'Emergency brake')
  Object.assign(g.train,{emergency:false,s:225,speed:0})
  assert.equal(journey(g).warning,'')
  assert.equal(journey(g).terminal,false)
  g.train.s=325
  assert.equal(journey(g).terminal,true)
  assert(g.train instanceof Cab)
  g.train.toggleDoors()
  assert.equal(journey(g).terminal,false)
})
test('the walking callout distinguishes waiting and a specific tram at a shared stop',()=>{
  const g=fixture('walk')
  const waiting=journey(g)
  assert.equal(waiting.board,null)
  assert.equal(waiting.nearby,true)
  assert.match(waiting.detail,/^13 /)
  assert.ok(g.wait())
  const nearby=journey(g)
  assert(nearby.board&&nearby.boarding)
  assert.equal(nearby.board.key,'13-0')
  assert.equal(typeof nearby.boarding.angle,'number')
  assert.ok(g.board())
  const aboard=journey(g)
  assert.equal(aboard.ride,true)
  assert.equal(aboard.board,null)
  assert.equal(aboard.doors,false)
  assert.equal(aboard.warning,'')
})
