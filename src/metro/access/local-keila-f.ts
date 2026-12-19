import {hydrate,type Ground,type Tile} from '../../core/spatial.js'
import type {MetroData} from '../data.js'
import {decodeEastAsset} from '../east-access/contract.js'
import {fitEastTile} from '../east-access/masks.js'
import {releaseHash,type MetroReleaseFiles} from '../east-access/release.js'
import {accessPoints} from '../entrances/index.js'
import {fitKeilaFWallTile,keilaFFits,keilaFPavement,keilaFTerrainCut,keilaFThreshold} from '../keilaniemi/f-approach.js'
import {KEILA_F,KEILANIEMI} from '../keilaniemi/geometry.js'
import {passage} from '../passage/layout.js'

const key='-34_-3',role='tiles/'+key+'.rc'
const pinned='8b4802cd56bdce0f8f65ac1bdac5bd156195c42267b664be8a8b44e7bb30e531'

/** Verify the real original cabinet before giving the signed local app its
 * ordinary F room. No stage renderer, portal or asset grant lives here. */
export async function prepareLocalKeilaF(original:MetroReleaseFiles,metro:MetroData,
  ground:Ground,preFit:(tile:Tile)=>Promise<Tile>){
  const station=keilaFFits(metro.stations,metro.releaseWorld?.manifestSha256)?metro.stations.find(s=>s.id===KEILANIEMI):undefined
  const point=station&&accessPoints([station],false,false,false,true).find(p=>p.entrance===KEILA_F)
  if(!station||!point||!passage(station,point,0,false,false,true).keila||
    original.hashMap[role]!==pinned||!keilaFTerrainCut())throw Error('Wrong original Keilaniemi F roles')
  const bytes=await original.checked(role)
  if(await releaseHash(bytes)!==pinned)throw Error('Wrong original Keilaniemi F tile')
  const raw=hydrate(await decodeEastAsset(bytes))
  const effective=await preFit(fitEastTile(raw,metro))
  const cut=fitKeilaFWallTile(effective)
  if(raw.key!==key||cut===effective||cut.walls===effective.walls||cut.h!==effective.h||
    cut.ground!==effective.ground||cut.blocked!==effective.blocked||cut.buildings!==effective.buildings)
    throw Error('Keilaniemi F aperture does not preserve the original city')
  ground.tiles.set(key,effective)
  try{
    const foot=ground.surface(keilaFPavement.x,keilaFPavement.z,keilaFThreshold.point[1])
    if(foot.blocked||foot.missing||foot.kind==='water'||Math.abs(foot.y-keilaFThreshold.point[1])>.24)
      throw Error('Missing original public F paving')
  }finally{ground.tiles.delete(key)}
  return Object.freeze({station,tileBytes:(requested:string)=>requested===key?bytes.slice(0):undefined})
}
