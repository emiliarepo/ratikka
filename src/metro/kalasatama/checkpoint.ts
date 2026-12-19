import type {SessionSave} from '../../core/session.js'
import type {Routes} from '../../core/route.js'
import type {Group,Scene} from 'three'
import type {StreetPortal} from '../access/street-portal.js'
import {captureNativeRoomCheckpoint,isNativeRoomCheckpointLike,nativeRoomGroundMatches,readNativeRoomCheckpoint,
  type NativeRoomCheckpoint,type NativeRoomCheckpointLock} from '../access/native-room-checkpoint.js'
import type {MetroSave} from '../journey.js'
import {kalaExtensions,kalaNorthA,kalaSouthA,kalaStreetStation} from './street-a.js'

const asset='94502ad0b5e020614a641bb619455f70d4bdb2a607d143bacd3e9e990abdbfe7'
const version='kalasatama-a-native-1'
export const kalaContinueSlot='session-kalasatama-a-native-local-proof'
const isDoor=(v:unknown):v is typeof kalaNorthA|typeof kalaSouthA=>v===kalaNorthA||v===kalaSouthA

export function localKalaContinue(rev:string|undefined,host:string,query:string){
  const p=new URLSearchParams(query)
  return rev===asset&&['127.0.0.1','localhost','[::1]'].includes(host)&&
    ['qa','kalasatama-street-a','kalasatama-north-lift','kalasatama-south-lift','kalasatama-continue-qa'].every(k=>p.has(k))&&
    !['lauttis-continue-qa','itakeskus-a-same-world','itakeskus-b-same-world','itakeskus-c-same-world','itakeskus-d-same-world','siilitie-a-same-world','siilitie-b-same-world','siilitie-joint-same-world'].some(k=>p.has(k))
}
type KalaDoor=typeof kalaNorthA|typeof kalaSouthA
const lock:NativeRoomCheckpointLock<typeof version,typeof asset,KalaDoor>={v:version,asset,station:kalaStreetStation,isDoor}
export type KalaSnapshot=NativeRoomCheckpoint<typeof version,typeof asset,KalaDoor>
export const isKalaSnapshotLike=(v:unknown):v is KalaSnapshot=>isNativeRoomCheckpointLike(v,lock)

export function expandedKalaFit(doors:readonly StreetPortal[]){
  return doors.length===2+kalaExtensions.length&&kalaExtensions.every(e=>doors.some(d=>d.entrance===e.entrance&&d.label===e.label&&
    d.threshold.halfWidth===e.threshold.halfWidth&&d.threshold.outward===e.threshold.outward&&
    d.threshold.point.every((v,i)=>v===e.threshold.point[i])))
}
export function kalaOrigin(scene:Scene,doors:readonly StreetPortal[],id:unknown){
  const expanded=expandedKalaFit(doors)
  if(!expanded&&doors.length!==2)return
  if(!isDoor(id)&&!(expanded&&kalaExtensions.some(e=>e.entrance===id)))return
  if(![kalaNorthA,kalaSouthA].every(key=>doors.some(d=>d.entrance===key&&kalaAnchor(d))))return
  const d=doors.find(d=>d.entrance===id)
  if(!d||d.group.parent!==scene||!doors.every(k=>k.group===d.group&&k.contact===d.contact&&
    k.station===kalaStreetStation&&k.aboveGround===true&&k.platformDeckAt===d.platformDeckAt))return
  // Both shafts and the shared level-zero hall must still be deployed by
  // the same Stage owner, not an identically named detached overlay.
  const owned=(g:Group)=>g.children.map(c=>c.name)
  const names=owned(d.group)
  if(!names.includes('Kalasatama A: north public lift shaft')||!names.includes('Kalasatama A: south public lift shaft'))return
  if(expanded&&!names.includes('Kalasatama B · REDI Sköne C · Stadi D'))return
  return d
}
export function kalaAnchor(door:StreetPortal){
  if(door.station!==kalaStreetStation||!isDoor(door.entrance)||!door.streetStart||!door.aboveGround)return
  const [x,y,z]=door.streetStart,[a,,c]=door.threshold.point,o=door.threshold.outward,s=Math.sin(o),n=Math.cos(o)
  if(![x,y,z].every(Number.isFinite)||Math.abs((x-a)*s-(z-c)*n-1.93)>.015||Math.abs((x-a)*n+(z-c)*s)>.015)return
  return {entrance:door.entrance,x,y,z,bearing:o+Math.PI,pitch:0}
}
export const kalaGroundMatches=nativeRoomGroundMatches
type Ground=Parameters<typeof nativeRoomGroundMatches>[1]
export function makeKalaSnapshot(s:MetroSave,surface:SessionSave|null,door:StreetPortal,h:Ground):KalaSnapshot|undefined{
  const anchor=kalaAnchor(door)
  return anchor?captureNativeRoomCheckpoint(lock,s,surface,anchor,h):undefined
}
export function readKalaSnapshot(s:MetroSave,routes:Routes,door:StreetPortal,pilot:boolean){
  const anchor=kalaAnchor(door)
  if(!pilot||!anchor||s.lauttis!==undefined||s.itisA!==undefined||s.siiliA!==undefined||s.eastAccess!==undefined)return
  return readNativeRoomCheckpoint(s.kalaA,lock,s,routes,anchor)
}
