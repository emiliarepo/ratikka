import {hertsiBeltAt} from '../hertsi/access.js'
import type {eastMeshProbe} from './mesh-probe.js'
import type {Ground} from '../../../town/ground/spatial.js'
import type {Point} from '../../parts/platforms/frame.js'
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

/** The first same-session frame can still be on the original lower
 * pavement at the precise doorway plane. Accept only that actual surface
 * and only across a normal foot-width; never a free vertical tolerance. */
export function hertsiCheckpointSeam(route:AccessRoute,ground:Pick<Ground,'surface'>){
  const pavement=hertsiRawFoot(route,ground)
  return (point:Point)=>{
    const {s,d}=doorwayOffsets(route,point)
    if(s<-.024||s>.024||Math.abs(d)>.44)return false
    const [x,y,z]=point
    const raw=pavement(point,x,z)
    // Original Ground owns the actual outside pose; the EastWalk mesh
    // still independently proves the entire ring of corridor contact.
    return raw!==undefined&&Math.abs(raw-y)<=.020
  }
}

export function hertsiFloor(engine:ReturnType<typeof eastMeshProbe>,from:Point,x:number,z:number,
    foot?:ReturnType<typeof hertsiRawFoot>){
  const belt=hertsiBeltAt([x,from[1],z])
  if(!belt)return engine.contact(from,x,z,foot)
  if(engine.renderedFloor([x,belt.height,z],x,z)!==undefined)return belt.height
}
