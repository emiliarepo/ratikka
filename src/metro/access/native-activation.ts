import type {Scene} from 'three'
import type {Ground} from '../../core/spatial.js'
import type {MetroData} from '../data.js'
import type {MetroReleaseFiles,RegionalTerrain} from '../east-access/release.js'
import type {Station} from '../stations/frame.js'
import {validApertures,type StreetPortal,type StreetPortalFactory,type StreetThreshold} from './street-portal.js'

const hex=(text:string)=>/^[a-f0-9]{64}$/.test(text)
const id=(text:string)=>/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,90}$/.test(text)

/** These identities are stable before the source and city pin are frozen. */
export interface NativeStreetWorld {
  readonly manifest:string
  readonly inventory:string
  readonly metro:string
  readonly fit:string
}

/** Minted from the actually checked companion, not generated from URL flags. */
export interface NativeStreetPair {
  readonly appSource:string
  readonly revision:string
  readonly companion:string
  readonly compositionReceipt:string
  readonly world:NativeStreetWorld
}

export type NativeStreetOwner =
  | {readonly kind:'packed'; readonly packedId:string}
  | {readonly kind:'world'}

const nativeStreetRendererRoles=[
  'central-railway-depth','central-west-depth','university-shared-depth','ruoholahti-depth','hakaniemi-north-depth','kamppi-east-depth','kamppi-west-depth',
  'koivusaari-depth','lauttasaari-b-depth','kalasatama-a-dual-lift-depth','keilaniemi-g-depth','aalto-a-depth','east-station-native','tapiola-h-depth',
] as const
export type NativeStreetRendererRole=(typeof nativeStreetRendererRoles)[number]

export interface NativeStreetDoor {
  readonly entrance:string
  readonly station:string
  readonly label:string
  readonly surfaceKey:string
  readonly threshold:StreetThreshold
  readonly owner:NativeStreetOwner
  readonly renderer?:NativeStreetRendererRole
  // Structural support need not grant a street crossing or renderer.
  readonly entry?:'exit-only'|'geometry-only'
  /** Explicit same-station packed artwork alias; never grants an entrance. */
  readonly supersedes?:readonly string[]
  /** Only the reviewed scenery faces/objects owned by this physical door. */
  readonly replaces?:readonly string[]
}

/**
 * Source-owned manifest. A new review must freeze it in app source before
 * composition: city revision, companion and the final preview receipt are
 * deliberately not fields of this contract (they would make a hash cycle).
 */
export interface NativeStreetContract {
  readonly schema:'ratikka:native-street-contract:v1'
  readonly world:NativeStreetWorld
  readonly doors:readonly NativeStreetDoor[]
}

export interface NativeStreetBuildContext {
  readonly files:MetroReleaseFiles
  readonly terrain?:RegionalTerrain
  readonly metro:MetroData
  readonly scene:Scene
  readonly footing:Ground
  readonly surfaceKeys:ReadonlySet<string>
}
export interface PreparedNativeStreetStage {
  readonly build:NativeStreetActivation['build']
  /** Keep the same factories and ownership, but yield between station groups on touch devices. */
  readonly buildCooperatively?:(breathe:()=>Promise<unknown>,...args:Parameters<NativeStreetActivation['build']>)=>Promise<readonly StreetPortal[]>
  readonly tileBytes:(key:string)=>ArrayBuffer|undefined
  /** Prepared owner failures stay unselectable. The exact candidate's
   * acceptance still fails until every requested owner mounts. */
  readonly unavailable:ReadonlyMap<string,string>
  readonly dispose:()=>void
}
export interface NativeStreetActivation {
  /** Optional, once per unpublished Stage. Authored byte checks share the
   * same ordinary portal roster, no second world, game clock or menu. */
  readonly prepare?:(context:NativeStreetBuildContext)=>Promise<PreparedNativeStreetStage>
  readonly contract:NativeStreetContract
  readonly build:(quality:Parameters<StreetPortalFactory>[0],
    stations:Parameters<StreetPortalFactory>[1],artwork:Parameters<StreetPortalFactory>[2],
    exactDoors:readonly NativeStreetDoor[])=>readonly StreetPortal[]
}

export type NativeStreetAdmission =
  | {readonly mode:'qa'}
  | {readonly mode:'public'; readonly doors:readonly NativeStreetDoor[]}
  | {readonly mode:'none'}

function tuples(door:StreetThreshold){
  const c=door.corner
  return [...door.point,door.outward,door.halfWidth,...c?[...c.point,c.outward,c.halfWidth]:[]]
}
function sameIds(a:readonly string[]|undefined,b:readonly string[]|undefined){
  const first=a??[],second=b??[]
  const keys=new Set(first)
  return keys.size===first.length&&new Set(second).size===second.length&&
    first.length===second.length&&second.every(key=>keys.has(key))
}

export function nativeStreetAdmission(
  location:Pick<Location,'hostname'|'search'>,
  stamped:{readonly revision:string|undefined;readonly appSource:string|undefined},
  paired:NativeStreetPair|undefined,
  contract:NativeStreetContract|undefined,
  stations:readonly Station[],
):NativeStreetAdmission{
  if(new URLSearchParams(location.search).has('qa')){
    return ['localhost','127.0.0.1','[::1]'].includes(location.hostname)?{mode:'qa'}:{mode:'none'}
  }
  if(!paired||!contract||contract.schema!=='ratikka:native-street-contract:v1'||!contract.doors.length||
     ![paired.appSource,paired.revision,paired.companion,paired.compositionReceipt].every(hex)||
     stamped.revision!==paired.revision||stamped.appSource!==paired.appSource||
     !(['manifest','inventory','metro','fit'] as const).every(k=>
       hex(contract.world[k])&&contract.world[k]===paired.world[k]))return {mode:'none'}

  const packed=new Map<string,string[]>(),knownStations=new Set<string>()
  for(const s of stations){
    if(knownStations.has(s.id))return {mode:'none'}
    knownStations.add(s.id)
    for(const door of s.entrances){
      const ids=packed.get(door.id)??[]
      ids.push(s.id)
      packed.set(door.id,ids)
    }
  }
  const owns=(station:string,packedId:string)=>{
    const matches=packed.get(packedId)
    return matches?.length===1&&matches[0]===station
  }
  const seen=new Set<string>(),shells=new Set<string>(),aliases=new Set<string>()
  for(const door of contract.doors){
    const {threshold,owner}=door
    if(!id(door.entrance)||!door.label.trim()||!knownStations.has(door.station)||
       !/^([1-9][0-9]*T?)-[01]$/.test(door.surfaceKey)||
       door.renderer!==undefined&&!nativeStreetRendererRoles.includes(door.renderer)||
       door.entry!==undefined&&door.entry!=='exit-only'&&door.entry!=='geometry-only'||
       door.entry==='geometry-only'&&door.renderer!==undefined||
       !tuples(threshold).every(Number.isFinite)||!validApertures(threshold)||
       seen.has(door.entrance)||shells.has(threshold.point.join(',')))return {mode:'none'}
    seen.add(door.entrance)
    shells.add(threshold.point.join(','))
    if(owner.kind==='packed'){
      if(owner.packedId!==door.entrance||!owns(door.station,owner.packedId))return {mode:'none'}
    }else if(owner.kind!=='world'||packed.has(door.entrance))return {mode:'none'}
    for(const alias of door.supersedes??[]){
      if(alias===door.entrance||aliases.has(alias)||!owns(door.station,alias))return {mode:'none'}
      aliases.add(alias)
    }
    const scenery=door.replaces??[]
    if(new Set(scenery).size!==scenery.length||scenery.some(key=>!id(key)))return {mode:'none'}
  }
  if([...aliases].some(alias=>seen.has(alias)))return {mode:'none'}
  return {mode:'public',doors:contract.doors}
}

/** Compare the whole product factory result before any geometry can mount. */
export function bindNativeStreetDoors(
  reviewed:readonly NativeStreetDoor[],produced:readonly StreetPortal[],
):readonly StreetPortal[]{
  const expected=new Map(reviewed.map(entry=>[entry.entrance,entry]))
  if(!reviewed.length||expected.size!==reviewed.length||produced.length!==reviewed.length)
    throw Error('Incomplete native Metro release: physical entrance count differs')
  for(const door of produced){
    const exact=expected.get(door.entrance)
    if(!exact||exact.station!==door.station||exact.label!==door.label||exact.surfaceKey!==door.surfaceKey||
       exact.threshold.secondOffset!==door.threshold.secondOffset||!!exact.threshold.corner!==!!door.threshold.corner||
       !validApertures(door.threshold)||!tuples(exact.threshold).every((number,i)=>number===tuples(door.threshold)[i])||
       !sameIds(exact.supersedes,door.supersedes)||!sameIds(exact.replaces,door.replaces))
      throw Error('Unreviewed native Metro geometry: '+door.entrance)
    expected.delete(door.entrance)
  }
  if(expected.size)throw Error('Missing reviewed native Metro doors')
  return produced
}

export function disposeUnadmittedNativeStreet(doors:readonly StreetPortal[]){
  const seen=new Set<StreetPortal['group']>()
  for(const door of doors)if(!seen.has(door.group)){
    seen.add(door.group)
    door.dispose()
  }
}
