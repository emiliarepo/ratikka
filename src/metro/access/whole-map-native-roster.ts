import {assembleNativeStreetRelease,type NativeStreetFactoryGroup} from './native-release-factory.js'
import {remediationNativeStreetContract,remediationNativeStreetGroups} from './native-release-config.js'
import type {NativeStreetDoor} from './native-activation.js'
import {lauttasaariWestFactory,lauttasaariWestReviewDoors} from '../west/lauttasaari-west-factory.js'

/** One composed roster consumed by normal startup after exact app/world
 * admission. A new component needs ordinary-input evidence of its street,
 * hall and existing platform; a visual reference or similar label never
 * creates a grant. Narrow proof scope is tracked outside this runtime table. */
export interface OwnedStreetRoom extends NativeStreetFactoryGroup {
  readonly doors:readonly NativeStreetDoor[]
}

const lauttisWest:OwnedStreetRoom={...lauttasaariWestFactory,doors:lauttasaariWestReviewDoors}

export const reviewedCorridorRoomAdditions:readonly OwnedStreetRoom[]=[lauttisWest]
export const wholeMapNativeStreetRelease=assembleNativeStreetRelease({
  ...remediationNativeStreetContract,
  doors:[...remediationNativeStreetContract.doors,...reviewedCorridorRoomAdditions.flatMap(group=>group.doors)],
},[...remediationNativeStreetGroups,...reviewedCorridorRoomAdditions])
