import {bodySections} from '../core/duties.js'
import {clamp,type Route} from '../core/route.js'
import {stepWalker,type Horizontal,type Walker,type WalkInput,type WalkGround} from '../core/stride.js'
import {centres,doors,lengths,seats,occupied,type Door,type Seat} from './layout.js'

export interface Rider extends Walker {
  pitch: number
}
export interface Position extends Horizontal {
  y: number
}
export interface DoorState {
  doorSide: number
  flip?: boolean
}
export interface BodyState {
  s: number
  flip?: boolean
}
export interface RestState {
  speed: number
  stop: number
}
export interface PlatformGround {
  surface(x:number,z:number,y:number): {kind:string,blocked:boolean,y:number}
}
export interface Portal extends Door {
  y: number
  yaw: number
  project(p:Horizontal): {out:number,along:number}
  point(out:number): Horizontal
}
export interface Entrance {
  d: Portal
  out: number
  along: number
  distance: number
}

export const limit=14.97
export const sideOf=(t:DoorState)=>t.flip?-t.doorSide:t.doorSide
export const openAtRest=(t:RestState & {doors:number})=>t.doors>=.78&&Math.abs(t.speed)<.01&&t.stop>=0
export const cabEnd=(t:{direction?:number,flip?:boolean})=>(t.direction===-1)!==!!t.flip?1:-1

// Blend exactly between the two ends of the bellows mesh.
export function sectionAt(z:number){
  for(let i=0;i<lengths.length-1;i++){
    const d=z-centres[i]-lengths[i]/2
    if(d<-.397)return {i,f:0}
    if(d<=.397)return {i,f:(d+.397)/.794}
  }
  return {i:lengths.length-1,f:0}
}

export function aisle(z=0,bearing=0,pitch=-.105,x=0):Rider{
  return {x,z:clamp(z,-limit,limit),bearing,pitch}
}
export function beside(p:{z:number},side:number){
  return doors.find(d=>d.side===side&&Math.abs(p.z-d.z)<d.width/2-.17)
}
export function aisleFloor(length:number,clearance:number,edge:number,vestibule:(z:number,x:number)=>boolean):WalkGround<Walker>{
  return {move(p,dx,dz){
    const z=clamp(p.z+dz,-length,length),x=p.x+dx
    const width=vestibule(z,x)?edge:clearance
    if(Math.abs(x)>width){
      if(!dz)return false
      if(Math.abs(p.x)>width){
        p.x=Math.sign(p.x)*Math.max(width,Math.abs(p.x)-Math.abs(dz))
        return true
      }
    }
    p.x=clamp(x,-width,width)
    p.z=z
    return true
  }}
}
const corridor=aisleFloor(limit,.14,1,(z,x)=>!!beside({z},Math.sign(x)))

export function walkingThroughDoor(distance:number,along:number,halfWidth:number,speed:number){
  return distance<1.54&&Math.abs(along)<halfWidth-.17&&speed<-.05
}

export function stride(p:Walker,velocity:Horizontal,input:WalkInput,dt:number){
  stepWalker(p,velocity,input,dt,corridor)
}
export function seatInSight(p:Rider,number:number,layout:readonly Seat[]=seats){
  const c=Math.cos(p.pitch)
  const dx=Math.sin(p.bearing)*c,dy=Math.sin(p.pitch),dz=-Math.cos(p.bearing)*c
  let best=Math.cos(.24),hit=-1
  for(const [i,s] of layout.entries()){
    const x=s.x-p.x,z=s.z-p.z
    if(Math.hypot(x,z)>1.75)continue
    // Measure against a fixed point so the two seats in a pair have distinct angles.
    const y=-1.05
    const dot=(x*dx+y*dy+z*dz)/Math.hypot(x,y,z)
    if(dot>best){best=dot;hit=i}
  }
  return hit>=0&&!occupied(number,hit)?hit:-1
}

export interface Layout {lengths:number[],centres:number[],doors:Door[],halfWidth:number,sill:number,radius:number}
const artic={lengths,centres,doors,halfWidth:1.2,sill:.27,radius:18}
export function portals(route:Route,t:BodyState & DoorState,{lengths,centres,doors}:Layout=artic):Portal[]{
  const parts=bodySections(route,t.s,lengths,t.flip)
  return doors.filter(d=>d.side===sideOf(t)).map((d):Portal=>{
    const a=parts[d.section],u=d.z-centres[d.section]
    const c=Math.cos(a.yaw),s=Math.sin(a.yaw),v=u*Math.cos(a.pitch)
    const x=a.x+v*s,z=a.z+v*c,y=a.y-u*Math.sin(a.pitch)
    return {...d,y,yaw:a.yaw,
      project:p=>({out:d.side*((p.x-x)*c-(p.z-z)*s),along:(p.x-x)*s+(p.z-z)*c}),
      point:out=>({x:x+d.side*out*c,z:z-d.side*out*s})}
  })
}
export function entrance(route:Route,t:BodyState & DoorState,p:Position,layout:Layout=artic){
  let nearest:Entrance|null=null
  for(const d of portals(route,t,layout)){
    const {out,along}=d.project(p)
    const distance=Math.hypot(along,out-layout.halfWidth)
    if(out<.86||Math.abs(p.y-d.y)>.95||distance>(nearest?.distance??8))continue
    nearest={d,out,along,distance}
  }
  return nearest
}

export function landing(route:Route,t:BodyState & DoorState,ground:PlatformGround,z:number,layout:Layout=artic){
  const ordered=portals(route,t,layout).sort((a,b)=>Math.abs(a.z-z)-Math.abs(b.z-z))
  for(const d of ordered)for(const out of [1.73,2.1,2.5,2.9]){
    const {x,z}=d.point(out)
    const p=ground.surface(x,z,d.y+layout.sill)
    if(p.kind==='platform'&&!p.blocked&&Math.abs(p.y-d.y)<.65)
      return {x,y:p.y,z,bearing:d.side*Math.PI/2-d.yaw,pitch:-.061}
  }
  return null
}

// Keep a pedestrian outside a stationary body until the actual doorway admits
// them. Resolve only the lateral component so they can slide along the side.
export function guardBody(route:Route,t:BodyState & RestState,p:Position,previous:Horizontal,layout:Layout=artic){
  const {lengths,halfWidth}=layout
  if(t.stop<0||Math.abs(t.speed)>.01)return
  const mid=route.pose(t.s)
  if(Math.abs(mid.y-p.y)>1.65||Math.hypot(mid.x-p.x,mid.z-p.z)>layout.radius)return
  const sections=bodySections(route,t.s,lengths,t.flip)
  for(const [i,a] of sections.entries()){
    const c=Math.cos(a.yaw),s=Math.sin(a.yaw)
    const u=(p.x-a.x)*s+(p.z-a.z)*c
    if(Math.abs(u)>lengths[i]/2+.04)continue
    const old=(previous.x-a.x)*c-(previous.z-a.z)*s
    const x=(p.x-a.x)*c-(p.z-a.z)*s
    const side=Math.sign(old)
    if(Math.abs(old)<halfWidth+.12||x*side>=halfWidth+.23||x*side>=Math.abs(old))continue
    const push=(halfWidth+.23)*side-x
    p.x+=push*c
    p.z-=push*s
    return
  }
}
