import type {Station,Entrance} from '../stations/frame.js'
import {escalatorSpeed} from '../escalator/index.js'
import {RUOHOLAHTI,westernHall} from './layout.js'

interface Street {entrance:string;label:string;x:number;y:number;z:number;bearing:number}
interface PathPoint {x:number;y:number;z:number;bearing:number}
type XZ=[number,number]

export const HARBOUR_A='n2399857026', HARBOUR_B='n4734044267'
export const harbourMouth={
  // Coordinates from the beginning of the common hall. The near side
  // recess is the return into Itämerenkuja, not a second station hall.
  centre:1.34,half:1.26,side:1.82,corner:4.45,clearance:.31,height:2.74,
}

function vector(yaw:number):XZ{return [Math.sin(yaw),-Math.cos(yaw)]}

function spline(start:XZ,end:XZ,head:number,tail:number,h0:number,h1:number){
  const u=vector(head),v=vector(tail)
  const p:XZ=[start[0]+u[0]*h0,start[1]+u[1]*h0]
  const q:XZ=[end[0]-v[0]*h1,end[1]-v[1]*h1]
  function at(t:number){
    const t0=1-t
    const px=t0**3*start[0]+3*t0*t0*t*p[0]+3*t0*t*t*q[0]+t**3*end[0]
    const pz=t0**3*start[1]+3*t0*t0*t*p[1]+3*t0*t*t*q[1]+t**3*end[1]
    const dx=t0*t0*(p[0]-start[0])+2*t0*t*(q[0]-p[0])+t*t*(end[0]-q[0])
    const dz=t0*t0*(p[1]-start[1])+2*t0*t*(q[1]-p[1])+t*t*(end[1]-q[1])
    return {px,pz,bearing:Math.atan2(dx,-dz)}
  }
  // Distances are physical, not Bézier parameter time. This also keeps
  // movement and repeated transverse sections independent of the frame rate.
  const steps=96,arc=[0]
  let prev=at(0)
  for(let i=1;i<=steps;i++){
    const p=at(i/steps)
    arc.push(arc[arc.length-1]+Math.hypot(p.px-prev.px,p.pz-prev.pz))
    prev=p
  }
  const length=arc[steps]
  return {length,pose(s:number){
    if(s<=0)return at(0)
    if(s>=length)return at(1)
    let l=0,r=steps
    while(r-l>1){const m=(l+r)>>>1;if(arc[m]<s)l=m;else r=m}
    return at((l+(s-arc[l])/(arc[r]-arc[l]))/steps)
  }}
}

export interface HarbourJoint {
  a:string
  b:string
  gateS:number
  gateZ:number
  sideLength:number
  side(s:number,offset?:number):PathPoint
  project(x:number,z:number):{s:number;offset:number}
  street(entrance:string):Street
}

export function harbourFit(station:Station,door:Entrance,streets:readonly Street[]){
  if(station.id!==RUOHOLAHTI)return
  const a=streets.find(p=>p.entrance===HARBOUR_A),b=streets.find(p=>p.entrance===HARBOUR_B)
  if(!a||!b)return
  const [x,y,z]=door.landing
  // Projected OSM axis of w35744435. The public descent reaches the
  // unchanged deck threshold in both directions. Keep a short safe comb
  // approach past the stair frame rather than covering the spawn in steps.
  const yaw=Math.atan2(58.873,3.935),U=vector(yaw),V:XZ=[Math.cos(yaw),Math.sin(yaw)]
  const along=(x:number,z:number)=>x*U[0]+z*U[1]
  const across=(x:number,z:number)=>x*V[0]+z*V[1]
  const axis=(s:number,d=0):XZ=>[x+U[0]*s+V[0]*d,z+U[1]*s+V[1]*d]
  const proj=along(a.x-x,a.z-z)
  // A short circular vestibule matches the surveyed corridor direction without
  // a speed change or forcing the packed outdoor landing off its pavement.
  const from=a.bearing+Math.PI
  const delta=yaw-from,slip=across(a.x-x,a.z-z)
  const radius=-slip/(Math.cos(delta)-1)
  const lead=radius*delta
  const trail=proj-radius*Math.sin(from-yaw)
  const length=lead-trail
  const hallStart=lead+.56
  const shaft=length-59,run=59-2.8
  const flights=[{s:shaft,run,rise:y-a.y,base:a.y,speed:escalatorSpeed(run,a.y-y)}]
  const breaks=[0,lead,hallStart,shaft,shaft+run,length]
  const hall=westernHall(station,door.label,breaks,flights,hallStart)!
  const gateS=hallStart+harbourMouth.centre,gateZ=harbourMouth.side
  const end=axis(gateS-length,gateZ)
  const side=spline([b.x,b.z],end,b.bearing+Math.PI,yaw-Math.PI/2,2.7,3.5)
  const harbour:HarbourJoint={
    a:a.entrance,b:b.entrance,gateS,gateZ,sideLength:side.length,
    project: (px,pz)=>({s:length+along(px-x,pz-z),offset:across(px-x,pz-z)}),
    street:entrance=>entrance===b.entrance?b:a,
    side(s,offset=0){
      const {px,pz,bearing:yaw}=side.pose(s)
      const bearing=s<=0?b.bearing+Math.PI:yaw
      const t=Math.max(0,Math.min(1,s/side.length))
      const h=b.y+(a.y-b.y)*t*t*(3-2*t)
      return {x:px+Math.cos(bearing)*offset,y:h,z:pz+Math.sin(bearing)*offset,bearing}
    },
  }
  return {length,flights,breaks,hall,harbour,
    grade:()=>({height:a.y,slope:0}),
    pose(s:number){
      if(s<lead){
        const bearing=from+s/radius
        return {px:a.x+radius*(Math.cos(from)-Math.cos(bearing)),
          pz:a.z+radius*(Math.sin(from)-Math.sin(bearing)),bearing}
      }
      const [px,pz]=axis(s-length)
      return {px,pz,bearing:yaw}
    },
  }
}

export function harbourWall(start:number,s:number,wide:number){
  return s<start+harbourMouth.corner?harbourMouth.side:wide
}
