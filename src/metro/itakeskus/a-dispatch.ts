import {crossedStreetPortal,type StreetPortal,type StreetThreshold} from '../access/street-portal.js'
import {doorwayOffsets,type AccessRoute,type Deck} from '../east-access/geometry.js'
import {fitsEastLeg} from '../east-access/walk.js'
import type {Point} from '../stations/frame.js'
import {itisAStudyIdentity,type ItisAManifestIdentity} from './a-approach-study.js'
import {banks,doors,ITAKESKUS,itisLocal,platformY,streetY} from './layout.js'
import {itisVestibule} from './street-proof.js'
import {itisStageAncestry,itisStageMouthProbe} from './world-groups.js'

type Portal=Pick<StreetPortal,'station'|'entrance'|'threshold'|'group'|'contact'>
type Scene=Portal['group']['parent']
// Finish just outside the original physical mouth, not anywhere on its infinite
// plane. The inner hall and the other side's bank cross that plane again.
export function itisAExitGate(threshold:StreetThreshold):StreetThreshold{
  const {point:[x,y,z],outward,halfWidth}=threshold,d=.067
  return {point:[x+d*Math.sin(outward),y,z-d*Math.cos(outward)],outward,halfWidth}
}
type Pending={readonly station:string;readonly entrance:string}
// Only issued for a physical Itäkeskus mouth whose exact atlas object is drawn by
// the ordinary Stage. A cloned preview mesh or a marker is not registration.
type NativeItisDoor='A'|'B'|'C'|'D'
export type MountedItis={readonly door:NativeItisDoor;readonly portal:Portal;readonly scene:Scene;readonly originalItis:Portal['group'];readonly inner?:Portal}
const validated=new WeakSet<MountedItis>()
export function activeItisMount(owned:MountedItis){
  return validated.has(owned)&&owned.portal.group===owned.originalItis&&
    itisStageAncestry(owned.originalItis,owned.scene)==='stage-visible'
}
const nativeKinds={A:'normal-itis-a',B:'normal-itis-b',C:'normal-itis-c',D:'normal-itis-d'} as const
type NativeKind=(typeof nativeKinds)[NativeItisDoor]
export const itisOwnerKind=(door:NativeItisDoor):NativeKind=>nativeKinds[door]

export function validateItisAOwnership(source:ItisAManifestIdentity,scene:Scene,originalItis:Portal['group'],portal:Portal,door:NativeItisDoor='A',inner?:Portal):MountedItis|undefined{
  if(!itisAStudyIdentity(source)||portal.group!==originalItis||
    itisStageMouthProbe(door==='D'?'D street':door,scene,[portal])!=='mounted-threshold-only')return
  if(door==='D'){
    // Both planes are in the same previously matched atlas. The inner
    // identity is a real leaf, not an alternative street registration.
    if(portal.entrance!==itisVestibule.outer.id||!inner||inner.group!==originalItis||
       inner.contact!==portal.contact||itisStageMouthProbe('D',scene,[inner])!=='mounted-threshold-only')return
  }else if(inner)return
  const mounted=Object.freeze({door,portal,scene,originalItis,...inner?{inner}:{}})
  validated.add(mounted)
  return mounted
}

type WalkState=
  |{readonly kind:'legacy-east';readonly route:AccessRoute}
  |{readonly kind:NativeKind;readonly mount:MountedItis}
export type ItisRouteDecision=
  |{readonly kind:'untouched'}
  |{readonly kind:'legacy-east';readonly route:AccessRoute}
  |{readonly kind:NativeKind;readonly phase:'enter'|'continue'|'exit';readonly mount:MountedItis}

/** A pilot policy seam, not a runtime route. Existing legacy walks keep
 * their exact AccessRoute before any current station or nearby portal is
 * checked. A station-wide candidate cannot steal a B/C/D legacy walk.
 */
export function itisARouteDecision(options:{
  readonly mount?:MountedItis
  readonly active?:WalkState
  readonly target?:Pending
  readonly motion?:readonly [from:Point,to:Point]
}):ItisRouteDecision{
  const {active,target,motion,mount}=options
  if(active?.kind==='legacy-east')return active
  const owned=active?.mount??mount
  if(!owned||!activeItisMount(owned))return {kind:'untouched'}
  const kind=itisOwnerKind(owned.door), id=doors[owned.door].id
  if(active){
    if(active.kind!==kind)return {kind:'untouched'}
    // An ordinary single-mouth grant stays bound to its exact physical leaf.
    const exit=target?.station===ITAKESKUS&&target.entrance===id&&motion&&
      crossedStreetPortal(owned.portal.threshold,motion[0],motion[1],false)
    return {kind,phase:exit?'exit':'continue',mount:owned}
  }
  if(target?.station===ITAKESKUS&&target.entrance===id&&motion&&
    crossedStreetPortal(owned.portal.threshold,motion[0],motion[1],true)){
    const [from,to]=motion, contact=owned.portal.contact
    const y=contact.floor(from,to[0],to[2])
    if(y!==undefined&&Number.isFinite(y)&&Math.abs(y-to[1])<.09&&
      !contact.obstructed(from,[to[0],y,to[2]]))return {kind,phase:'enter',mount:owned}
  }
  return {kind:'untouched'}
}

/** No direction is inferred from pickup intent, marker, or current timetable.
 * The native atlas must physically own exactly one side at the deck level. */
export function fitsItisWestLeg(route:AccessRoute,at:Point,leg:0|1){
  if(fitsEastLeg(route,at,leg))return true
  if(leg!==0||route.station!==ITAKESKUS||route.id!==doors.B.id||!at.every(Number.isFinite)||
     Math.abs(at[1]-route.street[1])>.12)return false
  const {s,d}=doorwayOffsets(route,at)
  // The actual B jamb has a 0.97 m half-opening before its 64 mm
  // frame. Permit off-centre motion immediately at the mouth only;
  // the shared atlas still tests the body, floor, and both jambs.
  return Math.abs(s)<.83&&Math.abs(d)<=.66
}

// C is a distinct public room. Use its actual upper slab, not a thin
// centreline; the original mesh still owns the floor, glass and stairs.
// Only the fixed stair has been verified to its westbound boarding strip.
export function fitsItisCLeg(route:AccessRoute,at:Point,leg:0|1){
  if(leg!==0||route.station!==ITAKESKUS||route.id!==doors.C.id||route.deck!==1||
     !at.every(Number.isFinite))return false
  if(fitsEastLeg(route,at,leg))return true
  const [x,y,z]=itisLocal(at),{s,d}=doorwayOffsets(route,at)
  if(Math.abs(y-route.street[1])<=.11&&Math.abs(s)<.83&&Math.abs(d)<=.65)return true
  return Math.abs(y-streetY)<=.11&&x>=banks.eastW.top+.12&&x<=doors.C.at[0]-.26&&z>=-2.04&&z<=4.76
}

export function observedItisADeck(at:Point,ownsAtlasDeck:(dir:Deck,at:Point)=>boolean):Deck|undefined{
  if(!at.every(Number.isFinite)||Math.abs(at[1]-platformY)>.041)return
  const east=ownsAtlasDeck(0,at),west=ownsAtlasDeck(1,at)
  if(east!==west)return east?0:1
}
