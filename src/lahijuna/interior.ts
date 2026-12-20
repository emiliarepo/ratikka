import {clamp,type Route} from '../core/route.js'
import {stepWalker,type Walker,type Horizontal,type WalkInput} from '../core/stride.js'
import * as cabin from '../interior/index.js'
import type {Rider,BodyState,DoorState,Position,PlatformGround,RestState} from '../interior/index.js'
import {occupied} from '../interior/layout.js'

export {occupied}
export const lengths=[20.05,17.55,17.55,20.05]
export const centres=[-27.575,-8.775,8.775,27.575]
export const doorCentres=Object.freeze([-27.55,-12.45,-4.95,4.95,12.45,27.55])
export const sectionAt=(z:number)=>z< -17.55?0:z<0?1:z<17.55?2:3
export const doors=doorCentres.flatMap(z=>[-1,1].map(side=>({section:sectionAt(z),z,side,width:1.3})))
const layout={lengths,centres,doors,halfWidth:1.6,sill:.55,radius:39}
export const minZ=-33
export const unit=(number:number)=>number>=1&&number<=81?number:1+Math.abs(number-638)%81
// Distances from the middle of the unit to the first riser, in metres.
// The low vestibules remain level across the full width of every door.
export const stairs=[{at:2.55,up:-1},{at:14.48,up:1},{at:20.62,up:-1},{at:28.85,up:1}]
export const tread=.295,rise=.52/3
export function floorAt(z:number){
  const d=Math.abs(z)
  const {at,up}=stairs.reduce((a,b)=>Math.abs(a.at-d)<Math.abs(b.at-d)?a:b)
  return .6+rise*clamp((d-at)*up/tread,0,3)
}

// The three-seat bank leaves the through aisle to the right of centre.
export const lane=.215
const rows=[-32.82,-31.62,-30.97,-29.77,-25.94,-24.74,-24.09,-22.89,-22.24,-21.04,
  -19.28,-18.08,-17.02,-15.82,-10.97,-9.77,-9.17,-7.97,-7.37,-6.17,-1.55,-.35,
  .35,1.55,6.27,7.47,8.07,9.27,9.87,11.07,15.82,17.02,18.08,19.28,
  21.04,22.24,22.89,24.09,24.74,25.94,29.77,30.97,31.62,32.82]
export const seats=rows.flatMap((z,i)=>{
  const bank=z>5&&z<12?[.745,1.195]:[-1.195,-.745,-.295,.745,1.195]
  return bank.map(x=>({x,z,section:sectionAt(z),facing:i%2?1:-1}))
})
export function freeSeat(number:number,index:number){
  return seats[index]&&!occupied(number,index)?index:seats.findIndex((_,i)=>!occupied(number,i))
}
export const seatInSight=(p:Rider,n:number)=>cabin.seatInSight(p,n,seats)
export const beside=(p:{z:number},side:number)=>doors.find(d=>d.side===side&&Math.abs(d.z-p.z)<.48)
export function aisle(z=0,bearing=0,pitch=-.105,x=lane){
  const out=beside({z},Math.sign(x))
  return {x:out?clamp(x,-1.27,1.27):clamp(x,lane-.105,lane+.105),z:clamp(z,minZ,-minZ),bearing,pitch}
}
export const stand=(i:number)=>aisle(seats[i].z,seats[i].facing===1?0:Math.PI)
export function stride(p:Walker,velocity:Horizontal,input:WalkInput,dt:number){
  stepWalker(p,velocity,input,dt,{move(point,dx,dz){
    const target=aisle(point.z+dz,0,0,point.x+dx)
    if(Math.abs(target.x-point.x)>Math.abs(dx)+.001){
      if(!dz)return false
      point.x+=clamp(target.x-point.x,-Math.abs(dz),Math.abs(dz))
    }else{
      point.x=target.x
      point.z=target.z
    }
    return true
  }})
}
type Car=BodyState & DoorState
export const portals=(r:Route,t:Car)=>cabin.portals(r,t,layout)
export const entrance=(r:Route,t:Car,p:Position)=>cabin.entrance(r,t,p,layout)
export const landing=(r:Route,t:Car,g:PlatformGround,z:number)=>cabin.landing(r,t,g,z,layout)
export function guardBody(r:Route,t:BodyState & RestState,p:Position,old:Horizontal){
  cabin.guardBody(r,t,p,old,layout)
}
export function board(r:Route,t:Car,p:Position & Partial<Rider>){
  const entry=entrance(r,t,p)
  if(!entry)return null
  const {d,along,out}=entry
  return out<2&&Math.abs(along)<.48?aisle(d.z+along,(p.bearing??0)+d.yaw,p.pitch,d.side*1.2):
    aisle(d.z,-d.side*Math.PI/2,-.12,d.side*.8)
}
