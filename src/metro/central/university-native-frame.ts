import type {StreetPortal} from '../access/street-portal.js'
import {universityEntranceEvidence as places,universityStation} from './university-public-fit.js'

const qualified=['A','B','C','F','G'] as const
export function universityNativeOwner(doors:readonly StreetPortal[]){
  const labels=doors.length===7?[...qualified,'D','E'] as const:qualified
  if(doors.length!==labels.length)return
  const owner=doors.find(d=>d.entrance===places.B.id)
  if(!owner?.seaCut||!owner.stationRoomCut||!owner.nearTerrainFragment)return
  if(labels.every(label=>doors.some(d=>d.station===universityStation&&d.label===label&&d.entrance===places[label].id&&
      d.surfaceKey==='3-0'&&d.group===owner.group&&d.contact===owner.contact&&d.stationRoomCut===owner.stationRoomCut&&d.seaCut===owner.seaCut&&d.nearTerrainFragment===owner.nearTerrainFragment)))return owner
}
