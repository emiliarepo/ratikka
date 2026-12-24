// Step from every open door to the platform and back: trams, commuter trains and the Metro, at every stop of every route.
import {mostUnits,unitsAt,unitsThatFit} from '../../web/vehicles/commuter/coupling.js'
import type {Route} from '../../web/core/route.js'
import {existsSync} from 'node:fs'
import {join} from 'node:path'
import {World,type Point} from './ground.mjs'
import {stride,type Stop} from './walk.mjs'
import {list,numbers,record} from '../waychecks/paths.mjs'
import {shortPlatforms} from '../../web/vehicles/compact.js'
import {x54} from '../../web/vehicles/artic/interior.js'
import {valmet} from '../../web/vehicles/valmet/interior.js'
import {lineStocks,trains} from '../../web/vehicles/train-type.js'

const PACE=.15
// Where a passenger may stand, in metres from the middle of the track. The first row is beside the vehicle.
const STAND={train:[[1.75,1.95,2.2,2.4],[3.35,3.1,2.8]],tram:[[1.75,1.95],[2.5,2.3,2.15]]} as const

/** The first thing between two points at the height of the first, walking both ways. */
export function between(world:World,a:Point,b:Point):Stop|null{
  for(const [from,to] of [[a,b],[b,a]]){
    const n=Math.ceil(Math.hypot(to[0]-from[0],to[2]-from[2])/PACE)
    let p=from
    for(let i=1;i<=n;i++){
      const q=stride(world,p,from[0]+(to[0]-from[0])*i/n,from[2]+(to[2]-from[2])*i/n)
      if(!Array.isArray(q))return q
      p=q
    }
  }
  return null
}

/** Every unit of every commuter train that stops here, of any type and length, or the usual tram. */
const vehiclesAt=(route:Route,stop:Route['stops'][number])=>route.vehicle==='sm5'?
  lineStocks(route.line).flatMap(stock=>Array.from({length:stop.deck?unitsThatFit(route,mostUnits(route.line,stock),stock):1},
    (_,i)=>unitsAt(route,{s:stop.s,units:i+1,stock}))).flat().map(({s,stock})=>({s,saloon:trains[stock].saloon})):
  [{s:stop.s,saloon:shortPlatforms(route.line)?valmet:x54}]

export interface DoorRow {t:'door';line:string;mode:'tram'|'train'|'metro';stop:string;door:number;why:string;by?:string;size:number;at:Point}

/** `wanted` leaves out stops away from the tiles that are measured. */
export function* surfaceDoors(world:World,wanted:(x:number,z:number)=>boolean=()=>true):Generator<DoorRow|null>{
  const seen=new Set<string>()
  for(const [key,route] of Object.entries(world.routes)){
    const train=route.vehicle==='sm5'
    // Long-distance trains only pass, and some lines end at a stop beyond the map.
    if(route.passing)continue
    for(const stop of route.stops){
      if(!stop.code||!wanted(route.pose(stop.s).x,route.pose(stop.s).z))continue
      const doors=vehiclesAt(route,stop).flatMap(({s,saloon})=>saloon.portals(route as never,{s,doorSide:stop.side} as never)) as {point(out:number,along?:number):{x:number;z:number};y:number;sill?:number;entryOffset?:number}[]
      for(const [door,d] of doors.entries()){
        const spot=(out:number)=>d.point(out,d.entryOffset??0),{x,z}=spot(1.75)
        const id=[x,z].map(v=>Math.round(v/.8)).join()
        if(seen.has(id)||!world.tile(x,z))continue
        seen.add(id)
        const sill=d.sill??(train?.55:.27),y=d.y+sill
        const stands=(out:number):Point|null=>{
          const q=spot(out),s=world.ground.surface(q.x,q.z,y)
          return !s.blocked&&Math.abs(s.y-y)<.45?[q.x,s.y,q.z]:null
        }
        const row={t:'door',line:route.line??key,mode:train?'train':'tram',stop:stop.name??stop.code??'?',door} as const
        const [beside,away]=STAND[train?'train':'tram'],first=(row:readonly number[])=>row.reduce<Point|null>((a,out)=>a??stands(out),null)
        const edge=first(beside)
        const back=first(away)
        if(!edge||!back){
          const q=spot(2.1),s=world.ground.surface(q.x,q.z,y)
          if(s.missing!==undefined&&s.kind==='water')continue
          const id=s.blocked&&!s.object?world.outline(s.x,s.z):undefined
          yield {...row,why:id?id.startsWith('b')?'house':'wall':s.blocked?'platform fittings':'no platform',by:id,size:+Math.abs(s.y-y).toFixed(2),at:[x,y,z]}
          continue
        }
        const hit=between(world,back,edge)
        yield hit&&hit.why!=='edge'?{...row,why:hit.why,by:hit.id,size:+hit.size.toFixed(2),at:hit.at}:null
      }
    }
  }
}

export interface Landing {stop:string;mode:string;line:string;at:Point}

/** Where somebody stands after stepping out of the first, middle and last door at each stop. */
export function* landings(world:World,wanted:(x:number,z:number)=>boolean):Generator<Landing>{
  const seen=new Set<string>()
  for(const [key,route] of Object.entries(world.routes)){
    if(route.passing)continue
    const train=route.vehicle==='sm5'
    for(const stop of route.stops){
      const pose=route.pose(stop.s)
      if(!stop.code||!wanted(pose.x,pose.z))continue
      const doors=vehiclesAt(route,stop).flatMap(({s,saloon})=>saloon.portals(route as never,{s,doorSide:stop.side} as never)) as {point(out:number,along?:number):{x:number;z:number};y:number;sill?:number;entryOffset?:number}[]
      for(const d of [doors[0],doors[doors.length>>1],doors[doors.length-1]])for(const out of train?[2.4,2.2,1.95]:[1.95,1.75]){
        const {x,z}=d.point(out,d.entryOffset??0),y=d.y+(d.sill??(train?.55:.27)),id=[x,z].map(v=>Math.round(v/2)).join()
        const s=world.tile(x,z)?world.ground.surface(x,z,y):undefined
        if(!s||s.blocked||Math.abs(s.y-y)>.45)continue
        // Stations below ground lead up through rooms of their own.
        if(!seen.has(id)&&world.bare(x,z)<y+6)yield {stop:stop.name??stop.code??'?',mode:train?'train':'tram',line:route.line??key,at:[x,s.y,z]}
        seen.add(id)
        break
      }
    }
  }
}

/** Free places around every Metro entrance. One of them must lead to a street. */
export function* metroEntrances(world:World,wanted:(x:number,z:number)=>boolean):Generator<Landing>{
  for(const file of ['trunk/metro.rc','kivenlahti.json','matinkyla.json','mellunmaki.json','vuosaari.json'].filter(f=>existsSync(join(world.city,f)))){
    const data=world.read(file)
    for(const s of record(data)&&list(data.stations)?data.stations.filter(record):[])for(const e of list(s.entrances)?s.entrances.filter(record):[]){
      const {x,z}=e
      if(typeof x!=='number'||typeof z!=='number'||!wanted(x,z)||!world.tile(x,z))continue
      // The entrance itself is a door in a house, so begin beside it.
      for(const [a,b] of [[0,0],[2,0],[-2,0],[0,2],[0,-2],[4,0],[-4,0],[0,4],[0,-4],[6,6],[-6,6],[6,-6],[-6,-6]]){
        const g=world.ground.surface(x+a,z+b,world.bare(x+a,z+b))
        if(!g.blocked)yield {stop:`${String(s.fi)} ${String(e.label??e.id)}`,mode:'metro',line:'M',at:[x+a,g.y,z+b]}
      }
    }
  }
}

/** Open-air Metro platforms are drawn by the stations, so look only for things of the city in front of the doors. */
export function* metroDoors(world:World,wanted:(x:number,z:number)=>boolean=()=>true):Generator<DoorRow|null>{
  const files=['trunk/metro.rc','kivenlahti.json','matinkyla.json','mellunmaki.json','vuosaari.json'].filter(f=>existsSync(join(world.city,f)))
  const train=world.read('trunk/metro.rc') as {train:{doors:number[];floor:number}}
  for(const file of files){
    const data=world.read(file)
    if(!record(data)||!list(data.directions))continue
    const names=new Map((list(data.stations)?data.stations:[]).filter(record).map(s=>[s.id,String(s.fi)]))
    for(const way of data.directions){
      if(!record(way)||!list(way.points)||!list(way.stops)||!way.points.every(numbers))continue
      const p=way.points
      const at=(s:number)=>{
        const i=Math.max(1,p.findIndex(q=>q[0]>=s)),a=p[i-1],b=p[i],t=(s-a[0])/(b[0]-a[0]||1),d=Math.hypot(b[1]-a[1],b[3]-a[3])||1
        return {x:a[1]+(b[1]-a[1])*t,y:a[2]+(b[2]-a[2])*t,z:a[3]+(b[3]-a[3])*t,u:(b[1]-a[1])/d,v:(b[3]-a[3])/d}
      }
      for(const stop of way.stops){
        if(!record(stop)||typeof stop.s!=='number'||!wanted(at(stop.s).x,at(stop.s).z))continue
        const side=stop.side==='left'?-1:1
        for(const [door,offset] of train.train.doors.entries()){
          const q=at(stop.s+offset),y=q.y+train.train.floor
          const spot=(out:number):Point=>[q.x-q.v*side*out,y,q.z+q.u*side*out],a=spot(1.7),b=spot(3.2)
          const bare=world.bare(b[0],b[2])
          // Below ground the station draws everything.
          if(!Number.isFinite(bare)||bare>y+6)continue
          const row={t:'door',line:'M',mode:'metro',stop:names.get(stop.station)??String(stop.code),door,at:b} as const
          const fence=world.fences(b[0],b[2])?.crossed(a,b)
          // The stations cut the ground themselves, so its height says nothing here.
          yield fence?{...row,why:fence.kind,by:fence.id,size:1}:null
        }
      }
    }
  }
}
