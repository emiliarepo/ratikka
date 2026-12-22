import type {WalkPoint} from '../../buildings/vuorikatu.js'

// Centre of the semicircular choir in game metres. +Z points downhill.
export const east=190.36,south=-1581.05,yaw=.054
const c=Math.cos(yaw),s=Math.sin(yaw)
export const eastStair={start:25.23,run:.31,n:22,rise:.19,base:26.03,centre:-32.75,half:1.28}
export const northStair={start:52.25,run:.4,n:2,rise:.145,base:30.09,centre:0,half:3}
export const tread=(flight:typeof eastStair,index:number)=>flight.base+(index+1)*flight.rise
const flightEnd=eastStair.start-eastStair.run*eastStair.n

export function kallioSurface<T extends WalkPoint>(p:T){
  if(p.x<159||p.x>222||p.z< -1642||p.z> -1569)return p
  const dx=p.x-east,dz=p.z-south
  const x=c*dx-s*dz,z=s*dx+c*dz
  const u=Math.abs(x)
  let y=p.y,blocked=p.blocked
  const a=eastStair,b=northStair
  if(x>a.start&&x<=25.96&&Math.abs(z-a.centre)<=1.79)y=Math.max(y,26.01)
  if(x>=14&&x<=a.start&&Math.abs(z-a.centre)<=a.half+.53){
    const i=Math.min(a.n-1,Math.floor((a.start-x)/a.run))
    y=Math.max(y,tread(a,i))
    if(x>=flightEnd&&Math.abs(z-a.centre)>a.half-.12)blocked=true
  }
  if(-z>=50.45&&-z<=b.start&&u<=b.half)
    y=Math.max(y,tread(b,Math.min(b.n-1,Math.floor((b.start+z)/b.run))))
  // Terrace coping. Leave the west approach and both landings open.
  if((x>=-25.3&&x<=28.8&&z>=1.15&&z<=2.02&&u>9.7)||
     (z>=0&&Math.hypot(x,z)<=10.32&&Math.hypot(x,z)>=9.5)||
     (x>=27.94&&x<=28.84&&z>=-19.35&&z<=1.9)||
     (x>=20.04&&x<=28.8&&z>=-19.42&&z<=-18.52)||
     (x>=20.04&&x<=20.92&&z>=-49.52&&z<=-18.7&&Math.abs(z-a.centre)>a.half)||
     (x>=20.2&&x<=25.38&&z>=-49.55&&z<=-48.7))blocked=true
  if(z>=-58.29&&z<=-49.1&&x>=24.66&&x<=25.56)blocked=true
  if(z>=-58.29&&z<=-49.1&&x>=20.1&&x<=25.03)y=Math.max(y,29.935)
  if(Math.abs(Math.abs(x)-14.69)<.65&&Math.abs(z+39.09)<4.4)blocked=true
  if(z>=-18.88&&z<=1.54&&x>=-24.8&&x<28.4&&(z>=-15.5||x>=18))
    y=Math.max(y,30.12)
  if(z>=0&&Math.hypot(x,z)<9.91)y=Math.max(y,30.12)
  if(x>=14&&x<=20.5&&z>=-49.12&&z<=-15.5&&Math.abs(z-a.centre)>a.half+.53)
    y=Math.max(y,30.15)
  return {...p,y,blocked}
}
