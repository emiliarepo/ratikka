import {isSessionSave,type SessionSave} from '../../core/session.js'
import type {Routes} from '../../core/route.js'
import type {MetroSave} from '../journey.js'
import type {StreetPortal} from '../access/street-portal.js'
import {lauttaBInclineArchive,lauttaBStation,lauttisUpperWest,lauttisUpperEast,localLauttisMallNative} from './lauttasaari-b-admission.js'

export const lauttisContinueSlot='session-lauttis-mall-native-local-proof'
const version='lauttis-mall-native-1'
export const lauttisOuterDoor=(v:unknown):v is typeof lauttisUpperWest|typeof lauttisUpperEast=>
  v===lauttisUpperWest||v===lauttisUpperEast
export const localLauttisMallContinue=(asset:string|undefined,host:string,search:string)=>
  localLauttisMallNative(asset,host,search)&&new URLSearchParams(search).has('lauttis-continue-qa')

export interface LauttisSnapshot {
  v:typeof version
  asset:typeof lauttaBInclineArchive
  entrance:typeof lauttisUpperWest|typeof lauttisUpperEast
  surface:Extract<SessionSave,{mode:'walk'}>
}

export function isLauttisSnapshotLike(v:unknown): v is LauttisSnapshot{
  if(!v||typeof v!=='object'||Array.isArray(v))return false
  const p=v as Partial<LauttisSnapshot>
  return p.v===version&&p.asset===lauttaBInclineArchive&&lauttisOuterDoor(p.entrance)&&
    !!p.surface&&typeof p.surface==='object'&&p.surface.mode==='walk'
}

export function lauttisCheckpointAnchor(door:StreetPortal){
  if(door.station!==lauttaBStation||!lauttisOuterDoor(door.entrance)||!door.streetStart)return
  const [x,y,z]=door.streetStart
  const [a,,c]=door.threshold.point,o=door.threshold.outward,s=Math.sin(o),n=Math.cos(o)
  if((x-a)*s-(z-c)*n<1.8||Math.abs((x-a)*n+(z-c)*s)>.08)return
  return {x,y,z,bearing:o+Math.PI,pitch:0,entrance:door.entrance}
}

// The exterior anchor restores the original Stage session only. The Metro
// body retains its own exact in-station pose; nothing spawns a second walker.
export function makeLauttisSnapshot(s:MetroSave,surface:SessionSave|null,
    door:StreetPortal,ground:{y:number;missing?:boolean;blocked?:boolean;kind:string}):LauttisSnapshot|undefined{
  const a=lauttisCheckpointAnchor(door)
  if(!a||s.mode!=='walk'||s.station!==lauttaBStation||surface?.mode!=='walk'||s.time!==surface.time||
    ground.missing||ground.blocked||ground.kind==='water'||!Number.isFinite(ground.y)||Math.abs(a.y-ground.y)>.6)return
  const {x,z,bearing,pitch,entrance}=a
  return {v:version,asset:lauttaBInclineArchive,entrance,
    surface:{...surface,point:{x,y:ground.y,z,bearing,pitch}}} satisfies LauttisSnapshot
}

export function readLauttisSnapshot(s:MetroSave,routes:Routes,door:StreetPortal,pilot:boolean):LauttisSnapshot|undefined{
  const v=s.lauttis,a=lauttisCheckpointAnchor(door)
  if(!pilot||!isLauttisSnapshotLike(v)||!a||v.entrance!==a.entrance||s.mode!=='walk'||s.station!==lauttaBStation||
    s.eastAccess!==undefined||s.itisA!==undefined||s.siiliA!==undefined||
    !isSessionSave(v.surface,routes)||v.surface.mode!=='walk'||v.surface.time!==s.time)return
  const p=v.surface.point
  if(Math.hypot(p.x-a.x,p.z-a.z)>.015||Math.abs(p.y-a.y)>.6||p.bearing!==a.bearing||p.pitch!==a.pitch)return
  return v
}
