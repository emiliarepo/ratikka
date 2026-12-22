import type {Group,Scene} from 'three'
import type {StreetPortal} from '../../parts/access/street-portal.js'
import {kalaExtensions,kalaNorthA,kalaSouthA,kalaStreetStation} from './street-a.js'

const isDoor=(v:unknown):v is typeof kalaNorthA|typeof kalaSouthA=>v===kalaNorthA||v===kalaSouthA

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
