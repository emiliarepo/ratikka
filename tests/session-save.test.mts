import test from 'node:test'
import assert from 'node:assert/strict'
import {Route,type Point} from '../web/core/route.js'
import {Cab} from '../web/travel/drive.js'
import {Timetable} from '../web/travel/service.js'
import {createSharing} from '../web/travel/sharing/index.js'
import {Session,isSessionSave,type JourneyGround} from '../web/travel/session.js'

const key='12-0',week='2026-12-07'
const routes={[key]:new Route(key,{length:700,first:25,last:675,
  points:Array.from({length:701},(_,x): Point=>[x,0,0]),speed:Array(701).fill(45),
  stops:[25,375,675].map((s,i)=>({s,side:1 as const,code:'H'+i}))})}
const table=new Timetable(routes,{week,routes:{[key]:[
  {date:week,trip_id:'out',arrivals:[100,160,220],departures:[110,175,220]}
]}})
const ground: Pick<JourneyGround,'spawn'|'surface'>={
  spawn:(x,z)=>({x,z,y:.27}),
  surface:()=>({y:.27,kind:'platform',blocked:false})
}
const game=()=>new Session(routes,table,ground as JourneyGround)
const json=(value: unknown): unknown=>JSON.parse(JSON.stringify(value))
function snapshot(g: Session){
  const value=g.save()
  assert.ok(isSessionSave(value,routes))
  const copy=json(value)
  assert.ok(isSessionSave(copy,routes))
  return copy
}
test('validate and resume walking, riding, taking over, parking and reboarding',()=>{
  let g=game()
  assert.equal(g.save(),null)
  g.start({mode:'walk',key,time:105,view:'follow'})
  for(const mode of ['walk','ride','drive','walk','drive']){
    const save=snapshot(g)
    assert.equal(save.mode,mode)
    g=game()
    g.start(save)
    // A resumed walk uses the idle train. The parked cab retains its chainage.
    assert.deepEqual(snapshot(g),mode==='walk'?{...save,s:0}:save)
    if(mode==='walk')assert.ok(g.board())
    else if(mode==='ride')assert.ok(g.takeOver())
    else assert.ok(g.alight())
  }
})

test('legacy trip IDs still select the saved service, including a held car',()=>{
  const g=game()
  g.start({mode:'ride',key,time:105})
  const save=snapshot(g)
  assert(save.mode==='ride')
  const queue=[{id:save.rideId,local:105,offset:0,speed:0}]
  const old={...save,rideId:week+'/out',queue,time:130}
  assert.ok(isSessionSave(old,routes))
  g.start(old)
  assert.equal(g.ride?.uid,save.rideId)
  assert.equal(g.train.stop,0)
  assert.deepEqual(snapshot(g).queue,queue)
})

test('reject malformed journeys and unsafe nested cab or queue data before restore',()=>{
  const g=game()
  const rejects=(value: unknown)=>assert.equal(isSessionSave(value,routes),false,JSON.stringify(value))
  g.start({mode:'ride',key,time:105})
  const r=snapshot(g)
  assert(r.mode==='ride')
  for(const bad of [null,[],{},false,1,'bad'])rejects(bad)
  for(const patch of [{v:2},{key:'constructor'},{mode:'menu'},{view:'walk'},{time:1e100},
    {s:NaN},{number:null},{meters:'0'},{seat:68},{seat:1.5},{displaced:{}},{offset:null},
    {rideId:3},{rider:{...r.rider,pitch:Infinity}},{rider:null},{queue:null},{queue:Array(1)},
    {queue:[{id:r.rideId,offset:0,local:0,speed:0,staged:1}]},{queue:[{id:r.rideId}]}])rejects({...r,...patch})
  assert.ok(g.takeOver())
  const d=snapshot(g)
  assert(d.mode==='drive')
  assert.ok(g.alight())
  const w=snapshot(g)
  assert(w.mode==='walk')
  rejects({...w,point:{...w.point,y:null}})
  rejects({...w,parked:{...w.parked,key:'__proto__'}})
  rejects({...w,manual:d.manual})
  for(const patch of [{speed:null},{direction:0},{stop:3},{flip:1},{doors:2},{holding:'false'},
    {save:'shadow'},JSON.parse('{"__proto__":{}}')]){
    const cab={...d.manual,...patch}
    rejects({...d,manual:cab})
    rejects({...w,parked:{...w.parked,cab}})
  }
})

test('a mid-route ride starts at the same held position that seeds road traffic',()=>{
  const delayed=new Timetable(routes,{week,routes:{[key]:[
    {date:week,trip_id:'leader',arrivals:[90,140,220],departures:[100,200,220]},
    {date:week,trip_id:'follower',arrivals:[100,175,240],departures:[130,195,240]}
  ]}})
  // A protected junction activates the real startup look-back. Here the
  // follower queues behind the dwelling leader on the same route.
  const table=Object.assign(delayed,{sharing:createSharing({version:1,spans:[],crossings:[[key,'12-1',525,525]]})})
  const run=table.runs[key][0][1]
  for(const hz of [15,60]){
    const session=new Session(routes,table)
    let seeding=0
    session.roads={room:()=>Infinity,advance(dt,cars,focus){
      const car=cars.find(c=>c.uid===session.controlled)
      assert.ok(car)
      if(dt===0){
        seeding++
        const held=session.separation.held.get(car.uid!)
        assert.ok(held)
        assert.ok(table.charts[key].sample(run,165).s>held.s+1)
        assert.equal(car.s,held.s)
        assert.equal(car.speed,held.speed)
        assert.deepEqual(focus,routes[key].pose(held.s))
      }
    }}
    session.start({mode:'ride',key,rideId:run.uid,offset:0,time:165})
    assert.equal(seeding,1)
    const start=session.train.s
    session.advance(1/hz)
    assert.ok(session.train.s>=start-1e-8)
    const saved=snapshot(session)
    const restored=new Session(routes,table)
    restored.start(saved)
    assert.equal(restored.train.s,session.train.s)
  }
})

test('Drive shows and restores a platform within the wider docking window',()=>{
  const g=game()
  g.start({mode:'drive',key,index:1,s:383,time:180})
  assert.equal(g.stop,1)
  assert.ok(g.train instanceof Cab)
  assert.equal(g.train.toggleDoors(),'opening')
  for(let i=0;i<120;i++)g.advance(1/60)
  assert.equal(g.interaction(),'exit')
  const resumed=game()
  resumed.start(snapshot(g))
  assert.equal(resumed.stop,1)
  assert.equal(resumed.interaction(),'exit')
  assert.equal(resumed.train.s,383)
})

for(const hz of [15,60])test(hz+' Hz: walking against a tram keeps both feet on the platform across Continue',()=>{
  const edge=game().interior.halfWidth+.21
  const floor=(x:number,z:number)=>({x,z,y:z>=edge ? .3 : 0})
  const g=new Session(routes,table,{
    spawn:floor,
    surface:(x,z)=>({...floor(x,z),kind:z>=edge?'platform':'asphalt',blocked:false}),
    move(p,dx,dz){Object.assign(p,floor(p.x+dx,p.z+dz));return true}
  })
  g.start({mode:'walk',key,time:105,point:{x:28,z:edge+.1,bearing:0}})
  for(let i=0;i<hz;i++)g.advance(1/hz,{forward:1})
  const save=snapshot(g)
  assert.ok(save.mode==='walk'&&save.point.z>=edge)
  g.start(save)
  assert.equal(save.point.y,g.walker?.y)
  assert.equal(save.point.y,.3)
})
