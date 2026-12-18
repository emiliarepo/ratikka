import type {Scene} from 'three'
import type {StreetPortal} from '../access/street-portal.js'

export const lauttaBInclineArchive='94502ad0b5e020614a641bb619455f70d4bdb2a607d143bacd3e9e990abdbfe7'
export const lauttaBStation='1000118',lauttaBEntrance='n4709018766'
export const lauttisUpperWest='n4418310984',lauttisUpperEast='n3407718427'

export function localLauttaBIncline(revision:string|undefined,host:string,search:string){
  const flags=new URLSearchParams(search)
  return revision===lauttaBInclineArchive&&['localhost','127.0.0.1','[::1]'].includes(host)&&flags.has('qa')&&
    flags.has('lauttasaari-street')&&flags.has('lauttasaari-incline-b')&&!flags.has('lauttis-upper-qa')&&!flags.has('lauttis-joint-b-qa')
}

export function localLauttisMallNative(revision:string|undefined,host:string,search:string){
  const flags=new URLSearchParams(search)
  return revision===lauttaBInclineArchive&&['localhost','127.0.0.1','[::1]'].includes(host)&&flags.has('qa')&&
    flags.has('lauttasaari-street')&&flags.has('lauttis-upper-qa')&&!flags.has('lauttasaari-incline-b')&&!flags.has('lauttis-joint-b-qa')
}

// This is a third, joined browser fixture, not a union of two launch
// flags that could steal one another's room or saved checkpoint.
export function localLauttisJointNative(revision:string|undefined,host:string,search:string){
  const flags=new URLSearchParams(search)
  return revision===lauttaBInclineArchive&&['localhost','127.0.0.1','[::1]'].includes(host)&&flags.has('qa')&&
    flags.has('lauttasaari-street')&&flags.has('lauttis-joint-b-qa')&&
    !flags.has('lauttis-upper-qa')&&!flags.has('lauttasaari-incline-b')
}

/** All three genuine outer leaves must still belong to the identical
 * mounted B room, with its real carrier. No planner or legacy spawn claim. */
export function lauttisJointNativeOrigin(scene:Scene,doors:readonly StreetPortal[],id:string|undefined,viaStreet:boolean){
  const keys=[lauttaBEntrance,lauttisUpperWest,lauttisUpperEast]
  if(!viaStreet||!id||!keys.includes(id))return false
  const found=keys.map(key=>doors.filter(d=>d.station===lauttaBStation&&d.entrance===key))
  if(found.some(rows=>rows.length!==1))return false
  const room=found[0][0]
  if(!lauttaBNativeOrigin(scene,room,viaStreet)||!room.seaCut)return false
  return found.every(([d])=>d.group===room.group&&d.contact===room.contact)
}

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

/** The existing ordinary physical crossing supplies viaStreet. A menu
 * start, A's staircase, the old B component, a detached copied roof or
 * any other existing lift cannot claim B's original-city render path. */
export function lauttaBNativeOrigin(scene:Scene,door:StreetPortal|undefined,viaStreet:boolean){
  if(!viaStreet||door?.station!==lauttaBStation||door.entrance!==lauttaBEntrance||!door.contact.advanceCarrier)return false
  for(let o=door.group.parent;o;o=o.parent)if(o===scene)return true
  return false
}
