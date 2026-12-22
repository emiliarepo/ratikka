import {floorHeight} from '../../vehicles/valmet/spec.js'
import {smooth} from '../../core/route.js'

// Dimensions in the existing pedestrian rig. The centre of the palm is
// 51 mm past the wrist. Keep it on the same pole for every body scale.
export const standX=.30,shoulder=.21
export function reach(h:number){
  const upper=.31,fore=.267+.051,x=(.603-standX)/h,y=.19
  const elbow=Math.acos((x*x+y*y-upper*upper-fore*fore)/(2*upper*fore))
  return {elbow,upper:Math.atan2(x,y)-Math.atan2(fore*Math.sin(elbow),upper+fore*Math.cos(elbow))}
}

export interface Sill {
  out:number
  drop:number
  dx:number
  dz:number
  steps?:{section:number,z:number}
}
export const ramp=(out:number)=>smooth((out-1.17)/.235)

// A planted shoe can already be on the higher floor while its partner
// still rests on the platform. Project the shoe along the door normal.
export function footRise(sill:Sill,h:number,x:number,z:number){
  const {out,drop,dx,dz}=sill
  const at=out+h*(dx*x+dz*z)
  const stair=sill.steps
  const rise=stair?floorHeight(stair.section,at,stair.z+h*(dx*z-dz*x))-floorHeight(stair.section,out,stair.z):0
  return (rise+drop*(ramp(at)-ramp(out)))/h
}
