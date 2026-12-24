import type {StationHall,Trunk} from '../../room.js'
import {HAKANIEMI,HAKANIEMI_D,hakaniemiAccess} from './access.js'
import {createHakaniemiMarket} from './front.js'

/** The passage below the market square. It has street stairs and no way to the trains yet. */
export function hall({portals,quality,metro}:Trunk):StationHall|undefined{
  if(!portals.atStation(HAKANIEMI).length||hakaniemiAccess(metro.week,HAKANIEMI,HAKANIEMI_D)!=='market-hall-only')return
  const market=createHakaniemiMarket(quality)
  portals.streetConcourse=market
  return {station:HAKANIEMI,group:market.group,sea:market.seaCut(),street:{cut:market.terrainCut},streetDoors:market.streetDoors,update:market.update}
}
