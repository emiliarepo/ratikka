import {record} from '../web/core/rc.js'
import {shortPlatforms} from '../web/vehicles/stock.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,existsSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {centres,seats,doors,occupied} from '../web/vehicles/saloon/layout.js'
import {saloonFor} from '../web/vehicles/m300/saloon.js'
import {cabEnd,isRider,sideOf} from '../web/vehicles/saloon/index.js'
import {x54} from '../web/vehicles/artic/interior.js'
import {Session,isSessionSave} from '../web/travel/session.js'
import {routesFrom} from '../web/core/route.js'
import {DutyTable,dutyRoutes} from '../web/travel/duties.js'
import {Ground} from '../web/town/ground/spatial.js'
import {section} from '../web/town/bridges/index.js'

const {aisle,seatInSight,stride,portals,maxZ:limit}=x54
test('the Metro checks room and pitch after reading the same rider as a tram',()=>{
  const rider={x:0,z:0,bearing:0,pitch:0},metro=saloonFor('M300')
  assert.ok(isRider(rider)&&metro.valid(rider))
  for(const field of Object.keys(rider)){
    const broken={...rider,[field]:Infinity}
    assert.ok(!isRider(broken)&&!metro.valid(broken))
  }
  for(const outside of [{...rider,x:2},{...rider,pitch:1.4}])
    assert.ok(isRider(outside)&&!metro.valid(outside))
})

test('all 68 seats have distinct targets and occupied cushions reject interaction',()=>{
  assert.equal(seats.length,68)
  assert.equal(doors.length,10)
  for(const [i,s] of seats.entries()){
    const p=aisle(s.z,Math.sign(s.x)*Math.PI/2,Math.atan2(-1.05,Math.abs(s.x)))
    for(let n=638;n<660;n++)assert.equal(seatInSight(p,n),occupied(n,i)?-1:i)
  }
})
test('saloon walls and aisle ends constrain walking',()=>{
  for(const sign of [-1,1]){
    const p=aisle(5),v={x:0,z:0}
    for(let i=0;i<120;i++)stride(p,v,{right:sign},1/120)
    assert.ok(Math.abs(p.x)<.15)
    for(let i=0;i<1800;i++)stride(p,v,{forward:sign},1/120)
    assert.equal(p.z,-sign*limit)
  }
})

const dir=new URL('../web/city/',import.meta.url)
if(existsSync(new URL('paths.rc',dir))){
  const rc=(name:string):unknown=>JSON.parse(gunzipSync(readFileSync(new URL(name+'.rc',dir))).toString())
  const data=rc('paths')
  assert.ok(record(data))
  const routes=dutyRoutes(routesFrom(data),data.turns)
  const table=new DutyTable(routes,rc('timetable'))
  const ground=new Ground(JSON.parse(readFileSync(new URL('city.json',dir),'utf8')),data,section)
  // The articulated X54 has five modules. Valmet-only routes use the
  // separate five-door walk and seating tests.
  for(const key of Object.keys(routes).filter(k=>!shortPlatforms(routes[k].line)))for(const hz of [15,60]){
    const run=table.runs[key][0].find(r=>r.next&&r.start>42000)
    assert.ok(run?.next)
    const next=run.next
    const ride=(time:number)=>{
      const g=new Session(routes,table,ground)
      g.start({mode:'ride',key,rideId:run.uid,time,offset:0,view:'aisle'})
      return g
    }
    test(key+' • walk to the active desk from all five sections at '+hz+' Hz',()=>{
      for(const z of centres){
        const g=ride(run.start+8),id=g.controlled
        const end=cabEnd(g.train)
        g.rider=aisle(z,end===1?Math.PI:0)
        assert.ok(g.train.speed>0)
        assert.ok(!g.alight())
        for(let i=0;i<18*hz&&g.interaction()!=='take';i++)g.advance(1/hz,{forward:1})
        assert.equal(g.interaction(),'take')
        const s=g.train.s
        assert.ok(g.takeOver())
        assert.equal(g.displaced,id)
        assert.equal(g.train.s,s)
      }
    })
    test(key+' • hold local pose and ownership through the turn and resume at '+hz+' Hz',()=>{
      const g=ride(run.arrive[run.arrive.length-1]-1),id=g.controlled
      g.rider=aisle(-8.2,1.8,-.4)
      const before={...g.rider}
      for(let i=0;i<5*hz;i++)g.advance(1/hz)
      assert.equal(g.key,next.key)
      const save:unknown=JSON.parse(JSON.stringify(g.save()))
      assert.ok(isSessionSave(save,routes))
      g.start(save)
      assert.equal(g.controlled,id)
      assert.deepEqual(g.rider,before)
      assert.ok(g.alight())
      assert.ok(g.walker)
      assert.equal(ground.surface(g.walker.x,g.walker.z).kind,'platform')
      g.walker.bearing+=Math.PI
      for(let i=0;i<hz&&g.walking;i++)g.advance(1/hz,{forward:1})
      assert.ok(g.standing)
      assert.equal(g.controlled,id)
      assert.ok(g.rider.x*sideOf(g.train)>.8)
      for(let i=0;i<hz&&g.standing;i++)g.advance(1/hz,{forward:-1})
      assert.ok(g.walking)
    })
    test(key+' • every stop has a reachable platform landing for either body orientation at '+hz+' Hz',()=>{
      for(const [stop,st] of routes[key].stops.entries())for(const flip of [false,true]){
        const g=ride(run.start)
        Object.assign(g.train,{stop,flip,s:st.s,doorSide:st.side,doors:1,speed:0})
        const choices=portals(g.route,g.train)
        assert.equal(choices.length,5)
        for(const d of choices){
          g.mode='ride';g.view='aisle';g.rider=aisle(d.z)
          assert.ok(g.alight(),st.name)
          const walker=g.walker
          assert.ok(walker)
          assert.ok(choices.some(p=>Math.abs(p.project(walker).along)<.001))
        }
      }
    })
  }
}
