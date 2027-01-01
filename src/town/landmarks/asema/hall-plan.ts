import {initialLevel} from '../../../render/levels.js'
import {porch,railFrontage} from './hall-frontage.js'
import {area,inGate,inWing,overUnderpass,wing,wingBenches,wingDoors,wingGaps,wingHeight,wingTop,type Area,type Gap,type HallDoor} from './wing-plan.js'

export type {Area,HallDoor}

/**
 * The public halls of Helsinki Central Station. Everything that draws them or walks in them reads this plan.
 * `u` runs east and `v` runs south along the station's own axes, in metres. Trains leave towards smaller `v`.
 * Doors, lobbies and stairs follow OpenStreetMap; heights and kiosks were judged from photographs (docs/sources.md).
 * The west wing has a plan of its own in `wing-plan.ts`.
 */
const c=Math.cos(.052),s=Math.sin(.052)
export const hallLocal=(x:number,z:number)=>({u:(x+200)*c-(z+100)*s,v:(x+200)*s+(z+100)*c})
export const hallWorld=(u:number,v:number)=>({x:u*c+v*s-200,z:v*c-u*s-100})

export const hallFloor:number=railFrontage.floor
export const rooms={
  /** The vaulted entrance hall behind the main doors on Kaivokatu. */
  entrance:area(-58,-37,-37.2,-1.75),
  /** Between the entrance hall and the long hall. */
  arch:area(-51.7,-43.3,-39.8,-37.2),
  long:area(-82.25,-13,-52.4,-39.8),
  west:area(-103.6,-82.25,-51.6,-38.2),
  east:area(-13,5.2,-50,-40.2),
  /** The former ticket hall and the restaurant hall, both restaurants today. */
  westDining:area(-84,-60.2,-36.2,-14.1),
  eastDining:area(-34.8,-13.3,-36.2,-14.1),
  ...wing
} as const
/** The three draught lobbies between the long hall and the platforms. */
export const lobbies=[-63.8,-47.8,-31.6] as const
export const lobby={half:3.75,front:-58.6,back:-52.4} as const
const lobbyAreas=lobbies.map(u=>area(u-lobby.half,u+lobby.half,lobby.front,lobby.back))
/** The shops outside, between the lobbies. */
export const fronts:readonly (readonly [from:number,to:number])[]=[-82,...lobbies.flatMap(u=>[u-lobby.half-.2,u+lobby.half+.2]),-13]
  .reduce<[number,number][]>((all,u,i)=>{if(i%2)all[all.length-1][1]=u;else all.push([u,u]);return all},[])

/** The lit shops between the lobbies open to the long hall, and show glass to the platforms. */
export const hallShops:readonly Area[]=fronts.map(([a,b])=>area(a+.15,b-.15,-58.2,lobby.back-.25))

/**
 * The well of exit J, the stairs to the Metro between two escalators. It is open to the hall at its north end.
 * Its place comes from cameras fitted to four photographs: on the axis of the hall, 6 m from the doors.
 */
export const well=area(-51.1,-43.9,-13.5,-7.75)
/** The floor in front of the stairs belongs to the Metro station, which hands walkers over there. */
export const landing=area(well.u0,well.u1,well.v0-.75,well.v0)

// A hand's breadth over the paving of the map, which runs on under the floor.
const westFloor=porch.floor,eastFloor=3.8
export const doors:readonly HallDoor[]=[
  ...railFrontage.leaves.map(({x,side}):HallDoor=>({id:'main-'+side,along:'v',at:x,half:railFrontage.leafHalf,from:-2.1,to:.4,floor:hallFloor,outside:-.95})),
  ...[-46.99,-42.69].map((at,i):HallDoor=>({id:'west-'+i,along:'u',at,half:.77,from:-103.3,to:-108,floor:westFloor,outside:-106.9})),
  ...[-47.16,-42.84].map((at,i):HallDoor=>({id:'east-'+i,along:'u',at,half:1.05,from:4.9,to:7.2,floor:eastFloor,outside:6.4})),
  ...wingDoors
]
/** The three doorways between the west end and the long hall, and the ways from the entrance hall into its restaurants. */
export const westWays=[-49.9,-46.1,-42.3] as const,westWay=1.45
/** The ceiling of the restaurants. Their arches rise higher. */
export const diningTop=10.4
export const dining={at:-20,half:1.35,arch:4.5} as const
const gaps:readonly Gap[]=[...wingGaps,
  ...westWays.map((at):Gap=>({along:'u',at,half:westWay,from:-82.7,to:-81.8})),
  {along:'u',at:dining.at,half:dining.half,from:-60.6,to:-57.6},{along:'u',at:dining.at,half:dining.half,from:-37.4,to:-34.4}]

/** Kiosks, benches and counters that stand on the floor, as centre and size. */
export interface Stall extends Area {kind:'corner'|'glass'|'counter'|'bench'|'wall'|'rows'|'ring'|'florist'|'clock'|'machines'|'bins'|'carts'|'washer';name?:number}
const stall=(kind:Stall['kind'],u:number,v:number,w:number,d:number,name?:number):Stall=>
  ({kind,u0:u-w/2,u1:u+w/2,v0:v-d/2,v1:v+d/2,...name===undefined?{}:{name}})
/** Whether the open floors are furnished, which phones do without. Plan, drawing and people all ask here, so that nobody meets a bench that is not drawn. */
export const furnished=!initialLevel.compact
/** What stands on the open floor beside the ways that people walk. The middle of the long hall stays free. Phones have none of it. */
const loose:readonly Stall[]=!furnished?[]:[
  ...[-77.5,-72.5,-69.1].map(u=>stall('rows',u,-47.7,3.1,1.4)),stall('bins',-75.1,-47.7,1.35,.5),
  ...[-25,-19.6].map(u=>stall('rows',u,-49.9,3.1,1.4)),stall('bins',-22.3,-49.9,1.35,.5),
  stall('rows',-89,-47.9,3.1,1.4),stall('rows',-88.8,-41.5,3.1,1.4),stall('ring',-98.4,-44.84,2.3,2.3),
  stall('florist',-65.9,-41.6,2.7,2.7),stall('clock',-54.95,-48.45,.5,.5),stall('machines',-29.1,-41.7,3.5,.5),
  stall('carts',-26.1,-51.85,2.6,.62),stall('washer',-26.6,-44.4,1.5,.72)
]
export const stalls:readonly Stall[]=[
  // Glass and bronze kiosks fill the corners beside the arch. The eight-sided wooden ones before it are gone since the renovation.
  stall('corner',-55.75,-34.3,4.5,5.8,0),stall('corner',-39.25,-34.3,4.5,5.8,1),
  stall('bench',-57.2,-27.6,.9,4.2),stall('bench',-37.8,-27.6,.9,4.2),
  stall('glass',-73.5,-41.5,9,3,2),stall('glass',-59.6,-41.4,6.4,2.8,3),
  stall('glass',-35.4,-41.4,6.4,2.8,4),stall('glass',-21.5,-41.5,9,3,5),
  stall('counter',-98.6,-39.1,6,1.6,6),stall('counter',-5.5,-40.9,7,1.2,7),
  ...wingBenches.map((a):Stall=>({kind:'bench',...a})),
  // Benches along the walls of both ends.
  stall('wall',-100.1,-51,3.6,.9),stall('wall',-89.4,-38.8,3.6,.9),stall('wall',-9.65,-49.4,2.7,.9),stall('wall',1.9,-40.8,2.7,.9),
  ...loose
]

/** Advertising screens on the north wall of the long hall, on both sides of the departure board: middle and size, in the shape of the wide pictures. */
export const screens=[-69.45,-59.4,-36.2,-26.15].map(u=>({u,v:lobby.back+.46,y:9.32,width:9.9,height:2.376}))
export const departureBoard={u:-47.8,v:lobby.back+.46,y:9.32,width:8.2,height:2.47} as const

const inside=({u0,u1,v0,v1}:Area,u:number,v:number,edge=0)=>u>=u0+edge&&u<=u1-edge&&v>=v0+edge&&v<=v1-edge
/** Half the width of a person. */
const BODY=.24
const ramp=(value:number,from:number,to:number,low:number)=>
  low+(hallFloor-low)*Math.max(0,Math.min(1,(value-from)/(to-from)))
/** The ends of the building stand lower than its middle, and their floors rise a hand's breadth. */
export function floorHeight(u:number,v=0){
  const h=u<-94?ramp(u,-103,-94,westFloor):u>-11?ramp(u,3.5,-11,eastFloor):hallFloor
  return inWing(u,v)?wingHeight(v,h):h
}

/** The inner leaves of the open main doors stand out into the hall. */
const folded=railFrontage.leaves.flatMap(({x})=>[-1,1].map(s=>x+s*railFrontage.leafHalf)).map(u=>area(u-.03,u+.03,rooms.entrance.v1-1.1,rooms.entrance.v1))
const goes=(d:Gap,u:number,v:number)=>{
  const [across,along]=d.along==='u'?[v,u]:[u,v]
  return Math.abs(across-d.at)<=d.half-BODY&&along>=Math.min(d.from,d.to)&&along<=Math.max(d.from,d.to)
}
const doorAt=(u:number,v:number)=>doors.find(d=>goes(d,u,v))
const all=Object.values(rooms)
/** Rooms that open into each other share an edge, where a person needs no distance from a wall. */
const joints:readonly Area[]=[
  area(rooms.arch.u0,rooms.arch.u1,-40.3,-36.9),
  area(-13.5,-12.5,rooms.east.v0,rooms.east.v1),
  ...lobbyAreas.map(l=>area(l.u0,l.u1,l.v0-.8,l.v1+.5))
]
/** Height of the hall floor for a person who stands here, or nothing where there is a wall, a stairwell or a door frame. */
export function hallFloorAt(u:number,v:number){
  const door=doorAt(u,v)
  if(door)return door.floor
  if(inside(porch,u,v))return porch.floor
  if(overUnderpass(u,v,BODY)||inside(well,u,v,-BODY)||inside(landing,u,v)||folded.some(a=>inside(a,u,v,-.2)))return
  if(!all.some(a=>inside(a,u,v,BODY))&&!lobbyAreas.some(a=>inside(a,u,v,BODY))&&
    !gaps.some(g=>goes(g,u,v))&&!(inGate(u,v)&&v>=wing.gate.v0+BODY&&v<=wing.gate.v1-BODY)&&!joints.some(a=>inside(a,u,v)&&(a.u1-a.u0<2?v>=a.v0+BODY&&v<=a.v1-BODY:u>=a.u0+BODY&&u<=a.u1-BODY)))return
  return floorHeight(u,v)
}
/** Whether somebody here has walked out through a door already. */
export function outdoors(u:number,v:number){
  const door=doorAt(u,v)
  if(door)return (door.along==='u'?u-door.outside:v-door.outside)*Math.sign(door.to-door.from)>0
  return inWing(u,v)?inGate(u,v):v<lobby.front||inside(porch,u,v)
}
export const onStall=(u:number,v:number,edge=BODY)=>stalls.some(a=>inside(a,u,v,-edge))
/** Whether a walking figure fits here: clear of walls, kiosks, the stairs and the fixed middle of the glass doors. */
export const roomToWalk=(u:number,v:number)=>hallFloorAt(u,v)!==undefined&&!onStall(u,v)&&
  !(v<lobby.back+.2&&lobbies.some(at=>Math.abs(u-at)<1.38+BODY))
/** Whether the roof keeps rain off this place. The thickness of a wall between two rooms counts, or the light would jump in every doorway. */
export function sheltered(x:number,z:number,y:number){
  const {u,v}=hallLocal(x,z)
  return y>1&&y<23&&(all.some(a=>inside(a,u,v))||lobbyAreas.some(a=>inside(a,u,v))||gaps.some(g=>goes(g,u,v)))
}
/** Boxes that cover the halls up to a height, for the drops that must stay outside, and how the station lies in the city. */
export const dryHalls={x:-200,z:-100,cos:c,sin:s,boxes:[{...rooms.entrance,top:22.6},
  {...area(rooms.west.u0,rooms.east.u1,lobby.front,rooms.long.v1+2.4),top:17.5},
  {...area(-103.6,-82.4,-166.3,rooms.west.v0),top:wingTop.hall+1},{...area(-103.5,-90.3,-182.2,-166.3),top:16},
  {...area(-84.4,-60,-36.8,-13),top:15},{...area(-35,-12.9,-36.8,-13),top:15}]} as const
