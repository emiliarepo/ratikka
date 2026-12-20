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
export const seats=[-31,-29.9,-25,-23.9,-22,-20.9,-10,-8.9,-7.8,-2.5,
  2.5,7.8,8.9,10,20.9,22,23.9,25,29.9,31].flatMap((z,i)=>
  [-1.12,-.64,.64,1.12].map(x=>({x,z,section:sectionAt(z),facing:i%2?1:-1})))
export function freeSeat(number:number,index:number){
  return seats[index]&&!occupied(number,index)?index:seats.findIndex((_,i)=>!occupied(number,i))
}
export const seatInSight=(p:Rider,n:number)=>cabin.seatInSight(p,n,seats)
export const beside=(p:{z:number},side:number)=>doors.find(d=>d.side===side&&Math.abs(d.z-p.z)<.48)
const corridor=cabin.aisleFloor(-minZ,.26,1.27,(z,x)=>!!beside({z},Math.sign(x)))
export function aisle(z=0,bearing=0,pitch=-.105,x=0){
  const width=beside({z},Math.sign(x))?1.27:.26
  return {x:clamp(x,-width,width),z:clamp(z,minZ,-minZ),bearing,pitch}
}
export const stand=(i:number)=>aisle(seats[i].z,seats[i].facing===1?0:Math.PI)
export function stride(p:Walker,velocity:Horizontal,input:WalkInput,dt:number){
  stepWalker(p,velocity,input,dt,corridor)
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
