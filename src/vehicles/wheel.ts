import type {Vector3Tuple} from 'three'
import {HEAD} from '../core/rail.js'
import {initialLevel} from '../render/levels.js'

const STEEL=0x697786,TREAD=0xb4babd
/** The flange hangs in the groove, this far below the head. */
const DEEP=.016

type Rods={rod(color:number,a:Vector3Tuple,b:Vector3Tuple,radius:number,finish:'paint',sides:number):void}

/** A tram's wheel at `z` on one side of the axis. The tread stands on the head of the rail and the flange beside it hangs in the groove.
 * A phone draws one disc on the rail. */
export function wheel({rod}:Rods,side:number,r:number,z:number,low:boolean){
  const y=r+HEAD.y,disc=(color:number,a:number,b:number,radius:number,n:number)=>rod(color,[side*a,y,z],[side*b,y,z],radius,'paint',n)
  if(initialLevel.compact)return disc(STEEL,.49,.565,r,low?10:24)
  disc(TREAD,.485,.565,r,32)
  disc(STEEL,.472,.497,r+DEEP,32)
}
