import type {atelier} from './atelier.js'

// Game-space fit of the documented railway south arch. Photographs show
// one row of five equal double doors under the window, inside and outside.
// The two OSM entrance nodes mark real railway leaves, neither is a separate
// Metro staircase or a step-free route. They are the second and the fourth
// pair, which stand open in the façade and in the wall of the hall.
const c=Math.cos(.052),s=Math.sin(.052)
export const railFrontage={
  origin:[-200,0,-100] as const,
  rotation:.052,
  face:-.68,
  floor:4.15,
  /** The well of the Metro stairs from the middle of the arch, and where the slab under the hall ends before it. */
  stair:{left:-3.72,right:3.72,back:-7.6},
  /** Half the width of the lobby in front of those stairs, under the walls of the arch, and the level of its roof. */
  lobby:{half:5.7,roof:3.2},
  leafHalf:1.09,
  /** Metres from one pair of doors to the next. */
  bay:2.5,
  head:7.12,
  archCenter:-47.5,
  leaves:[{id:'n315279614',x:-50,side:'west'},{id:'n315279616',x:-45,side:'east'}] as const,
  outward:[s,c] as const,
}
export const railFrontWorld=([x,y,z]:readonly [number,number,number]):[number,number,number]=>
  [x*c+z*s-200,y,-x*s+z*c-100]
export const railFrontLocal=([x,y,z]:readonly [number,number,number]):[number,number,number]=>
  [(x+200)*c-(z+100)*s,y,(x+200)*s+(z+100)*c]

/** The stone landing before the doors to Asema-aukio, in the frame of the station. It is level with the floor inside. */
export const porch={floor:3.92,u0:-108.08,u1:-106.5,v0:-50.6,v1:-39.08} as const

/** The row of main doors, counted from the middle pair, and the pairs in it that stand open. */
export const doorBays=[-2,-1,0,1,2].map(i=>railFrontage.archCenter+i*railFrontage.bay)
export const openBays=[-1,1] as const
/** The five pairs in the frame of the façade, as openings in its walls. The leaves have real panes. */
export const frontOpenings=doorBays.map(x=>[x-railFrontage.archCenter,railFrontage.leafHalf,railFrontage.floor,railFrontage.head] as const)

/** The wall behind the main doors, with the way down to the Metro under its floor. */
export function hallBacking({pierced}:ReturnType<typeof atelier>,radius:number,base:number,top:number,z:number,colour:number){
  const {stair,floor,lobby}=railFrontage
  pierced(-radius,radius,base,floor,z,colour,[[0,lobby.half,base,floor]])
  pierced(-radius,radius,floor,top,z,colour,frontOpenings)
}
