import type {Ground} from '../../core/spatial.js'
import type {Point} from '../stations/frame.js'
import {doorwayOffsets,HERTSI,type AccessRoute} from './geometry.js'

/** Approved raw city approach meets the authored station slab exactly at
 * the aperture. A foot can straddle these surfaces but can never climb
 * a lower roadway or bypass the collision from another door. */
export function hertsiRawFoot(route:AccessRoute,ground:Pick<Ground,'surface'>){
  if(route.station!==HERTSI)throw Error('Not a Herttoniemi threshold')
  return (from:Point,x:number,z:number)=>{
    const {s,d}=doorwayOffsets(route,[x,from[1],z])
    if(s<-.19||s>2.65||Math.abs(d)>.73||Math.abs(from[1]-route.street[1])>.18)return
    const h=ground.surface(x,z,from[1])
    if(h.blocked||h.kind==='water'||h.missing||Math.abs(h.y-from[1])>.15||Math.abs(h.y-route.street[1])>.18)return
    return h.y
  }
}
