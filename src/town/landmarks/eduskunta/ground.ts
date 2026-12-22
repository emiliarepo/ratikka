import type {WalkPoint} from '../../buildings/vuorikatu.js'
import {radius} from '../../buildings/walls.js'

// Centre of the register frontage. Local +u points towards Eduskuntapuisto,
// +v towards Mannerheimintie. All heights are absolute N2000 metres.
export const east=-694.53,south=-308.17,angle=Math.atan2(.955,-.296)
const cos=Math.cos(angle),sin=Math.sin(angle)
export const entry=19.4,portico=25.6,landing=15.4
export const rails=[-21.15,-3.52,3.52,21.15] as const
export const railInset=.12,doorLine=11.22,wingEnd=32,cheek=.2

function flight(front:number,last:number,count:number,base:number,top:number,half:number){
  return {front,last,count,base,top,half,tread:(front-last)/(count-1),rise:(top-base)/count}
}
// The pavement crosses the entire stair at v=19.13–19.61. Leave its centreline clear.
export const lower=flight(18.76,13.97,16,12.43,landing,34.4)
export const middle=flight(12.16,3.8,24,landing,18.55,portico)
export const upper=flight(2.14,.72,6,middle.top,entry,portico)

export function treadHeight(f:typeof lower,v:number){
  return f.base+Math.min(f.count,1+Math.floor((f.front-v)/f.tread+1e-8))*f.rise
}

// The normal city wall sweep still owns the register outline, including the
// columns and the closed doors. Only the steps project into open terrain.
export function eduskuntaSurface<T extends WalkPoint>(p:T){
  if(p.blocked||p.x< -706||p.x> -665||p.z< -348||p.z> -274)return p
  const dx=p.x-east,dz=p.z-south,u=Math.abs(dx*cos-dz*sin),v=dx*sin+dz*cos
  if(v<0||v>lower.front+radius||u>lower.half+radius)return p
  // The posts end a little inside each landing. Leave room to walk between flights.
  const railClearance=radius+.04
  if(v>=lower.last-railInset-railClearance||
      (v>=middle.last-railInset-railClearance&&v<=middle.front-railInset+railClearance)){
    for(const x of rails)if(Math.abs(u-x)<railClearance)return {...p,blocked:true}
  }
  if(u>lower.half-cheek-radius&&v>=middle.front-radius)return {...p,blocked:true}
  if(v>lower.front)return p
  // Beyond each doorway the wide landing drops to the lawn.
  if(u>wingEnd-radius&&v<=middle.front+radius){
    if(v>=middle.front-radius||(u<=wingEnd+radius&&v>=doorLine))return {...p,blocked:true}
    return p
  }
  const f=v>middle.front?lower:v>upper.front?middle:upper
  if(u>f.half-radius){
    if(u<=portico+radius)return {...p,blocked:true}
    // The A entrance opens directly onto step 16.
    if(v>=doorLine&&u<=wingEnd)return {...p,y:landing}
    // Close the two shallow register recesses behind the solid portico piers.
    if(u<27.2&&v<1.2)return {...p,blocked:true}
    return p
  }
  return {...p,y:treadHeight(f,v)}
}
