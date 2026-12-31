import {drift} from '../../core/random.js'

/** How deep the water stands at a place, from 0 to 1. Puddles stay where they are for as long as the street is wet. */
export function puddle(x:number,z:number,wet:number){
  const u=Math.max(0,Math.min(1,(drift(x*.19+31,z*.19)*.72+drift(x*.61,z*.61+17)*.28-.5)/.22))
  return wet*u*u*(3-2*u)
}
