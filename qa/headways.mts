import {register} from 'node:module'
import {existsSync,readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'

import {loadWeb} from './bridge-walks.mjs'
import {fittings,record} from './waychecks/paths.mjs'
import type {Route,Routes,Section} from '../web/core/route.js'

type Point={s:number;x:number;y:number;z:number;tx:number;tz:number}
type Detail=number|{side?:number;id?:string|number;expected?:string;actual?:string;x?:number;z?:number;base?:number;top?:number}|string
type Check=(name:string,value:number,s:number,limit:number,detail?:Detail)=>void
type StopStats={name?:string;s:number;lod:number[];jumpMm:number[];terrainMm?:number;deckMm?:number}
type Peak={value:number;s:number;detail?:Detail;stop?:string}
type Failure={name:string;stop?:string;start:number;end:number;worst:number;limit:number;s?:number;detail?:Detail}

// terrain.js uses the b-c diagonal, including on the decimated grids.
export function terrain(h:ArrayLike<number>,x:number,z:number,step:number){
  const i=Math.floor(x/step),j=Math.floor(z/step),p=(i+193*j)*step
  const u=x/step-i,v=z/step-j
  const a=h[p],b=h[p+step],c=h[p+193*step],d=h[p+194*step]
  return .01*(u+v<=1?a*(1-u-v)+b*u+c*v:d*(u+v-1)+b*(1-v)+c*(1-u))
}

function ground(read:(name:string)=>unknown,meta:unknown){
  if(!record(meta)||meta.tileSize!==192||meta.partial)throw Error('Expected complete 192 m cells')
  if(!Array.isArray(meta.cells)||!meta.cells.every((key:unknown)=>typeof key==='string'))throw Error('Invalid tile list')
  const cells=new Set(meta.cells),cache=new Map<string,Int16Array>()
  return (x:number,z:number)=>{
    const i=Math.floor(x/192),j=Math.floor(z/192),key=i+'_'+j
    if(!cells.has(key))return [] // Unmeshed sea under a bridge
    let h=cache.get(key)
    if(!h){
      const tile=read('tiles/'+key)
      if(!record(tile)||typeof tile.h!=='string'||tile.i!==i||tile.k!==j)throw Error('Bad tile '+key)
      const bytes=Buffer.from(tile.h,'base64')
      h=new Int16Array(bytes.buffer,bytes.byteOffset,bytes.byteLength/2)
      if(h.length!==193**2)throw Error('Bad tile '+key)
      cache.set(key,h)
    }
    return [1,2,4].map(step=>terrain(h,x-i*192,z-j*192,step))
  }
}

function inputs(web:string){
  const root=resolve(web)
  const vendor=resolve(root,'vendor/build/three.webgpu.js')
  register('./waychecks/web.mjs',import.meta.url,{data:{
    root:pathToFileURL(root+'/').href,
    three:existsSync(vendor)?pathToFileURL(vendor).href:import.meta.resolve('three')
  }})
  const read=(name:string):unknown=>{
    const data=readFileSync(resolve(root,'city',name))
    return JSON.parse((data[0]===31?gunzipSync(data):data).toString())
  }
  return {root,
    heights:ground(n=>read(n+'.rc'),read('city.json')),paths:read('paths.rc'),schedule:read('timetable.rc')}
}

export function* stations(route:Route){
  const count=Math.ceil(route.step/.19)
  for(let i=0;i<route.points.length-1;i++){
    const a=route.pose(i*route.step),b=route.pose((i+1)*route.step)
    for(let j=0;j<count;j++){
      const u=j/count
      yield {s:(i+u)*route.step,x:a.x+(b.x-a.x)*u,y:a.y+(b.y-a.y)*u,z:a.z+(b.z-a.z)*u,
        tx:a.tx+(b.tx-a.tx)*u,tz:a.tz+(b.tz-a.tz)*u}
    }
  }
  yield {...route.pose(route.length),s:route.length}
}

// Capture the actual fitted track strips and expansion joints from deck.js.
// Project the two triangles of each quad, exactly as bridges/mesh.js indexes it.
export function deckIndex(){
  const grid=new Map<number,{id:string;height(x:number,z:number):number}[]>(),cell=(x:number)=>Math.floor(x/2),key=(i:number,j:number)=>i+j*65536
  function triangle(a:readonly number[],b:readonly number[],c:readonly number[],id:string){
    const dx=b[0]-a[0],dz=b[2]-a[2],ex=c[0]-a[0],ez=c[2]-a[2]
    const det=dx*ez-ex*dz
    if(Math.abs(det)<1e-10)return
    const face={id,height(x:number,z:number){
      const u=((x-a[0])*ez-(z-a[2])*ex)/det,v=(dx*(z-a[2])-dz*(x-a[0]))/det
      return u>=-1e-8&&v>=-1e-8&&u+v<=1.00000001?a[1]+u*(b[1]-a[1])+v*(c[1]-a[1]):-Infinity
    }}
    for(let i=cell(Math.min(a[0],b[0],c[0]));i<=cell(Math.max(a[0],b[0],c[0]));i++)
      for(let j=cell(Math.min(a[2],b[2],c[2]));j<=cell(Math.max(a[2],b[2],c[2]));j++){
        const k=key(i,j)
        if(!grid.has(k))grid.set(k,[])
        grid.get(k)?.push(face)
      }
  }
  function top(x:number,z:number){
    let y=-Infinity,id:string|undefined
    for(const face of grid.get(key(cell(x),cell(z)))||[]){
      const h=face.height(x,z)
      if(h>y){y=h;id=face.id}
    }
    return {y,id}
  }
  return {triangle,top}
}

function decks(paths:ReturnType<typeof fittings>,routes:Routes,fitBridges:typeof import('../web/town/bridges/fit.js').fitBridges,deck:typeof import('../web/town/bridges/deck.js').deck){
  const index=deckIndex()
  for(const bridge of fitBridges(paths.bridges,routes)){
    deck(bridge,{box(){},along(_a,_b,draw){draw()},quad(a,b,c,d,color,map){
      if(map!=='grain'&&map!=='pave'&&color!==0x79756e&&color!==0xa8a196)return
      index.triangle(a,b,c,bridge.way)
      index.triangle(a,c,d,bridge.way)
    }})
  }
  for(const crossing of paths.crossings)for(const [,,points] of crossing.faces){
    for(let i=0;i<points.length;i+=9)
      index.triangle(points.slice(i,i+3),points.slice(i+3,i+6),points.slice(i+6,i+9),crossing.way)
  }
  return index
}

const round=(v:number)=>Math.round(v*1e6)/1e6
export function measurements(route:Route){
  const peaks:Record<string,Peak>={},failures:Failure[]=[],active=new Map<string,Failure>(),lod=[0,0,0]
  const stops:StopStats[]=route.stops.map(({name,s})=>({name,s,lod:[0,0,0],jumpMm:[0,0]}))
  const nearest=(s:number)=>stops.reduce((a,b)=>Math.abs(a.s-s)<Math.abs(b.s-s)?a:b)

  function check(name:string,value:number,s:number,limit:number,detail?:Detail){
    if(!Number.isFinite(value+s))throw Error('Non-finite '+name+' on '+route.key+' at '+s)
    if(!peaks[name]||value>peaks[name].value)peaks[name]={value,s,detail}
    if(value<=limit)return
    let row=active.get(name)
    if(!row||s-row.end>.5){
      row={name,stop:nearest(s).name,start:s,end:s,worst:-Infinity,limit}
      active.set(name,row)
      failures.push(row)
    }
    row.end=s
    if(value>row.worst)Object.assign(row,{worst:value,s,detail})
  }
  function report(){
    for(const peak of Object.values(peaks))peak.stop=nearest(peak.s).name
    return {peaks,lod,stops,failures:failures.sort((a,b)=>a.start-b.start)}
  }
  return {check,lod,nearest,report}
}

const offsets=[-.559,-.5345,-.51,-.5,-.468,-.44,-.413,-.3,-.15,0,.15,.3,.413,.44,.468,.5,.51,.5345,.559]
export function surfaces(route:Route,p:Point,heights:(x:number,z:number)=>number[],index:ReturnType<typeof deckIndex>,{check,lod,nearest}:ReturnType<typeof measurements>){
  const {s,y}=p,bridge=route.bridgeAt(s)
  const stop=nearest(s)
  const worst=[-Infinity,-Infinity,-Infinity],sides:number[]=[]
  let deckWorst=-Infinity,deckSide:number|undefined,deckId:string|undefined,missing=false
  for(const side of offsets){
    const x=p.x-p.tz*side,z=p.z+p.tx*side
    const levels=heights(x,z),top=index.top(x,z)
    if(!levels.length&&top.id===undefined)missing=true
    if(bridge&&s>bridge.a+1&&s<bridge.b-1&&top.id===undefined)missing=true
    for(let i=0;i<levels.length;i++){
      const delta=(levels[i]-y)*1000
      if(delta>worst[i]){worst[i]=delta;sides[i]=side}
    }
    if(top.y-y>deckWorst){deckWorst=top.y-y;deckSide=side;deckId=top.id}
  }
  check('missing',+missing,s,0)
  for(let i=0;i<3;i++)if(Number.isFinite(worst[i])){
    if(worst[i]>-13+1e-6){lod[i]++;stop.lod[i]++}
    if(i===0)stop.terrainMm=Math.max(stop.terrainMm??-Infinity,worst[i])
    check('terrain'+i+'Mm',worst[i],s,i===0?-13+1e-6:Infinity,sides[i])
  }
  if(deckId!==undefined)stop.deckMm=Math.max(stop.deckMm??-Infinity,deckWorst*1000)
  if(deckId!==undefined)check('deckMm',deckWorst*1000,s,-13+1e-6,{side:deckSide,id:deckId})
}

// X54 section lengths in vehicles/artic/index.js. Fleet uses YXZ rotations.
const lengths=[8.8,5.15,6.1,5.15,8.8]
function end(p:Section,d:number){
  const h=d*Math.cos(p.pitch)
  return [p.x-h*Math.sin(p.yaw),p.y+d*Math.sin(p.pitch),p.z-h*Math.cos(p.yaw)]
}
// Both surveys put Helsinginkatu at 6.3%. The 7% fit allows 0.2 percentage points
// for solver tolerance and packing, only inside compiler/korkeus.py's CLIMB.
export const onHelsinginkatu=(x:number,z:number)=>x>-487&&x< -200&&z>-1850&&z< -1720

export function alignment(route:Route,angle:(a:number,b:number)=>number,check:Check){
  let prev:Point|undefined,cars:Section[]|undefined,bearing:number|undefined
  return (p:Point)=>{
    const {x,z,s}=p,q=route.pose(s)
    const next=route.sections(s,lengths)
    const ds=prev?s-prev.s:0
    check('curvaturePerM',Math.abs(q.curvature),s,1/14)
    if(prev){
      const dx=x-prev.x,dz=z-prev.z,dir=Math.atan2(dx,-dz)
      check('grade',Math.abs(p.y-prev.y)/ds,s,onHelsinginkatu(x,z)?.072:.07)
      check('speedRatioError',Math.abs(Math.hypot(dx,dz)/ds-1),s,.01)
      check('sideStepMm',Math.abs(dx*q.tz-dz*q.tx)*1000,s,12)
      if(bearing!==undefined)check('turnRad',Math.abs(angle(bearing,dir)),s,.1)
      bearing=dir
    }
    if(next.length!==lengths.length)throw Error('Missing X54 section')
    const nose=end(next[0],lengths[0]/2),tip=route.pose(s+17)
    check('noseMm',1000*Math.hypot(nose[0]-tip.x,nose[1]-tip.y,nose[2]-tip.z),s,2)
    for(const [i,car] of next.entries()){
      if(cars){
        const old=cars[i]
        check('carSpeedRatioError',Math.abs(Math.hypot(car.x-old.x,car.y-old.y,car.z-old.z)/ds-1),s,.08,i)
        check('carYawPerM',Math.abs(angle(car.yaw,old.yaw))/ds,s,.09,i)
      }
      if(i){
        const a=end(next[i-1],-lengths[i-1]/2),b=end(car,lengths[i]/2)
        check('jointMm',1000*Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]),s,2,i)
        check('articulationRad',Math.abs(angle(car.yaw,next[i-1].yaw)),s,.5,i)
      }
    }
    prev=p
    cars=next
  }
}

interface ReplayRun {
  uid:string;day:number;start:number;arrive:readonly number[]
  vehicle?:string
  next?:{key:string;uid:string}|null
}
interface ReplayTable {runs:Record<string,readonly (readonly ReplayRun[])[]>}
interface ReplayGame {
  clock:number;controlled:string|null
  ride?:{uid:string;run?:unknown}|null
  train:{s:number;speed:number;acceleration?:number}
  traffic:readonly {uid:string;s:number;run?:unknown}[]
  start(request:{mode:'ride';key:string;rideId:string;time:number;offset:number}):void
  advance(dt:number):void
}
export function ride<T extends ReplayTable>(routes:Routes,key:string,table:T,
  Session:new(routes:Routes,table:T)=>ReplayGame,hz:number,{check,nearest}:ReturnType<typeof measurements>){
  const route=routes[key],game=new Session(routes,table)
  const runs=table.runs[key].flat()
  const run=runs.find(r=>r.start>=43200&&r.start<46800)??runs[0]
  if(!run)throw Error('No scheduled run for '+key)
  const offset=run.day*86400,dt=1/hz
  const vehicle=run.vehicle
  game.start({mode:'ride',key,rideId:run.uid,time:offset+run.start-1,offset})
  let frames=0
  const arrival=run.arrive[run.arrive.length-1]
  const stop=arrival+offset+1
  while(game.clock<stop){
    const old=game.train
    game.advance(dt)
    const {s,speed,acceleration}=game.train
    if(++frames>hz*3600||game.controlled!==(vehicle??run.uid))throw Error('Ride stalled or changed vehicle')
    if(game.ride?.uid!==run.uid){
      const next=run.next
      if(!next||game.ride?.run!==next||game.clock<arrival+offset)throw Error('Unexpected switch')
      const target=routes[next.key]
      const end=route.pose(route.last),start=target.pose(game.train.s)
      const error=Math.hypot(end.x-start.x,end.y-start.y,end.z-start.z)
      check('terminalError'+hz,error,route.last,.001)
      const npc=game.traffic.find(e=>e.uid===vehicle)
      check('npcError'+hz,npc?.run===next?Math.abs(s-npc.s):1,route.last,1e-6)
      return {hz,uid:run.uid,frames,turn:next.uid}
    }
    const ds=s-old.s,expected=dt*(old.speed+speed)/2
    const npc=game.traffic.find(e=>e.uid===(vehicle??run.uid))
    check('npcError'+hz,npc?Math.abs(s-npc.s):1,s,1e-6)
    const error=1000*Math.abs(ds-expected),jump=nearest(s).jumpMm,i=hz===60?0:1
    jump[i]=Math.max(jump[i],error)
    check('jumpMm'+hz,error,s,1.5)
    check('backwardM'+hz,-ds,s,1e-6)
    check('acceleration'+hz,Math.max(Math.abs(speed-old.speed)*hz,Math.abs(acceleration??NaN)),s,1.25)
    check('lateralAccel'+hz,speed*speed*Math.abs(route.pose(s).curvature),s,1.6)
  }
  check('terminalError'+hz,Math.abs(game.train.s-route.last),game.train.s,.001)
  return {hz,uid:run.uid,frames}
}

export async function inspect(web:string){
  const {root,heights,paths,schedule}=inputs(web)
  const [{routesFrom,angle},{Timetable},{Session},{fitBridges},{deck}]=await Promise.all([
    loadWeb<typeof import('../web/core/route.js')>(root,'core/route.js','routesFrom','angle'),
    loadWeb<typeof import('../web/travel/service.js')>(root,'travel/service.js','Timetable'),
    loadWeb<typeof import('../web/travel/session.js')>(root,'travel/session.js','Session'),
    loadWeb<typeof import('../web/town/bridges/fit.js')>(root,'town/bridges/fit.js','fitBridges'),
    loadWeb<typeof import('../web/town/bridges/deck.js')>(root,'town/bridges/deck.js','deck')
  ])
  const raw=routesFrom(paths),index=decks(fittings(paths),raw,fitBridges,deck)
  let routes=raw,table
  if(record(paths)&&paths.turns){
    const {dutyRoutes,DutyTable}=await loadWeb<typeof import('../web/travel/duties.js')>(root,'travel/duties.js','dutyRoutes','DutyTable')
    routes=dutyRoutes(raw,paths.turns)
    table=new DutyTable(routes,schedule,paths.turns)
  }else table=new Timetable(routes,schedule)
  const results:Record<string,ReturnType<ReturnType<typeof measurements>['report']> & {
    samples:number;pitch:number;rides:ReturnType<typeof ride>[]
  }>={}
  for(const key of ['12-0','12-1']){
    const route=routes[key],stats=measurements(route),visit=alignment(route,angle,stats.check)
    let samples=0
    for(const p of stations(route)){
      samples++
      surfaces(route,p,heights,index,stats)
      visit(p)
    }
    const rides=[60,15].map(hz=>ride(routes,key,table,Session,hz,stats))
    results[key]={samples,pitch:route.length/(samples-1),rides,...stats.report()}
  }
  return {ok:Object.values(results).every(r=>!r.failures.length),results}
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const args=process.argv.slice(2)
  const dirs=args.filter(a=>a!=='--strict')
  if(dirs.length>1||dirs[0]?.startsWith('--'))throw Error('Usage: node qa/headways.mjs [web] [--strict]')
  const report=await inspect(dirs[0]??'web')
  console.log(JSON.stringify(report,(_,v)=>typeof v==='number'?round(v):v))
  if(args.includes('--strict')&&!report.ok)process.exitCode=1
}
