import {finite,list,numbers,record} from '../../core/rc.js'
import type {Routes,Route,Stop} from '../../core/route.js'
import type {Bridge} from '../../town/ground/spatial.js'

export type XY=[number,number]
export type Bounds=[number,number,number,number]
export interface Viewport {x:number; z:number; k:number; w:number; h:number}
export interface Projection extends Viewport {screen:(x:number,z:number)=>XY}
export interface Location {x:number; z:number}
export type MapStop=Required<Pick<Stop,'code'|'name'|'x'|'z'>> & Pick<Stop,'name_sv'|'platform'>
export type Span=Pick<Bridge,'kind'|'points'|'left'|'right'> & {name:string}
export interface MapRoute extends Route {
  line:string
  stops:(Stop & MapStop)[]
  bridgeRanges:(Span & Route['bridgeRanges'][number])[]
}
type Station=[string,string,number,number,string?]
export interface Service {line:string; headsign:string; headsign_sv?:string; stops:Station[]}
export interface Network {routes:Record<string,Service & {shape:XY[]}>}
export interface Directory {routes:Record<string,Service>}
export interface MapMeta {bounds:Bounds; cells:readonly string[]; extras?:readonly string[]}
export interface MapData {routes:Routes; network:unknown; meta:MapMeta}

export function bounds(v:unknown):v is Bounds{
  return numbers(v)&&v.length===4&&v[0]<v[2]&&v[1]<v[3]
}
export function path(v:unknown):v is XY[]{
  if(!list(v)||v.length<2)return false
  for(const p of v)if(!numbers(p)||p.length!==2||p.some(n=>Math.abs(n)>100000))return false
  return true
}
export function samples(v:unknown):boolean{
  if(!list(v)||v.length<2)return false
  for(const p of v)if(!numbers(p)||p.length!==5)return false
  return true
}
const label=(v:unknown)=>typeof v==='string'&&v.length>0
const optional=(v:unknown)=>v===undefined||typeof v==='string'

export function assertDirectory(data:unknown):asserts data is Directory{
  if(!record(data)||!record(data.routes)||!Object.keys(data.routes).length)throw Error('Missing tram network')
  for(const [key,r] of Object.entries(data.routes)){
    if(!key||key in Object.prototype||!record(r)||!label(r.line)||!label(r.headsign)||!optional(r.headsign_sv)||
        !list(r.stops)||!r.stops.length)throw Error('Invalid service '+key)
    for(const s of r.stops){
      if(!list(s)||!label(s[0])||!label(s[1])||!finite(s[2])||!finite(s[3])||!optional(s[4]))
        throw Error('Invalid network stop on '+key)
    }
  }
}

export function networkFrom(data:unknown):Network{
  assertDirectory(data)
  const routes:Network['routes']={}
  for(const [key,r] of Object.entries(data.routes)){
    if(!('shape' in r)||!path(r.shape))throw Error('Invalid shape on '+key)
    const shape=r.shape
    let length=0
    for(let i=1;i<shape.length;i++)length+=Math.hypot(shape[i][0]-shape[i-1][0],shape[i][1]-shape[i-1][1])
    if(!length||length>200000)throw Error('Invalid route length on '+key)
    routes[key]={...r,shape}
  }
  return {routes}
}

export function checkStop(s:Stop|MapStop):asserts s is MapStop{
  if(!label(s.code)||!label(s.name)||!finite(s.x)||!finite(s.z)||!optional(s.name_sv)||!optional(s.platform))
    throw Error('Invalid compiled map stop')
}
export function checkRoutes(routes:Routes):asserts routes is Record<string,MapRoute>{
  if(!Object.keys(routes).length)throw Error('No playable lines')
  for(const route of Object.values(routes)){
    if(!label(route.line)||!route.stops.length)throw Error('Missing playable line or stops')
    for(const s of route.stops)checkStop(s)
    for(const b of route.bridgeRanges){
      if(!record(b)||typeof b.name!=='string'||typeof b.kind!=='string'||!finite(b.left)||!finite(b.right)||!samples(b.points))
        throw Error('Invalid bridge on '+route.key)
    }
  }
}

export function context(canvas:HTMLCanvasElement){
  const c=canvas.getContext('2d')
  if(!c)throw Error('Map canvas unavailable')
  return c
}
