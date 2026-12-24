import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {Ground,hydrate,type Tile} from '../../../web/town/ground/spatial.js'
import {fitBridges,section} from '../../../web/town/bridges/index.js'
import {routesFrom} from '../../../web/core/route.js'
import type {calls} from './busy.mjs'
import type {GroundMeta,Platform} from '../../../web/town/ground/spatial.js'
import type {DeckProfile} from '../../../web/town/bridges/profile.js'

type Bridge = DeckProfile & {s0: number; s1: number; r0: number; r1: number}
type CityPaths = {
  bridges: Bridge[]; routes: Parameters<typeof fitBridges<Bridge>>[1]
  platforms: (Platform & {s: number; name: string})[]
}
/** `hot` is what older clients read. */
export type WalkLoop = {hot: boolean; busy?: number; points: [number,number,number,number,number,number][]}
export type WalkBundle = {version: number; osm: string; city: string; loops: WalkLoop[]}

export const unpack=(file: string): WalkBundle=>JSON.parse(gunzipSync(readFileSync(file)).toString())
/** Tiles are read when somebody asks for them, and only the latest stay: a whole city takes more than 4 GB. */
class Tiles extends Map<string,Tile>{
  private readonly cells: Set<string>
  constructor(cells: string[],private readonly read: (key: string)=>Tile,private readonly most=500){super();this.cells=new Set(cells)}
  override has(key: string){return this.cells.has(key)}
  override get(key: string){
    if(!this.cells.has(key))return
    let tile=super.get(key)
    if(tile)this.delete(key)
    else{
      tile=this.read(key)
      if(this.size>=this.most)this.delete(this.keys().next().value!)
    }
    super.set(key,tile)
    return tile
  }
}
export function load(city: string){
  const hash=createHash('sha256')
  const parse=(file: string,data=readFileSync(city+'/'+file))=>JSON.parse((file.endsWith('.rc')?gunzipSync(data):data).toString())
  function read<Payload,>(file: string): Payload{
    const data=readFileSync(city+'/'+file)
    hash.update(file).update(data)
    return parse(file,data)
  }
  const meta=read<GroundMeta>('city.json'),paths=read<CityPaths>('paths.rc')
  paths.bridges=fitBridges(paths.bridges,paths.routes)
  const ground=new Ground(meta,paths,section)
  for(const key of meta.cells)hash.update('tiles/'+key+'.rc').update(readFileSync(city+'/tiles/'+key+'.rc'))
  ground.tiles=new Tiles(meta.cells,key=>hydrate(parse('tiles/'+key+'.rc')))
  // Not part of the hash: the times of trams change more often than the ground.
  const timetable: Parameters<typeof calls>[1]=parse('timetable.rc')
  return {paths,ground,timetable,routes:routesFrom(paths),hash:hash.digest('hex')}
}
