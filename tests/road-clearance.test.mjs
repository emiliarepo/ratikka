import test from 'node:test'
import assert from 'node:assert/strict'
import {Route} from '../web/core/route.js'
import {Session} from '../web/core/session.js'
import {Timetable} from '../web/core/service.js'
import {createTraffic} from '../web/traffic/index.js'

const key='11-0',week='2026-12-07'
const route=new Route(key,{length:400,first:40,last:365,
  points:Array.from({length:401},(_,i)=>[i,0,0]),speed:Array(401).fill(45),
  stops:[40,365].map(s=>({s,side:1}))})
const routes={[key]:route}
const table=new Timetable(routes,{week,routes:{[key]:[
  {date:week,trip_id:'shared',arrivals:[100,139],departures:[100,139]}
]}})
const ground={surface:(x,z,y)=>({y})},focus={x:200,z:0}
// The first car starts halfway up a shared street. Its return leg is off track.
function traffic(y=0){
  const at=(x,z)=>[x,y,z]
  return createTraffic({version:1,modes:{car:[{w:1,v:5,p:[at(0,0),at(400,0)],
    next:[[0,[at(400,0),at(405,5),at(405,80),at(0,80),at(-5,5),at(0,0)]]]}]}},ground,routes)
}

test('clearance uses the fleet on both approaches, independent of visibility and grade',()=>{
  const sim=traffic()
  const lead=sim.update({dt:0,focus})[0]
  assert.deepEqual(sim.update({dt:0,focus,limit:0}),[])
  for(const dir of [1,-1]){
    const t={key,s:lead.x-dir*30,speed:5*dir,flip:dir<0}
    if(dir<0)assert.equal(sim.room(t,dir),0,'head-on approach')
    else assert.ok(sim.room(t,dir)>6&&sim.room(t,dir)<10)
    const elevated=traffic(5)
    elevated.advance(0,[])
    assert.equal(elevated.room(t,dir),Infinity)
  }
})

for(const mode of ['drive','ride'])for(const fps of [5,60]){
  test(mode+' follows a moving leader and clears the street at '+fps+' Hz',()=>{
    const game=new Session(routes,table,ground)
    const sim=game.roads=traffic()
    game.start({key,mode,time:95})
    const lead=sim.update({dt:0,focus})[0]
    let following=false,passed=false
    for(let i=0;i<95*fps;i++){
      game.advance(1/fps,{power:1})
      const car=sim.update({dt:0,focus})[0]
      assert.equal(car.id,lead.id)
      if(car.x<395){
        const gap=car.x-game.train.s-17-2.36
        assert.ok(gap>=2,'following gap '+gap)
        if(gap<22&&game.train.speed>2&&car.speed>2)following=true
      }
      if(game.train.s>=route.last-.1){passed=true;break}
    }
    assert.ok(following&&passed,'tram must follow and finish')
  })
}

test('a visit to the title screen cannot leave a car inside the selected cab',()=>{
  const game=new Session(routes,table,ground)
  const sim=game.roads=traffic()
  const lead=sim.update({dt:0,focus})[0]
  assert.ok(lead.x>40&&lead.x<365)
  const cab={s:lead.x,key}
  assert.equal(sim.room(cab),0)
  game.start({mode:'drive',time:95,...cab})
  assert.ok(sim.room(cab)>0)
  // A new game with the cab at the origin leaves the same actor free.
  game.mode='menu'
  game.start({mode:'drive',time:95,key})
  game.advance(.2,{power:1})
  const cars=sim.update({dt:0,focus})
  assert.equal(cars[0].id,lead.id)
  assert.ok(cars[0].x>lead.x)
  game.start(game.save())
  assert.deepEqual(sim.update({dt:0,focus}),cars)
})
