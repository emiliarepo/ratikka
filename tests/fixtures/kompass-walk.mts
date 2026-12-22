import {clamp} from '../../web/core/route.js'
import {runSpeed,walkSpeed,type WalkInput} from '../../web/core/stride.js'
import type {MetroWalker} from '../../web/travel/metro/journey.js'
import type {PassageLayout} from '../../web/stations/parts/passage/layout.js'

export const kompassStation='1000103'
export const kompassDoors=['n189437356','n1369465775'] as const
const sideLip=-9.1,sideCentre=10.45
const gateHalf=1.12
type Gate='metro'|'A'|'B'
type Pad={u:number;v:number}
const interiors=[-1,1].flatMap(k=>[-3.1,-15.15].map(u=>({u,v:k*6.44,r:u<-10?1.62:.84})))
// Fixed physical extents of the lower public concourse. Upper retail
// ledges and the unconnected Citycenter stair are not walkable here.
const edges={u:-24.18,v:12.08}

export function kompassFramePosition(route:PassageLayout,p:{x:number;z:number}):Pad{
  const a=route.sample(route.hall!.end),x=p.x-a.x,z=p.z-a.z
  return {u:x*Math.sin(a.bearing)-z*Math.cos(a.bearing),v:x*Math.cos(a.bearing)+z*Math.sin(a.bearing)}
}
function place(route:PassageLayout,p:MetroWalker,{u,v}:Pad){
  const a=route.sample(route.hall!.end),s=Math.sin(a.bearing),c=Math.cos(a.bearing)
  p.x=a.x+u*s+v*c;p.z=a.z-u*c+v*s;p.y=a.y
}

export function kompassStep(from:Pad,to:Pad):Pad & {gate?:Gate}{
  let {u,v}=to
  const crossing=(line:number)=>from.v+(v-from.v)*(line-from.u)/(u-from.u)
  if(from.u<0&&u>=0){
    const value=crossing(0)
    if(Math.abs(value)<gateHalf)return {u:0,v:value,gate:'metro'}
  }
  if(from.u<=sideLip&&u>sideLip){
    const value=crossing(sideLip),k=Math.sign(value)
    if(Math.abs(value-k*sideCentre)<gateHalf)
      return {u:sideLip,v:value,gate:k>0?'A':'B'}
  }
  u=clamp(u,edges.u,-.03);v=clamp(v,-edges.v,edges.v)
  // Stair risers and side cheeks occupy floor space: slide outside
  // their near face instead of entering the mesh beside the actual steps.
  if(u>sideLip-.12&&Math.abs(v)>8.35&&Math.abs(Math.abs(v)-sideCentre)>=gateHalf){
    if(from.u<=sideLip-.12)u=sideLip-.12
    else v=Math.sign(v)*8.35
  }
  for(const obs of interiors){
    const dx=u-obs.u,dz=v-obs.v,dist=Math.hypot(dx,dz)
    if(dist>1e-6&&dist<obs.r){u=obs.u+dx*obs.r/dist;v=obs.v+dz*obs.r/dist}
  }
  // Reader row has a central clearance, not an unrestricted opening.
  if(u>-2.73&&Math.abs(v)>gateHalf&&Math.abs(v)<3.15){
    if(from.u<=-2.73)u=-2.73
    else v=from.v>=0?Math.min(v,gateHalf):Math.max(v,-gateHalf)
  }
  return {u,v}
}

export class KompassWalk{
  private pose:Pad
  constructor(readonly frame:PassageLayout,person:MetroWalker,from:Gate){
    const q=kompassFramePosition(frame,person)
    this.pose=from==='metro'?{u:-.065,v:q.v}:{u:sideLip-.17,v:q.v}
    place(frame,person,this.pose)
  }
  step(person:MetroWalker,input:WalkInput,dt:number){
    person.bearing+=(input.turn??0)*dt
    const a=person.bearing-this.frame.sample(this.frame.hall!.end).bearing
    const f=input.forward??0,r=input.right??0
    const speed=(input.run?runSpeed:walkSpeed)*dt/Math.max(1,Math.hypot(f,r))
    const {u,v}=this.pose
    const next=kompassStep(this.pose,{u:u+(f*Math.cos(a)-r*Math.sin(a))*speed,
                                    v:v+(f*Math.sin(a)+r*Math.cos(a))*speed})
    this.pose=next
    place(this.frame,person,next)
    return next.gate
  }
}
