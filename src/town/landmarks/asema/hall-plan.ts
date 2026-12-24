import {porch,railFrontage} from './hall-frontage.js'

/**
 * The public halls of Helsinki Central Station. Everything that draws them or walks in them reads this plan.
 * `u` runs east and `v` runs south along the station's own axes, in metres. Trains leave towards smaller `v`.
 * Doors, lobbies and stairs follow OpenStreetMap; heights and kiosks were judged from photographs (docs/sources.md).
 */
export interface Area {u0:number;u1:number;v0:number;v1:number}
const area=(u0:number,u1:number,v0:number,v1:number):Area=>({u0,u1,v0,v1})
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
  /** Kauppakuja, the shopping passage, ends in the game round its first corner. */
  passage:area(-91.4,-87.1,-55.4,-51.6),
  corner:area(-94.6,-87.1,-58.4,-55.4)
} as const
/** The three draught lobbies between the long hall and the platforms. */
export const lobbies=[-63.8,-47.8,-31.6] as const
export const lobby={half:3.75,front:-58.6,back:-52.4} as const
const lobbyAreas=lobbies.map(u=>area(u-lobby.half,u+lobby.half,lobby.front,lobby.back))
/** The shops outside, between the lobbies. */
export const fronts:readonly (readonly [from:number,to:number])[]=[-82,...lobbies.flatMap(u=>[u-lobby.half-.2,u+lobby.half+.2]),-13]
  .reduce<[number,number][]>((all,u,i)=>{if(i%2)all[all.length-1][1]=u;else all.push([u,u]);return all},[])

/**
 * The well of exit J, the stairs to the Metro between two escalators. It is open to the hall at its north end.
 * Its place comes from cameras fitted to four photographs: on the axis of the hall, 6 m from the doors.
 */
export const well=area(-51.1,-43.9,-13.5,-7.75)
/** The floor in front of the stairs belongs to the Metro station, which hands walkers over there. */
export const landing=area(well.u0,well.u1,well.v0-.75,well.v0)

/** Street doors. People walk through `half` metres to each side; the floor there is level with the street outside. */
export interface HallDoor {id:string;along:'u'|'v';at:number;half:number;from:number;to:number;floor:number;outside:number}
// A hand's breadth over the paving of the map, which runs on under the floor.
const westFloor=porch.floor,eastFloor=3.8
export const doors:readonly HallDoor[]=[
  ...railFrontage.leaves.map(({x,side}):HallDoor=>({id:'main-'+side,along:'v',at:x,half:railFrontage.leafHalf,from:-2.1,to:.4,floor:hallFloor,outside:-.95})),
  ...[-46.99,-42.69].map((at,i):HallDoor=>({id:'west-'+i,along:'u',at,half:.77,from:-103.3,to:-108,floor:westFloor,outside:-106.9})),
  ...[-47.16,-42.84].map((at,i):HallDoor=>({id:'east-'+i,along:'u',at,half:1.05,from:4.9,to:7.2,floor:eastFloor,outside:6.4}))
]

/** Kiosks, benches and counters that stand on the floor, as centre and size. */
export interface Stall extends Area {kind:'kiosk'|'glass'|'counter'|'bench'|'machines';name?:number}
const stall=(kind:Stall['kind'],u:number,v:number,w:number,d:number,name?:number):Stall=>
  ({kind,u0:u-w/2,u1:u+w/2,v0:v-d/2,v1:v+d/2,...name===undefined?{}:{name}})
export const stalls:readonly Stall[]=[
  // Two octagonal wooden kiosks stand before the arch, as they always have.
  stall('kiosk',-54.9,-30.4,3.6,3.6,0),stall('kiosk',-40.1,-30.4,3.6,3.6,1),
  stall('bench',-54.6,-20.5,.9,4.6),stall('bench',-40.4,-20.5,.9,4.6),
  stall('glass',-73.5,-41.5,9,3,2),stall('glass',-59.6,-41.4,6.4,2.8,3),
  stall('glass',-35.4,-41.4,6.4,2.8,4),stall('glass',-21.5,-41.5,9,3,5),
  stall('machines',-77.4,-51.9,4.4,.8),stall('machines',-18,-51.9,4.4,.8),
  stall('bench',-70.5,-46,3.8,.9),stall('bench',-25,-46,3.8,.9),
  stall('counter',-95.5,-39.1,7,1.6,6),stall('counter',-5.5,-40.9,7,1.2,7)
]

/** Advertising screens on the north wall of the long hall, over the doors to the platforms: middle and size, in the shape of the wide pictures. They hang in front of the brick piers. */
export const screens=[-66.3,-56.2,-39.4,-29.3].map(u=>({u,v:lobby.back+.46,y:10,width:9.9,height:2.376}))
export const departureBoard={u:-47.8,v:lobby.back+.46,y:10.05,width:6.3,height:2.1} as const

const inside=({u0,u1,v0,v1}:Area,u:number,v:number,edge=0)=>u>=u0+edge&&u<=u1-edge&&v>=v0+edge&&v<=v1-edge
/** Half the width of a person. */
const BODY=.24
const ramp=(value:number,from:number,to:number,low:number)=>
  low+(hallFloor-low)*Math.max(0,Math.min(1,(value-from)/(to-from)))
/** The ends of the building stand lower than its middle, and their floors rise a hand's breadth. */
export const floorHeight=(u:number)=>u<-94?ramp(u,-103,-94,westFloor):u>-11?ramp(u,3.5,-11,eastFloor):hallFloor

/** The inner leaves of the open main doors stand out into the hall. */
const folded=railFrontage.leaves.flatMap(({x})=>[-1,1].map(s=>x+s*railFrontage.leafHalf)).map(u=>area(u-.03,u+.03,rooms.entrance.v1-1.1,rooms.entrance.v1))
const doorAt=(u:number,v:number)=>doors.find(d=>{
  const [across,along]=d.along==='u'?[v,u]:[u,v]
  return Math.abs(across-d.at)<=d.half-BODY&&along>=Math.min(d.from,d.to)&&along<=Math.max(d.from,d.to)
})
const all=Object.values(rooms)
/** Rooms that open into each other share an edge, where a person needs no distance from a wall. */
const joints:readonly Area[]=[
  area(rooms.arch.u0,rooms.arch.u1,-40.3,-36.9),
  area(-82.5,-81.5,rooms.long.v0+.8,rooms.long.v1),area(-13.5,-12.5,rooms.east.v0,rooms.east.v1),
  area(rooms.passage.u0,rooms.passage.u1,-55.9,-51.1),
  ...lobbyAreas.map(l=>area(l.u0,l.u1,l.v0-.8,l.v1+.5))
]
/** Height of the hall floor for a person who stands here, or nothing where there is a wall, a stairwell or a door frame. */
export function hallFloorAt(u:number,v:number){
  const door=doorAt(u,v)
  if(door)return door.floor
  if(inside(porch,u,v))return porch.floor
  if(inside(well,u,v,-BODY)||inside(landing,u,v)||folded.some(a=>inside(a,u,v,-.2)))return
  if(!all.some(a=>inside(a,u,v,BODY))&&!lobbyAreas.some(a=>inside(a,u,v,BODY))&&
    !joints.some(a=>inside(a,u,v)&&(a.u1-a.u0<2?v>=a.v0+BODY&&v<=a.v1-BODY:u>=a.u0+BODY&&u<=a.u1-BODY)))return
  return floorHeight(u)
}
/** Whether somebody here has walked out through a door already. */
export function outdoors(u:number,v:number){
  const door=doorAt(u,v)
  if(door)return door.along==='u'?Math.abs(u+50)>Math.abs(door.outside+50):v>door.outside
  return v<lobby.front||inside(porch,u,v)
}
export const onStall=(u:number,v:number,edge=BODY)=>stalls.some(a=>inside(a,u,v,-edge))
/** Whether a walking figure fits here: clear of walls, kiosks, the stairs and the fixed middle of the glass doors. */
export const roomToWalk=(u:number,v:number)=>hallFloorAt(u,v)!==undefined&&!onStall(u,v)&&
  !(v<lobby.back+.2&&lobbies.some(at=>Math.abs(u-at)<1.38+BODY))
/** Whether the roof keeps rain off this place. */
export function sheltered(x:number,z:number,y:number){
  const {u,v}=hallLocal(x,z)
  return y>1&&y<23&&(all.some(a=>inside(a,u,v))||lobbyAreas.some(a=>inside(a,u,v)))
}
/** Boxes that cover the halls up to a height, for the drops that must stay outside, and how the station lies in the city. */
export const dryHalls={x:-200,z:-100,cos:c,sin:s,boxes:[{...rooms.entrance,top:22.6},
  {...area(rooms.west.u0,rooms.east.u1,lobby.front,rooms.long.v1+2.4),top:17.5}]} as const
