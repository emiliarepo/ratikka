import type {Surroundings,StationScenery} from '../../room.js'
import {eastAccess} from '../admission/contract.js'
import {itisBallastRenderPlants,itisBallastTerrainFragment,itisRoofs} from './ballast-view.js'
import {ITAKESKUS} from './layout.js'

/** Keeps the mapped ground and bushes out of the track beds. */
export function scenery({metro,parts}:Surroundings):StationScenery|undefined{
  if(!parts.has('itakeskus-ballast')||!eastAccess(metro))return
  return {station:ITAKESKUS,near:itisBallastTerrainFragment,plants:itisBallastRenderPlants,roofs:itisRoofs}
}
