import assert from 'node:assert/strict'
import test from 'node:test'
import {Route,type Point,type Routes} from '../web/core/route.js'
import {Timetable,type Run,type Timings} from '../web/travel/service.js'
import {DutyTable} from '../web/travel/duties.js'
import {LiveService} from '../web/travel/live-service.js'
import {helsinkiTime} from '../web/travel/session.js'
import type {LiveTrip} from '../web/travel/live-trains.js'

// A loop with the airport in the middle, on a Tuesday afternoon.
const now=Date.parse('2026-12-22T14:40:00Z'),clock=helsinkiTime(new Date(now)),HOUR=3600
const names=['Helsinki','Pasila','Lentoasema','Pasila','Helsinki'],codes={Helsinki:'HKI',Pasila:'PSL',Lentoasema:'LEN'}
const stations=['HKI','PSL','LEN','PSL','HKI'],day=Math.floor(clock/86400)
const plan=(start:number):Timings=>({arrivals:[0,300,900,1500,1800].map(t=>start+t),departures:[0,300,960,1500,1800].map(t=>start+t)})
// These trains leave Helsinki this many seconds after the present.
const starts=[-600,0,600]
function fixture(){
  const length=8100,routes:Routes={'I-0':new Route('I-0',{length,first:50,last:8050,line:'I',vehicle:'sm5',
    points:Array.from({length:length+1},(_,i):Point=>[i,0,0]),speed:Array<number>(length+1).fill(120),
    stops:[50,2050,4050,6050,8050].map((s,i)=>({s,side:1 as const,name:names[i]}))})}
  const table=new Timetable(routes,{week:'2026-12-21',routes:{'I-0':starts.map((start,i)=>({
    date:'2026-12-'+(21+day),trip_id:'t'+i,...plan(clock+start-day*86400)}))}})
  return {table,service:new LiveService(table,codes,'LEN'),runs:[...table.runs['I-0'][day]].sort((a,b)=>a.arrive[0]-b.arrive[0])}
}
const moments=(t:Timings):Timings=>({arrivals:t.arrivals.map(s=>now+s*1e3),departures:t.departures.map(s=>now+s*1e3)})
function trip(start:number,late=0,more:Partial<LiveTrip>={}):LiveTrip{
  const scheduled=moments(plan(start)),expected=moments(plan(start+late))
  return {line:'I',number:1000+start,stations,scheduled,expected,cancelled:false,tracks:['1','1'],...more}
}
const scene=(more:Partial<Parameters<LiveService['update']>[2]>={})=>({seen:()=>false,own:()=>false,local:()=>undefined,...more})
const place=(table:Timetable,run:Run,time:number)=>table.at(time).find(t=>t.uid===run.uid)?.s
const all=starts.map(s=>trip(s))

test('out of sight, trains run as late as the real ones and cancelled ones stay away',()=>{
  const {table,service,runs}=fixture(),before=runs.map(r=>[...r.depart])
  service.update(clock,[trip(-600,120),trip(0,0,{cancelled:true}),trip(600)],scene())
  assert.deepEqual(runs[0].depart.map((t,i)=>t-before[0][i]),[120,120,120,120,120])
  assert.deepEqual(runs.map(r=>!!r.absent),[false,true,false])
  assert.equal(place(table,runs[1],clock+100),undefined)
  assert.deepEqual(table.next('I-0',1,clock,1).map(d=>d.run),[runs[2]])
  // Without news the stored timetable comes back exactly.
  service.update(clock+5,null,scene())
  assert.deepEqual(runs.map(r=>r.depart),before)
  assert.deepEqual(runs.map(r=>!!r.absent),[false,false,false])
})

test('a train that the answer lacks stays away, and a train we lack runs',()=>{
  const {table,service,runs}=fixture()
  service.update(clock,[trip(-600),trip(600),trip(-300)],scene())
  assert.equal(runs[1].absent,true)
  const extra=table.at(clock+30).find(t=>t.uid.startsWith('live-'))
  assert.ok(extra&&extra.s>50)
  service.update(clock+60,[trip(-600),trip(600),trip(-300)],scene())
  assert.equal(table.at(clock+60).filter(t=>t.uid.startsWith('live-')).length,1)
  // An empty answer, or one with other lines only, changes nothing.
  const other=fixture()
  other.service.update(clock,[],scene())
  other.service.update(clock+60,[trip(0,0,{line:'K'})],scene())
  assert.ok(other.runs.every(r=>!r.absent))
})

for(const late of [240,-60])test('news never moves a train in view, '+late+' s',()=>{
  const {table,service,runs:[run]}=fixture(),begin=clock-600
  // The same news arrives at every moment of the trip, at stops, between them and while doors close.
  for(let t=begin+1;t<begin+1790;t+=7){
    const fresh=fixture()
    fresh.service.update(t-1,all,scene({seen:()=>true}))
    const [train]=fresh.runs,before=place(fresh.table,train,t),later=place(table,run,t+1)
    assert.ok(before!==undefined&&later!==undefined)
    fresh.service.update(t,[trip(-600,late),trip(0),trip(600)],scene({seen:()=>true}))
    assert.equal(place(fresh.table,train,t),before,'at '+(t-begin))
    let last=before
    for(let after=t+.5;after<t+90;after+=.5){
      const s=place(fresh.table,train,after)
      if(s===undefined)break
      assert.ok(s>=last-1e-6&&s-last<20,'at '+(after-begin))
      last=s
    }
  }
  service.update(clock,null,scene())
})

test('a cancelled train in view goes on until nobody sees it',()=>{
  const {table,service,runs:[run]}=fixture(),gone=[trip(-600,0,{cancelled:true}),trip(0),trip(600)]
  service.update(clock-1,all,scene({seen:()=>true}))
  service.update(clock,gone,scene({seen:()=>true}))
  assert.ok(place(table,run,clock)!==undefined)
  service.update(clock+6,gone,scene())
  assert.equal(place(table,run,clock+6),undefined)
  // It does not appear out of nothing either.
  service.update(clock+12,all,scene({seen:()=>true}))
  assert.equal(place(table,run,clock+12),undefined)
  service.update(clock+18,all,scene())
  assert.ok(place(table,run,clock+18)!==undefined)
})

test("the player's own train keeps its timetable, even over a jump",()=>{
  const {service,runs}=fixture(),before=[...runs[0].depart],late=[trip(-600,300),trip(0,300),trip(600)]
  service.update(clock,late,scene({own:uid=>uid===runs[0].uid}))
  assert.deepEqual(runs[0].depart,before)
  assert.ok(runs[1].depart[1]>before[1]+600)
  service.update(clock+HOUR/4,[],scene({own:uid=>uid===runs[0].uid}))
  assert.deepEqual(runs[0].depart,before)
})

// One train all day: K to Helsinki, round the loop as I and then as P, and north again as K.
const north=1500,FIRST=-600
function chain(){
  const at=(key:string,stops:number[],named:string[],length:number,line:string,platform:readonly [string,string],more:object={})=>new Route(key,{length,
    first:stops[0],last:stops[stops.length-1],line,vehicle:'sm5',points:Array.from({length:length+1},(_,i):Point=>[i,0,0]),
    speed:Array<number>(length+1).fill(120),stops:stops.map((s,i)=>({s,side:1 as const,name:named[i],
      ...i?i===stops.length-1&&{platform:platform[1]}:{platform:platform[0]}})),...more})
  const ring=[50,2050,4050,6050,8050],short=[50,4050]
  const routes:Routes={'K-1':at('K-1',short,['Kerava','Helsinki'],4100,'K',['1','3']),
    'I-0':at('I-0',ring,names,8100,'I',['3','18']),'I-0b':at('I-0b',ring,names,8100,'I',['4','19'],{of:'I-0'}),
    'P-0':at('P-0',ring,names,8100,'P',['18','1']),'K-0':at('K-0',short,['Helsinki','Kerava'],4100,'K',['1','1'])}
  const date='2026-12-'+(21+day),begin=clock-day*86400+FIRST
  const run=(trip_id:string,times:Timings,next?:string)=>({date,trip_id,...times,...next&&{next:date+'/'+next}})
  const line=(start:number):Timings=>({arrivals:[start,start+300],departures:[start,start+300]})
  const table=new DutyTable(routes,{week:'2026-12-21',routes:{'K-1':[run('a',line(begin-600),'I-0b/b')],'I-0':[],
    'I-0b':[run('b',plan(begin),'P-0/c')],'P-0':[run('c',plan(begin+2100),'K-0/d')],'K-0':[run('d',line(begin+north+2700))]}},{})
  const [a,b,c,d]=['K-1/a','I-0b/b','P-0/c','K-0/d'].map(id=>table.byId.get(date+'/'+id)!)
  return {table,service:new LiveService(table,codes,'LEN'),a,b,c,d}
}
const loops=(late:[i:number,p:number],i:Partial<LiveTrip>={},p:Partial<LiveTrip>={})=>
  [trip(FIRST,late[0],{number:1,...i}),trip(FIRST+2100,late[1],{number:2,line:'P',...p})]
const times=({a,b,c,d}:ReturnType<typeof chain>)=>structuredClone([a,b,c,d].map(r=>[r.arrive,r.depart,r.previousId,r.vehicle,r.next?.uid]))
const trains=(table:DutyTable,time:number)=>table.at(time).map(e=>e.run.uid.slice(11)+' '+e.uid)

test('a delay passes on to the next runs of the same train, on other lines too',()=>{
  const city=chain(),{table,service,a,b,c,d}=city,before=times(city)
  service.update(clock,loops([600,0]),scene())
  assert.equal(b.arrive[0],a.arrive[1])
  assert.equal(a.depart[1],b.depart[0])
  // It turns at once, so P leaves late although nobody said so, and K still waits for its time.
  assert.equal(c.arrive[0],b.arrive[4])
  assert.equal(c.depart[0],b.arrive[4]+120)
  assert.equal(b.depart[4],c.depart[0])
  assert.equal(d.depart[0],before[3][1]?.[0])
  assert.equal(d.arrive[0],c.arrive[4])
  service.update(clock+5,loops([600,1200]),scene())
  assert.equal(d.depart[0],c.arrive[4]+120)
  // It is one train all the time, and never in two places.
  for(let t=clock-1190;t<clock+north+4000;t+=10)assert.ok(table.at(t).length<=1,'at '+(t-clock))
  service.update(clock+10,null,scene())
  service.update(clock+15,null,scene())
  assert.deepEqual(times(city),before)
})

test('a run whose train was cancelled before it starts at the platform by itself',()=>{
  const city=chain(),{table,service,a,b,c,d}=city,before=times(city)
  service.update(clock,loops([0,0],{cancelled:true}),scene())
  assert.equal(b.absent,true)
  assert.deepEqual([a.next,c.previousId,c.vehicle,d.vehicle],[undefined,undefined,c.uid,c.uid])
  assert.equal(c.arrive[0],c.depart[0]-180)
  assert.equal(a.depart[1],a.arrive[1]+38)
  assert.deepEqual(trains(table,clock+FIRST+2000),[c.uid.slice(11)+' '+c.uid])
  service.update(clock+5,loops([0,0],{},{cancelled:true}),scene())
  assert.deepEqual([b.next,c.absent,d.previousId,d.absent],[undefined,true,undefined,false])
  assert.equal(b.previousId,a.uid)
  service.update(clock+10,null,scene())
  service.update(clock+15,null,scene())
  assert.deepEqual(times(city),before)
})

test('a train cancelled for a part of its way runs the other part',()=>{
  const city=chain(),{table,service,b,c}=city,before=times(city),half=loops([0,0],{part:[0,2]})
  const airport=b.depart[2]+day*86400
  service.update(clock,half,scene())
  assert.equal(b.absent,false)
  assert.equal(c.previousId,undefined)
  assert.equal(table.next('I-0',1,clock+FIRST,1).length,1)
  assert.equal(table.next('I-0',2,clock+FIRST,1).length,0)
  // Somebody watches it at the airport, so it goes away later.
  service.update(airport+2,half,scene({seen:()=>true}))
  assert.equal(b.absent,true,'a jump')
  service.update(airport-20,half,scene())
  for(let t=airport-20;t<airport+20;t+=5)service.update(t,half,scene({seen:()=>true}))
  assert.equal(b.absent,false)
  service.update(airport+25,half,scene())
  assert.equal(b.absent,true)
  service.update(clock,null,scene())
  service.update(clock+5,null,scene())
  assert.deepEqual(times(city),before)
  // The other half begins at the airport and hands over to P.
  const rest=loops([0,0],{part:[2,4]})
  service.update(clock+FIRST+100,rest,scene())
  assert.equal(b.absent,true)
  service.update(airport-200,rest,scene())
  assert.equal(b.absent,false)
  assert.equal(c.previousId,b.uid)
})

test('a train we lack takes the tracks of the real one',()=>{
  const {table,service}=chain()
  service.update(clock,[...loops([0,0]),trip(-300,0,{number:9,tracks:['4','19']}),trip(300,0,{number:10,tracks:['3','18']})],scene())
  assert.deepEqual([...table.byId.values()].filter(r=>r.uid.startsWith('live')).map(r=>r.key),['I-0b','I-0'])
})

test('nothing in the chain jumps while somebody watches, whatever the news',()=>{
  const news=[loops([0,0]),loops([400,0]),loops([0,0],{cancelled:true}),loops([0,300],{part:[0,2]}),loops([-60,0],{},{cancelled:true}),null]
  const {table,service,a}=chain(),seen=scene({seen:()=>true}),from=clock+FIRST-600
  let last:number|undefined,key=''
  service.update(from,news[0],seen)
  for(let t=from+1;t<a.arrive[0]+day*86400+7000;t++){
    service.update(t,news[Math.floor(t/37)%news.length],seen)
    const [train,...more]=table.at(t).filter(e=>e.run.uid.slice(11,12)!=='l')
    assert.equal(more.length,0,'one train at '+(t-clock))
    if(!train){last=undefined;continue}
    if(train.key===key&&last!==undefined)assert.ok(train.s>=last-1e-6&&train.s-last<40,'at '+(t-clock)+' '+key)
    last=train.s
    key=train.key
  }
})

test("the player's own train keeps its next runs too",()=>{
  const city=chain(),before=times(city)
  city.service.update(clock,loops([600,0],{},{cancelled:true}),scene({own:uid=>uid===city.b.vehicle}))
  assert.deepEqual(times(city),before)
})
