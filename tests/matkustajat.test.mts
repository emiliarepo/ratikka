import test from 'node:test'
import assert from 'node:assert/strict'
import {InstancedMesh} from 'three'
import {createFlow,demand,guests,indoors,local,loiterers,sample,sitters,standers,world,type Stand} from '../web/life/central-passengers/flow.js'
import type {AtPlatform} from '../web/vehicles/long-distance/spec.js'
import {curve,STAIRS} from '../web/life/central-passengers/paths.js'
import {hallFloorAt,onStall,rooms,roomToWalk,well} from '../web/town/landmarks/asema/hall-plan.js'
import {diningSeats} from '../web/town/landmarks/asema/dining-plan.js'
import {createTravellers} from '../web/life/central-passengers/index.js'

// The platforms of Helsinki, without its columns and stairs.
const data={pads:Array.from({length:19},(_,i)=>({
  track:i+1,x:[6,-5,-10,-21,-26,-37,-42,-53,-58,-69,-74,-85,-90,-101,-106,-117,-122,-133,-138][i],side:i%2?1:-1,z:i<3?-317:i<11?-142:-271
}))}
const open={surface:()=>({kind:'platform',blocked:false}),blocks:()=>false}
const doors=(track:number)=>[-20,0,20].map(d=>({u:data.pads[track-1].x,v:data.pads[track-1].z+d}))
const standing:Stand={track:7,leaves:true,ends:true,doors:doors(7)}
const leaving:Stand={track:1,leaves:true,ends:false,marks:{'I-0':42},doors:doors(1)}
const ending:Stand={track:18,leaves:false,ends:true,marks:{'I-0':900},doors:doors(18)}
const eye={x:-240,y:0,z:-195}
const inTrain=(u:number)=>data.pads.some(p=>Math.abs(p.x-u)<1)
/** The foot of the stairs to the Metro, and the room with the toilets in the west wing. */
const away=(u:number,v:number)=>u< -97&&v< -106||v>STAIRS.end-1

test('people only appear and disappear inside trains and the station hall, and never jump',()=>{
  for(const hz of [15,60]){
    const flow=createFlow(open,data,[standing,leaving,ending])
    let before=new Map<number,ReturnType<typeof sample>>(),came=0,went=0
    for(let i=0;i<240*hz;i++){
      const clock=28800+i/hz,doorsOpen=clock%120<50?1:0
      flow.update({clock,hour:8,eye,trains:[{key:'I-0',s:42,doors:doorsOpen},{key:'I-0',s:900,doors:doorsOpen}]})
      const now=new Map(flow.people.map(p=>[p.id,sample(p)]))
      if(i)for(const [id,a] of now){
        const b=before.get(id)
        if(b)assert.ok(Math.hypot(a.x-b.x,a.z-b.z)<=1.7/hz+1e-6)
        else{came++;const {u,v}=local(a.x,a.z);assert.ok(inTrain(u)||away(u,v),`appeared at ${u} ${v}`)}
      }
      for(const [id,a] of before)if(!now.has(id)){went++;const {u,v}=local(a.x,a.z);assert.ok(inTrain(u)||away(u,v),`left at ${u} ${v}`)}
      before=now
    }
    assert.ok(came>20&&went>20)
  }
})

test('people keep clear of walls, kiosks and glass on their way through the halls, and take the stairs',()=>{
  const flow=createFlow(open,data,[standing,leaving,ending]);let deepest=9,seen=0
  for(let i=0;i<900;i++){
    flow.update({clock:28800+i/3,hour:8,eye,trains:[{key:'I-0',s:42,doors:i%40<20?1:0},{key:'I-0',s:900,doors:i%40<20?1:0}]})
    for(const p of flow.people){
      const a=sample(p),{u,v}=local(a.x,a.z)
      if(!indoors(u,v))continue
      seen++
      if(v>well.v0-.8&&u>well.u0&&u<well.u1){
        assert.ok(u>-49.4&&u<-45.6,`beside the stairs at ${u} ${v}`)
        assert.ok(a.y<=4.15);deepest=Math.min(deepest,a.y)
      }else assert.ok(roomToWalk(u,v),`inside something at ${u.toFixed(2)} ${v.toFixed(2)}`)
    }
  }
  // The stairs end on the floor of the lobby below, .25 m above the lower floor of the passage.
  assert.ok(seen>5000&&Math.abs(deepest-.25)<.03,`lowest ${deepest}`)
})

test('travellers gather before a departure and board while the doors are open',()=>{
  const flow=createFlow(open,data,[leaving]),waiting=()=>flow.people.filter(p=>p.stand===leaving&&!p.moving).length
  const run=(from:number,seconds:number,doorsOpen:number)=>{
    for(let i=0;i<seconds*15;i++)flow.update({clock:from+i/15,hour:8,eye,trains:[{key:'I-0',s:42,doors:doorsOpen}]})
  }
  run(28800,300,0)
  const gathered=waiting()
  assert.ok(gathered>8)
  run(29100,40,1)
  assert.ok(waiting()<gathered/3)
  // Doors that close early keep the last ones on the platform.
  for(const p of flow.people)if(p.stand)assert.ok(p.leg<2)
})

test('others get off after an arrival, and nobody does before it',()=>{
  const flow=createFlow(open,data,[ending]),at=(clock:number,doorsOpen:number)=>flow.update({clock,hour:8,eye,trains:[{key:'I-0',s:900,doors:doorsOpen}]})
  const fromTrain=()=>flow.people.filter(p=>p.legs.length===1).length
  for(let i=0;i<600;i++)at(28800+i/15,0)
  assert.equal(fromTrain(),0)
  for(let i=0;i<900;i++)at(28840+i/15,1)
  assert.ok(fromTrain()>15)
  // A train in another place opens its doors for nobody here.
  const other=createFlow(open,data,[ending])
  for(let i=0;i<900;i++)other.update({clock:28800+i/15,hour:8,eye,trains:[{key:'I-0',s:950,doors:1}]})
  assert.equal(other.people.filter(p=>p.legs.length===1).length,0)
})

/** A long-distance train beside track 12, with few doors of its own. */
const far=(uid:string,open:number,more:Partial<AtPlatform>={},vs=[-300,-360]):AtPlatform=>({uid,track:12,leaves:false,ends:true,...more,
  doors:vs.map(v=>({...world(data.pads[11].x+.4,v),y:4.5,out:[1,0],open}))})

test('people get off a long-distance train through its own doors once they open',()=>{
  const flow=createFlow(open,data,[]),spots=new Map<number,number>()
  const run=(from:number,to:number,trains:AtPlatform[])=>{
    for(let t=from;t<to;t+=1/15){
      flow.update({clock:28800+t,hour:8,eye,far:trains})
      for(const p of flow.people)if(p.legs.length===1&&!spots.has(p.id)){const a=sample(p),{u,v}=local(a.x,a.z);if(Math.abs(u-data.pads[11].x)<1)spots.set(p.id,v)}
    }
  }
  run(0,20,[far('a',0)])
  assert.equal(spots.size,0)
  run(20,90,[far('a',1)])
  assert.ok(spots.size>25,spots.size+' got off')
  for(const v of spots.values())assert.ok(Math.min(Math.abs(v+300),Math.abs(v+360))<1.5,'got off at '+v)
  // The next train on the track stands elsewhere. A train at track 12 of another station is no business of this one.
  spots.clear()
  run(90,100,[])
  run(100,160,[far('b',1,{},[-330])])
  assert.ok(spots.size>15)
  for(const v of spots.values())assert.ok(Math.abs(v+330)<1.5)
  const elsewhere=createFlow(open,data,[])
  for(let t=0;t<60;t+=.1)elsewhere.update({clock:28800+t,hour:8,eye,far:[far('c',t>5?1:0,{},[-3000])]})
  assert.equal(elsewhere.people.filter(p=>p.legs.length===1).length,0)
})

test('people board a long-distance train only while its doors are open and it takes passengers',()=>{
  const boarded=(more:Partial<AtPlatform>,shut:number)=>{
    const flow=createFlow(open,data,[]);let before=new Map<number,ReturnType<typeof sample>>(),aboard=0
    for(let t=0;t<600;t+=1/15){
      flow.update({clock:28800+t,hour:8,eye,far:[far('a',t<shut?1:0,more)]})
      const now=new Map(flow.people.map(p=>[p.id,sample(p)]))
      for(const [id,a] of before)if(!now.has(id)){
        const {u,v}=local(a.x,a.z)
        assert.ok(inTrain(u)||indoors(u,v),`left at ${u} ${v}`)
        if(!indoors(u,v)){aboard++;assert.ok(t<=shut+3,'through a shut door');assert.ok(Math.min(Math.abs(v+300),Math.abs(v+360))<1.5,`boarded at ${v}, ${t}`)}
      }
      before=now
    }
    return aboard
  }
  assert.ok(boarded({leaves:true,ends:false},450)>8)
  // Doors that close early leave some halfway. They board the next train through its own doors.
  const flow=createFlow(open,data,[]);let before=new Map<number,ReturnType<typeof sample>>(),late=0
  for(let t=0;t<700;t+=1/15){
    const next=t>400
    flow.update({clock:28800+t,hour:8,eye,far:next?[far('b',1,{leaves:true,ends:false},[-320,-345])]:t<300?[far('a',Number(t%60<30),{leaves:true,ends:false})]:[]})
    const now=new Map(flow.people.map(p=>[p.id,sample(p)]))
    for(const [id,a] of before){
      const b=now.get(id),{u,v}=local(a.x,a.z)
      if(b)assert.ok(Math.hypot(a.x-b.x,a.z-b.z)<=1.7/15+1e-6)
      else if(next&&!indoors(u,v)){late++;assert.ok(Math.min(Math.abs(v+320),Math.abs(v+345))<1.5,'boarded at '+v)}
    }
    before=now
  }
  assert.ok(late>5)
  assert.equal(boarded({leaves:true,ends:false},0),0)
  assert.equal(boarded({},450),0)
})

test('more people come in the rush hours, and few at night',()=>{
  assert.ok(demand(8)>demand(12)&&demand(16.5)>demand(6)&&demand(6)>demand(2)&&demand(2)>0)
  const count=(hour:number,share=1)=>{
    const flow=createFlow(open,data,[standing,leaving],share)
    flow.update({clock:hour*3600,hour,eye})
    return flow.people.length
  }
  assert.ok(count(8)>count(12)&&count(12)>count(2))
  assert.ok(count(8,.45)<count(8)*.7)
  assert.equal(createFlow(open,null,[standing]).people.length,0)
})

test('a walker goes round the player smoothly, or stops, and never disappears',()=>{
  const flow=createFlow(open,data,[standing])
  flow.update({clock:28800,hour:8,eye})
  const p=flow.people.find(q=>q.legs[0].length-q.along>60&&local(sample(q).x,sample(q).z).v<-75)
  assert.ok(p)
  const path=p.legs[0].at(p.along+8),spot={x:Math.cos(.052)*path.u+Math.sin(.052)*path.v-200,z:Math.cos(.052)*path.v-Math.sin(.052)*path.u-100}
  let last=sample(p),nearest=9
  for(let i=1;i<60*12;i++){
    flow.update({clock:28800+i/60,hour:8,eye,walker:spot})
    const a=sample(p)
    assert.ok(flow.people.includes(p))
    assert.ok(Math.hypot(a.x-last.x,a.z-last.z)<.06)
    nearest=Math.min(nearest,Math.hypot(a.x-spot.x,a.z-spot.z))
    last=a
  }
  assert.ok(nearest>.55,`passed at ${nearest}`)
})

test('corners are round',()=>{
  const path=curve([{u:0,v:0},{u:0,v:-10},{u:8,v:-10}])
  assert.ok(path.length>16&&path.length<18)
  for(let d=.05;d<path.length;d+=.05)assert.ok(Math.cos(path.at(d).yaw-path.at(d-.05).yaw)>.85)
})

test('waiting pairs keep to tracks without trains and stay together',()=>{
  const people=loiterers(open,data,[standing])
  assert.ok(people.length&&people.every(p=>Math.floor(p.id/1000)!==7))
  assert.ok(people.some(p=>p.bag&&people.some(q=>q.id===p.id+1&&q.rank===p.rank)))
  assert.equal(loiterers({surface:()=>({kind:'track',blocked:true})},data,[]).length,0)
})

test('station-only rendering, camera culling and disposal',()=>{
  const t=createTravellers(open,data,[standing])
  for(const hz of [15,60]){
    for(let i=0;i<8;i++)t.update({hour:8,clock:28800+i/hz,season:'winter',walker:eye},eye)
    let instances=0
    t.group.traverseVisible(m=>{
      if(!(m instanceof InstancedMesh))return
      instances+=m.count
      assert.ok(m.instanceMatrix.array.subarray(0,m.count*16).every(Number.isFinite))
    })
    assert.ok(instances>0)
  }
  t.update({time:80,hour:14},{x:200,y:0,z:0})
  assert.equal(t.group.visible,false)
  t.dispose()
  assert.equal(t.group.children.length,0)
})

test('people behind houses stay where they are, and nobody works out how they move',()=>{
  const parts=(covered?:()=>boolean)=>{
    const t=createTravellers(open,data,[standing])
    for(let i=0;i<8;i++)t.update({hour:8,clock:28800+i/60,season:'winter',covered},eye)
    let instances=0
    t.group.traverseVisible(m=>{if(m instanceof InstancedMesh)instances+=m.count})
    const {people}=t
    t.dispose()
    return {instances,people:people.length}
  }
  const seen=parts(()=>false),hidden=parts(()=>true)
  assert.deepEqual(seen,parts())
  assert.equal(hidden.people,seen.people)
  assert.ok(hidden.instances>0&&hidden.instances<seen.instances,'the shade of each shoe and what they carry is left out')
})

test('a track serves every route that stops there, each at its own mark',()=>{
  const ends:Stand={track:18,leaves:false,ends:true,marks:{'I-0b':1074,'I-0d':900},doors:doors(18)}
  const arrivals=(key:string,s:number)=>{
    const flow=createFlow(open,data,[ends]),seen=new Set<number>()
    for(let i=0;i<600;i++){
      flow.update({clock:28800+i/10,hour:8,eye,trains:[{key,s,doors:i>50?1:0}]})
      for(const p of flow.people)if(p.legs.length===1)seen.add(p.id)
    }
    return seen.size
  }
  assert(arrivals('I-0b',1074)>5)
  assert(arrivals('I-0d',900)>5)
  assert.equal(arrivals('I-0b',900),0)
  assert.equal(arrivals('I-0',1074),0)
})

test('the vaulted hall has people in it all day, who cross it, wait at its sides and sit on the benches',()=>{
  const {u0,u1,v0,v1}=rooms.entrance
  for(const [hour,least] of [[8,12],[13,6],[22,2]]){
    const flow=createFlow(open,data,[standing,leaving,ending]);let inside=0,waiting=0
    // Long enough that those who stood there at the start have left.
    for(let i=0;i<=1800;i++){
      flow.update({clock:hour*3600+i/3,hour,eye,trains:[]})
      if(i<900||i%30)continue
      for(const p of flow.people){
        const a=sample(p),{u,v}=local(a.x,a.z)
        if(u<u0||u>u1||v<v0||v>v1||a.y<4)continue
        inside+=1/31
        if(!p.moving)waiting+=1/31
      }
    }
    assert.ok(inside>least&&waiting>least/4,`${inside.toFixed(1)} people at ${hour}, ${waiting.toFixed(1)} of them waiting`)
  }
  const seats=sitters()
  assert.ok(seats.length>=16&&new Set(seats.map(p=>p.id)).size===seats.length)
  for(const {u,v,yaw} of seats){
    assert.ok(onStall(u,v,0),`no bench at ${u} ${v}`)
    // Knees point off the bench, to open floor.
    assert.ok(hallFloorAt(u-.8*Math.sin(yaw),v-.8*Math.cos(yaw))!==undefined&&!onStall(u-.8*Math.sin(yaw),v-.8*Math.cos(yaw),0))
  }
})

test('guests sit on seats of their own, and whoever queues or looks up stands on open floor out of the way',()=>{
  const sat=guests(),taken=new Set<string>()
  assert.ok(sat.length>60,`only ${sat.length} guests`)
  for(const g of sat){
    assert.ok(diningSeats.some(s=>s.u===g.u&&s.v===g.v),`no seat at ${g.u} ${g.v}`)
    const key=g.u+' '+g.v
    assert.ok(!taken.has(key),'two on one seat');taken.add(key)
  }
  const stood=standers(),ids=new Set([...sat,...stood,...sitters(),...loiterers(open,data,[standing])].map(p=>p.id))
  assert.equal(ids.size,sat.length+stood.length+sitters().length+loiterers(open,data,[standing]).length)
  for(const p of stood)if(!p.near)assert.ok(roomToWalk(p.u,p.v),`inside something at ${p.u.toFixed(2)} ${p.v.toFixed(2)}`)
  for(const [i,p] of stood.entries())for(const q of stood.slice(i+1))assert.ok(Math.hypot(p.u-q.u,p.v-q.v)>.5,`too close at ${p.u.toFixed(2)} ${p.v.toFixed(2)}`)
  const flow=createFlow(open,data,[standing,leaving,ending])
  for(let clock=0;clock<240;clock+=.5){
    flow.update({clock,hour:13,eye:{x:-240,y:0,z:-150}})
    for(const walker of flow.people){
      const {x,z}=sample(walker),{u,v}=local(x,z)
      for(const p of stood)assert.ok(Math.hypot(p.u-u,p.v-v)>.4,`somebody walks through the one at ${p.u.toFixed(2)} ${p.v.toFixed(2)}`)
    }
  }
})
