import {parseArgs} from 'node:util'
import {routesFrom,type Paths} from '../web/core/route.js'
import {fitBridges} from '../web/town/bridges/index.js'
import {DutyTable,surfaceRoutes} from '../web/travel/duties.js'
import {Session} from '../web/travel/session.js'
import {createSharing} from '../web/travel/sharing/index.js'
import {WorkCars} from '../web/travel/workcars.js'
import {Displaced,board,follow,onStreet,scout,type Door,type Point} from './page/metro-walks.mjs'
import {wholeMetro} from './metro_stations.mjs'

/** Change between the Metro lines, and between the Metro and the trams, on foot. See docs/metro.md#checks. */
const {values,positionals:[stage]}=parseArgs({allowPositionals:true,options:{only:{type:'string',default:''}}})
if(!stage)throw Error('node qa/metro_transfers.mjs STAGE [--only TEXT]')
const city=await wholeMetro(stage),{service,ground}=city
const far=(a:readonly number[],b:readonly number[])=>Math.hypot(a[0]-b[0],a[2]-b[2])
let failed=0,count=0
async function check(title:string,play:()=>string|Promise<string>){
  if(!title.includes(values.only))return
  count++
  try{console.log('ok  ',title,await play())}
  catch(error){failed++;console.log('FAIL',title,(error as Error).message)}
}

// Between the branches people change at Itäkeskus, where each direction has its own platform.
const east=service.stations.find(s=>s.fi==='Itäkeskus')!
await city.streets(city.doorsAt(east.id).flatMap(d=>d.at))
for(const hz of [15,60])for(const [from,to] of [['M1','M2'],['M2','M1']] as const){
  await check('Itäkeskus from '+from+' to '+to+' at '+hz+' Hz',()=>{
    const goal=city.arrive(east.id,0,to).start,{j,start}=city.arrive(east.id,1,from)
    const door:Door={entrance:'platform',label:'platform',at:[goal],leaves:(_,p)=>Math.hypot(p.x-goal[0],p.z-goal[2])<.25&&Math.abs(p.y-goal[1])<.1}
    const way=scout(j,start,[door],'any').ways.get('platform')
    if(!way)throw Error('no way between the platforms')
    Object.assign(j.person,{x:start[0],y:start[1],z:start[2]})
    const {metres}=follow(j,way,1/hz)
    if(j.direction!==0)throw Error('still on the platform towards the west')
    const runs=service.corridors[to==='M1'?1:0][0].runs
    const {run}=board(j,0,1/hz,id=>runs.some(r=>r.id===id&&r.trip.line===to&&r.last===service.corridors[to==='M1'?1:0][0].stops.length-1))
    return Math.round(metres)+' m, then '+run
  })
}

const paths=city.read('paths.rc') as Paths&{bridges:Parameters<typeof fitBridges>[0];routes:Parameters<typeof fitBridges>[1];sharing:unknown}
paths.bridges=fitBridges(paths.bridges,paths.routes)
const routes=surfaceRoutes(routesFrom(paths),paths.turns)
const table=new DutyTable(routes,city.read('timetable.rc') as ConstructorParameters<typeof DutyTable>[1],paths.turns)
table.sharing=createSharing(paths.sharing)
table.works=new WorkCars(table)
const trams=Object.values(routes).filter(route=>route.vehicle!=='sm5').flatMap(route=>route.stops.map(stop=>{
  const {x,y,z}=route.pose(stop.s)
  return {line:route.line,at:[x,y,z] as Point}
}))
for(const station of service.stations){
  const doors=city.doorsAt(station.id)
  const pairs=doors.flatMap(door=>trams.map(tram=>({door,tram,far:far(door.at[0],tram.at)}))).sort((a,b)=>a.far-b.far)
  const best=pairs[0]
  if(!best||best.far>220)continue
  const lines=[...new Set(pairs.filter(p=>p.door===best.door&&far(p.tram.at,best.tram.at)<45).map(p=>p.tram.line))].sort().join(', ')
  await check(station.fi+' '+best.door.label+' to trams '+lines,async()=>{
    const {door,tram}=best,[x,y,z]=door.at[0],t=door.outward??0
    await city.streets([door.at[0],tram.at])
    const start=[.3,.6,1,1.5].map(k=>({x:x+k*Math.sin(t),y,z:z-k*Math.cos(t),bearing:t,pitch:0})).find(p=>{
      const s=ground.surface(p.x,p.z,p.y)
      return !s.blocked&&Math.abs(s.y-y)<.5&&Object.assign(p,{y:s.y})
    })
    if(!start)throw Error('no pavement outside the door')
    const g=new Session(routes,table,ground)
    g.startOnFoot(43200,{...start})
    const street=onStreet(g,ground)
    /** Walk to a place, and look for a new way after stepping aside for a tram. */
    const walk=(to:Point,reach:number)=>{
      const goal:Door={entrance:'goal',label:'goal',at:[to],leaves:(_,p)=>Math.hypot(p.x-to[0],p.z-to[2])<reach&&Math.abs(p.y-to[1])<.6}
      for(let tries=0;;tries++){
        if(!g.walker)throw Error('nobody on the street')
        const {x,y,z}=g.walker
        const way=scout(street,[x,y,z],[goal],'any').ways.get('goal')
        if(!way)throw Error('no way from '+[x,y,z].map(n=>n.toFixed(1)).join(', '))
        g.startOnFoot(g.clock,{x,y,z,bearing:0,pitch:0})
        try{return Math.round(follow(street,way,1/15,false,()=>!g.walking).metres)}
        catch(error){if(!(error instanceof Displaced)||tries>5)throw error}
      }
    }
    const there=walk(tram.at,3.4)
    // Whoever walks up to a tram with open doors gets on.
    if(!g.walking)return there+' m, and onto the tram'
    const back=walk([start.x,start.y,start.z],.5)
    if(!g.walking)throw Error('got onto a tram on the way back')
    return there+' m there, '+back+' m back'
  })
}
console.log(count+' changes, '+failed+' failed, city '+city.release.slice(0,8))
if(failed||!count)process.exitCode=1
