import test from 'node:test'
import assert from 'node:assert/strict'
import {Route,type Routes,type Point} from '../web/core/route.js'
import {Timetable} from '../web/travel/service.js'
import {Onward} from '../web/travel/onward.js'
import {Separation,spacing} from '../web/travel/separation.js'
import {Session,type JourneyGround} from '../web/travel/session.js'
import {Trip,type TripPages} from '../web/ui/trip/index.js'
import {rideOptions} from '../web/ui/trip/catalogue.js'
import {geometry,geometryDir} from './fixtures/metro-geometry.mjs'
import {MetroJourney} from '../web/travel/metro/journey.js'

const key='12-0',other='12-1',week='2026-12-07'
const ground={spawn:(x:number,z:number)=>({x,z,y:0}),surface:(x:number,z:number,y:number)=>({x,y,z,kind:'platform',blocked:false})} as unknown as JourneyGround
function fixture(){
  const routes:Routes={},source:{week:string;routes:Record<string,unknown[]>}={week,routes:{}}
  for(const name of [key,other]){
    routes[name]=new Route(name,{length:700,first:25,last:675,
      points:Array.from({length:701},(_,i):Point=>[i,0,0]),speed:Array(701).fill(45),
      stops:[25,375,675].map(s=>({s,side:1 as const,code:'H'+s,name:'Stop '+s,x:s,z:0}))})
    source.routes[name]=[100,160,220].map(start=>({date:week,trip_id:name+'/'+start,
      arrivals:[start,start+45,start+105],departures:[start,start+60,start+105]}))
  }
  return new Timetable(routes,source)
}
/** A tram stands at the second stop, and three wait behind it. */
function jam(clock=285){
  const table=fixture(),q=new Separation(table,95),own={key,s:375}
  q.at(95,own)
  return {table,q,seen:q.at(clock,own),clock}
}

test('vehicles on time are where the timetable has them at the time of the map',()=>{
  const table=fixture(),q=new Separation(table,95)
  q.at(120)
  const onward=new Onward(table,120,q)
  for(const clock of [120,125.5,170,260])assert.deepEqual(onward.at(clock),table.at(clock))
})

test('late trams go on from their own places and keep their delay, and the trip stays as it was',()=>{
  const {table,q,seen,clock}=jam(),before=structuredClone(q.save()),onward=new Onward(table,clock,q)
  const late=(at:number)=>onward.at(at).filter(e=>e.key===key).sort((a,b)=>b.s-a.s)
  assert.equal(q.held.size,3)
  for(const e of late(clock)){
    const was=seen.find(o=>o.uid===e.uid)!
    assert.ok(Math.abs(e.s-was.s)<.5,e.uid+' jumped '+(e.s-was.s)+' m')
  }
  const [first]=late(clock)
  const [later]=late(clock+20)
  assert.equal(later.uid,first.uid)
  assert.ok(later.s>first.s+20,'the first late tram stood still')
  // The timetable alone would have finished this run long ago.
  assert.ok(!table.at(clock).some(e=>e.uid===first.uid&&e.s<400))
  assert.deepEqual(q.save(),before)
})

test("the player's own vehicle is left out",()=>{
  const table=fixture(),q=new Separation(table,95)
  const [own]=q.at(130)
  assert.ok(!new Onward(table,130,q,[own.uid,null]).at(140).some(e=>e.uid===own.uid))
})

test('a train with real times moves by them, and one that does not run stays away',()=>{
  const table=fixture(),q=new Separation(table,95),[late,gone]=table.runs[key][0]
  q.at(95)
  late.arrive=late.arrive.map(t=>t+40);late.depart=late.depart.map(t=>t+40)
  gone.absent=true
  const seen=new Onward(table,95,q).at(180)
  assert.deepEqual(seen,table.at(180))
  const car=seen.find(e=>e.uid===late.uid)
  assert.ok(car)
  assert.ok(car.s<=375,'it is still at or before the second stop, forty seconds late')
  assert.ok(!seen.some(e=>e.uid===gone.uid))
})

test('a ride begins on the tram where the map shows it, also a late one',()=>{
  const {table,q,clock}=jam(),onward=new Onward(table,clock,q),then=clock+12
  for(const shown of onward.at(then).filter(e=>e.key===key)){
    const g=new Session(table.routes,table,ground)
    g.start({mode:'walk',key,index:1,time:clock})
    const options=rideOptions({table,meters:0,seat:3,clock:then,traffic:[shown]},{entry:shown} as Parameters<typeof rideOptions>[1])
    assert.ok(options)
    g.start({...options,queue:onward.queue(then)})
    assert.equal(g.clock,then)
    assert.equal(g.controlled,shown.uid)
    assert.ok(Math.abs(g.train.s-shown.s)<.5,'boarded '+(g.train.s-shown.s)+' m away')
    for(const e of onward.at(then))if(e.uid!==shown.uid&&e.key===key){
      const now=g.traffic.find(t=>t.uid===e.uid)
      assert.ok(now&&Math.abs(now.s-e.s)<spacing,e.uid+' is elsewhere')
    }
  }
})

function page(reduced=false){
  const table=fixture(),g=new Session(table.routes,table,ground),moves:string[][]=[]
  g.start({mode:'walk',key,index:0,time:120})
  const pages={g,running:true,directions:[key,other].map(k=>({key:k,ride:true})),stage:{game:g,routes:table.routes,table},settings:{time:null,reduced},
    app:{today:{label:'',season:'winter'},bests:{}},
    map:{move:(cars:{uid:string;s:number}[])=>moves.push(cars.map(c=>c.uid+c.s.toFixed(2)))}}
  const trip=new Trip(pages as unknown as TripPages)
  return {trip,g,moves}
}
test('the map moves ten times a second and closing it leaves the trip at its moment',()=>{
  const {trip,g,moves}=page(),state=JSON.stringify(g.save())
  trip.begin()
  for(let i=0;i<120;i++)trip.tick(1/60)
  assert.ok(moves.length>=20&&moves.length<=21,moves.length+' pictures in two seconds')
  assert.notDeepEqual(moves[0],moves.at(-1))
  assert.ok(Math.abs(trip.time-122)<1e-6)
  assert.equal(g.clock,120)
  assert.equal(JSON.stringify(g.save()),state)
  trip.begin()
  assert.equal(trip.time,120)
})
test('the map stands still with reduced motion',()=>{
  const {trip,moves}=page(true)
  trip.begin()
  for(let i=0;i<120;i++)trip.tick(1/60)
  assert.equal(moves.length,0)
  assert.equal(trip.time,120)
})

test('Metro trains go on for the map and the paused trip does not',{skip:!geometryDir},()=>{
  const j=new MetroJourney(geometry([]).service,[])
  j.start({direction:0,index:0,mode:'ride',time:43200})
  const {clock}=j,s=j.train!.s,all=j.frames(0).length+j.frames(1).length
  assert.equal(j.onward(clock).length,all-1)
  const places=(at:number)=>j.onward(at).map(t=>t.line+' '+t.pose.x.toFixed(1)+' '+t.pose.z.toFixed(1))
  assert.notDeepEqual(places(clock+30),places(clock))
  assert.equal(j.clock,clock)
  assert.equal(j.train!.s,s)
})

test('Walk waits for the map once and only starts while the trip is open',async()=>{
  for(const leave of [false,true]){
    const table=fixture(),starts:string[]=[]
    const pages={type:'trip',stage:{game:{mode:'menu',key},table,routes:table.routes},directions:[{key}],settings:{time:null},
      app:{async start(){starts.push('walk')}},map:{entrances:()=>[]}}
    const trip=new Trip(pages as unknown as TripPages)
    const point={x:1,z:2}
    trip.form.spot={name:'Spot',note:'',point,lines:new Map(),from:'',search:Promise.resolve()}
    const button={dataset:{mode:'walk'}} as unknown as HTMLElement
    trip.act('launch',button)
    trip.act('launch',button)
    if(leave)pages.type='pause'
    await Promise.resolve()
    assert.deepEqual(starts,leave?[]:['walk'])
  }
})
