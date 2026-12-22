import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {Ground,hydrate} from '../../../web/town/ground/spatial.js'
import {fitBridges,section} from '../../../web/town/bridges/index.js'
import {routesFrom} from '../../../web/core/route.js'
import type {GroundMeta,Platform} from '../../../web/town/ground/spatial.js'
import type {DeckProfile} from '../../../web/town/bridges/profile.js'

type Bridge = DeckProfile & {s0: number; s1: number; r0: number; r1: number}
type CityPaths = {
  bridges: Bridge[]; routes: Parameters<typeof fitBridges<Bridge>>[1]
  platforms: (Platform & {s: number; name: string})[]
}
export type WalkLoop = {hot: boolean; points: [number,number,number,number,number,number][]}
export type WalkBundle = {version: number; osm: string; city: string; loops: WalkLoop[]}

export const unpack=(file: string): WalkBundle=>JSON.parse(gunzipSync(readFileSync(file)).toString())
export function load(city: string){
  const hash=createHash('sha256')
  function read<Payload,>(file: string): Payload{
    const data=readFileSync(city+'/'+file)
    hash.update(file).update(data)
    return JSON.parse((file.endsWith('.rc')?gunzipSync(data):data).toString())
  }
  const meta=read<GroundMeta>('city.json'),paths=read<CityPaths>('paths.rc')
  paths.bridges=fitBridges(paths.bridges,paths.routes)
  const ground=new Ground(meta,paths,section)
  for(const key of meta.cells){
    const tile=hydrate(read('tiles/'+key+'.rc'))
    ground.tiles.set(key,tile)
  }
  return {paths,ground,routes:routesFrom(paths),hash:hash.digest('hex')}
}
