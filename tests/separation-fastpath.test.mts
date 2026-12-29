import test from 'node:test'
import assert from 'node:assert/strict'
import {routesFrom,type Point} from '../web/core/route.js'
import {DutyTable,surfaceRoutes} from '../web/travel/duties.js'
import {dutyDistance,Separation,type TrafficEntry} from '../web/travel/separation.js'
import {Session} from '../web/travel/session.js'
import {createSharing} from '../web/travel/sharing/index.js'
import {docking,shiftAt} from '../web/vehicles/commuter/coupling.js'
import {trains,type TrainStock} from '../web/vehicles/train-type.js'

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
