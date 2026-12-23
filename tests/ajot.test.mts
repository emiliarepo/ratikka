import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,existsSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {checkService,readRC} from '../qa/ajot.mjs'
import {assertPaths,wholeRoutes,Route,type Point,type Routes,type Stop} from '../web/core/route.js'
import {Timetable,type Trip} from '../web/travel/service.js'
import {DutyTable} from '../web/travel/duties.js'
import {Session,other} from '../web/travel/session.js'
import {finite,list,record} from '../web/core/rc.js'

const week='2026-12-14'
function shared(keys:readonly string[]){
  const routes:Routes={},source:{week:string;routes:Record<string,Trip[]>}={week,routes:{}}
  for(const key of keys){
    routes[key]=new Route(key,{length:150,first:25,last:125,line:key.split('-')[0],destination:key,
      points:Array.from({length:151},(_,x)=>[x,0,0]),speed:Array(151).fill(30),
      stops:[{code:'H0870',s:25,side:1},{code:key,s:125,side:1}]})
    source.routes[key]=[{date:week,trip_id:'same',arrivals:[100,160],departures:[100,160]}]
  }
  return {routes,source}
}

test('simultaneous rows retain separate ids and stable boarding priority',()=>{
  for(const keys of [['13-0','12-0'],['12-0','13-0']]){
    const {routes,source}=shared(keys)
    const t=new Timetable(routes,source)
    assert.equal(t.byId.size,2)
    assert.deepEqual(t.nextAt('H0870',90,2).map(e=>e.line),['12','13'])
    assert.equal(t.nextAt('H0870',90,1,'13-0')[0].line,'13')
    const game=new Session(routes,t,{spawn:(x,z)=>({x,z,y:.27}),
      move:()=>assert.fail('Fixture should not move'),surface:()=>assert.fail('Fixture should not sample terrain')})
    game.start({mode:'walk',key:'13-0',time:70})
    assert.equal(game.nearby()?.key,'13-0')
    assert.ok(game.wait())
    assert.equal(game.boardable()?.key,'13-0')
    assert.ok(game.board())
    assert.equal(game.key,'13-0')
    assert.equal(other(game.key),'13-1')
    const duty=new DutyTable(routes,source,{})
    const [a,b]=duty.nextAt('H0870',70,2)
    assert.equal(a.scheduled,b.scheduled)
    assert.ok(b.run.arrive[0]>a.departure)
    assert.equal(duty.at(b.departure-9).filter(e=>e.stop===0&&e.doors>.8).length,1)
  }
})

test('today and yesterday merge across midnight, including Sunday rollover',()=>{
  const {routes,source}=shared(['11-0'])
  source.routes['11-0'].push({date:'2026-12-20',trip_id:'late',arrivals:[86600,86660],departures:[86600,86660]})
  const table=new Timetable(routes,source)
  assert.deepEqual(table.nextAt('H0870',0,2).map(e=>e.departure),[100,200])
  assert.equal(table.next('11-0',1,0).length,0)
})

// Flat timing fixture. Use surveyed HSL geometry and the mapped loop, with
// a 40 m tail from the adjoining service at each end for the whole X54.
const dir=fileURLToPath(new URL('../web/city/',import.meta.url))
const rails=new URL('../.local/sources/rails/',import.meta.url)
type XY=[number,number]
type Survey={points:XY[];line:string;headsign:string;stops:(Omit<Stop,'side'> & {s:number})[]}
const xy=(value:unknown):value is XY=>list(value)&&value.length===2&&value.every(finite)
const stopsRow=(value:unknown):value is Survey['stops'][number]=>record(value)&&finite(value.s)&&
  ['code','name','name_sv','id','platform'].every(key=>value[key]===undefined||typeof value[key]==='string')&&
  ['x','z','offset'].every(key=>value[key]===undefined||finite(value[key]))
function survey(data:unknown):Survey{
  assert.ok(record(data)&&typeof data.line==='string'&&typeof data.headsign==='string')
  assert.ok(list(data.points)&&data.points.every(xy)&&list(data.stops)&&data.stops.every(stopsRow))
  return {points:data.points,line:data.line,headsign:data.headsign,stops:data.stops}
}
function fixture(){
  const raw:unknown=JSON.parse(readFileSync(new URL('routes.json',rails),'utf8'))
  const tracks:unknown=JSON.parse(readFileSync(new URL('tracks.geojson',rails),'utf8'))
  assert.ok(record(raw)&&record(raw.routes)&&record(tracks)&&list(tracks.features))
  const features=tracks.features
  const loopShape=features.find(f=>record(f)&&record(f.properties)&&f.properties.id===987231683)
  assert.ok(record(loopShape)&&record(loopShape.geometry))
  const loop=loopShape.geometry.coordinates
  assert.ok(list(loop)&&loop.every(xy))
  const paths=wholeRoutes(readRC(dir,'paths'))
  assertPaths(paths)
  assert.ok(record(paths.turns))
  const turns:Record<string,unknown>=paths.turns
  for(const key of Object.keys(paths.routes))if(!key.startsWith('12-')){
    delete paths.routes[key]
    delete turns[key]
  }
  const lines=['13-0','13-1','11-0','11-1']
  const shapes:Record<string,XY[]>={}
  const surveys:Record<string,Survey>={}
  for(const key of lines){
    const src=survey(raw.routes[key])
    shapes[key]=src.points
    surveys[key]=src
  }
  shapes['13-1']=[...shapes['13-1'],...loop,[25498568.8,6673956.3]]
  shapes['13-0']=[shapes['13-1'][shapes['13-1'].length-1],...shapes['13-0']]
  for(const key of lines){
    const src=surveys[key],q=shapes[other(key)],shape=shapes[key]
    const path=[...q.slice(-51,-1),...shape,...q.slice(1,51)]
    const dist=[0]
    for(let i=1;i<path.length;i++)dist.push(dist[dist.length-1]+Math.hypot(path[i][0]-path[i-1][0],path[i][1]-path[i-1][1]))
    const first=dist[path.indexOf(shape[0])],last=dist[path.indexOf(shape[shape.length-1])]
    const length=dist[dist.length-1],n=Math.ceil(length)
    let j=0
    const points=Array.from({length:n+1},(_,i):Point=>{
      const s=i*length/n
      while(j<path.length-2&&dist[j+1]<s)j++
      const f=(s-dist[j])/(dist[j+1]-dist[j])
      const [x,y]=path[j].map((v,k)=>v+f*(path[j+1][k]-v))
      return [x-25497000,0,6673000-y]
    })
    const start=dist[path.indexOf(src.points[0])]
    const stops=src.stops.map((stop):Stop=>({...stop,side:1,s:start+stop.s}))
    stops[0].s=first
    if(key==='13-1')stops.push({...surveys['13-0'].stops[0],side:1,s:last})
    stops[stops.length-1].s=last
    paths.routes[key]={line:src.line,destination:src.headsign,first,last,length,points,stops,
      speed:points.map((_,i)=>key==='13-1'&&i>stops[stops.length-2].s?15:45)}
    turns[key]={to:other(key),reverse:false,connector:key==='13-1'}
  }
  return paths
}

test('HSL week with three lines, shared departures and the Nihti loop',{
  skip:!existsSync(dir+'service.rc')||!existsSync(new URL('tracks.geojson',rails))
},()=>{
  const feed=readRC(dir,'service')
  const {table,count,links}=checkService(fixture(),feed,feed)
  assert.equal(count,3413)
  assert.ok(links>3000)
  for(const [code,lines] of [['H0870',['12','13']],['H0871',['12']],['H0606',['11','13']],['H0865',['11','13']]] as const){
    const rows=table.nextAt(code,31000,20)
    assert.deepEqual([...new Set(rows.map(r=>r.line))].sort(),lines)
    for(const [i,row] of rows.entries()){
      assert.equal(row.scheduled,row.run.trip.departures[row.index]+row.offset)
      if(i)assert.ok(row.run.arrive[row.index]+row.offset>rows[i-1].departure)
    }
  }
})
