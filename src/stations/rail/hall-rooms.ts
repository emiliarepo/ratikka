import type {Group} from 'three'
import {lightRooms,type LitRoom,type RoomSource,type Triple} from '../../render/optics/rooms.js'
import {initialLevel} from '../../render/levels.js'
import {dining,hallFloor as F,hallWorld,lobbies,lobby,rooms,type Area} from '../../town/landmarks/asema/hall-plan.js'
import {wing,wingTop} from '../../town/landmarks/asema/wing-plan.js'
import type {Facing,RoomLamp} from './hall-kit.js'

/** Whether light is traced in rooms at all. */
export const tracesRooms=initialLevel.passes===3
const WARM:Triple=[1,.87,.68]
const at=(u:number,v:number,h:number):Triple=>{const {x,z}=hallWorld(u,v);return [x,h,z]}
const way=(u:number,v:number)=>{const a=hallWorld(0,0),b=hallWorld(u,v);return [b.x-a.x,b.z-a.z] as const}
const lamp=(u:number,v:number,h:number,power:number,ink:Triple=WARM,size=.12):RoomSource=>({at:at(u,v,h),ink:[ink[0]*power,ink[1]*power,ink[2]*power],size})
/** A window that faces into a room. `share` is what its bars let through. */
function pane(facing:Facing,u:number,v:number,low:number,high:number,wide:number,share:number):RoomSource{
  const [x,z]=way(facing==='east'?1:facing==='west'?-1:0,facing==='south'?1:facing==='north'?-1:0),half=wide/2
  return {at:at(u,v,(low+high)/2),a:[z*half,0,-x*half],b:[0,(high-low)/2,0],ink:[share,share,share],sky:true}
}
function room({u0,u1,v0,v1}:Area,low:number,high:number,sources:readonly RoomSource[]):LitRoom{
  const {x,z}=hallWorld((u0+u1)/2,(v0+v1)/2),[cos,minus]=way(1,0)
  return {x,z,cos,sin:-minus,u:(u1-u0)/2,v:(v1-v0)/2,low,high,sources}
}
/** The lamps that `lightUp` knows, as sources of light. The glow that it lays before a window by day is no lamp. */
const lampsIn=(lamps:readonly RoomLamp[],where:Area)=>lamps.filter(l=>l.room===where&&!l.window).map(l=>lamp(l.u,l.v,l.h,l.power,l.ink))

/** The great halls with their rings and rows of lamps and their tall windows. */
export function centralRooms({rings,spring}:{rings:readonly number[];spring:number}):LitRoom[]{
  const {entrance:hall,arch,long,west,east}=rooms,middle=(hall.u0+hall.u1)/2,across=(long.v0+long.v1)/2
  const niche=(a:number,b:number)=>room({u0:Math.min(a,b),u1:Math.max(a,b),v0:dining.at-dining.arch,v1:dining.at+dining.arch},F,F+7.2,[])
  return [
    room(hall,F,spring+10,[
      pane('north',middle,hall.v1-.25,8.1,17.4,10.6,.7),pane('south',middle,hall.v0+.25,11.2,17.4,12.5,.42),
      ...rings.flatMap(v=>[0,1,2,3].map(i=>lamp(middle+1.75*Math.cos((i+.5)*Math.PI/2),v+1.75*Math.sin((i+.5)*Math.PI/2),11.5,7,WARM,.3))),
      ...[-7,-14.7,-25.3].flatMap(v=>[hall.u0+.45,hall.u1-.45].map(u=>lamp(u,v,F+3.6,1.6)))
    ]),
    room(arch,F,9,[]),
    room(long,F,14.2,[
      ...[-75,-57,-38,-20].map(u=>pane('south',u,long.v0+.3,10.94,13.3,12,.6)),
      ...Array.from({length:15},(_,i)=>lamp(long.u0+2.3+i*4.6,across,10.75,11,WARM,.2))
    ]),
    room(west,3.8,17.5,[pane('east',west.u0+.3,-44.84,7.8,15.4,9.6,.7),...[-98,-88].map(u=>lamp(u,-44.84,11.5,30,WARM,.3))]),
    room(east,3.6,9.4,[lamp(-9,-45,7.6,9,WARM,.25),lamp(-1,-45,7.6,9,WARM,.25)]),
    ...lobbies.map(u=>room({u0:u-lobby.half,u1:u+lobby.half,v0:lobby.front,v1:lobby.back},F,7.6,[-1.7,1.7].map(d=>lamp(u+d,(lobby.front+lobby.back)/2,7.35,5)))),
    niche(rooms.westDining.u1,hall.u0),niche(hall.u1,rooms.eastDining.u0)
  ]
}
/** The rooms of the west wing. */
export function wingRooms(lamps:readonly RoomLamp[]):LitRoom[]{
  const windows=(where:Area):RoomSource[]=>where===wing.hall?[-118.79,-122.69].map(v=>pane('east',where.u0+.2,v,8.01,13.1,2.3,.7)):[]
  return Object.values(wing).map(where=>room(where,3.9,where===wing.hall?wingTop.hall:where===wing.gate?wingTop.gate:where===wing.end?wingTop.end:wingTop.rooms,
    [...windows(where),...lampsIn(lamps,where)]))
}
/** The two restaurants. Five tall windows look out on Kaivokatu. */
export function diningLit(lamps:readonly RoomLamp[],top:number):LitRoom[]{
  return [rooms.westDining,rooms.eastDining].map(where=>room(where,F,top,[
    ...Array.from({length:5},(_,i)=>pane('north',where.u0+(where.u1-where.u0)*(i+.5)/5,where.v1-.15,F+1,9.3,2.2,1.5)),...lampsIn(lamps,where).map(s=>({...s,ink:s.ink.map(c=>c*1.6) as unknown as Triple}))]))
}
/** Has the light in these rooms traced for as long as their drawing is there. */
export const traceIn=(root:Group,lit:readonly LitRoom[],disposables:{dispose():void}[])=>{if(tracesRooms)disposables.push({dispose:lightRooms(lit,root)})}
