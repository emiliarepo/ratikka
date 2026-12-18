import {isSessionSave,type SessionSave} from '../../core/session.js'
import type {Routes} from '../../core/route.js'
import type {MetroSave} from '../journey.js'
import type {AccessRoute} from '../east-access/geometry.js'
import {fitsEastLeg} from '../east-access/walk.js'
import {doors,ITAKESKUS} from './layout.js'
import {itisAReviewed} from './a-approach-study.js'
import type {Point} from '../stations/frame.js'

export const itisASlot='session-itis-a-local-proof'
export const itisBSlot='session-itis-b-local-proof'
export const itisCSlot='session-itis-c-local-proof'
export const itisDSlot='session-itis-d-local-proof'
export const itisASaveVersion='itis-a-stage-1'
// Exact release identity, local authorization, and the original validated
// atlas are independent gates. A URL alone cannot activate production.
function localItisPreview(revision:string|undefined,hostname:string,search:string,door:'a'|'b'|'c'|'d'){
  const flags=new URLSearchParams(search)
  return revision===itisAReviewed.release&&['localhost','127.0.0.1','[::1]'].includes(hostname)&&
    flags.has('qa')&&flags.has('itakeskus-'+door+'-same-world')
}
export const localItisAPreview=(revision:string|undefined,hostname:string,search:string)=>
  localItisPreview(revision,hostname,search,'a')
export const localItisBPreview=(revision:string|undefined,hostname:string,search:string)=>
  localItisPreview(revision,hostname,search,'b')
export const localItisCPreview=(revision:string|undefined,hostname:string,search:string)=>
  localItisPreview(revision,hostname,search,'c')
export const localItisDPreview=(revision:string|undefined,hostname:string,search:string)=>
  localItisPreview(revision,hostname,search,'d')
export const localItisWestSharedPreview=(revision:string|undefined,hostname:string,search:string)=>
  localItisAPreview(revision,hostname,search)&&localItisBPreview(revision,hostname,search)&&
  new URLSearchParams(search).has('itakeskus-ab-shared-hall')
export function readItisDOutdoorCheckpoint(value:unknown,routes:Routes):Extract<SessionSave,{mode:'walk'}>|null{
  return isSessionSave(value,routes)&&value.mode==='walk'?value:null
}
export interface ItisASnapshot {
  v:typeof itisASaveVersion
  asset:string
  entrance:string
  surface:Extract<SessionSave,{mode:'walk'}>
}
export const isItisARoute=(route:AccessRoute|undefined):route is AccessRoute=>
  !!route&&route.station===ITAKESKUS&&route.id===doors.A.id&&route.door==='A'
export const isItisBRoute=(route:AccessRoute|undefined):route is AccessRoute=>
  !!route&&route.station===ITAKESKUS&&route.id===doors.B.id&&route.door==='B'
export const isItisCRoute=(route:AccessRoute|undefined):route is AccessRoute=>
  !!route&&route.station===ITAKESKUS&&route.id===doors.C.id&&route.door==='C'&&route.deck===1&&!route.lift
export function isItisASnapshotLike(value:unknown){
  if(!value||typeof value!=='object'||Array.isArray(value))return false
  const p=value as Partial<ItisASnapshot>
  return p.v===itisASaveVersion&&p.asset===itisAReviewed.release&&p.entrance===doors.A.id&&
    !!p.surface&&typeof p.surface==='object'&&p.surface.mode==='walk'
}

// A cold checkpoint gets a real surface footing first. The stored city
// checkpoint preserves queue/parked state and clock, not a second player.
export function makeItisASnapshot(s:MetroSave, surface:SessionSave|null, route:AccessRoute):ItisASnapshot|undefined{
  if(!surface||surface.mode!=='walk'||surface.time!==s.time||s.mode!=='walk'||
    s.station!==ITAKESKUS||s.direction!==route.deck||!isItisARoute(route))return
  const [x,y,z]=route.outside
  return {v:itisASaveVersion,asset:itisAReviewed.release,entrance:route.id,
    surface:{...surface,point:{x,y,z,bearing:route.outward+Math.PI,pitch:s.person.pitch}}}
}
export function readItisASnapshot(s:MetroSave,routes:Routes,route:AccessRoute|undefined,
    pilot:boolean,owns:(deck:0|1, at:Point)=>boolean){
  const v=s.itisA, surface=v?.surface, p=s.person, at:Point=[p.x,p.y,p.z]
  if(!pilot||!isItisASnapshotLike(v)||!v||!surface||!isItisARoute(route)||
    s.station!==ITAKESKUS||s.mode!=='walk'||s.direction!==route.deck||s.mappedCentral!==undefined||
    surface.time!==s.time||!isSessionSave(surface,routes)||surface.mode!=='walk')return
  if(Math.hypot(surface.point.x-route.outside[0],surface.point.y-route.outside[1],surface.point.z-route.outside[2])>.015)return
  if(s.eastAccess){
    const e=s.eastAccess
    if(e.entrance!==route.id||e.deck!==route.deck||e.asset!==itisAReviewed.metro||e.leg!==0||
      e.liftAt!==undefined||!fitsEastLeg(route,at,0))return
  }else if(!owns(route.deck,at)||owns(route.deck===0?1:0,at))return
  return v
}
