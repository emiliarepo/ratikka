import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {restaurantCandidate,assignRestaurants} from '../web/travel/restaurant.js'
import {dutyRoutes,DutyTable,type DutyRun} from '../web/travel/duties.js'
import {Route,assertPaths,wholeRoutes,routesFrom} from '../web/core/route.js'
import {Session,isSessionSave,type JourneyGround} from '../web/travel/session.js'

function sample(){
  return Array.from({length:5000},(_,i)=>'restaurant/'+i).filter(restaurantCandidate)
}

test('restaurant cars stay on forward duties and never reroll at the next terminus',()=>{
  const keys=sample()
  assert.ok(keys.length>40&&keys.length<175)
  assert.deepEqual(keys,sample())
  const routes=Object.fromEntries(['2-0','2-1','12-0'].map(key=>[key,new Route(key,{
    line:key.split('-')[0],first:0,last:100,length:100,points:[[0,0,0],[100,0,0]],speed:[30,30],stops:[]
  })]))
  const duty=(uid:string,key:string,start:number,depart:number[]):DutyRun=>({
    uid,key,start,depart,id:uid,day:0,arrive:depart,
    trip:{trip_id:uid,date:'2026-12-07',arrivals:depart,departures:depart}
  })
  const runs=keys.slice(0,7).map((uid,i)=>duty(uid,'2-0',100+i,[100,1000]))
  runs[0].flip=true
  runs[1].key='12-0'
  runs[2].next={...duty('reverse','2-1',1000,[1000]),reverses:true}
  runs[3].next=duty('forward','2-1',2000,[2000])
  runs[6].start=1300
  runs[6].depart=[3000]
  assignRestaurants(runs,routes)
  assert.deepEqual(runs.map(r=>!!r.restaurant),[false,false,false,true,true,false,true])
  assert.equal(runs[3].next?.restaurant,true)
})

const dir=process.env.RATIKKA_TEST_CITY||'web/city'
const load=(name:string):unknown=>JSON.parse(gunzipSync(readFileSync(dir+'/'+name+'.rc')).toString())
test('scheduled restaurant can be found on foot, boarded and restored on the same duty',t=>{
  if(!existsSync(dir+'/timetable.rc'))return t.skip('requires a city')
  const paths=wholeRoutes(load('paths'))
  assertPaths(paths)
  const all=dutyRoutes(routesFrom(paths),paths.turns)
  if(!all['2-0'])return t.skip('requires the southern tram loop')
  const table=new DutyTable(all,load('timetable'),paths.turns)
  const runs=[...table.byId.values()],assigned=runs.filter(r=>r.restaurant)
  assert.ok(assigned.length>0&&assigned.length<runs.length/18)
  for(const r of assigned){
    assert.equal(r.flip,false)
    if(r.next)assert.ok(r.next.restaurant)
  }
  const run=assigned.find(r=>!r.previousId)
  assert.ok(run)
  const offset=run.day*86400
  const ground:JourneyGround={surface:(x,z,y)=>({kind:'platform',x,z,y,blocked:false}),
    spawn:(x,z,y)=>({x,z,y}),move(){throw Error('Unexpected free walking in restaurant fixture')}}
  const g=new Session(all,table,ground)
  // Start far from the chosen duty. Check the actual dispatch, before any
  // player-supplied stock or saved assignment has a chance to override it.
  g.start({mode:'drive',key:'12-0',time:offset+run.start-5})
  const passing=g.traffic.find(t=>'uid' in t.run&&t.run.uid===run.uid)
  assert.equal(passing?.stock,'sparakoff')
  assert.equal(passing?.number,175)
  g.start({mode:'ride',key:run.key,stock:'sparakoff',number:175,rideId:run.uid,time:offset+run.start-5,offset,seat:17})
  assert.equal(g.interior.seats.length,24)
  assert.ok(g.alight())
  const entry=g.boardable()
  assert.ok(entry)
  assert.equal(entry.number,175)
  assert.equal(entry.stock,'sparakoff')
  assert.ok(g.board())
  assert.equal(g.stock,'sparakoff')
  assert.equal(g.number,175)
  const saved=g.save()
  assert.ok(isSessionSave(saved,all))
  assert.equal(isSessionSave({...saved,number:109},all),false)
  assert.equal(isSessionSave({...saved,seat:24},all),false)
  const h=new Session(all,table,ground)
  h.start(saved)
  assert.equal(h.stock,'sparakoff')
  assert.equal(h.controlled,g.controlled)
  assert.equal(h.view,'aisle')
  assert.equal(h.number,175)
})
