import type {NativeStreetDoor} from '../access/native-activation.js'
import type {NativeStreetFactoryGroup} from '../access/native-release-factory.js'
import {crossedStreetPortal} from '../access/street-portal.js'
import type {StationContact} from '../access/walk-surface.js'
import {createLauttasaariMallStreet,lauttasaariStation,lauttisUpperEast,lauttisUpperWest,
  mallEastThreshold,mallWestThreshold,otavantieDoor,otavantieThreshold} from './lauttasaari-street.js'

// One verified ordinary trip, not blanket approval of the sibling mouths.
// Both remain structural dependencies of the single original B room.
export const lauttasaariWestReviewDoors:readonly NativeStreetDoor[]=[
  {entrance:otavantieDoor,station:lauttasaariStation,label:'B',surfaceKey:'12-0',
    threshold:otavantieThreshold,owner:{kind:'packed',packedId:otavantieDoor},entry:'geometry-only'},
  {entrance:lauttisUpperWest,station:lauttasaariStation,label:'B · Lauttis west',surfaceKey:'12-0',
    threshold:mallWestThreshold,owner:{kind:'world'},renderer:'lauttasaari-b-depth'},
  {entrance:lauttisUpperEast,station:lauttasaariStation,label:'B · Lauttis east',surfaceKey:'12-0',
    threshold:mallEastThreshold,owner:{kind:'world'},entry:'geometry-only'},
]

/** Candidate roster module. No host, URL, authority mint, or boot caller. */
export const lauttasaariWestFactory:NativeStreetFactoryGroup={
  name:'lauttasaari-original-b-west',
  entrances:lauttasaariWestReviewDoors.map(d=>d.entrance),
  build(quality,stations){
    const station=stations.find(s=>s.id===lauttasaariStation)
    if(!station)throw Error('Missing original Lauttasaari island')
    const b=createLauttasaariMallStreet(quality,station)
    const leaves=[b.portal,...b.mallPortals]
    if(leaves.some((d,i)=>d.entrance!==lauttasaariWestReviewDoors[i]?.entrance)||leaves.length!==3){
      b.portal.dispose()
      throw Error('Wrong Lauttasaari B owner set')
    }
    const held=[b.portal.threshold,leaves[2].threshold]
    // Exterior registry already refuses these siblings. Preserve the same
    // restriction from inside the room as well, without a fake stair or exit.
    const contact:StationContact={...b.portal.contact,obstructed(from,to){
      return held.some(threshold=>crossedStreetPortal(threshold,from,to,true)||
        crossedStreetPortal(threshold,from,to,false))||b.portal.contact.obstructed(from,to)
    }}
    return leaves.map(leaf=>({...leaf,contact}))
  },
}
