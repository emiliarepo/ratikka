import type {Group,Scene} from 'three'
import {cellKey,hydrate,type Ground} from '../../core/spatial.js'
import type {MetroData} from '../data.js'
import {decodeEastAsset,eastAccess,eastAsset,eastPortal,nativeStreetPair} from '../east-access/contract.js'
import type {EasternScene} from '../east-access/scene.js'
import {releaseHash,type MetroReleaseFiles,type RegionalTerrain} from '../east-access/release.js'
import {itisAReviewed} from '../itakeskus/a-approach-study.js'
import {isItisARoute,isItisBRoute} from '../itakeskus/a-preview.js'
import {doors,ITAKESKUS,itisWorld} from '../itakeskus/layout.js'
import {itisProofSurface,itisStreetRoute} from '../itakeskus/street-proof.js'

const owner='bw15802301',key='37_-24',role='tiles/'+key+'.rc'
const digest='1d7966ecd415966d31976c435c03f57c65949295e924df5477acac73db3ed53b'

/** No new model, route, Ground provider, authority or tile substitution.
 * Verify both exact leaves before accepting the whole private overlay. */
export function prepareLocalItisWest(files:MetroReleaseFiles,data:MetroData,scene:Scene){
  return prepareItisWest(files,data,scene)
}
export function prepareSourceItisWest(files:MetroReleaseFiles,data:MetroData,scene:Scene,
  mountedFooting:(ground:Ground,atlas:EasternScene)=>boolean,terrain?:RegionalTerrain){
  return prepareItisWest(files,data,scene,mountedFooting,terrain)
}
async function prepareItisWest(files:MetroReleaseFiles,data:MetroData,scene:Scene,
  mountedFooting?:(ground:Ground,atlas:EasternScene)=>boolean,terrain?:RegionalTerrain){
  const source=eastAccess(data),stock=eastAsset(data,role)
  const pair=nativeStreetPair(data)
  if((!mountedFooting&&files.revision!==itisAReviewed.release)||pair?.revision!==files.revision||
     pair.appSource!==files.appSource||pair.companion!==files.hashMap['metro-world.rc']||source?.pack!==itisAReviewed.metro||!stock||
     files.hashMap['city.json']!==itisAReviewed.city||files.hashMap['metro.rc']!==itisAReviewed.metro||
     files.hashMap['paths.rc']!==itisAReviewed.paths||files.hashMap[role]!==digest)
    throw Error('Itäkeskus A/B original east archive is incompatible')
  const [raw,paths]=await Promise.all([files.checked(role),(terrain??files).checked('paths.rc')])
  if(await releaseHash(raw)!==digest||await releaseHash(stock)!==digest||await releaseHash(paths)!==(terrain??files).hashMap['paths.rc'])
    throw Error('Itäkeskus A/B original tile or surface route changed')
  const tile=hydrate(await decodeEastAsset(stock))
  if(tile.key!==key||tile.buildings.filter(b=>b.id===owner).length!==1||tile.walls?.filter(([id])=>id===owner).length!==1)
    throw Error('Itäkeskus A/B original west hall owner missing')
  const a=eastPortal(data,doors.A.id,1),b=eastPortal(data,doors.B.id,0),support=itisProofSurface()
  if(!isItisARoute(a)||!isItisBRoute(b)||a.lift||b.lift||Math.cos(a.outward-b.outward)>-.99||
     Math.hypot(a.street[0]-b.street[0],a.street[2]-b.street[2])<9.5||Math.abs(a.street[1]-b.street[1])>.02)
    throw Error('Itäkeskus A/B original opposed doorway pair missing')
  for(const [door,route] of [['A',a],['B',b]] as const){
    const samples=[route.street,route.outside,...itisStreetRoute(door).map(itisWorld)]
    if(samples.some(([x,y,z])=>cellKey(x,z)!==key||!support.surface(x,z,y)||support.surface(x,z,y-4.6)))
      throw Error('Itäkeskus '+door+' original pavement support changed')
  }
  return Object.freeze({pair:Object.freeze([a,b] as const),
    mounted(d:MetroData,atlas:EasternScene,ground:Ground,stage:Scene,landmarks:Group){
      if(d!==data||stage!==scene||!(mountedFooting?mountedFooting(ground,atlas):ground.eastAccess===atlas.street)||landmarks.parent!==scene||
         atlas.group.parent!==landmarks||atlas.itisArtwork.parent!==atlas.group)return false
      const first=atlas.walker(ITAKESKUS,a,ground)
      return !!first&&atlas.walker(ITAKESKUS,b,ground)===first
    }})
}
