import {crossedStreetPortal,type StreetPortal,type StreetThreshold} from '../access/street-portal.js'
import type {AccessRoute} from '../east-access/geometry.js'
import {fitsEastLeg} from '../east-access/walk.js'
import type {Point} from '../stations/frame.js'
import {siiliAReviewed,siiliAExitGate} from './a-dispatch.js'
import {SIILITIE,SIILI_B,siiliBearing,siiliLocal,siiliWorld,siiliThresholds,siiliStudyLevels as levels} from './survey.js'

export const siiliBSlot='session-siili-b-local-proof'
export function localSiiliBPreview(revision:string|undefined,host:string,search:string){
  const flags=new URLSearchParams(search)
  return revision===siiliAReviewed.release&&['localhost','127.0.0.1','[::1]'].includes(host)&&
    flags.has('qa')&&flags.has('siilitie-b-same-world')&&!flags.has('siilitie-a-same-world')
}
export const isSiiliBRoute=(r:AccessRoute|undefined):r is AccessRoute=>
  !!r&&r.station===SIILITIE&&r.id===SIILI_B&&r.door==='B'&&r.lift===true&&r.legs.length===2

/** The public threshold is the signed, framed lower recess before the
 * actual car doors. The car can be called from the lower waiting floor
 * when it is parked above; an open recess does not unseal its shaft. */
export function siiliBThreshold():StreetThreshold{
  const b=siiliThresholds.b
  return {point:siiliWorld([b.walkFrom,levels.b,b.z]),outward:siiliBearing,halfWidth:.86}
}
export const siiliBExitGate=siiliAExitGate
export function siiliBNativeRoute(r:AccessRoute):AccessRoute{
  if(!isSiiliBRoute(r))throw Error('Not the Siilitie B public lift route')
  const {point}=siiliBThreshold()
  return {...r,street:point,legs:[[point,...r.legs[0]],r.legs[1]]}
}
export function fitsSiiliBStageLeg(route:AccessRoute,p:Point,leg:0|1){
  if(!isSiiliBRoute(route)||!p.every(Number.isFinite))return false
  if(fitsEastLeg(route,p,leg))return true
  const [s,y,z]=siiliLocal(p),b=siiliThresholds.b
  return leg===0&&s>=b.s&&s<=b.walkFrom+.45&&Math.abs(y-levels.b)<.135&&Math.abs(z-b.z)<.5901
}

type Portal=Pick<StreetPortal,'station'|'entrance'|'group'|'contact'|'threshold'>
type Scene=Portal['group']['parent']
export type SiiliBMount={readonly portal:Portal;readonly scene:Scene;readonly original:Portal['group']}
const mounts=new WeakSet<SiiliBMount>()
function aboard(group:Portal['group'],scene:Scene){
  for(let node:Scene=group;node;node=node.parent){
    if(!node.visible)return false
    if(node===scene)return true
  }
  return false
}
export function siiliBMountedMouth(group:Portal['group'],contact:Portal['contact'],r:AccessRoute):Portal|undefined{
  if(!isSiiliBRoute(r))return
  return {station:SIILITIE,entrance:SIILI_B,group,contact,threshold:siiliBThreshold()}
}
function supported(p:Portal,from:Point,to:Point){
  const y=p.contact.floor(from,to[0],to[2]);return y!==undefined&&Math.abs(y-to[1])<.055&&!p.contact.obstructed(from,[to[0],y,to[2]])
}
export function validateSiiliBOwnership(release:string|undefined,metro:string|undefined,scene:Scene,original:Portal['group'],p:Portal,
  sameSourceOwner?:(stage:Scene,group:Portal['group'])=>boolean){
  const gate=siiliBThreshold(),b=siiliThresholds.b
  if((release!==siiliAReviewed.release&&!sameSourceOwner?.(scene,original))||metro!==siiliAReviewed.metro||p.entrance!==SIILI_B||p.station!==SIILITIE||
    p.group!==original||!aboard(original,scene)||p.threshold.halfWidth!==gate.halfWidth||
    Math.cos(p.threshold.outward-gate.outward)<.999||
    Math.hypot(...p.threshold.point.map((x,i)=>x-gate.point[i]))>.018)return
  const u=siiliWorld([b.walkFrom+.15,levels.b,b.z]),v=siiliWorld([b.walkFrom-.15,levels.b,b.z])
  if(!supported(p,u,v)||!supported(p,v,u))return
  const mount=Object.freeze({portal:p,scene,original});mounts.add(mount);return mount
}
export function activeSiiliB(m:SiiliBMount|undefined){
  return !!m&&mounts.has(m)&&m.original===m.portal.group&&aboard(m.original,m.scene)
}
export function admitsSiiliB(m:SiiliBMount|undefined,route:AccessRoute,from:Point,to:Point){
  return !!m&&activeSiiliB(m)&&isSiiliBRoute(route)&&crossedStreetPortal(m.portal.threshold,from,to,true)&&supported(m.portal,from,to)
}
