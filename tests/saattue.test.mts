import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Route,routesFrom,type Routes,type Point} from '../web/core/route.js'
import {Timetable} from '../web/travel/service.js'
import {DutyTable,dutyRoutes} from '../web/travel/duties.js'
import {Separation,drive,spacing,type Car} from '../web/travel/separation.js'
import {Cab} from '../web/travel/drive.js'
import {createSharing} from '../web/travel/sharing/index.js'

const a='11-0',b='13-0',c='12-1',opposite='11-1',week='2026-12-14'
const offset: Record<string,number>={[a]:0,[b]:500,[c]:200,[opposite]:0}
const span=(owner: string,other: string)=>({owner,other,knots:[300,900].map(s=>[s+offset[owner],s+offset[other]])})
function fixture(order=[a,b,opposite],delay=0){
  const routes: Routes={},source: {week: string; routes: Record<string,{date: string; trip_id: string; arrivals: number[]; departures: number[]}[]>}={week,routes:{}}
  for(const key of order){
    const first=25+offset[key],last=first+1000,length=last+25
    routes[key]=new Route(key,{first,last,length,
      points:Array.from({length:length+1},(_,x): Point=>[x,0,0]),speed:Array(length+1).fill(45),
      stops:[{s:first,side:1},{s:last,side:1,code:'H0606'}]})
    const t=100+(key===a?delay:0)
    source.routes[key]=[{date:week,trip_id:key,arrivals:[t,t+100],departures:[t,t+100]}]
  }
  return Object.assign(new Timetable(routes,source),{sharing:createSharing({version:1,spans:[span(a,b),span(a,c),span(b,c)]})})
}
const s=(e: Car)=>e.s-offset[e.key]
for(const hz of [15,60])test('simultaneous merge at '+hz+' Hz, queue, restore and release',()=>{
  const table=fixture(hz===15?[a,b,opposite]:[opposite,b,a])
  let q=new Separation(table,95)
  const parked={key:c,s:875,parked:true}
  for(let i=0;i<=90*hz;i++){
    const time=95+i/hz,rows=q.at(time,parked)
    assert.equal(rows.length,3)
    const lead=rows.find(e=>e.key===a),rear=rows.find(e=>e.key===b)
    assert(lead&&rear)
    if(s(rear)>=300)assert.ok(s(lead)-s(rear)>=spacing-1e-5)
    assert.ok(s(lead)<=675-spacing+1e-5)
    assert.equal(rows.find(e=>e.key===opposite)?.s,table.charts[opposite].sample(table.runs[opposite][0][0],time).s)
  }
  const queue=q.at(280,parked)
  assert.equal(queue.length,2)
  for(const [i,key] of [a,b].entries()){
    const e=queue.find(e=>e.key===key)
    assert(e)
    assert.ok(Math.abs(s(e)-(675-(i+1)*spacing))<.01)
    assert.equal(e.speed,0)
    assert.equal(e.doors,0)
  }
  q=new Separation(table,280,JSON.parse(JSON.stringify(q.save())))
  assert.deepEqual(q.at(280,parked).map(s).sort(),queue.map(s).sort())
  assert.ok(q.at(300).every(e=>s(e)>650))
  assert.equal(q.at(450).length,0)
})

test('interpolate physical stations, protect tails and let a clear branch pass',()=>{
  const table=fixture(),cab=new Cab(table.routes[a],350)
  table.sharing=createSharing({version:1,spans:[{owner:a,other:b,knots:[[300,800],[500,1001],[900,1401]]}]})
  const q=new Separation(table,95)
  const gap=(x: number,y: number,d=1)=>q.project({key:a,s:x},{key:b,s:y},d)
  assert.equal(gap(350,1001),150)
  assert.equal(gap(890,1411),20)
  assert.equal(gap(890,1450),Infinity)
  assert.equal(gap(240,750),Infinity)
  assert.equal(gap(240,790),60)
  assert.equal(gap(600,1001,-1),-100)
  for(let i=0;i<6000;i++)drive(cab,1/120,{power:1},[{key:b,s:1001,parked:true}],q.project)
  assert.ok(Math.abs(cab.s-461)<.1)
})

test('a late car absorbs delay during a scheduled hold as the following line catches up',()=>{
  const table=fixture([b,a],55),run=table.runs[b][0][0]
  run.arrive[1]=table.charts[b].layover(run,400,new Map())
  run.depart[1]=run.arrive[1]+38
  assert.ok(run.layover)
  const q=new Separation(table,95)
  q.at(95,{key:b,s:1150})
  q.at(180,{key:b,s:1150})
  assert.ok(q.held.has(run.uid))
  const rows=q.at(330)
  assert.equal(rows.length,2)
  const lead=rows.find(e=>e.key===b),rear=rows.find(e=>e.key===a)
  assert(lead&&rear)
  assert.equal(lead.local,330)
  assert.equal(s(lead),905)
  assert.ok(Math.abs(s(rear)-866)<.01)
  assert.equal(rear.doors,0)
  assert.equal(q.at(401).find(e=>e.key===b)?.stop,1)
  assert.equal(q.at(550).length,0)
})

const read=(file: string|URL)=>JSON.parse(gunzipSync(readFileSync(file)).toString())
const city=new URL('../web/city/',import.meta.url)
const file=process.env.SAATTUE_PATHS??new URL('paths.rc',city)
const paths=existsSync(file)?read(file):null
test('expanded city, both shared corridors in both directions',{
  skip:!paths?.routes['11-0']||!existsSync(new URL('service.rc',city))
},()=>{
  const routes=dutyRoutes(routesFrom(paths),paths.turns)
  const table=Object.assign(new DutyTable(routes,read(new URL('service.rc',city)),paths.turns),{sharing:createSharing(paths.sharing)})
  for(const [owner,other] of [['12-0','11-1'],['12-1','11-0'],['13-0','11-0'],['13-1','11-1']]){
    const knots=table.sharing.ranges(owner,other).find(k=>k.at(-1)![0]-k[0][0]>2000)
    assert.ok(knots,owner+' / '+other)
    const s=(knots.at(-1)![0]+knots[0][0])/2
    const own={key:owner,s},target=table.sharing.map(owner,other,s)
    const run=table.runs[other][0].find(r=>r.start>32000)
    assert(run&&target!==null)
    let lo=run.start,hi=run.arrive.at(-1)!
    for(let i=0;i<32;i++){
      const mid=(lo+hi)/2
      if(table.charts[other].sample(run,mid).s<target)lo=mid
      else hi=mid
    }
    const q=new Separation(table,lo-70)
    q.at(lo-70,own)
    const car=(t: number)=>q.at(t,t<=hi+60?own:null).find(e=>e.uid===run.vehicle)
    const held=car(hi+60)
    assert(held)
    assert.equal(held.key,other)
    assert.ok(held.s<=target-spacing+.01&&held.speed===0,owner+' / '+other)
    assert.equal(held.doors,0)
    assert.ok(car(hi+150)!.s>held.s)
  }
  const q=new Separation(table,27000)
  for(let time=27000;time<=30600;time+=.5){
    const cars=q.at(time)
    assert.equal(new Set(cars.map(e=>e.uid)).size,cars.length)
    for(const lead of cars)for(const rear of cars){
      if(lead===rear)continue
      const x=lead.key===rear.key?lead.s:table.sharing.map(lead.key,rear.key,lead.s)
      if(x!==null&&x>=rear.s)assert.ok(x-rear.s>=spacing-.05,
        [time,lead.uid,rear.uid,x-rear.s].join(' '))
    }
  }
})
