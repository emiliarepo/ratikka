import {readRC} from './ajot.mjs'
import {openFarView} from './far-land.mjs'
import {cellKey,hydrate,type Ground} from '../web/town/ground/spatial.js'
import type {Routes} from '../web/core/route.js'
import type {TrafficData} from '../web/life/traffic/index.js'
import {createStreets,covers,type Streets} from '../web/life/traffic/flow/streets.js'
import {flatWays,packedWays} from '../web/life/traffic/flow/map.js'
import {build} from '../web/life/traffic/flow/net.js'

export async function openRegion(dir:string,traffic:TrafficData,ground:Ground,routes:Routes){
  const {land,bounds}=await openFarView(dir)
  const net=build(packedWays(flatWays(traffic,true)!),bounds,true,ground.levels.platforms)
  return ()=>createStreets({...net,open:net.open.slice()},traffic,routes,ground,land)
}
/** Loads the ground on which the layer places its cars. */
export function loadTiles(dir:string,ground:Ground,x:number,z:number,reach=400){
  for(let u=x-reach;u<=x+reach;u+=100)for(let v=z-reach;v<=z+reach;v+=100){
    const key=cellKey(u,v)
    if(ground.keys.has(key)&&!ground.tiles.has(key))ground.tiles.set(key,hydrate(readRC(dir,'tiles/'+key)))
  }
}

// Keep a copy across frames. The renderer reuses its rows as the view moves.
export function roadSample(a:ReturnType<Streets['visible']>[number]){
  const boxes=a.kind==='cycle'?[{x:a.x,y:a.y,z:a.z,h:.9,w:.4,tx:-Math.sin(a.yaw),tz:-Math.cos(a.yaw)}]:covers(a)
  return {id:a.id,x:a.x,z:a.z,d:a.d,speed:a.speed,boxes}
}
