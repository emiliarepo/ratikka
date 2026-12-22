import type {StreetPortal} from '../../parts/access/street-portal.js'

export {crossedStreetPortal as crossedCentralStreet,nearStreetPortal as approachCentralStreet,
  streetPortalSupport as streetThresholdSupport,streetPavementStep as centralPavementStep,
  joinStationContact as joinCentralContact} from '../../parts/access/street-portal.js'

export const centralStreetDoor='n189437356'
export const centralStreetStation='1000103'
export const centralPavilionDoors={K:'n315285956',L:'n189440704'} as const
export function isCentralPavilionDoor(id:string|undefined){
  return id===centralPavilionDoors.K||id===centralPavilionDoors.L
}

// Identity marker for the two actual fitted street leaves, not a capability
// for unrelated portals, synthetic copies, publication or entry on its own.
const fittedPavilionDoors=new WeakSet<StreetPortal>()
export function rememberFittedPavilionDoor(door:StreetPortal){
  if(isCentralPavilionDoor(door.entrance))fittedPavilionDoors.add(door)
}
export function isFittedPavilionDoor(door:StreetPortal){return fittedPavilionDoors.has(door)}
