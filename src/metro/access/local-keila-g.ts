import type {Scene} from 'three'
import {hydrate,type Ground,type Tile} from '../../core/spatial.js'
import type {MetroData} from '../data.js'
import {decodeEastAsset} from '../east-access/contract.js'
import {fitEastTile} from '../east-access/masks.js'
import {releaseHash,type MetroReleaseFiles} from '../east-access/release.js'
import {fitKeilaGWallTile,keilaGPavement,keilaGTerrainCut,keilaGThreshold} from '../keilaniemi/g-approach.js'
import {createKeilaGNativePortal,exactKeilaGComponentFit} from '../keilaniemi/g-native-source.js'
import {KEILA_G,KEILANIEMI} from '../keilaniemi/geometry.js'
import {keilaGWaterCut} from '../keilaniemi/g-render.js'
import type {StreetPortals} from './street-portal.js'

const key='-34_-4',role='tiles/'+key+'.rc'
const pinned='a7eba0fbfcf231dfec8c3b87f713e2585b900c41e4afcad475cb44c33a626af0'
/** The signed study's G receiver, separate from its F material/geometry
 * owner and from the public renderer role map. Bind only the existing
 * G sill/cabinet and preserve the dedicated PassageWalk inland. */
export async function prepareLocalKeilaG(original:MetroReleaseFiles,metro:MetroData,ground:Ground,quality:'light'|'high'){
  if(original.hashMap[role]!==pinned)throw Error('Wrong original Keilaniemi G archive role')
  const bytes=await original.checked(role)
  if(await releaseHash(bytes)!==pinned)throw Error('Wrong original Keilaniemi G tile')
  const raw=hydrate(await decodeEastAsset(bytes))
  if(raw.key!==key)throw Error('Wrong original Keilaniemi G tile key')
  const fitTile=(tile:Tile)=>tile.key===key?fitKeilaGWallTile(tile):tile
  const check=(effective:Tile)=>{
    const cut=fitTile(effective)
    if(cut===effective||cut.ground!==effective.ground||cut.h!==effective.h||cut.blocked!==effective.blocked||
      cut.walls===effective.walls||cut.buildings!==effective.buildings)
      throw Error('Keilaniemi G aperture changes unrelated city ground')
  }
  const stock=fitEastTile(raw,metro)
  check(stock)
  ground.tiles.set(key,stock)
  try{
    const p=ground.surface(keilaGPavement.x,keilaGPavement.z,keilaGThreshold.point[1])
    if(p.blocked||p.missing||p.kind==='water'||Math.abs(p.y-keilaGThreshold.point[1])>.12)
      throw Error('Missing original Keilaranta / Line 15 approach')
  }finally{ground.tiles.delete(key)}
  const variants=createKeilaGNativePortal(quality,metro.stations,{vuorikatuCover:false})
  const [portal]=variants
  try{
    const fit=portal&&exactKeilaGComponentFit(portal,metro)
    if(variants.length!==1||!fit||portal.entrance!==KEILA_G||portal.station!==KEILANIEMI||
       portal.surfaceKey!=='15-0'||portal.streetSurface||portal.threshold!==keilaGThreshold||
       !keilaGWaterCut(fit)||!keilaGTerrainCut())throw Error('Wrong original Keilaniemi G component')
    const bind=async (registry:StreetPortals,scene:Scene)=>{
      if(registry.atStation(KEILANIEMI).filter(d=>d.entrance===KEILA_G)[0]!==portal||
         !registry.components.includes(portal)||portal.group.parent)
        throw Error('Keilaniemi G is not a detached component of this city')
      check(await registry.fitTile(stock))
      return Object.freeze({fit,fitTile,tileBytes:(k:string)=>k===key?bytes.slice(0):undefined,
        // Same exact sealed registry, data and Stage. This cannot issue a
        // public claim or select an adjacent door, even with the same ID.
        mounted:(r:StreetPortals|undefined,s:Scene,d:MetroData)=>
          r===registry&&s===scene&&d===metro&&portal.group.parent===scene?portal:undefined})
    }
    return Object.freeze({portal,bind})
  }catch(error){
    variants.forEach(variant=>variant.dispose())
    throw error
  }
}
