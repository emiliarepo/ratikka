import {centralCompassNativeOrigin,centralPavilionNativeOrigin} from '../central/railway-native-depth.js'
import {centralStreetStation} from '../central/street-runtime.js'
import type {Scene} from 'three'
import type {MetroData} from '../data.js'
import {kalaAnchor,kalaOrigin} from '../kalasatama/checkpoint.js'
import {kalaNorthA,kalaSouthA,kalaStreetStation} from '../kalasatama/street-a.js'
import {lauttaBStation,lauttisMallNativeOrigin,lauttisUpperWest} from '../west/lauttasaari-b-admission.js'
import {ownsNativeStreetRenderer,stagedNativeStreetRenderer} from './native-renderer.js'
import type {StreetPortal,StreetPortals} from './street-portal.js'

function fittedKalaPair(portals:StreetPortals|undefined){
  const doors=portals?.atStation(kalaStreetStation)
  if(!doors||doors.length!==2)return
  const n=doors.find(d=>d.entrance===kalaNorthA),s=doors.find(d=>d.entrance===kalaSouthA)
  if(!n||!s||!n.aboveGround||!s.aboveGround||!kalaAnchor(n)||!kalaAnchor(s)||
     !n.platformDeckAt||n.platformDeckAt!==s.platformDeckAt||n.group!==s.group||n.contact!==s.contact||
     !n.contact.advanceSupport||!n.contact.interaction)return
  const names=n.group.children.map(c=>c.name)
  if(!names.includes('Kalasatama A: north public lift shaft')||
     !names.includes('Kalasatama A: south public lift shaft'))return
  return doors
}

/** Decide the Stage's standing room cuts before CityView is built. This
 * never claims a playable mouth; the same ownership is checked again
 * after mount and after a real crossing at the specific door. */
export function sourceKalaStageFit(portals:StreetPortals|undefined,scene:Scene,data:MetroData){
  const doors=fittedKalaPair(portals)
  return !!doors?.every(d=>stagedNativeStreetRenderer(portals,scene,data,d,'kalasatama-a-dual-lift-depth'))
}

/** Door-level capability and actual mounted group, not a route badge.
 * No default configuration grants this provisional source-owned room. */
export function sourceKalaOrigin(portals:StreetPortals|undefined,scene:Scene,data:MetroData,id:string|undefined,viaStreet:boolean){
  if(!viaStreet)return
  const doors=fittedKalaPair(portals)
  if(!doors?.every(d=>ownsNativeStreetRenderer(portals,scene,data,d,'kalasatama-a-dual-lift-depth')))return
  return kalaOrigin(scene,doors,id)
}

export function sourceLauttisWestOrigin(portals:StreetPortals|undefined,scene:Scene,data:MetroData,
  id:string|undefined,viaStreet:boolean):StreetPortal|undefined{
  if(id!==lauttisUpperWest||!viaStreet)return
  const doors=portals?.atStation(lauttaBStation)??[],west=doors.find(d=>d.entrance===id)
  if(!west||!ownsNativeStreetRenderer(portals,scene,data,west,'lauttasaari-b-depth')||
     !lauttisMallNativeOrigin(scene,doors,id,viaStreet))return
  return west
}

// Same original rooms and physical A/K/L origins; never admit an exit-only
// leaf or permit a same-looking room to replace the signed Stage renderer.
export function sourceCentralOrigin(portals:StreetPortals|undefined,scene:Scene,data:MetroData,id:string|undefined,viaStreet:boolean){
  if(!viaStreet||!id||!portals?.canEnter(id))return
  const doors=portals.atStation(centralStreetStation)
  const origin=centralCompassNativeOrigin(scene,doors,id,true)??centralPavilionNativeOrigin(scene,doors,id,true)
  return ownsNativeStreetRenderer(portals,scene,data,origin,'central-west-depth')?origin:undefined
}
