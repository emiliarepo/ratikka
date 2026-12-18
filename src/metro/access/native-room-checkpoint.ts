import type {Routes} from '../../core/route.js'
import {isSessionSave,type SessionSave} from '../../core/session.js'

type SurfaceWalk=Extract<SessionSave,{mode:'walk'}>
type MetroWalkFrame={readonly station:string;readonly mode:string;readonly time:number}
type SurfaceGround={readonly y:number;readonly kind:string;readonly blocked?:boolean;readonly missing?:boolean}

export interface NativeRoomCheckpointLock<V extends string,A extends string,D extends string> {
  /** Version describes the connected authored room and its contact recipe. */
  readonly v:V
  /** Exact world evidence or an explicitly approved compatible world identity. */
  readonly asset:A
  readonly station:string
  readonly isDoor:(value:unknown)=>value is D
}
export interface NativeRoomWalkAnchor<D extends string> {
  readonly entrance:D
  readonly x:number
  readonly y:number
  readonly z:number
  readonly bearing:number
  readonly pitch:number
}
/** Shape shared by station-local native indoor walking adapters. It records
 * the original surface session, not a copy of a room, camera, or renderer.
 * Mount ownership and indoor support must be checked by the station adapter
 * before invoking these pure functions. No slot selection or writes here. */
export interface NativeRoomCheckpoint<V extends string,A extends string,D extends string> {
  v:V
  asset:A
  entrance:D
  surface:SurfaceWalk
}

export function isNativeRoomCheckpointLike<V extends string,A extends string,D extends string>(
  value:unknown,lock:NativeRoomCheckpointLock<V,A,D>,
):value is NativeRoomCheckpoint<V,A,D>{
  if(!value||typeof value!=='object'||Array.isArray(value))return false
  const p=value as Partial<NativeRoomCheckpoint<V,A,D>>
  return p.v===lock.v&&p.asset===lock.asset&&lock.isDoor(p.entrance)&&
    !!p.surface&&typeof p.surface==='object'&&p.surface.mode==='walk'
}

export function nativeRoomGroundMatches(y:number,h:SurfaceGround,tolerance=.025){
  return !h.blocked&&!h.missing&&h.kind!=='water'&&Number.isFinite(h.y)&&Math.abs(h.y-y)<tolerance
}

function matchesRun(frame:MetroWalkFrame,station:string,surface:SurfaceWalk|undefined|null){
  return frame.station===station&&frame.mode==='walk'&&surface?.mode==='walk'&&
    Number.isFinite(frame.time)&&frame.time===surface.time
}
function realAnchor<D extends string>(anchor:NativeRoomWalkAnchor<D>){
  return [anchor.x,anchor.y,anchor.z,anchor.bearing,anchor.pitch].every(Number.isFinite)
}

export function captureNativeRoomCheckpoint<V extends string,A extends string,D extends string>(
  lock:NativeRoomCheckpointLock<V,A,D>,frame:MetroWalkFrame,surface:SessionSave|null,
  anchor:NativeRoomWalkAnchor<D>,ground:SurfaceGround,
):NativeRoomCheckpoint<V,A,D>|undefined{
  if(surface?.mode!=='walk'||!matchesRun(frame,lock.station,surface)||!realAnchor(anchor)||
    !lock.isDoor(anchor.entrance)||!nativeRoomGroundMatches(anchor.y,ground,.06))return
  const {entrance,x,z,bearing,pitch}=anchor
  return {v:lock.v,asset:lock.asset,entrance,surface:{...surface,point:{x,y:ground.y,z,bearing,pitch}}}
}

export function readNativeRoomCheckpoint<V extends string,A extends string,D extends string>(
  candidate:unknown,lock:NativeRoomCheckpointLock<V,A,D>,frame:MetroWalkFrame,
  routes:Routes,anchor:NativeRoomWalkAnchor<D>,
):NativeRoomCheckpoint<V,A,D>|undefined{
  if(!realAnchor(anchor)||!isNativeRoomCheckpointLike(candidate,lock)||candidate.entrance!==anchor.entrance||
    !isSessionSave(candidate.surface,routes)||!matchesRun(frame,lock.station,candidate.surface))return
  const p=candidate.surface.point
  if(Math.hypot(p.x-anchor.x,p.z-anchor.z)>.015||Math.abs(p.y-anchor.y)>.06||
    p.bearing!==anchor.bearing||p.pitch!==anchor.pitch)return
  return candidate
}
