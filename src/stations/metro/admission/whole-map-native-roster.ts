import {assembleNativeStreetRelease,type NativeStreetFactoryGroup} from './native-release-factory.js'
import {remediationNativeStreetContract,remediationNativeStreetGroups} from './native-release-config.js'
import {disposeUnadmittedNativeStreet,type NativeStreetActivation,type NativeStreetDoor} from './native-activation.js'
import type {StreetPortal} from '../../parts/access/street-portal.js'
import {centralAreaFactories,centralExpandedK1,centralK1AdditionalDoors} from './native-central-area.js'
import {prepareSourceSornainenA,sourceSornainenDoors} from './source-sorn-a.js'
import {prepareSourceKulosaariA,sourceKulosaariADoor} from '../kulosaari/native-a.js'
import {kalaAdditionalDoors,kalaStreetGroup} from './native-kalasatama.js'
import {westRooms} from './native-west.js'
import {ruoholahtiWestPublic} from './native-ruoholahti-area.js'

/** One composed roster consumed by normal startup after exact app/world
 * admission. A new component needs ordinary-input evidence of its street,
 * hall and existing platform; a visual reference or similar label never
 * creates a grant. Narrow proof scope is tracked outside this runtime table. */
export interface OwnedStreetRoom extends NativeStreetFactoryGroup {
  readonly doors:readonly NativeStreetDoor[]
}


const centralStation='1000103'
const corridorDoors=remediationNativeStreetContract.doors.map(d=>d.entrance==='n2261292458'||d.entrance==='n1003278927'
  ?{...d,entry:undefined,renderer:'central-west-depth' as const}:d)
const centralBase=corridorDoors.filter(d=>d.station===centralStation)
const incidentOtherGroups=remediationNativeStreetGroups.filter(g=>g.name!=='central-compass-and-k1'&&g.name!=='kalasatama-original-dual-lift')
export const reviewedCorridorRoomAdditions:readonly OwnedStreetRoom[]=[...westRooms,...centralAreaFactories,ruoholahtiWestPublic]
const staticContract={
  ...remediationNativeStreetContract,
  doors:[...corridorDoors,...centralK1AdditionalDoors,...kalaAdditionalDoors,...reviewedCorridorRoomAdditions.flatMap(group=>group.doors)],
}
const staticGroups=[centralExpandedK1(centralBase),...incidentOtherGroups,kalaStreetGroup,...reviewedCorridorRoomAdditions]
export const synchronousCorridorRooms=assembleNativeStreetRelease(staticContract,staticGroups)
const wholeContract={...staticContract,doors:[...staticContract.doors,...sourceSornainenDoors,sourceKulosaariADoor]}
export const wholeMapNativeStreetRelease:NativeStreetActivation={
  contract:wholeContract,
  build(){throw Error('Whole-map street roster must prepare against the original city before mounting')},
  async prepare({files,terrain,metro,scene,footing,surfaceKeys}){
    const previous={stations:metro.stations,directions:metro.directions}
    const unavailable=new Map<string,string>()
    const mark=(ids:readonly string[],error:unknown)=>{
      for(const id of ids)unavailable.set(id,error instanceof Error?error.message:String(error))
    }
    const sorn=await prepareSourceSornainenA(files,metro,scene,footing,surfaceKeys,terrain).catch(error=>{
      mark(sourceSornainenDoors.map(d=>d.entrance),error);return undefined
    })
    let kulo=await prepareSourceKulosaariA(files,metro,scene,footing,surfaceKeys,terrain).catch(error=>{
      mark([sourceKulosaariADoor.entrance],error);return undefined
    })
    const owners=[sorn,kulo].filter(x=>x!==undefined)
    const tiles=new Map<string,(typeof owners)[number]>()
    for(const owner of owners)for(const key of owner.tileKeys){
      if(tiles.has(key)){
        owner.dispose();mark(owner.factory.entrances,'Two native rooms claim the same source tile')
      }else tiles.set(key,owner)
    }
    const groups=[...staticGroups,...owners.map(p=>p.factory)]
    if(kulo&&!unavailable.has(sourceKulosaariADoor.entrance)){
      // Preserve the single data object and its original service/stop
      // objects. The measured grade is only applied for this owned island.
      metro.stations=kulo.stations;metro.directions=kulo.directions
    }
    const forgetGrade=()=>{
      if(kulo&&metro.stations===kulo.stations&&metro.directions===kulo.directions)
        Object.assign(metro,previous)
    }
    let built=false
    function* buildSteps(...[quality,stations,artwork,exactDoors]:Parameters<NativeStreetActivation['build']>){
      if(built||exactDoors!==wholeContract.doors)throw Error('Wrong or repeated native Stage roster')
      built=true
      const ready:StreetPortal[]=[],claimed=new Set<StreetPortal['group']>()
      for(const group of groups){
        if(group.entrances.some(id=>unavailable.has(id)))continue
        yield
        const sub={...wholeContract,doors:exactDoors.filter(d=>group.entrances.includes(d.entrance))}
        let made:readonly StreetPortal[]=[]
        try{
          made=assembleNativeStreetRelease(sub,[group]).build(quality,stations,artwork,sub.doors)
          if(made.some(d=>claimed.has(d.group)))throw Error('Native Stage component already claimed')
          ready.push(...made)
          for(const p of made)claimed.add(p.group)
        }catch(error){
          disposeUnadmittedNativeStreet(made.filter(p=>!claimed.has(p.group)))
          mark(group.entrances,error)
          owners.find(p=>p.factory===group)?.dispose()
          if(kulo?.factory===group){forgetGrade();kulo=undefined}
        }
      }
      return ready
    }
    return {
      unavailable,
      build(...args){
        const steps=buildSteps(...args)
        for(;;){const result=steps.next();if(result.done)return result.value}
      },
      async buildCooperatively(breathe,quality,stations,artwork,doors){
        const steps=buildSteps(quality,stations,{...artwork,deferInteriors:true},doors)
        for(;;){const result=steps.next();if(result.done)return result.value;await breathe()}
      },
      tileBytes:key=>{
        const owner=tiles.get(key)
        return owner&&!owner.factory.entrances.some(id=>unavailable.has(id))?owner.tileBytes(key):undefined
      },
      dispose(){forgetGrade();for(const owner of owners)owner.dispose()},
    }
  },
}
