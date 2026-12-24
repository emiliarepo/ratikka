import type {atelier} from './atelier.js'

// Game-space fit of the documented railway south arch. The two OSM
// entrance nodes mark real railway leaves, neither is a separate Metro
// staircase or a step-free route. The same selected leaves are opened in
// the procedural façade and claimed by the J vestibule.
const c=Math.cos(.052),s=Math.sin(.052)
export const railFrontage={
  origin:[-200,0,-100] as const,
  rotation:.052,
  face:-.68,
  floor:4.15,
  stair:{left:-2.72,right:5.16,back:-2.94},
  leafHalf:.77,
  archCenter:-47.5,
  leaves:[{id:'n315279614',x:-50.54,side:'west'},{id:'n315279616',x:-42.74,side:'east'}] as const,
  outward:[s,c] as const,
}
export const railFrontWorld=([x,y,z]:readonly [number,number,number]):[number,number,number]=>
  [x*c+z*s-200,y,-x*s+z*c-100]
export const railFrontLocal=([x,y,z]:readonly [number,number,number]):[number,number,number]=>
  [(x+200)*c-(z+100)*s,y,(x+200)*s+(z+100)*c]

/** The stone landing before the doors to Asema-aukio, in the frame of the station. It is level with the floor inside. */
export const porch={floor:3.92,u0:-108.08,u1:-106.5,v0:-50.6,v1:-39.08} as const

/** The two open leaves of the main doors in the frame of the façade, as openings in its walls. */
export const frontOpenings=railFrontage.leaves.map(({x})=>[x-railFrontage.archCenter,railFrontage.leafHalf,railFrontage.floor,7.12] as const)

/** The wall behind the main doors, with the way down to the Metro under its floor. */
export function hallBacking({pierced}:ReturnType<typeof atelier>,radius:number,base:number,top:number,z:number,colour:number){
  const {stair,floor}=railFrontage
  pierced(-radius,radius,base,floor,z,colour,[[(stair.left+stair.right)/2,(stair.right-stair.left)/2,base,floor]])
  pierced(-radius,radius,floor,top,z,colour,frontOpenings)
}
