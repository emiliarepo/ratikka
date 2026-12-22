import type {Scene} from 'three'
import type {StreetPortal} from '../../parts/access/street-portal.js'

export const lauttaBStation='1000118',lauttaBEntrance='n4709018766'
export const lauttisUpperWest='n4418310984',lauttisUpperEast='n3407718427'

/** A real mall sill may render the shared B route in the original Stage
 * only when both mall thresholds and Otavantie belong to its same room. */
export function lauttisMallNativeOrigin(scene:Scene,doors:readonly StreetPortal[],id:string|undefined,viaStreet:boolean){
  if(!viaStreet||(id!==lauttisUpperWest&&id!==lauttisUpperEast))return false
  const found=[lauttaBEntrance,lauttisUpperWest,lauttisUpperEast].map(key=>
    doors.find(d=>d.station===lauttaBStation&&d.entrance===key))
  const room=found[0]
  if(!room||!room.seaCut||room.contact.advanceCarrier||found.some(d=>d?.group!==room.group||d.contact!==room.contact))return false
  for(let o=room.group.parent;o;o=o.parent)if(o===scene)return true
  return false
}
