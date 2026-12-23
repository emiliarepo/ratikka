import {parseArgs} from 'node:util'
import {crossedStreetPortal} from '../web/stations/parts/access/street-portal.js'
import {m300Side} from '../web/vehicles/m300/geometry.js'
import {stockGeometry} from '../web/vehicles/metro-stock.js'
import {callAt} from '../web/travel/metro/service.js'
import type {DirectionId} from '../web/travel/metro/journey.js'
import {follow,scout,type Door,type Mode,type Point,type Steps,type Way} from './page/metro-walks.mjs'
import {wholeMetro} from './metro_stations.mjs'

/** Walk every Metro entrance between the train and the door, without a browser. See docs/metro.md#checks. */
const {values,positionals:[stage]}=parseArgs({allowPositionals:true,options:{
  station:{type:'string',default:''},part:{type:'string',default:'1/1'},routes:{type:'boolean'},map:{type:'boolean'},lifts:{type:'boolean'},
}})
if(!stage)throw Error('node qa/metro_entrances.mjs STAGE [--station NAMES] [--part 1/4] [--routes] [--map] [--lifts]')
const city=await wholeMetro(stage),{service,portals,sourceEast}=city
const names=values.station.split(',').filter(Boolean)

const packed=(station:string,entrance:string)=>city.metro.stations.find(s=>s.id===station)!.entrances
  .filter(e=>e.id===entrance).map(e=>[e.x,e.y,e.z] as Point)
function doorsAt(station:string):Door[]{
  const doors:Door[]=portals.atStation(station).filter(d=>portals.canExit(d.entrance)).map(d=>({
    entrance:d.entrance,label:d.label,at:[d.threshold.point],
    leaves:(from,to)=>crossedStreetPortal(d.threshold,from,[to.x,to.y,to.z],false)}))
  for(const g of sourceEast.gates)if(g.station===station)doors.push({
    entrance:g.entrance,label:g.label,at:[g.threshold.point],
    leaves:(from,to)=>sourceEast.crossing(from,[to.x,to.y,to.z],false,station)?.id===g.entrance})
  for(const room of city.westRooms)if(room.station===station)for(const p of room.points)doors.push({
    entrance:p.entrance,label:p.label,at:[[p.x,p.y,p.z] as Point,...packed(station,p.entrance)],
    leaves:(from,to)=>room.crossing(from,to,false)?.id===p.entrance})
  return doors
}

/** Get off a train at the middle of the platform. */
function arrive(station:string,direction:DirectionId){
  const j=city.journey(),branch=service.corridors.findIndex(pair=>pair[direction].stops.some(s=>s.station===station))
  const route=service.corridors[branch][direction],index=route.stops.findIndex(s=>s.station===station),first=index===0
  const from=first?0:index-1,run=route.runs.find(r=>r.first<=from&&r.last>=Math.max(index,1)&&callAt(r,from).depart>43200)!
  j.start({mode:'ride',direction,index:from,line:branch?'M1':undefined,time:callAt(run,from).depart-9})
  if(!first)j.advance(callAt(run,index).arrive+5-callAt(run,from).depart+8,{})
  const doors=stockGeometry(run.stock).doors,middle=doors[Math.floor(doors.length/2)]
  j.rider={x:m300Side(route.stops[index].side)*.9,z:-middle,bearing:0,pitch:0}
  const foot=j.doorFoot
  if(!foot)throw Error('cannot get off')
  j.leaveTrain(foot)
  return {j,start:[foot.x,foot.y,foot.z] as Point}
}

/** Where somebody can go in a straight line from here, for a look at a fault. `o` marks the way. */
function plan(j:ReturnType<typeof arrive>['j'],way:Way){
  const {x,y,z}=j.person,rows=[[x,y,z].map(n=>n.toFixed(2)).join(', ')+' '+(j.lift()?.label??'')]
  const path=way.legs.flatMap(leg=>leg.kind==='walk'?leg.path:[...leg.into,leg.end])
  for(let v=-1.8;v<1.81;v+=.15){
    let row=''
    for(let u=-1.8;u<1.81;u+=.15){
      const p={x,y,z,bearing:0,pitch:0},n=Math.ceil(Math.hypot(u,v)/.05)
      let free=true
      for(let i=0;i<n&&free;i++)free=j.move(p,u/n,v/n)
      const on=path.some(q=>Math.hypot(q[0]-x-u,q[2]-z-v)<.08&&Math.abs(q[1]-y)<.5)
      row+=on?free?'o':'x':free?'.':'#'
    }
    rows.push(row)
  }
  for(const leg of way.legs)rows.push(leg.kind+' '+(leg.kind==='walk'?[leg.path[0],...leg.path.slice(-3)]:[leg.into[0],leg.into.at(-1)!,leg.end]).map(p=>p.map(n=>n.toFixed(2)).join(',')).join('  '))
  return rows.join('\n')
}

/** Share the stations out by their number of doors. The shares together always hold every station. */
function share(){
  const [part,of]=values.part.split('/').map(Number),loads=Array<number>(of).fill(0)
  if(!(part>=1&&part<=of))throw Error('Give a part such as 2/4')
  const rows=service.stations.map(station=>({station,doors:doorsAt(station.id).length})).sort((a,b)=>b.doors-a.doors)
  return new Set(rows.filter(({doors})=>{
    const to=loads.indexOf(Math.min(...loads))
    loads[to]+=doors
    return to===part-1
  }).map(row=>row.station))
}

const mine=share()
let failed=0,walks=0,seconds=0
for(const station of service.stations){
  if(!mine.has(station)||names.length&&!names.some(n=>station.fi.toLowerCase().startsWith(n.toLowerCase())))continue
  const doors=doorsAt(station.id),began=Date.now()
  await city.streets(doors.flatMap(d=>d.at))
  if(values.lifts){
    const {j,start}=arrive(station.id,0),{lifts}=scout(j,start,doors,'any',false,new Map(),true)
    console.log(station.fi,((Date.now()-began)/1000).toFixed(0)+' s, '+lifts.length+' lifts')
    for(const {lobby,floors} of lifts){
      walks++
      const bad=!floors.length?'CANNOT BE USED':floors.some(f=>!f.free)?'NO WAY OUT':''
      if(bad)failed++
      const near=(p:Point)=>{
        const door=doors.map(d=>({label:d.label,far:Math.min(...d.at.map(q=>Math.hypot(q[0]-p[0],(q[1]-p[1])*8,q[2]-p[2])))})).sort((a,b)=>a.far-b.far)[0]
        return p[1].toFixed(1)+' m'+(Math.abs(p[1]-start[1])<.3?' platform':door&&door.far<60?' near '+door.label:'')
      }
      console.log('  '+[lobby,...floors.map(f=>f.at)].map((p,i)=>(i?'to ':'from '+p[0].toFixed(0)+', '+p[2].toFixed(0)+' at ')+near(p)+(i&&!floors[i-1].free?' (no way out)':'')).join(', '),bad)
    }
    continue
  }
  const reached=new Map(doors.map(d=>[d.entrance,[] as string[]]))
  const steps:Steps=new Map()
  for(const mode of ['stairs','lift'] as const satisfies Mode[]){
    const {j,start}=arrive(station.id,0)
    const out=scout(j,start,doors,mode,false,steps)
    const back=mode==='stairs'?scout(j,start,doors,mode,true,steps):out
    for(const door of doors){
      const way=out.ways.get(door.entrance),home=back.ways.get(door.entrance)
      if(!way||!home)continue
      const row=reached.get(door.entrance)!
      row.push(mode+' '+Math.round(way.metres)+' m'+(way.lifts?' '+way.lifts+' lifts':''))
      if(values.routes)continue
      for(const hz of [15,60]){
        const go=arrive(station.id,0)
        walks++
        try{
          Object.assign(go.j.person,{x:start[0],y:start[1],z:start[2]})
          const down=follow(go.j,way,1/hz)
          const up=follow(go.j,home,1/hz,true)
          seconds+=down.seconds+up.seconds
        }catch(error){
          failed++
          row.push(hz+' Hz: '+(error as Error).message)
          if(values.map)console.log(plan(go.j,home))
        }
      }
    }
  }
  const missing=doors.filter(d=>!reached.get(d.entrance)!.length)
  failed+=missing.length
  console.log(station.fi,((Date.now()-began)/1000).toFixed(0)+' s')
  for(const d of doors)console.log('  '+d.label+' '+d.entrance+': '+(reached.get(d.entrance)!.join(', ')||'NO WAY'))
}
console.log(walks+' round trips, '+failed+' failed, '+Math.round(seconds/60)+' minutes on foot, city '+city.release.slice(0,8))
if(failed||!walks&&!values.routes)process.exitCode=1
