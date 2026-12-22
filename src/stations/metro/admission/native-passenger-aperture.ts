import type {StockGeometry} from '../../../vehicles/metro-stock.js'
import {Vector3} from 'three'
import {m300DoorFrame,type M300Rail,type M300Side} from '../../../vehicles/m300/geometry.js'

type Point=readonly [number,number,number]
interface NativeDoorApproach {
  readonly geometry?:StockGeometry
  readonly rail:M300Rail
  readonly s:number
  readonly doorIndex:number
  readonly side:M300Side
  readonly openness:number
  readonly speed:number
  readonly foot:Point
}
/**
 * Geometry only: this never invokes movement or mints a station or service
 * permit. The caller still has to validate the selected actual timetable
 * frame and mounted directional room/deck. Fail closed off-centre instead
 * of visually sliding the player's eye through the carriage window.
 */
export function nativePassengerAperture(options:NativeDoorApproach,
  ownsDeck:(foot:Point)=>boolean){
  const {rail,s,doorIndex,side,openness,speed,foot}=options
  if(speed!==0||openness<.94||!foot.every(Number.isFinite))return
  const frame=m300DoorFrame(rail,s,doorIndex,side,openness,options.geometry)
  if(!frame)return
  const {sill,floor,forward,out,up,clearHalf}=frame
  const relative=new Vector3(...foot).sub(sill)
  const lateral=relative.dot(out),along=relative.dot(forward),rise=relative.dot(up)
  // Clearance includes a little room for the walking body. A marcher
  // farther back or beside the glass gets ordinary movement, not E.
  if(lateral<.23||lateral>1.45||Math.abs(along)+.21>clearHalf||Math.abs(rise)>.195||!ownsDeck(foot))return
  // Preserve the player's longitudinal position through the aperture.
  // Walk mode uses the support-negative/positive halves itself.
  const through=sill.clone().addScaledVector(forward,along)
  const continuation=floor.clone().addScaledVector(forward,along)
  return {sill:through.toArray(),inside:continuation.toArray(),lateral,along,rise,
    side,doorIndex,clearHalf} as const
}
