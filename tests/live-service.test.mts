import assert from 'node:assert/strict'
import test from 'node:test'
import {Route,type Point,type Routes} from '../web/core/route.js'
import {Timetable,type Run,type Timings} from '../web/travel/service.js'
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
  return {line:'I',number:1000+start,stations,scheduled,expected,cancelled:false,...more}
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
