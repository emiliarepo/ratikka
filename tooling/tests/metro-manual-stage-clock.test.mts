import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {test} from 'node:test'
import {gunzipSync} from 'node:zlib'
import {dutyRoutes,DutyTable} from '../web/core/duties.js'
import {routesFrom} from '../web/core/route.js'
import {Session} from '../web/core/session.js'
import {fitBridges} from '../web/bridges/index.js'

const city=process.env.RATIKKA_METRO_PRIVATE_PACK
const initial=302400
const sha=(b:Buffer)=>createHash('sha256').update(b).digest('hex')
function actual(){
  assert.ok(city)
  const index=readFileSync(join(city,'release.json'))
  assert.equal(sha(index),'94502ad0b5e020614a641bb619455f70d4bdb2a607d143bacd3e9e990abdbfe7')
  const manifest=JSON.parse(index.toString())
  const load=(name:string)=>{
    const data=readFileSync(join(city,'city',name))
    assert.equal(sha(data),manifest[name],name)
    return JSON.parse(gunzipSync(data).toString())
  }
  const paths=load('paths.rc')
  paths.bridges=fitBridges(paths.bridges,paths.routes)
  const routes=dutyRoutes(routesFrom(paths),paths.turns)
  return {routes,table:new DutyTable(routes,load('timetable.rc'),paths.turns)}
}
test('manual Metro surface lease steps the original archived city fleet at the same clock, with no street walker/player tram', {skip:!city},()=>{
  const {routes,table}=actual(),g=new Session(routes,table)
  const tram=g.train,beginAt={x:-7852,z:-609}
  const titleClock=g.clock,titleSeparation=g.separation,titleTraffic=g.traffic
  const calls:{dt:number;focus:{x:number;z:number}|undefined;trams:readonly {uid?:string;s:number}[]}[]=[]
  let resets=0
  g.roads={begin(){resets++},room:()=>Infinity,advance(dt,trams,focus){calls.push({dt,focus,trams})}}
  assert.equal(g.metroSurfaceActive,false)
  assert.equal(g.beginMetroSurface(initial,{...beginAt,x:NaN}),undefined)
  assert.equal(g.beginMetroSurface(Infinity,beginAt),undefined)
  const owner=g.beginMetroSurface(initial,beginAt)
  assert.ok(owner);assert.ok(Object.isFrozen(owner))
  assert.equal(resets,1)
  assert.equal(g.clock,initial)
  assert.equal(g.mode,'menu')
  assert.equal(g.train,tram)
  assert.equal(g.walker,null)
  assert.equal(g.save(),null)
  assert.ok(g.traffic.length>20)
  const initialTrams=g.traffic.map(t=>[t.uid,t.s])
  const separation=g.separation
  const forged={...owner},later={x:1700,z:-1930}
  assert.equal(g.stepMetroSurface(forged,initial+.1,later),false)
  assert.equal(g.stepMetroSurface(owner,initial-.1,later),false)
  assert.equal(g.stepMetroSurface(owner,initial+.51,later),false)
  assert.equal(g.stepMetroSurface(owner,initial+.1,{x:1700,z:Infinity}),false)
  assert.equal(g.releaseMetroSurface(forged),false)
  assert.equal(g.beginMetroSurface(initial,beginAt),undefined)
  assert.equal(calls.length,1)
  assert.equal(g.shareWalk(initial+.1),false,'manual owner is not a walk')
  for(let i=1;i<=12;i++)assert.ok(g.stepMetroSurface(owner,initial+i*.12,later))
  assert.equal(g.clock,initial+12*.12)
  assert.equal(g.separation,separation)
  assert.equal(g.table,table)
  assert.notDeepEqual(g.traffic.map(t=>[t.uid,t.s]),initialTrams)
  assert.ok(calls.slice(1).every(c=>c.dt>0&&c.dt<=.05&&c.focus===later))
  assert.ok(calls.every(c=>c.trams.length>20&&c.trams.every(t=>t.uid!=='own')))
  assert.equal(calls[0].focus,beginAt)
  const paused=calls.length
  assert.ok(g.stepMetroSurface(owner,g.clock,later));assert.equal(calls.length,paused)
  assert.equal(g.walker,null)
  assert.equal(g.train,tram)
  assert.equal(g.save(),null)
  assert.ok(g.releaseMetroSurface(owner))
  assert.equal(g.metroSurfaceActive,false)
  assert.equal(g.clock,titleClock)
  assert.equal(g.separation,titleSeparation)
  assert.equal(g.traffic,titleTraffic)
  assert.equal(g.stepMetroSurface(owner,g.clock+.1,later),false)
})
test('ordinary tram Drive and street Walk revoke stale Metro and keep the original shared walk path', {skip:!city},()=>{
  const {routes,table}=actual(),g=new Session(routes,table)
  const focus={x:-317,z:-93},clock=initial
  const owner=g.beginMetroSurface(clock,focus)
  assert.ok(owner)
  g.start({mode:'drive',key:'12-0',index:0,time:clock})
  assert.equal(g.metroSurfaceActive,false)
  assert.equal(g.stepMetroSurface(owner,clock+.1,focus),false)
  assert.equal(g.beginMetroSurface(clock,focus),undefined)
  assert.equal(g.save()?.mode,'drive')
  // A real existing authored walking point in this test supplies its ground
  // outside the narrow Metro clock owner. Neither path can take the other.
  const p={...focus,y:4.14,bearing:0,pitch:0}
  g.mode='walk';g.view='walk';g.walker={...p};g.clock=clock
  assert.ok(g.shareWalk(clock+.15,p,{x:.3,z:0}))
  assert.equal(g.clock,clock+.15)
  assert.deepEqual(g.walker,p)
  assert.equal(g.beginMetroSurface(clock+.15,focus),undefined)
  assert.equal(g.save()?.mode,'walk')
  g.mode='menu';g.walker=null;g.controlled=null;g.displaced=null;g.parked=null;g.ride=null
  const second=g.beginMetroSurface(clock,focus)
  assert.ok(second);assert.notEqual(second,owner)
  g.cancelMetroSurface()
  assert.equal(g.stepMetroSurface(second,clock+.2,focus),false)
})


test('Metro clock initialization and mid-frame error both release ownership without changing the ordinary title state', {skip:!city},()=>{
  const {routes,table}=actual(),g=new Session(routes,table)
  const current={clock:g.clock,separation:g.separation,rate:g.rate,traffic:g.traffic,elapsed:g.elapsed}
  let throwBegin=true,throwAdvance=false
  const focus={x:10,z:20}
  g.roads={begin(){if(throwBegin)throw Error('surface begin error')},room:()=>Infinity,
    advance(dt){if(dt&&throwAdvance)throw Error('surface tick error')}}
  assert.throws(()=>g.beginMetroSurface(initial,focus),/surface begin error/)
  assert.equal(g.metroSurfaceActive,false)
  assert.equal(g.clock,current.clock);assert.equal(g.rate,current.rate)
  assert.equal(g.separation,current.separation);assert.equal(g.traffic,current.traffic)
  throwBegin=false
  const owner=g.beginMetroSurface(initial,focus)
  assert.ok(owner)
  assert.ok(g.stepMetroSurface(owner,initial+.1,focus))
  throwAdvance=true
  assert.throws(()=>g.stepMetroSurface(owner,initial+.2,focus),/surface tick error/)
  assert.equal(g.metroSurfaceActive,false)
  assert.equal(g.clock,current.clock);assert.equal(g.elapsed,current.elapsed)
  assert.equal(g.separation,current.separation);assert.equal(g.traffic,current.traffic)
  assert.equal(g.stepMetroSurface(owner,initial+.3,focus),false)
})
