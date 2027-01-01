import {assembleNativeStreetRelease,type NativeStreetFactoryGroup} from './native-release-factory.js'
import {remediationNativeStreetContract,remediationNativeStreetGroups} from './native-release-config.js'
import {disposeUnadmittedNativeStreet,type NativeStreetActivation,type NativeStreetDoor} from './native-activation.js'
import type {StreetPortal} from '../../parts/access/street-portal.js'
import type {StationPart} from '../../../town/landmarks/station-parts.js'
import {centralAreaFactories,centralExpandedK1,centralK1AdditionalDoors} from './native-central-area.js'
import {prepareSourceSornainenA,sornainenAStation,sourceSornainenDoors} from './source-sorn-a.js'
import {prepareSourceKulosaariA,sourceKulosaariADoor} from '../kulosaari/native-a.js'
import {kalaAdditionalDoors,kalaStreetGroup} from './native-kalasatama.js'
import {westRooms} from './native-west.js'
import {ruoholahtiWestPublic} from './native-ruoholahti-area.js'
import {kamppiStation} from '../kamppi/east-street.js'
import {kamppiEastNativeSeaCut} from '../kamppi/east-native-frame.js'
import {lauttasaariStation,lauttisSeaCut} from '../lauttasaari/street.js'
import {harbourNativeSeaCut,ruoholahtiStreetStation} from '../ruoholahti/street.js'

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
const stationOf=new Map(wholeContract.doors.map(d=>[d.entrance,d.station]))
/** What the landmarks and the sea must know of a station before anybody builds it: which parts it brings itself, and the
 * openings with a round side, which only a shader can cut. `tests/late-stations.test.mts` compares this with the built ones. */
export const stationsAhead:Readonly<Record<string,{readonly parts?:readonly StationPart[];readonly sea?:()=>string}>>={
  '1000107':{parts:['kalasatama-street','kalasatama-north-lift','kalasatama-south-lift','redi-hall']},
  '2000103':{parts:['tapiola-h']},
  '1000104':{parts:['university-a','university-f']},
  [kamppiStation]:{parts:['kamppi-d'],sea:kamppiEastNativeSeaCut},
  [lauttasaariStation]:{sea:lauttisSeaCut},
  [ruoholahtiStreetStation]:{sea:harbourNativeSeaCut},
}
export const wholeMapNativeStreetRelease:NativeStreetActivation={
  contract:wholeContract,
  build(){throw Error('Whole-map street roster must prepare against the original city before mounting')},
  async prepare({files,terrain,metro,scene,footing,surfaceKeys,wanted}){
    const previous={stations:metro.stations,directions:metro.directions}
    const unavailable=new Map<string,string>()
    const mark=(ids:readonly string[],error:unknown)=>{
      for(const id of ids)unavailable.set(id,error instanceof Error?error.message:String(error))
    }
    const prepareSorn=()=>prepareSourceSornainenA(files,metro,scene,footing,surfaceKeys,terrain).catch(error=>{
      mark(sourceSornainenDoors.map(d=>d.entrance),error);return undefined
    })
    const waiting=new Set(wanted?[...stationOf.values()].filter(station=>station!==sourceKulosaariADoor.station&&!wanted(station)):[])
    const sorn=waiting.has(sornainenAStation)?undefined:await prepareSorn()
    let kulo=await prepareSourceKulosaariA(files,metro,scene,footing,surfaceKeys,terrain).catch(error=>{
      mark([sourceKulosaariADoor.entrance],error);return undefined
    })
    const owners=[sorn,kulo].filter(x=>x!==undefined)
    const tiles=new Map<string,(typeof owners)[number]>()
    const claim=(owner:(typeof owners)[number])=>{
      for(const key of owner.tileKeys)if(tiles.has(key)){
        owner.dispose();mark(owner.factory.entrances,'Two native rooms claim the same source tile')
      }else tiles.set(key,owner)
    }
    owners.forEach(claim)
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
    let first:Parameters<NativeStreetActivation['build']>|undefined
    const done=new Set<NativeStreetFactoryGroup>(),claimed=new Set<StreetPortal['group']>()
    function* buildSteps(...args:Parameters<NativeStreetActivation['build']>){
      if(first||args[3]!==wholeContract.doors)throw Error('Wrong or repeated native Stage roster')
      first=args
      return yield* buildWaiting(args)
    }
    function* buildWaiting([quality,stations,artwork,exactDoors]:Parameters<NativeStreetActivation['build']>){
      const ready:StreetPortal[]=[]
      for(const group of groups){
        if(done.has(group)||group.entrances.some(id=>unavailable.has(id)||waiting.has(stationOf.get(id)!)))continue
        done.add(group)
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
    async function cooperate(breathe:()=>Promise<unknown>,steps:ReturnType<typeof buildWaiting>){
      for(;;){const result=steps.next();if(result.done)return result.value;await breathe()}
    }
    const early=[...waiting].map(station=>stationsAhead[station])
    return {
      unavailable,waiting,
      ahead:{parts:early.flatMap(s=>s?.parts??[]),sea:early.map(s=>s?.sea?.()??'').join('')},
      async later(breathe,stations){
        if(!first)throw Error('The stations of the ride come first')
        const sornainen=stations.has(sornainenAStation)&&waiting.has(sornainenAStation)
        for(const station of stations)waiting.delete(station)
        const owner=sornainen?await prepareSorn():undefined
        if(owner){owners.push(owner);claim(owner);groups.push(owner.factory)}
        return cooperate(breathe,buildWaiting(first))
      },
      build(...args){
        const steps=buildSteps(...args)
        for(;;){const result=steps.next();if(result.done)return result.value}
      },
      async buildCooperatively(breathe,quality,stations,artwork,doors){
        return cooperate(breathe,buildSteps(quality,stations,{...artwork,deferInteriors:true},doors))
      },
      tileBytes:key=>{
        const owner=tiles.get(key)
        return owner&&!owner.factory.entrances.some(id=>unavailable.has(id))?owner.tileBytes(key):undefined
      },
      dispose(){forgetGrade();for(const owner of owners)owner.dispose()},
    }
  },
}
