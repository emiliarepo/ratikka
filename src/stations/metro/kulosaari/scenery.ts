import type {Surroundings,StationScenery} from '../../room.js'
import {createKulosaari} from './index.js'
import {kulosaariPavedIslandTerrain} from './island-ground-render.js'

const KULOSAARI='1000108'

/** The open platform, and the ground that it replaces once the street door is there. */
export function scenery({metro,quality,parts}:Surroundings):StationScenery|undefined{
  const station=metro.stations.find(s=>s.id===KULOSAARI),open=parts.has('kulosaari-a')
  if(!station||!metro.directions[0].surface)return
  return {...createKulosaari(station,quality,open),station:KULOSAARI,
    near:open?kulosaariPavedIslandTerrain(station)?.fragment:undefined}
}
