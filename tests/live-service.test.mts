import assert from 'node:assert/strict'
import test from 'node:test'
import {Route,type Point,type Routes} from '../web/core/route.js'
import {Timetable,type Run,type Timings} from '../web/travel/service.js'
import {DutyTable} from '../web/travel/duties.js'
import {createSharing} from '../web/travel/sharing/index.js'
import {Separation} from '../web/travel/separation.js'
import {LiveService} from '../web/travel/live-service.js'
import {helsinkiTime} from '../web/travel/session.js'
import {stationCodes} from '../web/travel/live-stations.js'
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
  return {table,service:new LiveService(table,codes),runs:[...table.runs['I-0'][day]].sort((a,b)=>a.arrive[0]-b.arrive[0])}
}
const moments=(t:Timings):Timings=>({arrivals:t.arrivals.map(s=>now+s*1e3),departures:t.departures.map(s=>now+s*1e3)})
function trip(start:number,late=0,more:Partial<LiveTrip>={}):LiveTrip{
  const scheduled=moments(plan(start)),expected=moments(plan(start+late))
  return {line:'I',number:1000+start,stations,scheduled,expected,cancelled:false,tracks:['1','','','','1'],...more}
}
const scene=(more:Partial<Parameters<LiveService['update']>[2]>={})=>({seen:()=>false,own:()=>false,local:()=>undefined,...more})
const place=(table:Timetable,run:Run,time:number)=>table.at(time).find(t=>t.uid===run.uid)?.s
const all=starts.map(s=>trip(s))
// Trains of another line, so that the answer covers more than an hour.
const wide=[-4500,4500].map(s=>trip(s,0,{line:'X'}))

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
  service.update(clock,[trip(-600),trip(600),trip(-300),...wide],scene())
  assert.equal(runs[1].absent,true)
  const extra=table.at(clock+30).find(t=>t.uid.startsWith('live-'))
  assert.ok(extra&&extra.s>50)
  service.update(clock+60,[trip(-600),trip(600),trip(-300),...wide],scene())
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
  return {table,service:new LiveService(table,codes),a,b,c,d}
}
const loops=(late:[i:number,p:number],i:Partial<LiveTrip>={},p:Partial<LiveTrip>={})=>
  [trip(FIRST,late[0],{number:1,...i}),trip(FIRST+2100,late[1],{number:2,line:'P',...p})]
const times=({a,b,c,d}:ReturnType<typeof chain>)=>structuredClone([a,b,c,d].map(r=>[r.arrive,r.depart,r.previousId,r.vehicle,r.next?.uid]))
const trains=(table:DutyTable,time:number)=>table.at(time).map(e=>e.run.uid.slice(11)+' '+e.uid)

test('a train that joins the line where a late one stands waits until that place is free',()=>{
  const {table,runs}=fixture(),[late,joins]=runs,at=late.depart[1]
  // Both would leave Pasila at the same moment, the second one after a cancelled start.
  Object.assign(joins,{arrive:[...late.arrive],depart:[...late.depart],part:[2,4],live:true})
  late.live=true
  table.changed(joins)
  const offset=day*86400,trains=new Separation(Object.assign(table,{sharing:createSharing()}),offset+at-60)
  let near=Infinity
  for(let t=at-60;t<at+1200;t+=.5){
    const on=trains.at(offset+t,null,null),[a,b]=[late,joins].map(r=>on.find(e=>e.run.uid===r.uid))
    if(a&&b)near=Math.min(near,Math.abs(a.s-b.s))
    if(t===at+1000)assert.ok(a&&b&&a.s>4000&&b.s>4000)
  }
  assert.ok(near>=79,`${near} m apart`)
})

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
  service.update(clock,[...loops([0,0]),trip(-300,0,{number:9,tracks:['4','','','','19']}),trip(300,0,{number:10,tracks:['3','','','','18']})],scene())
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

// Late on Monday evening: a U that goes on past Kauklahti, and an InterCity that turns at Helsinki.
const late=Date.parse('2026-12-21T21:40:00Z'),evening=helsinkiTime(new Date(late))
const long={'U-0':['Helsinki','Pasila','Kauklahti'],'U-0x':['Kauklahti','Masala'],'N51-1':['Oulu','Tikkurila','Pasila','Helsinki'],
  'N32-0':['Helsinki','Pasila','Tikkurila','Oulu']}
const coastCodes={...codes,Kauklahti:'KLH',Tikkurila:'TKL'}
const times4=(start:number,...minutes:number[]):Timings=>({arrivals:minutes.map(m=>start+m*60),departures:minutes.map(m=>start+m*60)})
function coast(){
  const route=(key:keyof typeof long,line:string,edge:number,more:object)=>{
    const named=long[key],stops=named.map((name,i)=>({s:400+i*3000,side:1 as const,name,...i===edge?{edge:true}:{platform:String(8+i)}}))
    const length=stops[stops.length-1].s+400
    return new Route(key,{length,first:400,last:length-400,line,vehicle:'sm5',stops,speed:Array<number>(length+1).fill(120),
      points:Array.from({length:length+1},(_,i):Point=>[i,0,0]),...more})
  }
  const routes:Routes={'U-0':route('U-0','U',-1,{}),'U-0x':route('U-0x','U',1,{passing:true}),
    'N51-1':route('N51-1','IC',0,{far:true,passing:true}),'N32-0':route('N32-0','IC',3,{far:true,passing:true})}
  const date='2026-12-21',from=evening
  const table=new DutyTable(routes,{week:date,routes:{
    'U-0':[{date,trip_id:'u',...times4(from,0,5,27),next:date+'/U-0x/u',through:true}],
    'U-0x':[{date,trip_id:'u',...times4(from,27,31)}],
    'N51-1':[{date,trip_id:'28',...times4(from,2,5,13,19),name:'IC 28',town:['Oulu','Uleåborg'],cars:'Edo CEd Ed Sr2',length:99,next:date+'/N32-0/29'}],
    'N32-0':[{date,trip_id:'29',...times4(from,45,50,59,63),name:'IC 29',town:['Oulu','Uleåborg'],cars:'Sr2 Ed CEd Edo',length:99}]}},{})
  const [u,x,into,out]=['U-0/u','U-0x/u','N51-1/28','N32-0/29'].map(id=>table.byId.get(date+'/'+id)!)
  return {table,service:new LiveService(table,coastCodes),u,x,into,out}
}
function real(line:string,number:number,stations:string[],minutes:number[],delay=0,more:Partial<LiveTrip>={}):LiveTrip{
  const at=(m:number)=>late+m*60e3,plan={arrivals:minutes.map(at),departures:minutes.map(at)}
  return {line,number,...line?{}:{name:'IC '+number},stations,scheduled:plan,cancelled:false,tracks:stations.map(()=>'1'),
    expected:{arrivals:minutes.map(m=>at(m+delay)),departures:minutes.map(m=>at(m+delay))},...more}
}
const uTrip=(delay=0,more:Partial<LiveTrip>={})=>real('U',8300,['HKI','PSL','KLH','MAS','KKN'],[0,5,27,31,40],delay,more)
const ic28=(delay=0,more={})=>real('',28,['OL','TPE','TKL','PSL','HKI'],[-300,-90,5,13,19],delay,more)
const ic29=(delay=0,more={})=>real('',29,['HKI','PSL','TKL','OL'],[45,50,59,400],delay,more)
const others=[-60,120].map(m=>real('X',1,['PSL','HKI'],[m,m+5]))
const shifted=(run:Run,plan:readonly number[])=>run.arrive.map((t,i)=>Math.round((t-plan[i])/60))

test('a train keeps its delay past Kauklahti, and past midnight',()=>{
  const {table,service,u,x}=coast(),[first,second]=[[...u.arrive],[...x.arrive]]
  service.update(evening,[uTrip(15),...others],scene())
  assert.deepEqual(shifted(u,first),[15,15,15])
  assert.deepEqual(shifted(x,second),[15,15])
  assert.equal(u.next,x)
  // It is past midnight by the time that the train gets to Kauklahti.
  const there=evening+42*60+20
  assert.equal(Math.floor(there/86400),Math.floor(evening/86400)+1)
  assert.deepEqual(table.at(there).filter(e=>e.key[0]==='U').map(e=>e.uid),[u.uid])
  service.update(there,[uTrip(15),...others],scene())
  assert.deepEqual(shifted(x,second),[15,15])
})

test('a trip that ends at Kauklahti or is cancelled leaves out the way after it',()=>{
  const {service,u,x}=coast()
  service.update(evening,[uTrip(0,{part:[0,2]}),...others],scene())
  assert.deepEqual([u.absent??false,x.absent],[false,true])
  service.update(evening+5,[uTrip(0,{cancelled:true}),...others],scene())
  assert.deepEqual([u.absent,x.absent],[true,true])
  // An answer without any train of a line says nothing about it.
  const other=coast()
  other.service.update(evening,others,scene())
  assert.ok(!other.u.absent&&!other.into.absent)
})

test('a train that we lack runs on both sides of Kauklahti as one',()=>{
  const {table,service}=coast()
  const extra=real('U',8302,['HKI','PSL','KLH','MAS','KKN'],[10,15,37,41,50])
  service.update(evening,[uTrip(),extra,...others],scene())
  const runs=[...table.byId.values()].filter(r=>r.uid.startsWith('live-'))
  assert.deepEqual(runs.map(r=>r.key),['U-0','U-0x'])
  assert.equal(runs[0].next,runs[1])
  for(let m=9;m<39;m++)assert.equal(table.at(evening+m*60).filter(e=>e.uid===runs[0].uid).length,1,'at '+m)
  service.update(evening+20*60,null,scene())
  assert.ok(runs.every(r=>r.absent))
})

test('a late InterCity takes its next run with it, and has its real carriages out of sight only',()=>{
  const {table,service,into,out}=coast(),[first,second]=[[...into.arrive],[...out.depart]]
  const today=new Map([[28,{cars:'Edo CEd ERd Ed Ed Sr3',length:152}],[29,{cars:'Sr3 Ed CEd Edo',length:99}]])
  const news=[ic28(40),ic29(),...others]
  service.update(evening,news,scene({seen:()=>true,carriages:today}))
  // The first news places every train.
  assert.deepEqual(shifted(into,first),[40,40,40,40])
  assert.equal(into.trip.cars,'Edo CEd ERd Ed Ed Sr3')
  // The same train goes back, seen from its other end.
  assert.deepEqual([out.trip.cars,out.trip.length],['Sr3 Ed Ed ERd CEd Edo',152])
  assert.equal(out.depart[0],into.arrive[3]+120)
  assert.ok(out.depart[0]>second[0]+15*60)
  assert.equal(out.trip.town?.[0],'Oulu')
  // Nothing is coupled in front of somebody.
  service.update(evening+43*60,news,scene({carriages:today}))
  const change=new Map([[28,{cars:'Edo Sr1',length:46}]])
  service.update(evening+43*60+5,[...news],scene({seen:()=>true,carriages:change}))
  assert.equal(into.trip.cars,'Edo CEd ERd Ed Ed Sr3')
  service.update(evening+44*60,null,scene())
  service.update(evening+50*60,null,scene())
  assert.deepEqual([into.arrive,out.depart,into.trip.cars,out.trip.cars],[first,second,'Edo CEd Ed Sr2','Sr2 Ed CEd Edo'])
  assert.equal(table.byId.size,4)
})

test('a cancelled InterCity stays away, and the next one starts at its platform',()=>{
  const {service,into,out}=coast()
  service.update(evening,[ic28(0,{cancelled:true}),ic29(),...others],scene())
  assert.equal(into.absent,true)
  assert.equal(out.previousId,undefined)
  assert.equal(out.arrive[0],out.depart[0]-180)
})

// Night trains load cars beside the main line at Pasila, before or after they stop at the station.
const LOADER='Pasila autojuna-asema'
/** A city without night trains in its timetable. A train may stand on track 9 at Helsinki, and track 10 is free. */
function night(standing=false){
  const lines={'N61-1':['Imatra','Tikkurila','Pasila','Helsinki'],'M61-1':['Rovaniemi','Tikkurila',LOADER,'Pasila','Helsinki'],
    'N32-0':['Helsinki','Pasila','Tikkurila','Rovaniemi'],'M62-0':['Helsinki','Pasila',LOADER,'Tikkurila','Kemijärvi']}
  const spare:Record<string,string[]>=standing?{'M61-1b':lines['M61-1'],'M62-0b':lines['M62-0']}:{}
  const routes:Routes=Object.fromEntries(Object.entries({...lines,...spare}).map(([key,names])=>{
    const edge=key[4]==='1'?0:names.length-1,stops=names.map((name,i)=>({s:400+i*3000,side:1 as const,name,
      ...i===edge?{edge:true}:name===LOADER?{closed:true}:{platform:key.endsWith('b')?'10':'9'}}))
    const length=stops[stops.length-1].s+400
    return [key,new Route(key,{length,first:400,last:length-400,line:'PYO',vehicle:'sm5',stops,speed:Array<number>(length+1).fill(120),
      points:Array.from({length:length+1},(_,i):Point=>[i,0,0]),far:true,passing:true,...key.endsWith('b')?{of:key.slice(0,-1)}:{}})]
  }))
  const week='2026-12-21',runs:Record<string,object[]>=Object.fromEntries(Object.keys(routes).map(key=>[key,[]]))
  if(standing)runs['N32-0']=[{date:week,trip_id:'155',...times4(evening,60,65,80,90),ready:7200,name:'IC 155'}]
  const table=new DutyTable(routes,{week,routes:runs},{})
  return {table,service:new LiveService(table,{...stationCodes})}
}
const south=['ROI','TKL','PSLT','PSL','HKI'],northward=['HKI','PSL','PSLT','TKL','KJÄ']
for(const [way,stations,minutes,key] of [
  ['into Helsinki',south,[-600,0,14,34,42],'M61-1'],['out of Helsinki',northward,[0,5,11,45,700],'M62-0']] as const)
  test('a night train that we lack loads its cars beside the main line, '+way,()=>{
    const {table,service}=night(),loader=stations.indexOf('PSLT'),wait=20*60e3,more=real('',262,[...stations],[...minutes])
    for(const times of [more.scheduled,more.expected])times.departures=times.departures.map((t,i)=>i===loader?t+wait:t)
    service.update(evening,[more,...others],scene())
    const [run,...rest]=[...table.byId.values()]
    assert.deepEqual([run.key,rest.length],[key,0])
    // It stands there from its real arrival until it really leaves, and only there.
    const at=(m:number)=>table.at(evening+m*60).find(e=>e.uid===run.uid)
    for(const m of [1,10,19])assert.equal(at(minutes[loader]+m)?.stop,loader,'after '+m)
    assert.notEqual(at(minutes[loader]+21)?.stop,loader)
  })
test('a train that we lack does not take the platform of another one',()=>{
  // The city has no way to track 7. On track 9 stands one of our trains that has left in reality.
  for(const track of ['7','9'])for(const [stations,minutes,key] of [[south,[-600,0,14,34,42],'M61-1b'],[northward,[5,10,16,50,700],'M62-0b']] as const){
    const {table,service}=night(true),before=new Set(table.byId.keys())
    service.update(evening,[real('',262,[...stations],[...minutes],0,{tracks:stations.map(()=>track)}),...others],scene())
    assert.deepEqual([...table.byId].filter(([id])=>!before.has(id)).map(([,r])=>r.key),[key])
  }
})
test('a night train that we lack and that loads no cars keeps to the main line',()=>{
  for(const [stations,minutes,key] of [[south,[-600,0,14,14,20],'N61-1'],[northward,[0,5,18,18,700],'N32-0']] as const){
    const {table,service}=night(),without=<T,>(all:readonly T[])=>all.filter((_,i)=>stations[i]!=='PSLT')
    service.update(evening,[real('',262,without(stations),without(minutes)),...others],scene())
    assert.deepEqual([...table.byId.values()].map(r=>r.key),[key])
  }
})

test('Pasila knows every train, and the airport only its own',()=>{
  const far=coast().service,ring=fixture().service
  assert.deepEqual([far.hub(3000,100),far.hub(3000,5000),far.far],['PSL',undefined,true])
  assert.deepEqual([ring.hub(3000,100),ring.far],['LEN',false])
})
