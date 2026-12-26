import type {StockGeometry} from '../metro-stock.js'
import {Vector3} from 'three'

export * from './dimensions.js'
import {M300_WIDTH,M300_FLOOR,M300_DOOR_WIDTH,M300_LEAF_TRAVEL,M300_DOORS,m300CarCentres} from './dimensions.js'

export type M300Side='left'|'right'
export interface M300Pose{x:number;y:number;z:number;tx:number;tz:number}
export interface M300Rail {pose(s:number):M300Pose}

export const m300Side=(side:M300Side)=>side==='right'?1:-1

/** The same pair of bogies sets both renderer and physical door frame. */
export function m300CarFrame(route:M300Rail,s:number,centre:number,mid:Vector3,forward:Vector3,right:Vector3,up:Vector3,bogie=7.85){
  const a=route.pose(s+centre-bogie),b=route.pose(s+centre+bogie)
  mid.set((a.x+b.x)/2,(a.y+b.y)/2,(a.z+b.z)/2)
  forward.set(b.x-a.x,b.y-a.y,b.z-a.z).normalize()
  right.set(-forward.z,0,forward.x).normalize()
  up.crossVectors(right,forward)
}

export function m300DoorFrame(route:M300Rail,s:number,index:number,side:M300Side,openness:number,geometry?:StockGeometry){
  const {centres,doors,leafTravel,doorWidth}=geometry??{centres:m300CarCentres,doors:M300_DOORS,leafTravel:M300_LEAF_TRAVEL,doorWidth:M300_DOOR_WIDTH}
  if(!Number.isFinite(s)||!Number.isInteger(index)||index<0||index>=doors.length||
     !Number.isFinite(openness)||openness<0||openness>1||(side!=='left'&&side!=='right'))return
  const centre=centres[Math.floor(index/3)]
  const mid=new Vector3(),forward=new Vector3(),out=new Vector3(),up=new Vector3()
  m300CarFrame(route,s,centre,mid,forward,out,up,geometry?.bogie)
  if(![...mid,...forward,...out,...up].every(Number.isFinite)||forward.lengthSq()<.9||out.lengthSq()<.9||up.lengthSq()<.9)return
  out.multiplyScalar(m300Side(side))
  const floor=mid.addScaledVector(forward,doors[index]-centre).addScaledVector(up,M300_FLOOR)
  const sill=floor.clone().addScaledVector(out,M300_WIDTH/2)
  // The rendered body width cannot be larger than its fixed jamb. Also
  // reserve the leaf seam/rubber thickness at the current morph opening.
  const clearHalf=Math.max(0,Math.min(doorWidth/2,openness*leafTravel-.022))
  return {sill,floor,forward,out,up,clearHalf}
}
