import type {Ground} from '../../../town/ground/spatial.js'
import type {Point} from '../platforms/frame.js'

type Spot=readonly [out:number,side:number]
/** Walls beside a street door, in metres out from the door and to its side. */
export interface StreetWalls {
  readonly door:Point
  readonly outward:number
  readonly walls:readonly (readonly [Spot,Spot])[]
}

const body=.24

function gap([a,b]:Spot,[[c,d],[e,f]]:readonly [Spot,Spot]){
  const u=e-c,v=f-d,t=Math.max(0,Math.min(1,((a-c)*u+(b-d)*v)/(u*u+v*v)))
  return Math.hypot(a-c-t*u,b-d-t*v)
}

/** Whether a step on the street runs into one of these walls. */
export function meetsWall(doors:readonly StreetWalls[],from:Point,x:number,z:number){
  return doors.some(({door,outward,walls})=>{
    if(Math.abs(from[1]-door[1])>1.2||Math.hypot(x-door[0],z-door[2])>20)return false
    const s=Math.sin(outward),c=Math.cos(outward)
    const spot=(u:number,v:number):Spot=>[(u-door[0])*s-(v-door[2])*c,(u-door[0])*c+(v-door[2])*s]
    const to=spot(x,z),at=spot(from[0],from[2])
    // Steps are shorter than a body, so nobody gets across. Moving away from a wall is always possible.
    return walls.some(wall=>gap(to,wall)<body&&gap(to,wall)<gap(at,wall))
  })
}

/** Keep people on the street out of the walls a station draws there. Returns a way to take the walls down. */
export function wallStreet(ground:Ground,doors:readonly StreetWalls[]){
  const before=ground.passageContact
  let active=true
  const move:NonNullable<Ground['passageContact']>=(from,x,z)=>
    active&&meetsWall(doors,from,x,z)?false:before?.(from,x,z)
  ground.passageContact=move
  return ()=>{
    active=false
    if(ground.passageContact===move)ground.passageContact=before
  }
}
