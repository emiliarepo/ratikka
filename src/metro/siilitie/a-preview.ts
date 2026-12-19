import {isSessionSave,type SessionSave} from '../../core/session.js'
import type {Routes} from '../../core/route.js'
import type {MetroSave} from '../journey.js'
import type {AccessRoute} from '../east-access/geometry.js'
import {SIILI_A,SIILITIE} from './survey.js'
import {siiliASignedRoute} from './a-belts.js'
import {siiliAReviewed,fitsSiiliAStageLeg} from './a-dispatch.js'
import type {Point} from '../stations/frame.js'

export const siiliASlot='session-siili-a-local-proof'
export const siiliASaveVersion='siili-a-stage-1'
// Exact release identity, local authorization, and the original validated
// atlas are independent gates. A URL alone cannot activate production.
export function localSiiliAPreview(revision:string|undefined, hostname:string, search:string){
  const flags=new URLSearchParams(search)
  return revision===siiliAReviewed.release&&['localhost','127.0.0.1','[::1]'].includes(hostname)&&
    flags.has('qa')&&flags.has('siilitie-a-same-world')
}
export interface SiiliASnapshot {
  v:typeof siiliASaveVersion
  asset:string
  entrance:string
  surface:Extract<SessionSave,{mode:'walk'}>
}
export const isSiiliARoute=(route:AccessRoute|undefined):route is AccessRoute=>
  !!route&&route.station===SIILITIE&&route.id===SIILI_A&&route.door==='A'
export function isSiiliASnapshotLike(value:unknown){
  if(!value||typeof value!=='object'||Array.isArray(value))return false
  const p=value as Partial<SiiliASnapshot>
  return p.v===siiliASaveVersion&&p.asset===siiliAReviewed.release&&p.entrance===SIILI_A&&
    !!p.surface&&typeof p.surface==='object'&&p.surface.mode==='walk'
}

// A cold checkpoint gets a real surface footing first. The stored city
// checkpoint preserves queue/parked state and clock, not a second player.
export function makeSiiliASnapshot(s:MetroSave, surface:SessionSave|null, route:AccessRoute):SiiliASnapshot|undefined{
  if(!surface||surface.mode!=='walk'||surface.time!==s.time||s.mode!=='walk'||
    s.station!==SIILITIE||s.direction!==route.deck||!isSiiliARoute(route))return
  const [x,y,z]=route.outside
  return {v:siiliASaveVersion,asset:siiliAReviewed.release,entrance:route.id,
    surface:{...surface,point:{x,y,z,bearing:route.outward+Math.PI,pitch:s.person.pitch}}}
}
export function readSiiliASnapshot(s:MetroSave,routes:Routes,route:AccessRoute|undefined,
    pilot:boolean,owns:(deck:0|1, at:Point)=>boolean){
  const v=s.siiliA, surface=v?.surface, p=s.person, at:Point=[p.x,p.y,p.z]
  if(!pilot||!isSiiliASnapshotLike(v)||!v||!surface||!isSiiliARoute(route)||
    s.station!==SIILITIE||s.mode!=='walk'||s.direction!==route.deck||s.mappedCentral!==undefined||
    surface.time!==s.time||!isSessionSave(surface,routes)||surface.mode!=='walk')return
  if(Math.hypot(surface.point.x-route.outside[0],surface.point.y-route.outside[1],surface.point.z-route.outside[2])>.015)return
  if(s.eastAccess){
    const e=s.eastAccess
    if(e.entrance!==route.id||e.deck!==route.deck||e.asset!==siiliAReviewed.metro||e.leg!==0||
      e.liftAt!==undefined||!fitsSiiliAStageLeg(siiliASignedRoute(route,e.inbound),at,0))return
  }else if(!owns(route.deck,at))return
  return v
}
