import type {WalkPoint} from '../../buildings/vuorikatu.js'

// City of Helsinki, CC BY 4.0. Rotated survey frame in docs/landmark-evidence.md.
export const east=345.16,south=-56.18,yaw=.054
const c=Math.cos(yaw),s=Math.sin(yaw)
export const landing=17.26,lip=39.95,foot=58,half=29.2,count=46
export const going=(foot-lip)/count,rise=(landing-9.49)/(count+1)
/** How far the square falls for every metre to the side, and the steps with it. */
export const slant=.0047
export const tread=(n:number,u:number)=>landing-n*rise-slant*u
export const pavilions=[
  {x:-60.78,z:45.71,w:9.62,d:15.36},
  {x:60.39,z:46.34,w:9.22,d:15.47}
]

function wall(u:number,v:number){
  if(u>=28.8&&u<=32.55&&Math.abs(v)<12.23)return true
  const a=Math.abs(u)
  if(v<38||a<half-.28)return false
  if(v<=(u>0?56.05:55.36)&&a<56.2)return true
  return v<=foot+.25&&a<32.15
}

// Leave the ground and the city's swept building polygons intact off the steps.
// The terrain already has a sloping flight. Only the treads override its height.
export function tuomiokirkkoSurface<T extends WalkPoint>(p:T):T{
  if(p.x<289||p.x>407||p.z< -91||p.z>6)return p
  const dx=p.x-east,dz=p.z-south
  const u=c*dx-s*dz,v=s*dx+c*dz
  if(wall(u,v))return {...p,blocked:true}
  if(v<28.88){
    const d=Math.max(-u,-v)
    if(d<28.88||d>=32.08||Math.min(Math.abs(u),Math.abs(v))>11.86)return p
    return {...p,y:Math.max(p.y,18.64-.17*Math.floor((d-28.88)/.4))}
  }
  if(Math.abs(u)>half||v>foot)return p
  let y=tread(Math.max(0,Math.ceil((v-lip)/going)),u)
  if(Math.abs(u)<=11.86&&v<32.08)y=Math.max(y,18.64-.17*Math.floor((v-28.88)/.4))
  return {...p,y:Math.max(p.y,y)}
}

export function blocks(x:number,z:number){
  if(x<289||x>407||z< -91||z>6)return false
  return wall(c*(x-east)-s*(z-south),s*(x-east)+c*(z-south))
}
