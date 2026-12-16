import assert from 'node:assert/strict'
import {test} from 'node:test'
import {MetroJourney} from '../web/metro/journey.js'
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

test('manual metro driving passes intermediate platforms unless the driver brakes',()=>{
  const j=new MetroJourney(mockService(),[])
  j.start({mode:'drive',direction:0,index:0,time:43200})
  assert.ok(j.toggleDoors())
  // Hold full power past stop 1 (s=600) — must NOT auto-stop at s=600!
  for(let i=0;i<60*60;i++)j.advance(1/60,{power:1})
  assert.ok(j.train!.s>620,'expected train to pass intermediate stop 1 without auto-stopping, got s='+j.train!.s)
  assert.equal(j.train!.next,2)
  // Continue holding power to terminal stop 2 (s=1200) — terminal ATP protects end of section.
  for(let i=0;i<60*60;i++)j.advance(1/60,{power:1})
  assert.equal(j.train!.s,1200)
  assert.equal(j.train!.speed,0)
  assert.equal(j.train!.stop,2)
})

test('manual metro driver can brake into an intermediate platform and operate doors',()=>{
  const j=new MetroJourney(mockService(),[])
  j.start({mode:'drive',direction:0,index:0,time:43200})
  assert.ok(j.toggleDoors())
  for(let i=0;i<120*60&&j.train!.stop!==1;i++){
    const f=j.train!
    const rem=600-f.s
    const brake=rem<=f.speed*f.speed/(2*1.1)+3
    j.advance(1/60,brake?{brake:1}:{power:1})
  }
  assert.equal(j.train!.stop,1)
  assert.equal(j.train!.speed,0)
  assert.ok(Math.abs(j.train!.s-600)<=12)
  assert.ok(j.toggleDoors())
  for(let i=0;i<3*60;i++)j.advance(1/60,{})
  assert.equal(j.train!.doors,1)
})
