/** Exact-archive simultaneous pilot. The ordinary flags remain independent. */
import type {Group,Scene} from 'three'
import {siiliAReviewed,siiliARouteDecision,validateSiiliAOwnership} from './a-dispatch.js'
import {activeSiiliB,admitsSiiliB,isSiiliBRoute,type SiiliBMount} from './b-dispatch.js'
import {isSiiliARoute} from './a-preview.js'
import type {AccessRoute} from '../east-access/geometry.js'
import type {Point} from '../stations/frame.js'
import {SIILITIE,SIILI_A,SIILI_B} from './survey.js'

type MountA=NonNullable<ReturnType<typeof validateSiiliAOwnership>>
export type SiiliJointAtlas={readonly scene:Scene;readonly original:Group}
type A={readonly kind:'A';readonly route:AccessRoute;readonly mount:MountA}
type B={readonly kind:'B';readonly route:AccessRoute;readonly mount:SiiliBMount}
export type SiiliJointOwner=A|B
export type SiiliJointDoors={readonly A?:A;readonly B?:B}

export function localSiiliJointPreview(revision:string|undefined,host:string,search:string){
  const flags=new URLSearchParams(search)
  return revision===siiliAReviewed.release&&['localhost','127.0.0.1','[::1]'].includes(host)&&
    flags.has('qa')&&flags.has('siilitie-joint-same-world')
}

export function siiliJointMounted(atlas:SiiliJointAtlas,owner:SiiliJointOwner){
  const m=owner.mount
  const shape=m.scene===atlas.scene&&m.portal.group===atlas.original&&m.portal.station===SIILITIE
  return shape&&(owner.kind==='A'?isSiiliARoute(owner.route)&&owner.route.lift!==true&&m.portal.entrance===SIILI_A&&
    siiliARouteDecision({active:{kind:'native-siili-a',mount:owner.mount}}).kind==='native-siili-a':
    isSiiliBRoute(owner.route)&&m.portal.entrance===SIILI_B&&activeSiiliB(owner.mount))
}

/** A map selection/marker/yaw is deliberately absent. Only one exact,
 * body-clear physical crossing can claim the same native Stage atlas.
 * Ambiguity fails closed and is distinct from no Siilitie crossing. */
export function siiliJointAdmission(atlas:SiiliJointAtlas,doors:SiiliJointDoors,from:Point,to:Point){
  if(![...from,...to].every(Number.isFinite))return {kind:'unclaimed'} as const
  const a=doors.A&&siiliJointMounted(atlas,doors.A)&&siiliARouteDecision({
    mount:doors.A.mount,target:{station:SIILITIE,entrance:SIILI_A},motion:[from,to],
  }).kind==='native-siili-a'?doors.A:undefined
  const b=doors.B&&siiliJointMounted(atlas,doors.B)&&admitsSiiliB(doors.B.mount,doors.B.route,from,to)?doors.B:undefined
  if(a&&b)return {kind:'ambiguous'} as const
  if(a||b)return {kind:'owned',owner:(a??b)!} as const
  return {kind:'unclaimed'} as const
}

/** Owner is latched on ingress. Even though both routes join one island,
 * return retains that route and service direction. A detached owner/other
 * deck/wrong underground level cannot be rescued via the other entrance. */
export function siiliJointReturn(atlas:SiiliJointAtlas,owner:SiiliJointOwner,from:Point,foot:Point,
    direction:0|1,ownsDeck:(direction:0|1,foot:Point)=>boolean){
  if(!from.every(Number.isFinite)||!foot.every(Number.isFinite)||Math.abs(from[1]-foot[1])>.18||
    Math.hypot(foot[0]-from[0],foot[2]-from[2])>2.05||
    !siiliJointMounted(atlas,owner)||owner.route.deck!==direction||!ownsDeck(direction,foot))return
  const [x,y,z]=owner.route.landing,approach=owner.route.legs.at(-1)?.at(-2)
  if(!approach||Math.hypot(foot[0]-x,foot[2]-z)>.23||Math.abs(foot[1]-y)>.10)return
  // Equivalent to the existing directional EastWalk lip proof: stepping
  // away or standing on the lip is not a return, nor is a sibling branch.
  if((foot[0]-from[0])*(approach[0]-x)+(foot[2]-from[2])*(approach[2]-z)<=0)return
  return owner.route
}

/** An active B walk cannot replace the actual street or A snapshots. */
export function siiliJointCheckpoint(owner:SiiliJointOwner|undefined){
  return owner?.kind==='B'?'unavailable-while-B-active':owner?.kind==='A'?'private-A-only':'private-street-only'
}
