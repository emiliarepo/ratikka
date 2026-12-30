import test from 'node:test'
import assert from 'node:assert/strict'
import {routesFrom,type Point} from '../web/core/route.js'
import {bodySections,DutyTable,surfaceRoutes} from '../web/travel/duties.js'
import {dutyDistance,Separation,type RoadTram,type TrafficEntry} from '../web/travel/separation.js'
import {RunningChart} from '../web/travel/service.js'
import {Session} from '../web/travel/session.js'
import {createSharing} from '../web/travel/sharing/index.js'
import {docking,shiftAt} from '../web/vehicles/commuter/coupling.js'
import {trains,type TrainStock} from '../web/vehicles/train-type.js'
import {lengths as x54Lengths} from '../web/vehicles/saloon/layout.js'
import {createClearance} from '../web/life/traffic/clearance.js'
import {overlaps} from '../web/life/traffic/index.js'
import {Flow,type Body} from '../web/life/traffic/flow/index.js'
import {Streets} from '../web/life/traffic/flow/streets.js'
import {build} from '../web/life/traffic/flow/net.js'
import type {Way} from '../web/life/traffic/flow/map.js'
import type {Site} from '../web/life/traffic/flow/lanes.js'

const date='2026-12-14'
const straight=(x:number,from:number,step:number,n:number)=>Array.from({length:n},(_,i):Point=>[x,0,from+i*step])
const stop=(name:string,platform:string,s:number,side:1|-1,code:string,deck?:[number,number])=>
  ({name,platform,s,side,code,...deck?{deck}:{}})

function buildNetwork(){
  const nTram=501,nRail=1501
  const tramSpeed=Array(nTram).fill(40),railSpeed=Array(nRail).fill(80)
  const deck:[number,number]=[160,160]
  const paths={version:1 as const,routes:{
    '6-0':{line:'6',destination:'Eiranranta',length:1000,first:40,last:940,points:straight(0,0,-2,nTram),speed:tramSpeed,
      stops:[stop('A','',40,1,'H1'),stop('B','',500,1,'H2'),stop('C','',940,1,'H3')]},
    '6-1':{line:'6',destination:'Arabia',length:1000,first:40,last:940,points:straight(4,-1000,2,nTram),speed:tramSpeed,
      stops:[stop('C','',40,1,'H3'),stop('B','',500,1,'H4'),stop('A','',940,1,'H1')]},
    '12-0':{line:'12',destination:'Töölö',length:1000,first:40,last:940,points:straight(0,0,-2,nTram),speed:tramSpeed,
      stops:[stop('A','',40,1,'H1'),stop('B','',500,1,'H2'),stop('D','',940,1,'H5')]},
    '12-1':{line:'12',destination:'Sörnäinen',length:1000,first:40,last:940,points:straight(4,-1000,2,nTram),speed:tramSpeed,
      stops:[stop('D','',40,1,'H5'),stop('B','',500,1,'H4'),stop('A','',940,1,'H1')]},
    'I-0':{vehicle:'sm5' as const,line:'I',destination:'Lentoasema',length:3000,first:42,last:2900,points:straight(30,0,-2,nRail),speed:railSpeed,
      stops:[stop('Helsinki','3',42,1,'R1',deck),stop('Pasila','1',1600,1,'R2',deck),stop('Malmi','1',2900,1,'R3',deck)]},
    'I-0b':{of:'I-0',length:3000,first:42,last:2900,start:{at:300,points:straight(36,0,-2,300),speed:Array(300).fill(80)},
      stops:[stop('Helsinki','4',42,1,'R1',deck),stop('Pasila','1',1600,1,'R2',deck),stop('Malmi','1',2900,1,'R3',deck)]},
    'K-1':{vehicle:'sm5' as const,line:'K',destination:'Helsinki',passing:true,length:3000,first:42,last:2958,points:straight(30,-3000,2,nRail),speed:railSpeed,
      stops:[{...stop('Kerava','',42,1,'',deck),edge:true},stop('Pasila','2',1400,-1,'R4',deck),stop('Helsinki','3',2958,-1,'R1',deck)]},
    'K-1b':{of:'K-1',length:3000,first:42,last:2958,end:{at:1200,points:straight(36,-598,2,300),speed:Array(300).fill(80)},
      stops:[{...stop('Kerava','',42,1,'',deck),edge:true},stop('Pasila','2',1400,-1,'R4',deck),stop('Helsinki','4',2958,-1,'R1',deck)]},
    'IC-0':{vehicle:'sm5' as const,far:true,line:'IC',destination:'Tampere',passing:true,length:3000,first:42,last:2900,points:straight(30,0,-2,nRail),speed:railSpeed,
      stops:[stop('Helsinki','3',42,1,'R1',deck),{...stop('Pasila','1',1600,1,'R2',deck),closed:true},{...stop('Malmi','1',2900,1,'R3',deck),edge:true}]},
  }}
  const turns={
    '6-0':{to:'6-1',reverse:false},'6-1':{to:'6-0',reverse:false},
    '12-0':{to:'12-1',reverse:false},'12-1':{to:'12-0',reverse:false},
  }
  const routes=surfaceRoutes(routesFrom(structuredClone(paths)),turns)
  const row=(trip_id:string,times:number[],more={})=>({date,trip_id,arrivals:times,departures:times,...more})
  const base=30000
  const service={week:date,routes:{
    '6-0':Array.from({length:6},(_,i)=>row('60-'+i,[base+i*30,base+i*30+65,base+i*30+130])),
    '6-1':Array.from({length:6},(_,i)=>row('61-'+i,[base+i*30+10,base+i*30+75,base+i*30+140])),
    '12-0':Array.from({length:6},(_,i)=>row('120-'+i,[base+i*30+5,base+i*30+70,base+i*30+135])),
    '12-1':Array.from({length:6},(_,i)=>row('121-'+i,[base+i*30+15,base+i*30+80,base+i*30+145])),
    'I-0':[row('i0-0',[base,base+100,base+200],{ready:120}),row('i0-1',[base+60,base+160,base+260],{ready:60})],
    'I-0b':[row('i0b-0',[base+30,base+130,base+230],{ready:120})],
    'K-1':[row('k1-0',[base-40,base+40,base+140]),row('k1-1',[base+20,base+100,base+200])],
    'K-1b':[row('k1b-0',[base-20,base+60,base+160])],
    'IC-0':[row('ic0-0',[base+15,base+110,base+210],{ready:90,length:210,cars:'Sr3 Ed Ed Edo'})],
  }}
  const meets:[string,string,number,number,number,number][]=[['I-0','K-1b',0,600,2400,3000]]
  const table=new DutyTable(routes,service,turns,meets)
  table.sharing=createSharing({
    version:1,
    spans:[
      {owner:'6-0',other:'12-0',knots:[[40,40],[600,600]]},
      {owner:'6-1',other:'12-1',knots:[[300,300],[940,940]]},
      {owner:'I-0',other:'IC-0',knots:[[42,42],[2900,2900]]},
    ],
    crossings:[['6-0','12-1',500,500]],
    meets,
  },routes)
  // Mark a couple of trains as coupled / live to exercise coupling + crossing paths.
  for(const run of table.byId.values()){
    if(run.key==='I-0'||run.key==='K-1b'){run.live=true;run.units=2;run.stock='sm5'}
    if(run.key==='I-0b'){run.units=3;run.stock='sm7'}
  }
  return {routes,table}
}

function assertEntriesBitIdentical(label:string,a:readonly TrafficEntry[],b:readonly TrafficEntry[]){
  assert.equal(a.length,b.length,label+' length')
  for(let i=0;i<a.length;i++){
    const x=a[i],y=b[i]
    for(const k of ['uid','key','s','speed','acceleration','doors','stop','until'] as const){
      assert.ok(Object.is(x[k],y[k]),`${label}[${i}].${k}: ${x[k]} vs ${y[k]}`)
    }
  }
}

test('indexed Separation fast path is bit-for-bit identical to unindexed dutyDistance at 15 and 60 Hz',()=>{
  const {table}=buildNetwork()
  for(const hz of [15,60]){
    const fast=new Separation(table,30080)
    // Wrapping dutyDistance disables the indexed fast path and runs the exact unindexed reference path.
    const ref=new Separation(table,30080,[],(a,b,dir)=>dutyDistance(table,a,b,dir))
    let maxTraffic=0
    for(let step=1;step<=hz*8;step++){
      const t=30080+step/hz
      const own={uid:'own',key:'6-0',s:80+step*.2,speed:5}
      const a=fast.at(t,own,null)
      const b=ref.at(t,own,null)
      maxTraffic=Math.max(maxTraffic,a.length)
      assertEntriesBitIdentical(`@${hz}Hz step=${step}`,a,b)
      assert.equal(fast.held.size,ref.held.size,`@${hz}Hz step=${step} held.size`)
      for(const [uid,hx] of fast.held){
        const hy=ref.held.get(uid)
        assert.ok(hy)
        assert.ok(Object.is(hx.local,hy.local),`@${hz}Hz held[${uid}].local`)
        assert.ok(Object.is(hx.s,hy.s),`@${hz}Hz held[${uid}].s`)
        assert.ok(Object.is(hx.speed,hy.speed),`@${hz}Hz held[${uid}].speed`)
      }
    }
    assert.ok(maxTraffic>12,'expected >12 active vehicles to exercise indexed fast path, got '+maxTraffic)
  }
})

test('docking array cache and shiftAt loop cover every TrainStock and unit count',()=>{
  const {routes}=buildNetwork()
  const route=routes['I-0']
  for(const stock of Object.keys(trains) as TrainStock[]){
    for(const units of [1,2,3,4]){
      const first=docking(route,units,stock)
      const second=docking(route,units,stock)
      assert.equal(first,second,`cached reference for ${stock}x${units}`)
      for(const s of [0,42,800,1600,2500,2950]){
        const val=shiftAt(route,units,stock,s)
        assert.ok(Number.isFinite(val),`finite shiftAt for ${stock}x${units} at ${s}`)
      }
    }
  }
})

test('Session dress cache and 60 s Timetable window keep exact values across minute boundaries',()=>{
  const {routes,table}=buildNetwork()
  const g=new Session(routes,table)
  const fresh=new Session(routes,table)
  g.start({mode:'ride',key:'6-0',index:0,time:30058})
  fresh.start({mode:'ride',key:'6-0',index:0,time:30058})
  // Step across the 30060 s (60 s window) boundary and verify every dressed entry matches fresh evaluation.
  for(let i=0;i<240;i++){
    g.advance(1/60)
    fresh.advance(1/60)
    const raw=table.at(g.clock)
    assert.ok(raw.length>0)
    assert.equal(g.traffic.length,fresh.traffic.length)
    for(let j=0;j<g.traffic.length;j++){
      const a=g.traffic[j],b=fresh.traffic[j]
      assert.equal(a.uid,b.uid)
      assert.equal(a.stock,b.stock)
      assert.equal(a.number,b.number)
      assert.ok(Object.is(a.s,b.s))
    }
    for(const entry of g.separation.previous){
      const redressed=g.dress(entry)
      const shown=g.traffic.find(t=>t.uid===entry.uid)
      assert.ok(shown)
      assert.equal(redressed.stock,shown.stock)
      assert.equal(redressed.number,shown.number)
    }
  }
})

test('advanceRoads keeps default stock x54 so curved tram occupancy sweeps ahead of a moving tram',()=>{
  const {routes,table}=buildNetwork()
  // Replace 12-0 with a 45 m radius circular arc so the articulated 1-second sweep reaches a bike 20 m ahead.
  const R=45,step=2,n=501
  const curve=Array.from({length:n},(_,i):Point=>{
    const a=i*step/R
    return [R*Math.sin(a),0,-R*(1-Math.cos(a))]
  })
  const curved=routesFrom({version:1,routes:{
    '12-0':{line:'12',destination:'Töölö',length:1000,first:40,last:940,points:curve,speed:Array(n).fill(40),
      stops:[stop('A','',40,1,'H1'),stop('B','',500,1,'H2'),stop('D','',940,1,'H5')]},
  }})['12-0']
  const testRoutes={...routes,'12-0':curved}
  const clearance=createClearance(testRoutes,x54Lengths,bodySections,overlaps,a=>a.p)
  const g=new Session(testRoutes,table)
  let sent:readonly RoadTram[]=[]
  g.roads={room:()=>Infinity,advance(_dt,trams){sent=trams}}
  g.start({mode:'ride',key:'6-0',index:0,time:30058})
  g.advance(1/60)
  const tram=sent.find(t=>t.key==='12-0'&&!t.parked)
  assert.ok(tram,'expected scheduled line 12-0 tram in road traffic')
  assert.equal(tram.stock,'x54','default scheduled tram must carry explicit stock x54 for roads')
  // Place a bicycle 20 m ahead of a moving tram at 6.775 m/s on the 45 m curve: occupied() must reject it.
  const moving={...tram,speed:6.775}
  const ahead=curved.pose(moving.s+20)
  const bike={x:ahead.x,y:ahead.y,z:ahead.z,tx:ahead.tx,tz:ahead.tz,h:.93,w:.38}
  assert.equal(clearance.occupied(moving,bike),true)
})

test('the first tick after underground setup still receives obstacles within the same tenth of a second',t=>{
  const flat:Site={surface:()=>({y:10}),deck:()=>undefined,relief:()=>10,paving:()=>7}
  const flow=new Flow(build([],[-1500,-1500,1500,1500]),flat)
  const streets=new Streets(flow,{})
  const cyclist:Body={x:0,y:10,z:12,tx:0,tz:-1,h:.93,w:.38,speed:0,cycle:true}
  let now=0,increment=20
  t.mock.method(performance,'now',()=>now+=increment)
  flow.underground(()=>streets.advance(.05,[],undefined,10))
  assert.ok(flow.starting)
  increment=0
  flow.underground(()=>streets.advance(.05,[],undefined,10.1))
  assert.ok(!flow.starting)
  assert.equal(flow.now,100)
  streets.others=[cyclist]
  streets.advance(.05,[],undefined,10.15)
  assert.equal(flow.now,101)
  assert.deepEqual(flow['bodies'],[cyclist])
})

test('Streets.advance gives Flow a fresh bodies array so suspended underground catchUp is not mutated',t=>{
  const way=(p:number[],rank:number,more:Partial<Way>={}):Way=>({p,rank,speed:rank===5?22:13,daily:rank===5?50000:9000,
    oneway:false,forward:1,back:1,bridge:false,ring:false,...more})
  const flat:Site={surface:()=>({y:10}),deck:()=>undefined,relief:()=>10,paving:()=>7}
  const bounds=[-1500,-1500,1500,1500] as const
  const town=()=>[
    way([-1500,-300,1500,-300],5,{oneway:true,forward:2,back:0}),
    way([1500,-320,-1500,-320],5,{oneway:true,forward:2,back:0}),
    way([-1500,0,-600,0,0,0,400,0,1500,0],4),way([0,-250,0,0,0,300,0,1500],4),way([400,0,400,300,0,300],1),way([-600,0,-600,1500],4)]
  const at=17.5*3600
  const flowA=new Flow(build(town(),bounds),flat),flowB=new Flow(build(town(),bounds),flat)
  const streets=new Streets(flowA,{})
  const cyclist:Body={x:0,y:10,z:12,tx:0,tz:-1,h:.93,w:.38,speed:0,cycle:true}
  let now=0
  t.mock.method(performance,'now',()=>now+=20)
  for(let i=0;i<75;i++){
    const clock=at+i/10
    const others=i<71?[cyclist]:[]
    streets.others=others
    streets.flow.underground(()=>streets.advance(.1,[],{x:0,z:20},clock))
    // Reference feeds a fresh array directly to Flow.
    flowB.underground(()=>flowB.advance(clock,0,20,others.slice(),[]))
  }
  streets.others=[]
  streets.advance(.1,[],{x:0,z:20},at+7.5)
  flowB.advance(at+7.5,0,20,[],[])
  const a=flowA.visible(at+7.5,0,20).map(c=>({id:c.id,x:c.x,z:c.z,speed:c.speed})).sort((u,v)=>u.id-v.id)
  const b=flowB.visible(at+7.5,0,20).map(c=>({id:c.id,x:c.x,z:c.z,speed:c.speed})).sort((u,v)=>u.id-v.id)
  assert.deepEqual(a,b)
})

test('Session.dress cache follows changed run.number and entry.number',()=>{
  const {routes,table}=buildNetwork()
  // Line 4 uses short platforms where 644 -> valmet 73 and 643 -> x34 408.
  const r6=routes['6-0']
  const routes4={...routes,'4-0':Object.assign(Object.create(Object.getPrototypeOf(r6)),r6,{key:'4-0',line:'4'})}
  const g=new Session(routes4,table)
  const raw=table.at(30080).find(e=>e.key==='6-0')!
  const run={...raw.run,key:'4-0',number:644}
  const entry:TrafficEntry={...raw,key:'4-0',run,number:644,flip:false}
  const first=g.dress(entry)
  assert.equal(first.stock,'valmet')
  assert.equal(first.number,73)
  // Mutate run.number and entry.number on the same DutyRun object: cache must not serve stale valmet 73.
  run.number=643
  entry.number=643
  const second=g.dress(entry)
  assert.equal(second.stock,'x34')
  assert.equal(second.number,408)
  // Also test entry.number changing independently of run.number.
  entry.number=644
  const third=g.dress(entry)
  assert.equal(third.stock,'valmet')
  assert.equal(third.number,73)
})

test('RunningChart.sampleInto hint matches fresh sampling bit-for-bit across MARK boundaries, layovers and backward seeks',()=>{
  const {table}=buildNetwork()
  const chart=table.charts['I-0']
  const run=table.runs['I-0'][0][0]
  const start=run.arrive[0],end=run.depart[run.depart.length-1]
  // Advance forward at 60 Hz across every MARK block, then seek backward, jump forward, and step again.
  const times:number[]=[]
  for(let t=start-1;t<=end+1;t+=1/60)times.push(t)
  for(let t=end;t>=start;t-=3.7)times.push(t)
  for(let t=start;t<=end;t+=17.3)times.push(t)
  // Also hit exact leg departure/arrival timestamps.
  for(let k=0;k<run.arrive.length;k++){
    times.push(run.arrive[k],run.depart[k],run.depart[k]+1e-6,run.arrive[k]-1e-6)
  }
  const freshChart=new RunningChart(chart.route)
  const out={s:0,speed:0,acceleration:0,doors:0,doorSide:1 as 1|-1,stop:-1,until:0,active:true}
  for(const t of times){
    chart.sampleInto(run,t,out)
    // Compare against an unhinted chart whose WeakMap never caches across calls (fresh object wrapper).
    const ref=freshChart.sample({...run},t)
    for(const k of ['s','speed','acceleration','doors','doorSide','stop','until','active'] as const){
      assert.ok(Object.is(out[k],ref[k]),`t=${t} ${k}: ${out[k]} vs ${ref[k]}`)
    }
  }
})

test('createClearance numeric sweep cache stays exact across >512-entry FIFO eviction',()=>{
  const {routes}=buildNetwork()
  const clearance=createClearance(routes,x54Lengths,bodySections,overlaps,a=>a.p)
  const r6=routes['6-0']
  const p=r6.pose(500)
  const actor={p:{x:p.x,y:p.y,z:p.z,tx:p.tx,tz:p.tz,h:2,w:1},prev:{x:p.x,y:p.y,z:p.z,tx:p.tx,tz:p.tz,h:2,w:1},speed:0}
  clearance.refresh([actor])
  const first=clearance.room({key:'6-0',uid:'u1',s:470,speed:5,stock:'x54',flip:false})
  // Flood >512 distinct (route, stock, flip, span) sweep blocks to force FIFO eviction & compaction.
  const stocks=['x54','x34','valmet',undefined] as const
  for(let k=0;k<600;k++){
    const key=k%2?'6-0':'12-0'
    const s=40+(k%75)*10
    const stock=stocks[(k>>1)%stocks.length]
    clearance.room({key,uid:'flood-'+k,s,speed:0,stock,flip:Boolean((k>>3)&1)})
  }
  const after=clearance.room({key:'6-0',uid:'u1',s:470,speed:5,stock:'x54',flip:false})
  assert.ok(Number.isFinite(first)&&first<30)
  assert.ok(Object.is(first,after),`room changed after eviction: ${first} vs ${after}`)
})
