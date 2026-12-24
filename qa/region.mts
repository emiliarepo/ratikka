// The flow layer on every other road, joined to the controller of the tram streets as in the game.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {gunzipSync} from 'node:zlib'
import {readRC} from './ajot.mjs'
import {finite,list,record} from '../web/core/rc.js'
import {cellKey,hydrate,type Ground} from '../web/town/ground/spatial.js'
import {decodeHorizon} from '../web/town/ground/horizon.js'
import {RegionTraffic,roadRequest} from '../web/life/traffic/flow/region.js'
import {readRoads} from '../web/life/traffic/flow/roads.js'

/** Reads the roads once. Each ride makes its own layer from them; phones leave out the small streets. */
export async function openRegion(dir:string,traffic:unknown,ground:Ground,streets=true){
  const paths=readRC(dir,'paths'),meta:unknown=JSON.parse(readFileSync(join(dir,'city.json'),'utf8'))
  assert.ok(record(paths)&&record(meta)&&list(meta.bounds)&&meta.bounds.length===4&&meta.bounds.every(finite))
  const bytes=readFileSync(join(dir,'horizon.rc')),[a,b,c,d]=meta.bounds
  const {step,h}=await decodeHorizon(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),true)
  const city={ground,horizon:{step,h},bounds:[a,b,c,d] as const,routes:paths.routes as Parameters<typeof roadRequest>[1]['routes']}
  const net=await readRoads(roadRequest(traffic,city,streets),()=>Promise.resolve(new Blob([gunzipSync(readFileSync(join(dir,'kartta.rc')))]).stream()))
  return (seen=false)=>new RegionTraffic({...net,open:net.open.slice()},city,seen)
}
/** Loads the ground on which the layer places its cars. */
export function loadTiles(dir:string,ground:Ground,x:number,z:number,reach=400){
  for(let u=x-reach;u<=x+reach;u+=100)for(let v=z-reach;v<=z+reach;v+=100){
    const key=cellKey(u,v)
    if(ground.keys.has(key)&&!ground.tiles.has(key))ground.tiles.set(key,hydrate(readRC(dir,'tiles/'+key)))
  }
}
