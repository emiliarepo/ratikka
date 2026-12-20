import assert from 'node:assert/strict'
import {test} from 'node:test'
import {MetroJourney,isMetroSave,isMetroSaveLike,metroResumeIssue} from '../web/metro/journey.js'
import type {MetroService} from '../web/metro/service.js'
import type {Station} from '../web/metro/stations/frame.js'

function mockStation(id:string,s:number):Station{
  return {
    id,fi:id,sv:id,
    platform:[[s-45,0,-4],[s+45,0,-4],[s+45,0,4],[s-45,0,4]],
    entrances:[{id:id+'-A',label:'A',landing:[s,0,0],portal:[s,10,0],bearing:0,deck:0}],
  } as unknown as Station
}

function mockService():MetroService{
  const stations=[mockStation('S0',0),mockStation('S1',600),mockStation('S2',1200)]
  const stops=stations.map((st,i)=>({s:i*600,side:'left' as const,station:st.id}))
  const run={
    id:'r1',order:0,first:0,last:2,stopCount:3,
    trip:{line:'M1' as const,fi:'S2',sv:'S2'},
    calls:[{arrive:43180,depart:43200},{arrive:43260,depart:43280},{arrive:43340,depart:43360}],
  }
  const route={
    stations,stops,runs:[run],
    pose:(s:number)=>({x:s,y:0,z:0,tx:1,tz:0}),
    limit:()=>22,
    speedCeiling:()=>22,
    next:()=>({run,offset:0,depart:43200,trip:run.trip}),
    sample:()=>({run,offset:0,s:0,speed:0,doors:1,stop:0,next:1}),
    at:()=>[],
  }
  const routes=[route,route]
  return {routes,corridors:[routes],forLine:()=>routes,junction:new Map(),stations} as unknown as MetroService
}

test('metro save and restore round-trips walk, ride and mid-run drive states',()=>{
  const service=mockService()
  for(const mode of ['walk','ride','drive'] as const){
    const j=new MetroJourney(service,[])
    j.start({mode,direction:0,index:0,time:43200})
    if(mode==='drive'){
      assert.ok(j.toggleDoors())
      for(let i=0;i<20*60;i++)j.advance(1/60,{power:1})
    }
    const snap=j.save()
    assert.ok(snap)
    assert.ok(isMetroSaveLike(snap))
    assert.ok(isMetroSave(snap,service))
    const copy=JSON.parse(JSON.stringify(snap))
    assert.ok(isMetroSave(copy,service))
    const restored=new MetroJourney(service,[])
    assert.equal(restored.restore(copy),true)
    assert.deepEqual(restored.save(),copy)
  }
})

test('metro save validator rejects malformed or unknown payloads',()=>{
  const service=mockService()
  const j=new MetroJourney(service,[])
  j.start({mode:'drive',direction:0,index:0,time:43200})
  const valid=j.save()!
  for(const bad of [null,[],{},'metro',{...valid,v:2},{...valid,kind:'tram'},
    {...valid,direction:2},{...valid,station:'UNKNOWN'},{...valid,time:NaN},
    {...valid,train:{...valid.train!,runId:'missing'}},{...valid,train:{...valid.train!,doors:2}},
    {...valid,train:{...valid.train!,next:99}}]){
    assert.equal(isMetroSave(bad,service),false)
  }
})

test('restore only relocates an obstructed walk to the nearest clear landing on that deck',()=>{
  const service=mockService(),station=service.stations[0]
  station.platform=[[-45,0,4],[45,0,4],[45,0,-4],[-45,0,-4]]
  station.entrances=[-22,17,12,10].map((x,i)=>({x,y:5,z:0,id:'door'+i,label:'ABCD'[i],
    landing:[x,0,i===3?4:0]}))
  const old=new MetroJourney(service,[])
  old.start({mode:'walk',direction:0,index:0,time:43200})
  const save=old.save()!
  const obstacles=[{stationId:'S0',x:10,z:0,radius:1},{stationId:'S0',x:12,z:0,radius:.4}]
  const resumed=new MetroJourney(service,obstacles)
  // The closest doors are against a wall or on the platform edge.
  const stuck={...save,person:{...save.person,x:10,z:0,bearing:1.75,pitch:.11}}
  assert.ok(resumed.restore(stuck))
  assert.deepEqual(resumed.save(),{...stuck,person:{...stuck.person,x:17}})
  assert.equal(resumed.nearestExit()?.id,'door1')
  assert.equal(stuck.person.x,10)
  assert.ok(resumed.move(resumed.person,.1,0))
  const walk={...stuck,person:{...stuck.person,z:1.51}}
  for(const snapshot of [walk,{...stuck,person:{...stuck.person,y:8}}]){
    assert.ok(resumed.restore(snapshot))
    assert.deepEqual(resumed.save(),snapshot)
  }
  // With no safe landing, fail without partially replacing the active state.
  station.entrances.splice(0,2)
  const prior=resumed.save()
  assert.equal(resumed.restore(stuck),false)
  assert.deepEqual(resumed.save(),prior)
})

test('old train states do not move even when the stored pedestrian pose now lies inside a wall',()=>{
  const service=mockService()
  service.stations[0].platform=[[-45,0,4],[45,0,4],[45,0,-4],[-45,0,-4]]
  for(const mode of ['drive','ride'] as const){
    const original=new MetroJourney(service,[])
    original.start({mode,direction:0,index:0,time:43200})
    const save=original.save()!
    const resumed=new MetroJourney(service,[{stationId:'S0',x:0,z:0,radius:2}])
    assert.ok(resumed.restore(save))
    assert.deepEqual(resumed.save(),save)
  }
})

test('restore uses a direction-specific landing rather than crossing tracks to the opposite platform',()=>{
  const service=mockService(),station=service.stations[0]
  const strip:Station['platform']=[[-45,0,4],[45,0,4],[45,0,-4],[-45,0,-4]]
  station.platform=strip
  station.platforms=[strip,strip]
  station.entrances=[{id:'east',label:'E',x:5,y:6,z:0,landing:[5,0,2]},
    {id:'west',label:'W',x:19,y:6,z:0,landing:[19,0,-2]}]
  const old=new MetroJourney(service,[])
  old.start({mode:'walk',direction:0,index:0,time:43200})
  const resumed=new MetroJourney(service,[{stationId:'S0',x:4,z:-2,radius:1}])
  const save=old.save()!
  assert.ok(resumed.restore({...save,person:{...save.person,x:4,z:-2}}))
  assert.equal(resumed.nearestExit()?.id,'west')
  assert.equal(resumed.person.z,-2)
})


test('qualified timetable restore rejects an old Ride that would jump before changing the current journey',()=>{
  const service=mockService()
  for(const direction of [0,1] as const){
    const j=new MetroJourney(service,[]),route=service.routes[direction]
    route.sample=(run,clock,offset)=>({run,offset,s:200+(clock-43192)*8,speed:8,doors:0,next:1})
    j.start({mode:'ride',direction,index:0,time:43200})
    const ordinary=j.save()!
    delete ordinary.train!.origin
    const late=structuredClone(ordinary)
    late.train!.s-=115
    const raw=JSON.stringify(late)
    assert.equal(metroResumeIssue(late,service),'ride-timetable-mismatch')
    assert.equal(j.restore(late,true),false)
    assert.equal(JSON.stringify(late),raw)
    assert.equal(j.train!.s,ordinary.train!.s)

    // The title can still restore the exact ordinary old train, with
    // real forward motion on the first update, not just a static pose.
    assert.equal(metroResumeIssue(ordinary,service),undefined)
    assert.ok(j.restore(ordinary,true))
    j.advance(1/60,{})
    assert.ok(Math.abs(j.train!.s-ordinary.train!.s-8/60)<1e-8)

    const wrongNext=route.sample
    route.sample=(run,clock,offset)=>{
      const f=wrongNext(run,clock,offset)
      return clock>ordinary.time?{...f,s:f.s+250}:f
    }
    assert.equal(j.restore(ordinary,true),false,'reject a warp that only occurs on the next clock step')
    assert.equal(metroResumeIssue(ordinary,service),'ride-timetable-mismatch')
  }
})

test('qualified restore uses real recorded Ride holds and does not apply the timetable to a manual cab',()=>{
  const service=mockService(),route=service.routes[0],j=new MetroJourney(service,[])
  route.sample=(run,clock,offset,holds)=>({
    run,offset,s:200+(clock-43192-(holds?.get(run)?.shifts[1]??0))*8,speed:8,doors:0,next:1,
  })
  j.start({mode:'ride',direction:0,index:0,time:43200})
  const save=j.save()!
  const delayed=structuredClone(save)
  delayed.train!.s-=80
  delayed.holds=[{direction:0,runId:delayed.train!.runId,offset:0,shifts:[10,10,10,10]}]
  assert.equal(metroResumeIssue(delayed,service),undefined)
  assert.ok(j.restore(delayed,true))
  j.advance(1/60,{})
  assert.ok(Math.abs(j.train!.s-delayed.train!.s-8/60)<1e-8)
  const manual={...delayed,mode:'drive' as const,holds:undefined}
  assert.equal(metroResumeIssue(manual,service),undefined)
  assert.ok(j.restore(manual,true))
  assert.equal(j.mode,'drive')
  assert.equal(j.train!.s,manual.train!.s)
})

test('two loaded physical station walks never accept each other’s floor or checkpoint',()=>{
  const service=mockService()
  const central='1000103',koivusaari='1000119'
  service.stations[0].id=central
  service.stations[1].id=koivusaari
  const zone=(origin:number)=>{
    const calls:number[]=[]
    return {calls,contains:([x,y,z]:readonly number[])=>Math.abs(x-origin)<3&&Math.abs(z)<2&&Math.abs(y-4)<.25,
      contact:{floor(_from:readonly number[],x:number,z:number){
        calls.push(x)
        return Math.abs(x-origin)<3&&Math.abs(z)<2?4:undefined
      },obstructed:()=>false}}
  }
  const a=zone(0),b=zone(600),zones=new Map([[central,a],[koivusaari,b]])
  const walk=new MetroJourney(service,[],undefined,zones)
  const poseA={x:0,y:4,z:0,bearing:1,pitch:-.2},poseB={...poseA,x:600}
  walk.start({mode:'walk',direction:0,index:0,time:43200})
  Object.assign(walk.person,poseA)
  assert.equal(walk.move(walk.person,.12,0),true)
  const snapA=walk.save()!
  assert.equal(snapA.mappedCentral,'central-bank-hall-1')
  assert.equal(b.calls.length,0)
  a.calls.length=0
  walk.start({mode:'walk',direction:0,index:1,time:43200})
  Object.assign(walk.person,poseB)
  assert.equal(walk.move(walk.person,.12,0),true)
  const snapB=walk.save()!
  assert.equal(snapB.mappedCentral,'koivusaari-street-hall-1')
  assert.equal(a.calls.length,0)
  assert.equal(walk.move(walk.person,-600,0),false)
  assert.equal(walk.restore(snapA),true)
  assert.deepEqual(walk.person,snapA.person)
  assert.equal(walk.restore({...snapA,station:koivusaari}),false)
  assert.equal(walk.restore({...snapA,station:koivusaari,mappedCentral:snapB.mappedCentral}),false)
  assert.deepEqual(walk.person,snapA.person)
  assert.equal(walk.restore(snapB),true)
  assert.deepEqual(walk.person,snapB.person)
  assert.equal(new MetroJourney(service,[],undefined,new Map([[central,a]])).restore(snapB),false)
  assert.equal(new MetroJourney(service,[],undefined,new Map([[koivusaari,b]])).restore(snapA),false)
})
