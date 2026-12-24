import {railFrontage as frontage,railFrontLocal as local} from '../../../town/landmarks/asema/hall-frontage.js'

/** The stone landing before the main doors. The compiled square reaches almost up to its front edge. */
const landing={end:3.14,y:4.15}
export function railwayForecourtHeight(x:number,z:number,y:number,up=.24){
  const [u,,v]=local([x,y,z])
  if(v<frontage.face||v>landing.end||Math.abs(u-frontage.archCenter)>6.24)return
  if(y-landing.y>.24||landing.y-y>up)return
  return landing.y
}
/** The street falls away beside the portico. A body climbs its low side but never walks in under the stone. */
export function railwayForecourtStep(x:number,z:number,y:number){
  const top=railwayForecourtHeight(x,z,y,.9)
  return top!==undefined&&top-y>.41?false:top
}
