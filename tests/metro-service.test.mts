import assert from 'node:assert/strict'
import {test} from 'node:test'
import type {MetroData} from '../web/travel/metro/data.js'
import {geometry,geometryDir,plainLine,releasedPack} from './fixtures/metro-geometry.mjs'
import {metroService,flight,platformOf,week} from '../web/travel/metro/service.js'

function rejects(change:(data:MetroData)=>void,error:RegExp){
  const {pack,parse}=releasedPack()
  change(pack as MetroData)
  assert.throws(()=>parse(pack),error)
}
const packed={skip:!geometryDir}

test('a short slot needs a fast approach and a long interval sustains a slower cruise',()=>{
  for(const [length,seconds] of [[608.201,48],[608.201,108],[472.772,48],[569.618,108]]){
    const sample=flight(length,seconds,70/3.6)
    assert.deepEqual(sample(-1),{s:0,speed:0})
    assert.deepEqual(sample(seconds),{s:length,speed:0})
    let prev=sample(0)
    for(let i=1;i<=seconds*60;i++){
      const now=sample(i/60)
      assert.ok(now.s>=prev.s&&now.s<=length)
      assert.ok(now.speed>=0&&now.speed<=70/3.6)
      assert.ok(Math.abs(now.speed-prev.speed)*60<=1.201)
      prev=now
    }
  }
  assert.throws(()=>flight(700,20,20))
})

test('the installed timetable is directional, cyclic and stops on every platform',packed,()=>{
  const {service}=geometry([])
  assert.equal(service.routes.length,2)
  let count=0
  for(const route of service.routes){
    for(const run of route.runs){
      count++
      for(const [i,call] of run.calls.entries()){
        const next=route.next(i,call.depart-5)
        assert.equal(next.trip.id,run.trip.id)
        assert.equal(next.depart,call.depart)
        const following=route.next(i,call.depart+.05)
        assert.ok(following.depart>=call.depart+120)
        const boarding=route.at(call.depart-5).find(row=>row.run.id===run.id)
        assert.ok(boarding)
        assert.equal(boarding.s,route.stops[i].s)
        assert.equal(boarding.speed,0)
        assert.equal(boarding.doors,1)
        assert.equal(boarding.stop,i)
        assert.ok(Math.abs(route.pose(boarding.s).y+1.1-route.stations[i].platform[0][1])<.001)
      }
    }
    const first=route.runs[0],last=route.runs.at(-1)!
    assert.equal(route.next(0,last.calls[0].depart+.1).depart,week+first.calls[0].depart)
    assert.equal(route.next(0,-1).depart,first.calls[0].depart)
    assert.equal(route.next(0,first.calls[0].depart-5+week*2).id,first.id)
  }
  assert.equal(count,3838)
})

test('a train on its way out of the last station runs towards no platform',packed,()=>{
  const {service}=geometry([])
  for(const route of service.routes){
    let seen=0
    for(const run of route.runs.slice(0,200)){
      const last=run.calls.at(-1)!,own=(clock:number)=>route.at(clock).find(row=>row.run.id===run.id)
      const standing=own(last.depart-5),leaving=own(last.depart+3)
      assert.ok(standing&&route.stations[platformOf(standing)!])
      if(!leaving)continue
      seen++
      assert.equal(platformOf(leaving),undefined)
    }
    assert.ok(seen>0)
  }
})

test('only physically short outer intervals move in the installed week',packed,()=>{
  const {data,service}=geometry([])
  const changes=new Map<string,number>()
  for(const route of service.routes)for(const run of route.runs){
    const day=(Date.parse(run.trip.date)-Date.parse(data.week))/1000
    for(const [i,{depart}] of run.calls.entries()){
      const shift=depart-run.trip.departures[i]-day
      if(!shift)continue
      const key=[route.id,route.stations[i].fi,shift].join('/')
      changes.set(key,(changes.get(key)??0)+1)
    }
  }
  assert.deepEqual(Object.fromEntries(changes),{
    '0/Hakaniemi/16':661,'1/Hakaniemi/-15':1213,'1/Ruoholahti/36':503,
    '0/Sörnäinen/16':1258,'1/Sörnäinen/-16':503,'0/Kalasatama/28':470,'1/Kalasatama/-29':203,'0/Kulosaari/20':470,
    '0/Lauttasaari/-36':661,'1/Lauttasaari/13':503,'1/Lauttasaari/37':1213,'0/Koivusaari/-16':661,'1/Koivusaari/17':1213,
    '0/Keilaniemi/-15':199,'1/Keilaniemi/13':706,'1/Aalto-yliopisto/33':194,'1/Herttoniemi/-35':203,
    '0/Siilitie/34':470,'1/Siilitie/-9':203,'0/Itäkeskus/4':191,'1/Itäkeskus/-4':1213
  })
})

test('the terminal deck, exit landings and door side agree with the operating track',packed,()=>{
  const {data,service}=geometry([])
  for(const route of service.routes){
    for(const [i,stop] of route.stops.entries()){
      const station=data.stations.find(s=>s.id===stop.station)!,deck=route.stations[i]
      assert.equal(stop.side,station.id==='1000107'||station.id==='1000111'&&!route.id?'right':'left')
      assert.deepEqual(deck.platform,station.platforms?.[route.id]??station.platform)
      const entrances=station.platforms?station.entrances.filter(e=>e.landings?.[route.id]):data.week==='2026-12-14'&&station.fi==='Hakaniemi'
        ?station.entrances.filter(e=>e.label==='A'||e.label==='B'):station.entrances
      assert.deepEqual(deck.entrances.map(e=>e.id),entrances.map(e=>e.id))
      for(const [j,entry] of entrances.entries())
        assert.deepEqual(deck.entrances[j].landing,entry.landings?.[route.id]??entry.landing)
    }
  }
  const deck=data.stations.findIndex(s=>s.id==='1000107')
  const reverse=data.stations.length-1-deck
  const east=data.directions[0],west=data.directions[1]
  assert.equal(east.surface![0],east.bore![1])
  assert.equal(west.surface![1],west.bore![0])
  assert.notDeepEqual(service.routes[0].stations[deck].platform,service.routes[1].stations[reverse].platform)
  rejects(p=>{p.directions[1].stops[reverse].side='left'},/platform order/)
  rejects(p=>{p.directions[0].bore=[0,east.bore![1]-1]},/portal intervals/)
  rejects(p=>{delete p.stations[deck].entrances[0].landings},/platform landings/)
  if(east.underpass){
    assert.equal(east.underpass[0],east.surface![1])
    assert.equal(west.underpass![1],west.surface![0])
    rejects(p=>{delete p.directions[1].bridge},/eastern intervals/)
    const [start,end]=east.underpass
    rejects(p=>{p.directions[0].underpass=[start+1,end]},/eastern intervals/)
  }
})

test('ride frames stay on the rail through each tunnel with doors locked in motion',packed,()=>{
  const {routes}=metroService(plainLine())
  for(const route of routes)for(const hz of [15,60]){
    for(const run of [route.runs[0],route.runs.at(-1)!,route.next(0,12*3600).run]){
      let previous=0,lastSpeed=0
      const visited=new Set<number>()
      for(let n=0;n<=(run.end-run.start)*hz;n++){
        const clock=run.start+n/hz
        const frame=route.at(clock).find(row=>row.run.id===run.id)
        assert.ok(frame)
        const p=route.pose(frame.s)
        assert.ok(Math.abs(Math.hypot(p.tx,p.tz)-1)<1e-8)
        assert.ok(frame.s>=previous&&frame.s<=route.length)
        if(n){
          assert.ok(Math.abs(frame.speed-lastSpeed)*hz<1.21)
          // Use the velocities of this frame and the previous one. The
          // western crossing can legitimately run above 20 m/s.
          const ds=frame.s-previous
          assert.ok(Math.abs(ds-(frame.speed+lastSpeed)*.5/hz)<.31/(hz*hz)+1e-7)
        }
        assert.ok(frame.speed<=route.limit(frame.s)+1e-6)
        if(frame.doors>0){
          assert.equal(frame.speed,0)
          assert.notEqual(frame.stop,undefined)
          visited.add(frame.stop!)
        }
        previous=frame.s
        lastSpeed=frame.speed
      }
      assert.equal(visited.size,route.stops.length)
    }
  }
})

test('mislabelled calls, repeated distances and broken timetable data fail before rendering',packed,()=>{
  rejects(p=>{const {points}=p.directions[0];points[1][0]=points[0][0]},/rail sample/)
  rejects(p=>{p.directions[0].stops[0].station=p.stations[1].id},/platform order/)
  rejects(p=>{p.directions[0].trips[0].departures[1]=0},/timetable order/)
  rejects(p=>{p.stations[0].entrances[0].landing[0]=NaN},/entrance/)
})

test('a Sunday trip beyond midnight remains available in the next weekly cycle',packed,()=>{
  for(const gap of [0,5400]){
    const data=plainLine(),trips=data.directions[0].trips,last=trips.at(-1)!
    const shift=86400+trips[0].departures[0]-gap-last.departures[0]
    last.arrivals=last.departures=last.departures.map(n=>n+shift)
    if(!gap){
      assert.throws(()=>metroService(data),/separation/)
      continue
    }
    const route=metroService(data).routes[0],run=route.runs.at(-1)!
    for(const offset of [-week,0,week]){
      const time=run.calls[0].depart-4+offset
      assert.ok(route.at(time).some(t=>t.run===run))
      const next=route.next(0,time)
      assert.equal(next.offset,offset)
      assert.equal(next.run,run)
    }
  }
})
