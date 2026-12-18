import {assembleNativeStreetRelease,type NativeStreetFactoryGroup} from './native-release-factory.js'
import {remediationNativeStreetContract,remediationNativeStreetGroups} from './native-release-config.js'
import type {NativeStreetActivation,NativeStreetDoor} from './native-activation.js'
import {lauttasaariWestFactory,lauttasaariWestReviewDoors} from '../west/lauttasaari-west-factory.js'
import {centralAreaFactories,centralExpandedK1,centralK1AdditionalDoors} from './native-central-area.js'
import {prepareSourceSornainenA,sourceSornainenADoor} from './source-sorn-a.js'
import {prepareSourceKulosaariA,sourceKulosaariADoor} from '../kulosaari/native-a.js'
import {ruoholahtiWestPublic} from './native-ruoholahti-area.js'
import {tapiolaHFactory,tapiolaHReviewDoor} from '../tapiola/h-native-factory.js'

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
const helmakuja:OwnedStreetRoom={...tapiolaHFactory,doors:[tapiolaHReviewDoor]}
export const reviewedCorridorRoomAdditions:readonly OwnedStreetRoom[]=[helmakuja,lauttisWest,...centralAreaFactories,ruoholahtiWestPublic]
const staticContract={
  ...remediationNativeStreetContract,
  doors:[...remediationNativeStreetContract.doors,...centralK1AdditionalDoors,...reviewedCorridorRoomAdditions.flatMap(group=>group.doors)],
}
const staticGroups=[centralExpandedK1(centralBase),...incidentOtherGroups,...reviewedCorridorRoomAdditions]
export const synchronousCorridorRooms=assembleNativeStreetRelease(staticContract,staticGroups)
const wholeContract={...staticContract,doors:[...staticContract.doors,sourceSornainenADoor,sourceKulosaariADoor]}
export const wholeMapNativeStreetRelease:NativeStreetActivation={
  contract:wholeContract,
  build(){throw Error('Whole-map street roster must prepare against the original city before mounting')},
  async prepare({files,metro,scene,footing,surfaceKeys}){
    const sorn=await prepareSourceSornainenA(files,metro,scene,footing,surfaceKeys)
    const previous={stations:metro.stations,directions:metro.directions}
    let kulo:Awaited<ReturnType<typeof prepareSourceKulosaariA>>|undefined
    const dispose=()=>{
      if(kulo&&metro.stations===kulo.stations&&metro.directions===kulo.directions)
        Object.assign(metro,previous)
      kulo?.dispose();sorn.dispose()
    }
    try{
      const grade=kulo=await prepareSourceKulosaariA(files,metro,scene,footing,surfaceKeys)
      const owners=[sorn,grade] as const
      const tileOwner=new Map<string,(typeof owners)[number]>()
      for(const owner of owners)for(const key of owner.tileKeys){
        if(tileOwner.has(key))throw Error('Two native rooms claim the same source tile')
        tileOwner.set(key,owner)
      }
      const {build}=assembleNativeStreetRelease(wholeContract,[...staticGroups,...owners.map(p=>p.factory)])
      // One shared Metro data object: only the verified grade changes, not
      // the timetable, service, stop objects, journey or scene.
      metro.stations=grade.stations;metro.directions=grade.directions
      return {build,tileBytes:key=>tileOwner.get(key)?.tileBytes(key),dispose}
    }catch(error){dispose();throw error}
  },
}
