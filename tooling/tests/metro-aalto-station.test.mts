import assert from 'node:assert/strict'
import {test} from 'node:test'
import {accessPoints} from '../web/metro/entrances/index.js'
import {passage} from '../web/metro/passage/index.js'
import {PassageWalk} from '../web/metro/passage/walk.js'
import {stationFrame,type Station} from '../web/metro/stations/frame.js'
import {getStationProfile} from '../web/metro/stations/index.js'

const station:Station={
  id:'2000102',fi:'Aalto-yliopisto',sv:'Aalto-universitetet',
  platform:[[-6831.2532,-16.5,-1634.1731],[-6741.5351,-16.5,-1627.0562],[-6740.4091,-16.5,-1641.8955],[-6830.17,-16.5,-1648.4511]],
  entrances:[
    {id:'n4050038154',label:'A',x:-6666,z:-1673,y:6.69,landing:[-6744.821,-16.5,-1636.612]},
    {id:'n4104851062',label:'B',x:-6947,z:-1720,y:8.89,landing:[-6826.526,-16.5,-1643.607]}
  ],
}
const points=accessPoints([station])
const fit=(direction:0|1)=>points.map(p=>passage(station,p,direction))
const norm=(a:number,b:number)=>Math.atan2(Math.sin(a-b),Math.cos(a-b))

test('A Bloc below-street hall and Tietotie street hall model the HSL levels rather than mirrored banks',()=>{
  const [a,b]=fit(0)
  assert.equal(getStationProfile(station.id)?.concourse.zone,'B')
  assert.deepEqual([a.hall?.activeExit,b.hall?.activeExit],['A','B'])
  for(const [route,y] of [[a,-.5],[b,8.89]] as const){
    const hall=route.hall!
    assert.equal(hall.stationId,station.id)
    assert.ok(hall.end-hall.start>12)
    assert.ok(route.aalto)
    for(let s=hall.start+.05;s<hall.end;s+=.39){
      assert.deepEqual([route.sample(s).y,route.sample(s).carry],[y,0])
    }
  }
  assert.equal(a.aalto!.flights[0].lanes,2)
  assert.equal(a.aalto!.flights[1].lanes,3)
  assert.equal(b.aalto!.flights[0].lanes,3)
  assert.equal(b.aalto!.flights[1].lanes,2)
  assert.deepEqual(a.flights.map(f=>f.run),[17.586,27.338])
  assert.deepEqual(b.flights.map(f=>f.run),[34.504,11.652])
  const [first,second]=b.flights
  const connector=second.s-(first.s+first.run)
  assert.ok(connector>74&&connector<77)
  for(let s=first.s+first.run+.01;s<second.s;s+=.39)assert.equal(b.sample(s).y,-12)
  const frame=stationFrame(station)
  const [east,west]=station.entrances.map(e=>frame.local(e.landing)[0])
  assert.ok(east>frame.length*.9&&west<frame.length*.1)
  assert.equal(b.aalto!.machines.filter(m=>m.s>=b.hall!.start&&m.s<=b.hall!.end).length,1)
  assert.equal(b.aalto!.machines.filter(m=>m.s>first.s+first.run&&m.s<second.s).length,1)
  assert.deepEqual(fit(1).map(r=>r.sample(r.length)),fit(0).map(r=>r.sample(r.length)))
})

test('each public Aalto threshold points outward; landings stay on the same continuous deck',()=>{
  for(const [i,r] of fit(0).entries()){
    const p=points[i],f=r.sample(0),last=r.sample(r.length),d=station.entrances[i]
    assert.deepEqual([f.x,f.y,f.z],[p.x,p.y,p.z])
    assert.deepEqual([last.x,last.y,last.z],d.landing)
    assert.ok(Math.cos(f.bearing-p.bearing)<-1+1e-8)
    assert.ok(i===0?Math.sin(last.bearing)<-.95:Math.sin(last.bearing)>.95)
    assert.ok(r.breaks.every((s,j)=>!j||s>r.breaks[j-1]))
    for(let s=.021;s<r.length;s+=.015){
      const a=r.sample(s),b=r.sample(s-.015)
      assert.ok(Math.hypot(a.x-b.x,a.z-b.z)<.0150001,r.label+': discontinuity at '+s)
      assert.ok(Math.abs(a.y-b.y)<.012)
      assert.ok(Math.abs(norm(a.bearing,b.bearing))<.006)
    }
  }
})

test('A and B remain distinct with real sustained walks at 15 and 60 Hz and no bogus level switch',()=>{
  for(const hz of [15,60])for(const direction of [0,1] as const)for(const inbound of [true,false]){
    const routes=fit(direction)
    for(const [i,r] of routes.entries()){
      const p={...r.sample(inbound?0:r.length),pitch:0}
      const w=new PassageWalk(r,r.entrance,inbound,p)
      let inHall=false,flightMarkers=new Set<number>()
      for(let ticks=0;!w.reached&&ticks<hz*185;ticks++){
        const py=p.y, x=p.x,z=p.z
        w.step(p,{forward:1},1/hz)
        assert.ok(Math.hypot(p.x-x,p.z-z)<.19&&Math.abs(py-p.y)<.125,r.label+': walk motion at '+w.s)
        r.flights.forEach((f,i)=>{if(w.s>f.s+1&&w.s<f.s+f.run-1)flightMarkers.add(i)})
        if(w.s>r.hall!.start+1.5&&w.s<r.hall!.end-1.5){
          assert.equal(w.atExitChoice,false)
          assert.equal(w.branch(routes[1-i],routes[1-i].entrance),undefined)
          inHall=true
        }
      }
      assert.equal(w.reached,inbound?'platform':'street')
      assert.equal(w.exitEntrance,r.entrance)
      assert.ok(inHall&&flightMarkers.size===2)
    }
  }
})
