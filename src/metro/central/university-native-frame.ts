import type {Scene} from 'three'
import type {StreetPortal} from '../access/street-portal.js'
import {universityEntranceEvidence as places,universityStation} from './university-public-fit.js'

const archive='94502ad0b5e020614a641bb619455f70d4bdb2a607d143bacd3e9e990abdbfe7'
const qualified=['A','B','C','F','G'] as const
export function localUniversityNativeDepth(revision:string|undefined,{hostname,search}:Pick<Location,'hostname'|'search'>){
  if(revision!==archive||!['localhost','127.0.0.1','[::1]'].includes(hostname))return false
  const flags=new URLSearchParams(search)
  return ['qa','university-street','university-kaisa','university-vuori','university-fennia','university-cgf-native-depth'].every(f=>flags.has(f))&&
    !flags.has('university-opintoputki')&&!flags.has('university-kaisaniemenkatu-east')
}
export function universityNativeOwner(doors:readonly StreetPortal[]){
  const labels=doors.length===7?[...qualified,'D','E'] as const:qualified
  if(doors.length!==labels.length)return
  const owner=doors.find(d=>d.entrance===places.B.id)
  if(!owner?.seaCut||!owner.stationRoomCut||!owner.nearTerrainFragment)return
  if(labels.every(label=>doors.some(d=>d.station===universityStation&&d.label===label&&d.entrance===places[label].id&&
      d.surfaceKey==='3-0'&&d.group===owner.group&&d.contact===owner.contact&&d.stationRoomCut===owner.stationRoomCut&&d.seaCut===owner.seaCut&&d.nearTerrainFragment===owner.nearTerrainFragment)))return owner
}
export function universityNativeFrame(owner:StreetPortal|undefined,scene:Scene,components:readonly StreetPortal[]){
  return !!owner&&owner.group.parent===scene&&components.length===1&&components[0]===owner
}
