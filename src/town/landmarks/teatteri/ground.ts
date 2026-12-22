import type {WalkPoint} from '../../buildings/vuorikatu.js'
// The same local frame and tread dimensions drive rendering and walking.
export const east=-115.25,south=-240.5,angle=.054,centre=38.83
const cos=Math.cos(angle),sin=Math.sin(angle)
export const steps=Array.from({length:9},(_,i)=>({z:5.94-i*.46,y:2.55+i*.175}))

export function teatteriSurface<T extends WalkPoint>(p:T){
  if(p.x< -126||p.x> -104||p.z< -242||p.z> -198)return p
  const dx=p.x-east,dz=p.z-south
  const x=Math.abs(dx*cos-dz*sin),z=dx*sin+dz*cos
  if(x<=2.035&&Math.abs(z-centre)<=2.43)return {...p,blocked:true}
  if(z<0||z>steps[0].z||x>9.1)return p
  if(x>7.5||z<.6||z<1.1&&x>6.2)return {...p,blocked:true}
  const i=Math.min(8,Math.floor((steps[0].z-z)/.46))
  let y=steps[i].y
  if(z<=1.69&&(x<=1.11||Math.abs(x-4.47)<=1.11)){
    y=4.05+(z<=1.43?.115:0)+(z<=1.17?.115:0)
  }
  return {...p,y:Math.max(p.y,y)}
}
