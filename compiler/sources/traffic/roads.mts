// The region's roads from the source map. They need no survey of the ground, so a finished
// city can get new ones alone: node compiler/sources/traffic/roads.mjs web
import {readFileSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {gunzipSync,gzipSync} from 'node:zlib'
import type {GraphEdge} from './compile.mjs'
import type {Road} from '../../../web/life/traffic/flow/map.js'

type Vec2=[number,number]
export interface Graph {origin:Vec2;osm:string;modes:Record<string,GraphEdge[]>;roads:Road[];access:Road[];hours:number[][][];kerbs:Vec2[][]}
export const web=resolve(process.argv[2]||'web'),out='.local/traffic/'
const {packLine,packRoads}=await import(pathToFileURL(resolve(web,'life/traffic/flow/map.js')).href) as typeof import('../../../web/life/traffic/flow/map.js')

export function readGraph(origin:unknown):Graph{
  const graph=JSON.parse(readFileSync(out+'graph.json','utf8')) as Graph
  if(String(graph.origin)!==String(origin))throw Error('OSM origin mismatch')
  return graph
}
export const roadKeys=({roads,access,hours,kerbs}:Graph)=>({ways:packRoads(roads),access:packRoads(access),hours,kerbs:kerbs.map(packLine)})

export function requireCycles(data:{modes?:{cycle?:unknown}}){
  if(!Array.isArray(data.modes?.cycle)||!data.modes.cycle.length)throw Error('No cycle circuits in traffic.rc. Check the ground survey before packing the city.')
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const old=JSON.parse(gunzipSync(readFileSync(resolve(web,'city/traffic.rc'))).toString()) as {osm:string;origin:unknown;modes?:{cycle?:unknown}}
  requireCycles(old)
  const graph=readGraph(old.origin)
  if(graph.osm!==old.osm)throw Error('The city was made from another map')
  writeFileSync(out+'traffic.rc',gzipSync(JSON.stringify({...old,...roadKeys(graph)}),{level:9}))
}
