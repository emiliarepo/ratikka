import {readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {web} from './roads.mjs'
import type {Paths} from '../../../web/core/route.js'
import type {GroundMeta,Tile} from '../../../web/town/ground/spatial.js'

type TrafficMeta = GroundMeta & {origin: [number,number]}
type SurfaceTile = Pick<Tile,'i'|'k'|'shift'|'flights'|'h'|'blocked'|'ground'|'x'|'z'|'dim'|'factor'|'key'>

const moduleAt=<Module,>(name: string): Promise<Module>=>import(pathToFileURL(resolve(web,name)).href)
export const {Route,wholeRoutes}=await moduleAt<typeof import('../../../web/core/route.js')>('core/route.js')
const {Ground,hydrate}=await moduleAt<typeof import('../../../web/town/ground/spatial.js')>('town/ground/spatial.js')
const {section}=await moduleAt<typeof import('../../../web/town/bridges/profile.js')>('town/bridges/profile.js')
const hash=createHash('sha256')
function read<Payload,>(name: string): Payload {
  const blob=readFileSync(resolve(web,'city',name))
  hash.update(blob)
  return JSON.parse((name.endsWith('.rc')?gunzipSync(blob):blob).toString())
}
export const meta=read<TrafficMeta>('city.json'),paths=wholeRoutes(read<Paths>('paths.rc')) as Paths
export const ground=new Ground(meta,paths,section)
// Ground queries in this compiler need surface channels only.
const surfaces: Map<string,SurfaceTile>=ground.tiles
for(const key of meta.cells){
  const t=read<Record<string,unknown>>('tiles/'+key+'.rc')
  // Only surface channels are used. Avoid retaining the scene for every tile.
  t.buildings=[]
  delete t.edges
  // Ground looks up the tile by its numeric cell, even when it was set by name.
  const {i,k,h,blocked,ground:ids,x,z,dim,factor,shift,flights}=hydrate(t)
  surfaces.set(key,{i,k,h,blocked,ground:ids,x,z,dim,factor,key,shift,flights})
}
export const cityHash=hash.digest('hex')
export {web,out} from './roads.mjs'
