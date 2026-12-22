import type {NativeStreetDoor} from '../access/native-activation.js'
import {lauttasaariStation,lauttisUpperEast,lauttisUpperWest,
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
