import {isTrain,trainNames,trainStock} from '../../vehicles/train-type.js'
import {lineStock} from '../../vehicles/metro-stock.js'
import {lineKey,type Routes} from '../../core/route.js'
import type {Session,SessionTraffic,StartOptions} from '../../travel/session.js'
import type {Tile} from '../../town/ground/spatial.js'
import type {Direction} from './lines.js'
import type {MetroLine} from '../map/index.js'
import {assertDirectory,checkStop,type Location,type MapStop} from '../map/data.js'
import {numberFor,stopPoint} from '../../travel/session.js'
import {isNonRevenueLine} from '../../travel/depot.js'
import {cellKey,Ground,hydrate} from '../../town/ground/spatial.js'
import {file} from '../../town/ground/files.js'
import {interior,isScenery} from '../../vehicles/stock.js'

export interface CatalogueStage {network:unknown; routes:Routes; meta:{cells:readonly string[]}}
/** serviceCount leaves out a last stop that only turns the tram round. */
export interface LineDirection extends Direction {alias:string;stops:StopRow[];metro?:MetroLine;serviceCount?:number}
export interface StopRow extends MapStop {
  dir:LineDirection; index:number; alias:string; covered:boolean
  entry?:never; number?:never; key?:never; bearing?:never
}
export interface VehicleRow extends Location {
  dir:LineDirection; entry:Exclude<SessionTraffic,{parked:true}>; number:number; stop:StopRow; alias:string; code?:never
}
export interface Pin extends Location {
  bearing?:number; key?:string; dir?:never; code?:never; entry?:never
}
export type SearchRow=StopRow|VehicleRow
export type Selection=SearchRow|(Pin & {name:string})

export const fold=(s:unknown)=>String(s??'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().trim()

export function metroDirection(metro:MetroLine){
  const {key,line,destination,stops}=metro
  const dir:LineDirection={key,line,destination,ride:true,metro,alias:fold(['Metro',...lineStock[line],destination].join(' ')),stops:[]}
  dir.stops=stops.map((s,index)=>({...s,dir,index,alias:fold(s.name+' '+s.name_sv)}))
  return dir
}

// One row per boarding direction. Only compiled routes provide running positions.
export function catalogue({network,routes,meta}:CatalogueStage){
  assertDirectory(network)
  const cells=new Set(meta.cells),directions:LineDirection[]=[]
  for(const [key,r] of Object.entries(network.routes)){
    const route=routes[key],last=r.stops[r.stops.length-1]
    const dir:LineDirection={alias:"",stops:[],key,line:r.line,destination:route?.destination||r.headsign,ride:!!route&&!isNonRevenueLine(r.line,route.vehicle)}
    if(route?.vehicle==='sm5')dir.vehicle='sm5'
    if(route)dir.serviceCount=route.serviceCount
    dir.alias=fold([dir.vehicle?'train '+trainNames[trainStock(dir.line)]+' lähijuna':'',dir.destination,route?.destinationSV,r.headsign_sv,last[1],last[4]].join(' '))
    const stops:MapStop[]=route?route.stops.map(s=>{checkStop(s);return s}):
      r.stops.map(([code,name,x,z,name_sv])=>({code,name,x,z,name_sv}))
    if(!stops.length)throw Error('Missing compiled stops on '+key)
    dir.stops=stops
      .map(({code,name,x,z,name_sv,platform},index)=>({
        dir,index,code,name,x,z,name_sv,platform,covered:cells.has(cellKey(x,z)),
        alias:fold([name,name_sv].join(' '))
      }))
    directions.push(dir)
  }
  return directions.sort((a,b)=>a.line.localeCompare(b.line,'fi',{numeric:true}))
}

export function vehicles(directions:readonly LineDirection[],g:Pick<Session,"traffic"|"routes"|"controlled">){
  const out:VehicleRow[]=[]
  for(const entry of g.traffic){
    if(isScenery(entry.stock))continue
    const key=lineKey(g.routes,entry.key),dir=directions.find(d=>d.key===key)
    if(!dir?.ride||entry.parked||entry.uid===g.controlled||entry.active===false)continue
    const route=g.routes[entry.key],{x,z}=route.pose(entry.s)
    const stop=dir.stops[entry.stop>=0?entry.stop:route.next(entry.s)]
    const number=entry.number??numberFor(entry)
    const stock=isTrain(entry.stock)?trainNames[entry.stock]:entry.stock==='sparakoff'?'SpåraKOFF':entry.stock==='valmet'?'valmet':entry.stock==='x34'?'artic x34':'artic x54'
    out.push({dir,entry,x,z,number,stop,alias:fold((dir.vehicle?'train ':'tram ')+stock+' '+number+' '+stop.alias)})
  }
  return out
}

/** The next stops of a vehicle by its timetable, and how many of its seats are taken. */
export function outlook({entry,number}:Pick<VehicleRow,'entry'|'number'>,routes:Routes,count=4){
  const route=routes[entry.key],{arrive}=entry.run,room=isScenery(entry.stock)?null:interior(entry.stock)
  const end=Math.min(route.serviceCount,arrive.length),stops:{name:string;time:number}[]=[]
  for(let i=entry.stop>=0?entry.stop+1:route.next(entry.s);i<end&&stops.length<count;i++){
    const {name}=route.stops[i]
    if(name)stops.push({name,time:arrive[i]+entry.offset})
  }
  return {stops,seats:room?.seats.length??0,taken:room?.seats.filter((_,i)=>room.occupied(number,i)).length??0}
}

export function search(rows:readonly SearchRow[],query:string,filter:string|undefined|null,pose:Location){
  const words=fold(query).replace(/\b([a-z])\s+(?=\d{2,4}\b)/g,'$1').split(/\s+/).filter(Boolean)
  type Match={row:SearchRow;rank:number;d:number}
  const result:Match[]=[],platforms=new Map<string,Match>()
  for(const row of rows){
    const {dir,alias,code,entry}=row
    if(filter&&dir.key!==filter)continue
    const line=fold(dir.line),id=fold(code)
    const matches=words.every(w=>{
      if(w===line||entry&&(w==='#'+row.number||w===String(row.number)))return true
      if(/^\d{1,2}[a-z]?$/.test(w))return !entry&&w.startsWith('0')&&id.slice(1).startsWith(w)
      if(/^\d+$/.test(w))return id.slice(1).startsWith(w)
      return id.startsWith(w)||alias.includes(w)||dir.alias.includes(w)
    })
    if(!matches)continue
    const direct=!entry&&words.some(w=>w===id||fold(row.name).startsWith(w)||fold(row.name_sv).startsWith(w))
    const rank=direct?-1:entry?0:1
    const match={row,rank,d:Math.hypot(row.x-pose.x,row.z-pose.z)}
    if(entry)result.push(match)
    else if(!platforms.has(code)||dir.ride&&!platforms.get(code)?.row.dir.ride)platforms.set(code,match)
  }
  return result.concat([...platforms.values()]).sort((a,b)=>a.rank-b.rank||a.d-b.d).map(r=>r.row)
}

// Validate without evicting scenery under the current player or mutating the session.
export async function landing(row:StopRow|Pin,g:Pick<Session,"routes"|"ground">,read:(key:string)=>Tile|Promise<Tile>=async key=>hydrate(await file('tiles/'+key+'.rc'))){
  const p=row.dir&&g.routes[row.dir.key]?stopPoint(g.routes[row.dir.key],row.index):row
  const key=cellKey(p.x,p.z),ground=g.ground
  if(!(ground instanceof Ground))throw Error("Missing city ground")
  // The deck index also spans water cells where there is no terrain file.
  let probe=ground
  if(ground.keys.has(key)){
    const tile=ground.tiles.get(key)??await read(key)
    probe=new Ground(ground.meta,{bridges:[],platforms:[]},ground.levels.section)
    probe.levels=ground.levels
    probe.tiles.set(key,tile)
  }
  const origin=probe.surface(p.x,p.z)
  if(origin.kind==='water')return null
  // Prefer a nearby footway over the road or track centre in HSL stop coordinates.
  let fallback:(Location & {bearing:number})|undefined
  for(let i=0;i<8*18**2;i++){
    const a=2.39996323*i,r=Math.sqrt(i/8),x=p.x+r*Math.cos(a),z=p.z+r*Math.sin(a)
    if(cellKey(x,z)!==key)continue
    const s=probe.surface(x,z)
    if(s.blocked||!Number.isFinite(s.y)||['tracks','track','ballast','water'].includes(s.kind))continue
    if(![[.38,0],[-.38,0],[0,.38],[0,-.38]].every(([dx,dz])=>probe.move({x,y:s.y,z},dx,dz)))continue
    const spot={x,z,bearing:p.bearing??Math.atan2(p.x-x,z-p.z)}
    if(!['asphalt','cycle','roadsetts','crossing'].includes(s.kind))return spot
    fallback??=spot
  }
  return fallback??null
}

export function rideOptions(g:Pick<Session,"traffic"|"table"|"clock"|"meters"|"seat">,{entry}:Pick<VehicleRow,"entry">):StartOptions|null{
  const live=g.traffic.find(t=>!t.parked&&t.active!==false&&t.key===entry.key&&
    t.run.uid===entry.run.uid&&t.offset===entry.offset&&t.uid===entry.uid)
  if(!live||live.parked||isScenery(live.stock)||g.table.byId.get(live.run.uid)!==live.run)return null
  return {mode:'ride',key:live.key,time:g.clock,s:live.s,rideId:live.run.uid,
    ...(live.stock?{stock:live.stock,number:live.number}:{}),
    offset:live.offset,meters:g.meters,seat:g.seat}
}
