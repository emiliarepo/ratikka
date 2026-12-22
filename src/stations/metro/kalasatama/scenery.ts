import type {Surroundings,StationScenery} from '../../room.js'
import {createKalasatama} from './index.js'
import {kalaStreetStation} from './street-a.js'

/** The platforms on the bridge, between the two halves of the shopping centre. */
export function scenery({metro,quality,parts}:Surroundings):StationScenery|undefined{
  if(!metro.directions[0].surface)return
  return {...createKalasatama(quality,parts.has('kalasatama-street'),parts.has('redi-hall')),station:kalaStreetStation}
}
