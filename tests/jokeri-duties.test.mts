import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createSharing} from '../web/travel/sharing/index.js'
import {assertPaths,wholeRoutes} from '../web/core/route.js'
import test from 'node:test'
import {Cab} from '../web/travel/drive.js'
import {bodySections,dutyRoutes,DutyTable} from '../web/travel/duties.js'
import {routesFrom} from '../web/core/route.js'
import {dutyDistance,spacing} from '../web/travel/separation.js'
import {Session,isSessionSave,type JourneyGround} from '../web/travel/session.js'
import {lengths} from '../web/vehicles/saloon/layout.js'

// Isolate door and parked-cab logic from terrain, which needs a city bake.
function platform(height: number): JourneyGround {
  return {
    surface:()=>({kind:'platform',blocked:false,y:height}),
    spawn:(x,z)=>({x,z,y:height}),move:()=>false
  }
}
test('a fresh cab owns the shared approach when the reciprocal car is arriving',t=>{
  const dir=new URL('../web/city/',import.meta.url)
  if(!existsSync(new URL('paths.rc',dir)))return t.skip('No city installed')
  const read=(name:string):unknown=>JSON.parse(gunzipSync(readFileSync(new URL(name+'.rc',dir))).toString())
  const paths=wholeRoutes(read('paths'))
  assertPaths(paths)
  if(!paths.routes['15-0'])return t.skip('No line 15')
  const routes=dutyRoutes(routesFrom(paths),paths.turns)
  const table=new DutyTable(routes,read('timetable'),paths.turns)
  assert.ok('sharing' in paths)
  table.sharing=createSharing(paths.sharing)
  for(const [key,time] of [['15-0',8*3600+55*60],['15-1',11*3600+59]] as const){
    const from=table.turns[key].to,r=routes[from]
    const incoming=table.at(time).find(c=>c.key===from&&r.last-c.s<spacing)
    assert.ok(incoming,key+' fixture')
    for(const hz of [15,60]){
      const g=new Session(routes,table)
      g.start({mode:'drive',key,index:0,time})
      assert.equal(g.displaced,incoming.uid)
      for(let i=0;i<2*hz;i++)g.advance(1/hz)
      const here=g.pose
      assert.ok(g.traffic.every(e=>{
        const p=routes[e.key].pose(e.s)
        return Math.hypot(p.x-here.x,p.z-here.z)>2.5&&e.uid!==incoming.uid
      }))
      const reloaded=new Session(routes,table)
      const saved=g.save()
      assert.ok(saved)
      reloaded.start(saved)
      assert.equal(reloaded.displaced,incoming.uid)
    }
  }
})

const fixture=process.env.JOKERI_DUTIES
test('line 15 fitted service and X54 turnbacks',{skip:!fixture},async t=>{
  assert(fixture)
  const data:unknown=JSON.parse(readFileSync(fixture,'utf8'))
  assert(data&&typeof data==='object'&&'turns' in data&&'schedule' in data)
  const raw=routesFrom(data),routes=dutyRoutes(raw,data.turns)
  const table=new DutyTable(routes,data.schedule)
  assert.equal(table.byId.size,1840)
  assert.equal(routes['15-0'].first,20)
  const calls=new Set<string>()
  for(const key of ['15-1','15-0']){
    const r=routes[key],q=routes[r.turn.to]
    assert.equal(r.serviceCount,34)
    assert.equal(r.stops.length,34)
    assert.equal(r.stops[33].side,-q.stops[0].side)
    assert.notEqual(r.stops[33].code,q.stops[0].code)
    for(const day of table.runs[key]){
      for(let i=1;i<day.length;i++)assert(day[i].arrive[0]>=day[i-1].start+55)
    }
    const runs=table.runs[key].flat()
    const run=runs.find(row=>row.next&&row.start>42000)
    assert(run?.next)
    for(const row of runs){
      assert.equal(row.arrive.length,34)
      assert(row.start>=row.trip.departures[0])
      if(!row.next)continue
      assert.equal(row.next.vehicle,row.vehicle)
      assert.equal(row.next.flip,!row.flip)
      assert.equal(row.next.arrive[0],row.arrive[33])
      assert.equal(row.next.start,row.depart[33])
      assert.equal(table.current(row,row.arrive[33]),row.next)
      const active=table.at(row.day*86400+row.arrive[33]+.01).filter(car=>car.uid===row.vehicle)
      assert.equal(active.length,1)
      assert.equal(active[0].run,row.next)
    }
    await t.test(key+' calls, boarding and parked cab restore',()=>{
      for(const [index,stop] of r.stops.entries()){
        assert(stop.code)
        calls.add(stop.code)
        assert.equal(stop.code,raw[key].stops[index].code)
        const state=table.charts[key].sample(run,run.arrive[index]+3)
        assert.equal(state.s,stop.s)
        assert.equal(state.doors,1)
        assert.equal(state.doorSide,stop.side)
        const ground=platform(r.pose(stop.s).y+.27)
        const g=new Session(routes,table,ground)
        g.start({mode:'drive',key,index,time:45000})
        assert.equal(g.stock,'x54')
        assert(g.train instanceof Cab)
        assert.equal(g.train.toggleDoors(),'opening')
        for(let i=0;i<30;i++)g.advance(1/15)
        assert(g.alight())
        const saved=g.save()
        assert(isSessionSave(saved,routes))
        const h=new Session(routes,table,ground)
        h.start(saved)
        assert(h.boardable()?.parked)
        assert(h.board())
        assert.equal(h.train.s,stop.s)
        assert.equal(h.train.doorSide,stop.side)
      }
    })
    await t.test(key+' switch, curved approach and physical ends',()=>{
      assert(r.turn.via&&r.turnbackLength)
      for(const [x,y,z] of r.turn.via){
        const p=r.nearest(x,z,r.last-220,r.last)
        assert(p.distance<.055&&Math.abs(p.y-y)<.01)
      }
      for(let d=0;d<r.turnbackLength-1;d+=.25){
        const a=r.pose(r.last-d),b=q.pose(q.first+d)
        assert(Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)<.01)
      }
      for(const flip of [true,false])for(const early of [0,6.49]){
        const before=bodySections(r,r.last-early,lengths,flip)
        const after=bodySections(q,q.first+early,lengths,!flip)
        before.forEach((a,i)=>{
          const b=after[i]
          assert(Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z,a.pitch-b.pitch,a.yaw-b.yaw)<1e-7)
        })
      }
      const incoming={key,s:r.last-r.turnbackLength-spacing}
      assert(dutyDistance(table,incoming,{key:q.key,s:q.first+r.turnbackLength})<=spacing+.001)
      assert.equal(dutyDistance(table,incoming,{key:q.key,s:q.first+200}),Infinity)
    })
    for(const hz of [15,60])await t.test(key+' scheduled reversal and driving at '+hz+' Hz',()=>{
      let previous=r.first
      const visited=new Set<number>()
      for(let frame=0;frame<(run.arrive[33]+4-run.arrive[0])*hz;frame++){
        const car=table.charts[key].sample(run,run.arrive[0]+frame/hz)
        assert(car.s>=previous-1e-6&&car.s-previous<23/hz)
        if(car.doors>.95)visited.add(car.stop)
        previous=car.s
      }
      assert.equal(visited.size,34)
      const g=new Session(routes,table)
      g.start({mode:'ride',key,rideId:run.uid,offset:run.day*86400,time:run.day*86400+run.arrive[33]-55})
      const uid=g.controlled
      for(let i=0;i<60*hz;i++){
        const a=g.route.pose(g.train.s)
        g.advance(1/hz)
        const b=g.route.pose(g.train.s)
        assert(Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)<22/hz)
      }
      assert.equal(g.key,q.key)
      assert.equal(g.controlled,uid)
      assert.equal(g.train.flip,!run.flip)
      assert.equal(g.train.doors,1)
      g.start({mode:'drive',key,index:33,time:12000})
      assert(g.turnBack())
      assert.equal(g.train.s,q.first)
      for(let i=0;i<6*hz;i++)g.advance(1/hz,{power:1})
      assert(g.train.s>q.first+8)
    })
  }
  assert.equal(calls.size,68)
})
