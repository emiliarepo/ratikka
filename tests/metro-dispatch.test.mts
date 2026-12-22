import assert from 'node:assert/strict'
import {test} from 'node:test'
import {MetroJourney} from '../web/travel/metro/journey.js'
import {metroService,week} from '../web/travel/metro/service.js'
import {Dispatch} from '../web/travel/metro/dispatch.js'
import {M300_LENGTH} from '../web/vehicles/m300/index.js'
import {alight,board} from './fixtures/metro-doors.mjs'
import type {Station} from '../web/stations/parts/platforms/frame.js'

// CI has no packed Helsinki tiles. Use the actual timetable fitter, train
// motion and dispatcher on a straight line with synthetic platform islands.
function fixture(extended=false){
  const first=extended?-2:0
  const indices=Array.from({length:4-first},(_,i)=>i+first)
  const stations=indices.map((i):Station=>{
    const x=600*i,id=i===-2?'1000119':i===-1?'1000118':String(1000101+i)
    return {id,fi:id,sv:id,platform:[[x-48,1.1,4],[x+48,1.1,4],[x+48,1.1,-4],[x-48,1.1,-4]],
      entrances:[{id:id+'-A',label:'A',x,y:0,z:0,landing:[x,1.1,0]}]}
  })
  const zero=353.279-600*first,date='2026-12-14'
  return metroService({week:date,stations,directions:[{
    id:0,limits:[[0,80]],points:[[0,-zero,0,5.6],[zero+2100,2100,0,5.6]],
    stops:stations.map(({id},i)=>({station:id,code:id,stopId:id,s:353.279+600*i,side:'left'})),
    trips:[-90,0,90,180].map(offset=>{
      const departures=indices.map(i=>43200+offset+150*i)
      return {id:String(offset),date,line:'M1',fi:'End',sv:'End',departures,arrivals:departures}
    }),
  }]})
}

test('full power after a missed stop cannot overtake the preceding scheduled M300',()=>{
  const j=new MetroJourney(fixture(),[])
  j.start({mode:'drive',direction:0,index:0,time:43200})
  assert.ok(j.toggleDoors())
  let closest=Infinity
  for(let i=0;i<60*500&&j.train!.stop!==3;i++){
    j.advance(1/60,{power:1})
    const ahead=j.frames(0).find(f=>f.run.order===0)
    if(ahead)closest=Math.min(closest,ahead.s-j.train!.s)
  }
  assert.ok(closest>=M300_LENGTH+3-1e-6&&closest<M300_LENGTH+4)
  assert.equal(j.train!.stop,3)
})

test('handover and reload retain the actual berth and the delayed departure',()=>{
  const j=new MetroJourney(fixture(),[])
  j.start({mode:'drive',direction:0,index:1,time:43200})
  j.advance(180,{})
  j.train!.s-=6
  const parked=j.train!.s
  assert.ok(alight(j)&&board(j))
  const copy=new MetroJourney(fixture(),[])
  assert.ok(copy.restore(JSON.parse(JSON.stringify(j.save()))))
  copy.advance(2,{})
  assert.equal(copy.train!.s,parked)
  assert.equal(copy.train!.doors,1)
  copy.advance(6,{})
  assert.ok(copy.train!.s>parked)
  assert.equal(copy.train!.doors,0)
})

test('legacy train saves are anchored to their old track when western stations are prepended',()=>{
  const j=new MetroJourney(fixture(),[]),copy=new MetroJourney(fixture(true),[])
  j.start({mode:'drive',direction:0,index:0,time:43200})
  assert.ok(j.toggleDoors())
  j.advance(20,{power:1})
  const save=j.save()!
  delete save.train!.origin
  assert.ok(copy.restore(save))
  assert.equal(copy.train!.next,3)
  assert.ok(Math.abs(copy.route.pose(copy.train!.s).x-j.route.pose(j.train!.s).x)<1e-6)
})

// Keep the shared timetable in Tapiola order. The second through train
// starts before the intervening pick-up and finishes after the drop-off.
function matinkyla(){
  const date='2026-12-14'
  const stations=Array.from({length:19},(_,i):Station=>{
    const x=i*600,id=i===3?'2000103':i===10?'1000103':String(i)
    return {id,fi:id,sv:id,entrances:[],platform:[[x-48,1.1,4],[x+48,1.1,4],[x+48,1.1,-4],[x-48,1.1,-4]]}
  })
  return metroService({week:date,stations,tapiolaPocket:{
    west:[[0,1800,0,-5.6],[450,1350,0,-5.6]],
    east:[[0,1350,0,-5.6],[300,1650,0,5.6],[450,1800,0,5.6]],
    westHold:263.05,eastHold:140,eastRelease:185,
  },directions:([0,1] as const).map(id=>{
    const order=id?[...stations].reverse():stations
    const z=id?-5.6:5.6
    return {id,limits:[[0,80]],points:[[0,id?11100:-300,0,z],[11400,id?-300:11100,0,z]],
      stops:order.map(({id},i)=>({station:id,code:id,stopId:id,s:300+600*i,side:'left'})),
      trips:[-180,0,180].map(offset=>{
        const times=order.map((_,i)=>(id?43200:43500)+offset+120*(i-(id?15:3)))
        const departures=offset?times:id?times.slice(0,16):times.slice(3)
        return {id:String(offset),date,line:offset?'M1':'M2',fi:'End',sv:'End',departures,arrivals:departures,
          tapiolaCall:offset?'through':id?'drop-off only':'pick-up only'}
      })}
  })})
}

test('Matinkylä departures skip short workings and both through rides reach their terminal',()=>{
  const service=matinkyla()
  for(const route of service.routes){
    const [before,short,after]=route.runs
    const index=route.id?15:0
    assert.equal(route.next(index,before.calls[index].depart+1).run,after)
    assert.equal(route.next(index,after.calls[index].depart+1).depart,before.calls[index].depart+week)
    for(const run of [before,short,after])for(const [i,call] of run.calls.entries()){
      const frame=route.at(call.depart-5).find(f=>f.run===run)
      assert.equal(frame?.stop,i+(run===short&&!route.id?3:0))
      assert.equal(frame?.doors,1)
    }
    const j=new MetroJourney(service,[])
    j.start({mode:'ride',direction:route.id,index:0,time:after.calls[0].arrive})
    j.advance(after.calls[18].depart-3-j.clock,{})
    assert.equal(j.station.id,route.id?'0':'18')
    assert.ok(alight(j))
  }
})

test('Tapiola remains the transfer point for a short working in both directions',()=>{
  const service=matinkyla(),j=new MetroJourney(service,[])
  j.start({mode:'ride',direction:1,index:14,time:43070,line:'M2'})
  j.advance(125,{})
  assert.equal(j.station.id,'2000103')
  assert.ok(alight(j))
  assert.ok(!j.board())
  assert.equal(j.next(1)?.trip.line,'M1')
  j.start({mode:'ride',direction:0,index:3,time:43490,line:'M2'})
  assert.equal(j.train?.stop,3)
  const copy=new MetroJourney(service,[])
  assert.ok(copy.restore(j.save()!))
  copy.advance(120,{})
  assert.equal(copy.train?.stop,4)
  assert.equal(copy.station.id,'4')
})

test('a late Tapiola turnback returns at the same berth after Continue',()=>{
  const service=matinkyla(),[east,west]=service.routes,pocket=service.tapiola!
  const duty=pocket.duties[0],dispatch=new Dispatch(service)
  const frame=west.sample(duty.input,duty.input.end-4,0)
  dispatch.protect(west,frame,duty.input.end+300)
  const timing=pocket.timing(duty,0,dispatch.changes)
  assert.ok(timing.end>duty.end)
  const restored=new Dispatch(service)
  assert.ok(restored.load(service,dispatch.save(service,timing.times[0])))
  assert.deepEqual(pocket.timing(duty,0,restored.changes),timing)
  assert.ok(!east.at(timing.end-1,restored.changes).some(f=>f.run===duty.output))
  const returned=east.at(timing.end,restored.changes).find(f=>f.run===duty.output)
  assert.equal(returned?.stop,3)
  assert.equal(returned?.s,east.stops[3].s)
})
