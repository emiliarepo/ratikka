import {fitsKulosaariPassengerIsland,sourceKulosaariADoor} from '../kulosaari/native-a.js'
import {westRoomFit} from './native-west.js'
import {ruoholahtiWestPublic} from './native-ruoholahti-area.js'
import {mountedSourceSornainenA,sourceSornainenDoors} from './source-sorn-a.js'
import {centralAreaFactories,mountedCentralK1Additional} from './native-central-area.js'
import {KEILA_G} from '../keilaniemi/geometry.js'
import {sourceKeilaGMounted} from '../keilaniemi/g-native-source.js'
import {centralCompassNativeOrigin,centralPavilionNativeOrigin} from '../central/railway-native-depth.js'
import {centralStreetStation} from '../central/street-runtime.js'
import type {Scene} from 'three'
import type {MetroData} from '../data.js'
import {expandedKalaFit,kalaAnchor,kalaOrigin} from '../kalasatama/checkpoint.js'
import {kalaNorthA,kalaSouthA,kalaStreetStation} from '../kalasatama/street-a.js'
import {lauttaBStation,lauttisMallNativeOrigin,lauttisUpperWest} from '../west/lauttasaari-b-admission.js'
import {ownsNativeStreetRenderer,stagedNativeStreetRenderer} from './native-renderer.js'
import type {StreetPortal,StreetPortals} from './street-portal.js'

function fittedKalaPair(portals:StreetPortals|undefined){
  const doors=portals?.atStation(kalaStreetStation)
  if(!doors)return
  const expanded=expandedKalaFit(doors)
  if(doors.length!==2&&!expanded)return
  const n=doors.find(d=>d.entrance===kalaNorthA),s=doors.find(d=>d.entrance===kalaSouthA)
  if(!n||!s||!n.aboveGround||!s.aboveGround||!kalaAnchor(n)||!kalaAnchor(s)||
     !n.platformDeckAt||n.platformDeckAt!==s.platformDeckAt||n.group!==s.group||n.contact!==s.contact||
     !n.contact.advanceSupport||!n.contact.interaction)return
  if(!doors.every(d=>d.group===n.group&&d.contact===n.contact&&d.platformDeckAt===n.platformDeckAt&&d.aboveGround))return
  const names=n.group.children.map(c=>c.name)
  if(expanded&&!names.includes('Kalasatama B · REDI Sköne C · Stadi D'))return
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
  if(ownsNativeStreetRenderer(portals,scene,data,origin,'central-west-depth'))return origin
  const exact=doors.find(d=>d.entrance===id)
  return exact&&mountedCentralK1Additional(portals,scene,data,exact)?exact:undefined
}

/** Shared physical entry check. A source-selected rendering role is not a
 * journey unless its own room has mounted on the current original Stage.
 * Preserve each room's existing contact/approach logic beyond this seam. */
export function mountedNativeStreetEntry(portals:StreetPortals|undefined,scene:Scene,data:MetroData,id:string|undefined){
  if(!id||!portals?.canEnter(id))return
  const central=sourceCentralOrigin(portals,scene,data,id,true)
  if(central)return {kind:'central',portal:central} as const
  const kala=sourceKalaOrigin(portals,scene,data,id,true)
  if(kala)return {kind:'kala',portal:kala} as const
  const lauttis=sourceLauttisWestOrigin(portals,scene,data,id,true)
  if(lauttis)return {kind:'lauttis',portal:lauttis} as const
  const g=id===KEILA_G?sourceKeilaGMounted(portals,scene,data):undefined
  if(g)return {kind:'keila-g',portal:g.portal} as const
  const sorn=sourceSornainenDoors.some(d=>d.entrance===id)?mountedSourceSornainenA(portals,scene,data)?.doors.find(d=>d.entrance===id):undefined
  if(sorn)return {kind:'sornainen-a',portal:sorn} as const
  const exact=portals.doors.find(d=>d.entrance===id)
  const kulo=sourceKulosaariADoor
  const island=id===kulo.entrance?data.stations.find(s=>s.id===kulo.station):undefined
  if(exact&&island&&fitsKulosaariPassengerIsland(exact,island)&&ownsNativeStreetRenderer(portals,scene,data,exact,kulo.renderer))
    return {kind:'kulosaari-a',portal:exact} as const
  if(exact&&westRoomFit(portals,scene,data,exact.station)?.includes(exact))return {kind:'original-station-room',portal:exact} as const
  if(exact&&[...centralAreaFactories,ruoholahtiWestPublic].some(g=>g.mounted(portals,scene,data,exact)))
    return {kind:'original-station-room',portal:exact} as const
}
