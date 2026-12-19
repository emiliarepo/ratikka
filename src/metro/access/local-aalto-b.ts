import type {Scene} from 'three'
import {hydrate,type Ground,type Tile} from '../../core/spatial.js'
import {aaltoBKeys,aaltoBFits,aaltoBPavement,aaltoBThreshold,fitAaltoBWallTile} from '../aalto/b-approach.js'
import {aaltoBTerrainCut,aaltoBWaterCut} from '../aalto/b-native-clearance.js'
import {AALTO_TIETOTIE} from '../aalto/layout.js'
import type {MetroData} from '../data.js'
import {decodeEastAsset} from '../east-access/contract.js'
import {fitEastTile} from '../east-access/masks.js'
import {releaseHash,type MetroReleaseFiles} from '../east-access/release.js'
import {accessPoints} from '../entrances/index.js'
import {passage} from '../passage/layout.js'

const digests:Readonly<Record<string,string>>=Object.freeze({
  '-37_-9':'ad7459cd3f03ff82a2ede21ec65a3961c7002f49877e46ea6aeb7fba2baf4f69',
  '-36_-9':'07c883d0672cfa73ae9a4bb69576795cc24215c97f1c92b32fa600268216710f',
  '-37_-10':'8373d8282bcf7eaed077031076ae4c0ddcae83307d9e9c706c2dfde629806bc4',
  '-36_-10':'7c7b9b97e7ec6f627667619d877f5f24f323e5f0cf0e06edeee4bd74662744c7'
})

/** Common signed trial only. Read original packed provenance and bind the
 * independent B room to one Stage and one current Metro object. The B art
 * must separately be attached to that Stage before a sill can open. */
export async function prepareLocalAaltoB(original:MetroReleaseFiles,metro:MetroData,scene:Scene,
  ground:Ground,preFit:(tile:Tile)=>Promise<Tile>){
  const station=aaltoBFits(metro.stations,metro.releaseWorld?.manifestSha256)
  const point=station&&accessPoints([station],false,false,false,false,true).find(p=>p.entrance===AALTO_TIETOTIE)
  const route=station&&point&&passage(station,point,0)
  if(!station||!route||route.aalto?.door!=='B'||!aaltoBTerrainCut(route)()||!aaltoBWaterCut(route))
    throw Error('Missing exact original Tietotie B bank')
  const bytesByKey=new Map<string,ArrayBuffer>()
  const tokens=new Map<string,Tile|undefined>()
  try{
    for(const k of aaltoBKeys){
      const role='tiles/'+k+'.rc',digest=digests[k]
      if(!digest||original.hashMap[role]!==digest)throw Error('Wrong Tietotie B archive role')
      const bytes=await original.checked(role)
      if(await releaseHash(bytes)!==digest)throw Error('Wrong Tietotie B archived tile bytes')
      const raw=hydrate(await decodeEastAsset(bytes))
      if(raw.key!==k)throw Error('Wrong Tietotie B tile')
      const effective=await preFit(fitEastTile(raw,metro))
      const cut=fitAaltoBWallTile(effective)
      if(cut===effective||cut.walls===effective.walls||cut.ground!==effective.ground||
         cut.blocked!==effective.blocked||cut.h!==effective.h||cut.buildings!==effective.buildings)
        throw Error('Tietotie B changes unrelated packed city geometry')
      bytesByKey.set(k,bytes)
      tokens.set(k,ground.tiles.get(k))
      ground.tiles.set(k,cut)
    }
    const foot=ground.surface(aaltoBPavement.x,aaltoBPavement.z,aaltoBThreshold.point[1])
    if(foot.blocked||foot.missing||foot.kind==='water'||Math.abs(foot.y-aaltoBThreshold.point[1])>.24)
      throw Error('Missing original public Tietotie setts')
    const [,y]=aaltoBThreshold.point, [x,,z]=aaltoBThreshold.point, a=aaltoBThreshold.outward
    const sill=ground.surface(x-.23*Math.sin(a),z+.23*Math.cos(a),y)
    if(sill.blocked||sill.missing||sill.kind==='water'||Math.abs(sill.y-y)>.07)
      throw Error('Tietotie B original fitted threshold lacks a physical foot')
  }finally{for(const [k,t] of tokens)if(t)ground.tiles.set(k,t);else ground.tiles.delete(k)}
  return Object.freeze({
    fitTile:(tile:Tile)=>fitAaltoBWallTile(tile),
    tileBytes:(k:string)=>bytesByKey.get(k)?.slice(0),
    mounted:(s:Scene,d:MetroData)=>s===scene&&d===metro&&d.stations.includes(station)?station:undefined
  })
}
