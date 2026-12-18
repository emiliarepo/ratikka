import {assembleNativeStreetRelease,type NativeStreetFactoryGroup} from './native-release-factory.js'
import {remediationNativeStreetContract,remediationNativeStreetGroups} from './native-release-config.js'
import type {NativeStreetActivation,NativeStreetDoor} from './native-activation.js'
import {lauttasaariWestFactory,lauttasaariWestReviewDoors} from '../west/lauttasaari-west-factory.js'
import {centralAreaFactories,centralExpandedK1,centralK1AdditionalDoors} from './native-central-area.js'
import {prepareSourceSornainenA,sourceSornainenADoor} from './source-sorn-a.js'

/** One composed roster consumed by normal startup after exact app/world
 * admission. A new component needs ordinary-input evidence of its street,
 * hall and existing platform; a visual reference or similar label never
 * creates a grant. Narrow proof scope is tracked outside this runtime table. */
export interface OwnedStreetRoom extends NativeStreetFactoryGroup {
  readonly doors:readonly NativeStreetDoor[]
}

const lauttisWest:OwnedStreetRoom={...lauttasaariWestFactory,doors:lauttasaariWestReviewDoors}

const centralStation='1000103'
const centralBase=remediationNativeStreetContract.doors.filter(d=>d.station===centralStation)
const incidentOtherGroups=remediationNativeStreetGroups.filter(g=>g.name!=='central-compass-and-k1')
export const reviewedCorridorRoomAdditions:readonly OwnedStreetRoom[]=[lauttisWest,...centralAreaFactories]
const staticContract={
  ...remediationNativeStreetContract,
  doors:[...remediationNativeStreetContract.doors,...centralK1AdditionalDoors,...reviewedCorridorRoomAdditions.flatMap(group=>group.doors)],
}
const staticGroups=[centralExpandedK1(centralBase),...incidentOtherGroups,...reviewedCorridorRoomAdditions]
export const synchronousCorridorRooms=assembleNativeStreetRelease(staticContract,staticGroups)
const wholeContract={...staticContract,doors:[...staticContract.doors,sourceSornainenADoor]}
export const wholeMapNativeStreetRelease:NativeStreetActivation={
  contract:wholeContract,
  build(){throw Error('Whole-map street roster must prepare against the original city before mounting')},
  async prepare({files,metro,scene,footing,surfaceKeys}){
    const sorn=await prepareSourceSornainenA(files,metro,scene,footing,surfaceKeys)
    try{
      const {build}=assembleNativeStreetRelease(wholeContract,[...staticGroups,sorn.factory])
      // Async sources expose original bytes for only a known, exact tile
      // before the owner applies its existing registered fit in CityView.
      const sealed=new Set(sorn.tileKeys)
      return {build,tileBytes:key=>sealed.has(key)?sorn.tileBytes(key):undefined,dispose:sorn.dispose}
    }catch(error){sorn.dispose();throw error}
  },
}
