import {shortPlatforms} from '../web/core/stock.js'
import {Cab} from '../web/core/drive.js'
import {Session,stopPoint} from '../web/core/session.js'
import {cellKey,Ground,hydrate} from '../web/core/spatial.js'
import {section} from '../web/bridges/index.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,existsSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Route,routesFrom,type Routes,type Point,type Pose} from '../web/core/route.js'
import {bodySections,dutyRoutes,DutyTable} from '../web/core/duties.js'

const day=86400
type Position = Pick<Pose,'x'|'y'|'z'>
interface JourneyTimes {date: string; trip_id: string; departures: number[]; arrivals: number[]}
const gap=(p: Position,q: Position)=>Math.hypot(p.x-q.x,p.y-q.y,p.z-q.z)
const lengths=[8.8,5.15,6.1,5.15,8.8]

test('a shared through berth keeps recovery time at the platform',()=>{
  const keys=['2-1','3-0'],week='2026-12-07'
  const routes: Routes={},source: {week: string; routes: Record<string,JourneyTimes[]>}={week,routes:{}}
  for(const [i,key] of keys.entries()){
    const start=20000+i*360
    routes[key]=new Route(key,{line:key[0],length:140,first:20,last:120,
      points:Array.from({length:141},(_,x): Point=>[x+i*100,0,0]),speed:Array(141).fill(30),
      stops:[{s:20,side:1,code:i?'H0434':'H0432'},{s:120,side:1,code:i?'H0440':'H0434'}]})
    source.routes[key]=[{date:week,trip_id:key,departures:[start,start+26],arrivals:[start,start+26]}]
  }
  const t=new DutyTable(routes,source,{'2-1':{to:'3-0',reverse:false}})
  const inbound=t.runs['2-1'][0][0],outbound=inbound.next
  assert(outbound)
  assert.ok(inbound.arrive[1]<20045)
  assert.equal(outbound.start,20360)
  for(const time of [20080,20200,20355]){
    const cars=t.at(time)
    assert.equal(cars.length,1)
    assert.equal(cars[0].run,outbound)
    assert.equal(cars[0].speed,0)
    assert.equal(cars[0].stop,0)
  }
  assert.ok(t.at(20361)[0].speed>0)
})

test('a late inbound can become a different service without leaving early',()=>{
  const keys=['2-in','3-out'],week='2026-12-07'
  const routes: Routes={},source: {week: string; routes: Record<string,JourneyTimes[]>}={week,routes:{}}
  for(const [i,key] of keys.entries()){
    const start=20000+i*5
    routes[key]=new Route(key,{length:140,first:20,last:120,
      points:Array.from({length:141},(_,x): Point=>[x+i*100,0,0]),speed:Array(141).fill(30),
      stops:[{s:20,side:1},{s:120,side:1}]})
    source.routes[key]=[{date:week,trip_id:key,departures:[start,start+10],arrivals:[start,start+10]}]
  }
  const t=new DutyTable(routes,source,{'2-in':{to:'3-out',reverse:false}})
  const a=t.runs['2-in'][0][0],b=t.runs['3-out'][0][0]
  assert.equal(a.next,b)
  assert.equal(a.vehicle,b.vehicle)
  assert.ok(b.start>=a.arrive.at(-1)!+25)
  assert.equal(t.next('3-out',0,20000)[0].departure,b.start)
  for(const when of [a.arrive.at(-1)!,b.start-5,b.start+1]){
    const entries=t.at(when)
    assert.equal(entries.length,1)
    assert.equal(entries[0].run,b)
    assert.equal(entries[0].speed>0,when>b.start)
  }
})

const dir=new URL('../web/city/',import.meta.url)
const rc=(name: string)=>JSON.parse(gunzipSync(readFileSync(new URL(name+'.rc',dir))).toString())
if(existsSync(new URL('paths.rc',dir))){
  const raw=routesFrom(rc('paths'))
  const routes=dutyRoutes(raw,rc('paths').turns)
  const table=new DutyTable(routes,rc('timetable'))
  test('line 12 keeps the whole car on one berth, even when changing ends',()=>{
    for(const key of ['12-0','12-1']){
      const r=routes[key],reverse=key==='12-0',q=routes[reverse?'12-1':'12-0']
      assert.equal(r.stops.at(-1)?.code,q.stops[0].code)
      for(const flip of [true,false]){
        const before=bodySections(r,r.last,lengths,flip)
        const after=bodySections(q,q.first,lengths,flip!==reverse)
        before.forEach((p,i)=>{
          const a=after[i]
          assert.ok(gap(p,a)<1e-7)
          assert.ok(Math.abs(p.pitch-a.pitch)+Math.abs(Math.sin((p.yaw-a.yaw)/2))<1e-7)
        })
      }
      for(let d=-90;d<=17;d+=.01){
        assert.ok(gap(r.pose(r.last+d),r.pose(r.last+d+.01))<.012)
      }
    }
    assert.equal(raw['12-0'].stops.at(-1)?.code,'H0888')
    assert.equal(routes['12-0'].stops.at(-1)?.code,'H0889')
  })
  test('scheduled paths sit over the complete diagonal, including its second half',()=>{
    const r=routes['12-0'],p: Point[]=rc('paths').turns['12-0'].via
    assert.ok(p.length>75)
    for(const [x,y,z] of p){
      const spot=r.nearest(x,z,r.last-75,r.last)
      assert.ok(spot.distance<.008,'switch misses stock rail by '+spot.distance)
      assert.ok(Math.abs(spot.y-y)<.006)
    }
  })
  test('drivers turn without moving the tram, passengers or clock',()=>{
    for(const key of Object.keys(routes))for(const d of [0,-5.75])for(const door of [0,1]){
      const g=new Session(routes,table)
      g.start({mode:'drive',key,s:routes[key].last+d,time:54262,number:701})
      g.train.open=!!door
      g.train.doors=door
      const pose=()=>bodySections(g.route,g.train.s,lengths,g.train.flip)
      const before=pose()
      assert.equal(g.turnBack(),true)
      assert.notEqual(g.key,key)
      assert.equal(g.clock,54262)
      assert.equal(g.number,shortPlatforms(routes[key].line)?109:701)
      assert.equal(g.train.doors,door)
      assert.equal(g.train.flip,key==='12-0')
      g.advance(.2)
      const after=pose()
      before.forEach((v,i)=>assert.ok(gap(v,after[i])<.00005,String(gap(v,after[i]))))
      assert.equal(g.turnBack(),false)
      const parked=JSON.parse(JSON.stringify(g.save()))
      const h=new Session(routes,table)
      h.start(parked)
      assert.equal(h.train.flip,g.train.flip)
      assert.equal(h.train.s,g.train.s)
      if(door){assert(h.train instanceof Cab);h.train.toggleDoors()}
      for(let j=0;j<90;j++)h.advance(.1,{power:1})
      assert.ok(h.train.s>g.train.s+7)
    }
  })
  test('weekly duties are unique through stops, midnight and the week boundary',()=>{
    const seen=new Set()
    for(const run of table.byId.values()){
      assert.ok(run.start>=run.trip.departures[0])
      assert.ok(run.vehicle)
      if(!run.next)continue
      const next=run.next
      assert.ok(!seen.has(next.uid))
      seen.add(next.uid)
      assert.equal(next.arrive[0],run.arrive.at(-1)!)
      assert.equal(next.vehicle,run.vehicle)
      assert.equal(next.number,run.number)
      assert.ok(next.start>=next.arrive[0]+25)
      for(const t of [next.arrive[0]-.01,next.arrive[0],next.arrive[0]+3,next.start,next.start+1]){
        const offset=(run.day+7)*day,time=offset+t
        const active=table.at(time)
        assert.equal(new Set(active.map(a=>a.number)).size,active.length)
        const car=active.find(a=>a.uid===run.vehicle)
        assert.equal(car?.run.uid,time-offset<next.arrive[0]?run.uid:next.uid)
        assert(car)
        if(t===next.arrive[0]+3)assert.equal(car.doors,1)
        if(t===next.start)assert.equal(car.doors,0)
      }
    }
    assert.equal([...table.byId.values()].filter(run=>run.key.startsWith('12-')&&run.next).length,1646)
    assert.ok(seen.size>=1646)
    for(const weeks of Object.values(table.runs))for(const runs of weeks)
      runs.slice(1).forEach((r,i)=>assert.ok(r.arrive[0]-runs[i].start>=55))
  })
  for(const key of Object.keys(routes))for(const hz of [15,60]){
    test(key+' continuous approach, hold, boarding and departure at '+hz+' Hz',()=>{
      const run=table.runs[key].flat().find(r=>r.next&&r.start>42000)
      assert.ok(run?.next,'expected a linked duty for '+key)
      const offset=run.day*86400
      const end=run.arrive.at(-1)!+offset,start=run.next.start+offset
      let previous: Pose|undefined
      for(let frame=-12*hz;frame<=(start-end+10)*hz;frame++){
        const time=end+frame/hz
        const e: ReturnType<DutyTable['at']>[number]|undefined=table.at(time).find(e=>e.uid===run.vehicle)
        assert.ok(e)
        assert.equal(e.run,table.current(run,time-offset))
        const p=routes[e.key].pose(e.s)
        if(previous)assert.ok(gap(p,previous)<15/hz)
        if(time>=end&&time<=start)assert.equal(e.speed,0)
        if(time>end+2&&time<start-4)assert.equal(e.doors,1)
        previous=p
      }
      const ride=table.ride(run.next.key,0,end+1)
      assert(ride)
      assert.equal(ride.uid,run.vehicle)
      assert.equal(ride.run,run.next)
    })
  }

  const ground=new Ground(JSON.parse(readFileSync(new URL('city.json',dir),'utf8')),rc('paths'),section)
  for(const route of Object.values(routes)){
    const p=stopPoint(route,0),k=cellKey(p.x,p.z)
    ground.tiles.set(k,hydrate(rc('tiles/'+k)))
  }
  for(const key of Object.keys(routes))for(const hz of [15,60])test(key+' ride, step off and reboard at '+hz+' Hz',()=>{
    let g=new Session(routes,table,ground)
    const run=table.runs[key].flat().find(r=>r.next&&r.start>42000)
    assert.ok(run?.next,'expected a linked duty for '+key)
    const offset=run.day*86400
    g.start({mode:'ride',key,rideId:run.uid,time:run.arrive.at(-1)!+offset-12,offset,seat:32})
    const id=g.controlled,number=g.number,seat=g.seat
    for(let i=0;i<16*hz;i++)g.advance(1/hz)
    assert.equal(g.controlled,id)
    assert.equal(g.number,number)
    assert.equal(g.key,run.next.key)
    assert.equal(g.train.stop,0)
    assert.equal(g.train.doors,1)
    assert.equal(g.seat,seat)
    assert.ok(g.alight())
    assert.equal(g.boardable()?.uid,id)
    assert.ok(g.board())
    assert.equal(g.controlled,id)
    const save=g.save()
    g=new Session(routes,table,ground)
    g.start(JSON.parse(JSON.stringify(save)))
    assert.equal(g.controlled,id)
    assert.equal(g.ride?.run,run.next)
    while(g.clock<run.next.start+offset+6)g.advance(1/hz)
    assert.ok(g.train.speed>0)
    assert.equal(g.controlled,id)
    assert.ok(g.takeOver())
    assert.ok(!g.traffic.some(e=>e.uid===id))
    const other=new Session(routes,table,ground)
    other.start(JSON.parse(JSON.stringify(g.save())))
    assert.equal(other.train.flip,run.next.flip)
  })
}

test('a calendar variant does not reserve a berth on its day off',()=>{
  const week='2026-12-14'
  const routes:Routes={},trips:Record<string,JourneyTimes[]>={}
  for(const line of ['5','5T'])for(const i of [0,1]){
    const key=line+'-'+i,start=20000+i*360
    routes[key]=new Route(key,{line,length:140,first:20,last:120,
      points:Array.from({length:141},(_,x):Point=>[x,0,0]),speed:Array(141).fill(30),
      stops:[{s:20,side:1,code:i?'B':'A'},{s:120,side:1,code:i?'A':'B'}]})
    trips[key]=[{date:line==='5'?week:'2026-12-19',trip_id:key,departures:[start,start+26],arrivals:[start,start+26]}]
  }
  const table=new DutyTable(routes,{week,routes:trips},{'5-0':{to:'5-1',reverse:false},'5T-0':{to:'5T-1',reverse:false}})
  for(const day of [0,5]){
    const [car]=table.at(day*86400+20100)
    assert.equal(car.key,day?'5T-1':'5-1')
    assert.equal(car.doors,1)
    assert.equal(car.until,260)
  }
})
