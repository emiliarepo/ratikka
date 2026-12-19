import assert from 'node:assert/strict'
import {test} from 'node:test'
import {Cab} from '../web/core/drive.js'
import {Route,type Point} from '../web/core/route.js'
import {Session,isSessionSave,type JourneyGround} from '../web/core/session.js'
import {Timetable} from '../web/core/service.js'
import {isMetroSaveLike,type MetroSave} from '../web/metro/journey.js'
import {cabCheckpoint,journeySlot,readCabCheckpoint,releasedEast} from '../web/metro/menu-mode.js'
import {captureNativeRoomCheckpoint,isNativeRoomCheckpointLike,readNativeRoomCheckpoint,
  type NativeRoomCheckpointLock} from '../web/metro/access/native-room-checkpoint.js'

const key='12-0',week='2026-12-07'
const route=new Route(key,{length:700,first:25,last:675,
  points:Array.from({length:701},(_,x):Point=>[x,0,0]),speed:Array(701).fill(45),
  stops:[25,375,675].map((s,i)=>({s,side:1 as const,code:'H'+i}))})
const routes={[key]:route}
const table=new Timetable(routes,{week,routes:{[key]:[
  {date:week,trip_id:'out',arrivals:[100,160,220],departures:[110,175,220]}
]}})
const floor={y:.27,kind:'paving',blocked:false}
const ground:JourneyGround={spawn:(x,z)=>({x,z,y:.27}),surface:()=>floor,move(p,dx,dz){p.x+=dx;p.z+=dz;return true}}
const anchor={entrance:'n1721173720' as const,x:88,y:.28,z:3,bearing:1.24,pitch:0}
const lock:NativeRoomCheckpointLock<'kalasatama-a-native-1','actual-world','n1721173720'|'n1110673069'>={
  v:'kalasatama-a-native-1',asset:'actual-world',station:'1000107',
  isDoor:(v):v is 'n1721173720'|'n1110673069'=>v==='n1721173720'||v==='n1110673069',
}
const frame={station:lock.station,mode:'walk',time:119}
const travel=()=>new Session(routes,table,ground)
function originalWalk(){
  const g=travel()
  const run=table.runs[key][0][0]
  g.start({mode:'walk',key,time:frame.time,point:{x:20,y:floor.y,z:3},meters:72,
    parked:{key,number:441,cab:new Cab(route,205).save()},
    queue:[{id:run.uid,local:113,offset:0,speed:0}]})
  const s=g.save()
  assert(s&&s.mode==='walk'&&s.parked&&s.queue.length===1)
  assert(isSessionSave(s,routes))
  return s
}

test('native room checkpoint leaves actual ordinary walks unchanged while retaining one real street session',()=>{
  const original=originalWalk()
  const savedBytes=JSON.stringify(original)
  Object.freeze(original)
  const next=captureNativeRoomCheckpoint(lock,frame,original,anchor,floor)
  assert(next)
  assert.equal(JSON.stringify(original),savedBytes)
  assert.notEqual(next.surface,original)
  assert.equal(next.surface.queue,original.queue)
  assert.equal(next.surface.parked,original.parked)
  assert.equal(next.surface.time,original.time)
  assert.equal(next.surface.point.y,floor.y)
  const cold=JSON.parse(JSON.stringify(next))
  assert.deepEqual(readNativeRoomCheckpoint(cold,lock,frame,routes,anchor),cold)
  const g=travel()
  g.start(cold.surface)
  assert(g.parked&&g.parked.cab.s===original.parked!.cab.s)
  const j=g.save()
  assert(j&&j.mode==='walk')
  assert.deepEqual(j.queue,original.queue)
  assert.equal(j.time,original.time)
  assert.deepEqual(j.point,cold.surface.point)
})

test('wrong pack, exact origin, nested corrupt data, unsupported ground and a different clock do not repair the checkpoint',()=>{
  const original=originalWalk()
  const good=captureNativeRoomCheckpoint(lock,frame,original,anchor,floor)
  assert(good)
  const bytes=JSON.stringify(good)
  for(const bad of [{...good,entrance:'n1110673069'},{...good,asset:'altered'},{...good,v:'retired'},
    {...good,surface:{...good.surface,point:{...good.surface.point,x:anchor.x+.028}}},
    {...good,surface:{...good.surface,point:{...good.surface.point,bearing:anchor.bearing+.00001}}},
    {...good,surface:{...good.surface,parked:{...good.surface.parked,key:'foreign'}}},
    {...good,surface:{...good.surface,queue:[{local:null}]}}]){
    assert(!readNativeRoomCheckpoint(bad,lock,frame,routes,anchor))
  }
  for(const bad of [{...floor,y:NaN},{...floor,missing:true},{...floor,blocked:true},{...floor,kind:'water'}])
    assert(!captureNativeRoomCheckpoint(lock,frame,original,anchor,bad))
  assert(!readNativeRoomCheckpoint(good,lock,{...frame,time:120},routes,anchor))
  assert(!readNativeRoomCheckpoint(good,lock,{...frame,station:'1000103'},routes,anchor))
  assert(!readNativeRoomCheckpoint(good,lock,frame,routes,{...anchor,y:NaN}))
  assert.equal(JSON.stringify(good),bytes)
})

test('ordinary walk/ride/cab records are not implicitly a local native-room envelope',()=>{
  const walk=originalWalk(),g=travel()
  g.start({mode:'ride',key,time:105})
  const ride=g.save()
  assert(ride&&ride.mode==='ride'&&isSessionSave(ride,routes))
  assert(!captureNativeRoomCheckpoint(lock,frame,ride,anchor,floor))
  assert(!isNativeRoomCheckpointLike(walk,lock))
  assert(!isNativeRoomCheckpointLike(ride,lock))
  const normal:MetroSave={v:1,kind:'metro',station:lock.station,stationName:'Kalasatama',time:119,direction:0,
    mode:'walk',person:{x:100,y:-8,z:14,bearing:0,pitch:-.05}}
  assert(isMetroSaveLike(normal))
  assert(!isNativeRoomCheckpointLike(normal,lock))
  assert(!isNativeRoomCheckpointLike(cabCheckpoint(normal),lock))
  assert.equal(readCabCheckpoint(cabCheckpoint(normal)),normal)
  assert.equal(journeySlot(undefined),'session')
  assert.equal(releasedEast(undefined),false)
})
