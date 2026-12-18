import {crossedStreetPortal,type StreetPortal,type StreetThreshold} from '../access/street-portal.js'
import {fitsEastLeg} from '../east-access/walk.js'
import {SIILITIE,SIILI_A,siiliBearing,siiliLocal,siiliWorld,siiliMainBank,siiliThresholds,siiliStudyLevels} from './survey.js'
import type {AccessRoute} from '../east-access/geometry.js'
import type {Point} from '../stations/frame.js'

export const siiliAReviewed={
  release:'94502ad0b5e020614a641bb619455f70d4bdb2a607d143bacd3e9e990abdbfe7',
  metro:'abf4c2ba56e5ff651af7ebf65b68fa2bc95e5d7afa034bb98fe7b467d196fafa'
} as const

export function siiliAThreshold():StreetThreshold{
  return {point:siiliWorld([siiliThresholds.a.glazedPlane,siiliStudyLevels.a,siiliMainBank.centre]),
    outward:siiliBearing,halfWidth:.96}
}
// Real jamb-to-jamb contact is wider than the legacy centerline
// envelope. Admit all body-clear A crossings in the visible vestibule,
// then merge into the proven bank lane instead of stranding edge entries.
export function fitsSiiliAStageLeg(route:AccessRoute,at:Point,leg:0|1){
  if(route.id!==SIILI_A||route.station!==SIILITIE||route.lift||leg!==0||!at.every(Number.isFinite))return false
  if(fitsEastLeg(route,at,leg))return true
  const [s,y,z]=siiliLocal(at)
  return s>=42.1&&s<=47.70&&Math.abs(y-siiliStudyLevels.a)<.13&&Math.abs(z-siiliMainBank.centre)<=.7501
}
export function siiliAExitGate(d:StreetThreshold):StreetThreshold{
  const [x,y,z]=d.point,side=.067
  return {...d,point:[x+side*Math.sin(d.outward),y,z-side*Math.cos(d.outward)]}
}

type Portal=Pick<StreetPortal,'station'|'entrance'|'threshold'|'group'|'contact'>
export function siiliAMountedMouth(group:Portal['group'],contact:Portal['contact'],route:AccessRoute):Portal|undefined{
  if(route.station!==SIILITIE||route.id!==SIILI_A||route.door!=='A'||route.lift)return
  return {station:SIILITIE,entrance:SIILI_A,group,contact,threshold:siiliAThreshold()}
}
type Scene=Portal['group']['parent']
type MountedA={readonly portal:Portal;readonly scene:Scene;readonly original:Portal['group']}
const mounts=new WeakSet<MountedA>()
const inScene=(group:Portal['group'],scene:Scene)=>{
  for(let cursor:Scene=group;cursor;cursor=cursor.parent){
    if(!cursor.visible)return false
    if(cursor===scene)return true
  }
  return false
}
function supported(d:Portal,from:Point,to:Point){
  const y=d.contact.floor(from,to[0],to[2])
  return y!==undefined&&Number.isFinite(y)&&Math.abs(y-to[1])<.06&&!d.contact.obstructed(from,[to[0],y,to[2]])
}
/** A is the real recessed glazing, separate from the map marker on its apron.
 * The shared island remains in the original Stage atlas; no mesh ownership
 * is issued for an arbitrary clone, the lift B or a nearby road position.
 */
export function validateSiiliAOwnership(source:typeof siiliAReviewed,scene:Scene,original:Portal['group'],portal:Portal):MountedA|undefined{
  const {threshold:d}=portal,a=siiliAThreshold(),side=.15,[x,y,z]=d.point
  if(source.release!==siiliAReviewed.release||source.metro!==siiliAReviewed.metro||
     original!==portal.group||portal.station!==SIILITIE||portal.entrance!==SIILI_A||!inScene(original,scene)||
     Math.hypot(x-a.point[0],y-a.point[1],z-a.point[2])>.018||
     Math.cos(d.outward-a.outward)<.999||d.halfWidth!==a.halfWidth)return
  const p=(d:number):Point=>[x+d*Math.sin(a.outward),y,z-d*Math.cos(a.outward)]
  if(!supported(portal,p(side),p(-side))||!supported(portal,p(-side),p(side)))return
  const t=Object.freeze({portal,scene,original});mounts.add(t)
  return t
}
type Target={readonly station:string;readonly entrance:string}
type Active={readonly kind:'native-siili-a';readonly mount:MountedA}|{readonly kind:'legacy-east';readonly route:AccessRoute}
export function siiliARouteDecision(opts:{readonly mount?:MountedA;readonly active?:Active;readonly target?:Target;
  readonly motion?:readonly [from:Point,to:Point]}):
   {kind:'untouched'}|{kind:'native-siili-a';mount:MountedA}|{kind:'legacy-east';route:AccessRoute}{
  const {active,motion,target}=opts
  if(active?.kind==='legacy-east')return active
  const owner=active?.mount??opts.mount
  if(!owner||!mounts.has(owner)||owner.portal.group!==owner.original||!inScene(owner.original,owner.scene))return {kind:'untouched'}
  if(active)return {kind:'native-siili-a',mount:owner}
  if(target?.entrance===SIILI_A&&target.station===SIILITIE&&motion&&
    crossedStreetPortal(owner.portal.threshold,motion[0],motion[1],true)&&supported(owner.portal,...motion))
    return {kind:'native-siili-a',mount:owner}
  return {kind:'untouched'}
}
