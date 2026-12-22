import type {StationHall,Trunk} from '../../room.js'
import {prepareSourceHertsiArt} from '../admission/local-hertsi-art.js'
import {HERTSI} from '../admission/geometry.js'

/** Lines the buildings that stand over the tracks. */
export async function hall({files,metro,scene,portals,terrain}:Trunk):Promise<StationHall>{
  const {fitTile,tileBytes,mount,updateResident}=await prepareSourceHertsiArt(files,metro,scene,tile=>portals.fitTile(tile),terrain)
  return {station:HERTSI,street:{fitTile,tileBytes},mount,resident:updateResident}
}
