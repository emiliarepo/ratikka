import type {Scene} from 'three'
import {hydrate,type Ground} from '../../core/spatial.js'
import type {MetroData} from '../data.js'
import {decodeEastAsset,nativeStreetPair} from '../east-access/contract.js'
import {releasedEast,releaseHash,type MetroReleaseFiles} from '../east-access/release.js'
import {createSornainenABank} from '../sornainen/a-bank.js'
import {createSornainenNorthApron} from '../sornainen/north-apron.js'
import type {NativeStreetDoor} from './native-activation.js'
import {ownsNativeStreetRenderer} from './native-renderer.js'
import type {NativeStreetFactoryGroup} from './native-release-factory.js'
import type {StreetPortal,StreetPortals} from './street-portal.js'

export const sornainenAStation='1000106',sornainenAEntrance='n12045265830'
const key='4_-11',role='tiles/4_-11.rc'
const tilePin='f8d900bf88ebeb8154e600ca137058bacb42a91b166af2cb374c204e69484189'
const point:[number,number,number]=[814.634,19.901194275124503,-1995.628]
Object.freeze(point)
type SourceSornRoom={door:StreetPortal,apron:NonNullable<ReturnType<typeof createSornainenNorthApron>>}
const active=new WeakMap<StreetPortal, (registry:StreetPortals)=>SourceSornRoom|undefined>()
export function mountedSourceSornainenA(registry:StreetPortals|undefined,scene:Scene,data:MetroData){
  const door=registry?.atStation(sornainenAStation).find(p=>p.entrance===sornainenAEntrance)
  if(registry&&door&&ownsNativeStreetRenderer(registry,scene,data,door,sourceSornainenADoor.renderer))
    return active.get(door)?.(registry)
}

export const sourceSornainenADoor=Object.freeze({
  entrance:sornainenAEntrance,station:sornainenAStation,label:'A',surfaceKey:'8-0',
  threshold:Object.freeze({point,outward:-1.6526433219452692,halfWidth:1.24}),
  owner:Object.freeze({kind:'packed',packedId:sornainenAEntrance}),renderer:'east-station-native',
} satisfies NativeStreetDoor)

/** Pre-build only: Stage asks for this source from its reviewed selection, assembles
 * its ordinary registry, and uses mounted() before letting an entrance move a
 * walker or adding the apron to the original stations. No UI, session, or
 * fetch policy lives here. A freshly reviewed companion can bind the same
 * audited city, footprint and immutable rail/schedule bytes without reusing
 * an old app hash or granting a private preview. */
export async function prepareSourceSornainenA(files:MetroReleaseFiles,data:MetroData,
  scene:Scene,footing:Ground,surfaceKeys:ReadonlySet<string>){
  const proof=nativeStreetPair(data),s=sourceSornainenADoor
  if(!proof||proof.revision!==files.revision||proof.appSource!==files.appSource||
     proof.companion!==files.hashMap['metro-world.rc']||proof.world.manifest!==releasedEast.manifest||
     proof.world.inventory!==releasedEast.world||proof.world.metro!==releasedEast.metro||
     files.hashMap['city.json']!==releasedEast.manifest||files.hashMap['metro.rc']!==releasedEast.metro||
     files.hashMap[role]!==tilePin||!surfaceKeys.has(s.surfaceKey))
    throw Error('Sörnäinen A requires the exact source city, active timetable, and sidewalk route')
  const bytes=await files.checked(role)
  if(await releaseHash(bytes)!==tilePin)throw Error('Sörnäinen A pavement bytes changed')
  const tile=hydrate(await decodeEastAsset(bytes)),station=data.stations.find(a=>a.id===s.station)
  if(tile.key!==key||!station||station.entrances.filter(e=>e.id===s.entrance&&e.label===s.label).length!==1)
    throw Error('Original Sörnäinen A and retained platform are required')
  if(footing.tiles.has(key))throw Error('Sörnäinen A needs an unclaimed source-footing tile')
  footing.tiles.set(key,tile)
  const apron=createSornainenNorthApron(station)
  if(!apron){footing.tiles.delete(key);throw Error('The two original Sörnäinen boarding sides were changed')}
  let bank:Awaited<ReturnType<typeof createSornainenABank>>
  try{bank=await createSornainenABank(apron,footing,tile,s.threshold)}
  catch(error){apron.dispose();footing.tiles.delete(key);throw error}
  const original=bank?.privatePortal(s.surfaceKey)
  if(!original||original.threshold.outward!==s.threshold.outward||original.threshold.halfWidth!==s.threshold.halfWidth||
     original.threshold.point.some((n,i)=>n!==s.threshold.point[i])){
    apron.dispose();bank?.dispose();footing.tiles.delete(key)
    throw Error('Sörnäinen A fitted aperture differs from the reviewed-approach contract')
  }
  original.group.add(apron.group)
  let built=false,closed=false
  const dispose=()=>{
    if(closed)return
    closed=true
    active.delete(door)
    apron.dispose();original.dispose()
    if(footing.tiles.get(key)===tile)footing.tiles.delete(key)
  }
  const door=Object.freeze({...original,dispose})
  try{
    if(!door.fitTile||await door.fitTile(tile)===tile)throw Error('The exact A pavilion was not opened')
  }catch(error){dispose();throw error}
  const build:NativeStreetFactoryGroup['build']=(_quality,stations)=>{
    if(built||closed||door.group.parent||stations.find(a=>a.id===s.station)!==station)
      throw Error('Sörnäinen A factory lost its original Stage or station')
    built=true
    return [door]
  }
  const factory:NativeStreetFactoryGroup=Object.freeze({
    name:'sornainen-original-a-common-bank-and-island',
    entrances:Object.freeze([s.entrance]),
    build,
  })
  const ready=Object.freeze({door,apron})
  const mounted=(registry:StreetPortals|undefined)=>{
    if(!built||closed||!registry||registry.atStation(s.station).find(d=>d.entrance===s.entrance)!==door||
       !ownsNativeStreetRenderer(registry,scene,data,door,s.renderer)||!door.group.visible||
       apron.group.parent!==door.group||!apron.group.visible)return
    return ready
  }
  active.set(door,mounted)
  return Object.freeze({door,apron,factory,mounted,dispose,
    tileKeys:Object.freeze([key]),tileBytes:(type:string)=>type===key?bytes.slice(0):undefined})
}
