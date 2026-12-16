import assert from 'node:assert/strict'
import {test} from 'node:test'
import {MetroJourney,isMetroSave,isMetroSaveLike} from '../web/metro/journey.js'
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
    id:'r1',order:0,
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
  return {stations,routes:[route,route]} as unknown as MetroService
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
