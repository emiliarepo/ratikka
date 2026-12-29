import type {Node} from 'three/webgpu'
import {float,fract,max,smoothstep,step} from 'three/tsl'
import {mod} from '../core/route.js'

type F=Node<'float'>
/** How many of the lamps behind windows burn after dark, at every full hour. Homes are awake until midnight. Offices empty
 * out after five, and the cleaners and the stairs stay. */
const HOMES=[.52,.27,.14,.09,.1,.24,.58,.84,.78,.6,.5,.48,.5,.5,.55,.7,.86,.96,1,1,1,1,.94,.76]
const OFFICES=[.09,.07,.06,.06,.08,.16,.38,.78,1,1,1,1,1,1,1,1,1,.84,.58,.42,.3,.22,.16,.11]
const at=(row:readonly number[],hour:number)=>{
  const h=mod(hour,24),i=Math.floor(h)
  return row[i]+(row[(i+1)%24]-row[i])*(h-i)
}
export const awake=(hour:number)=>[at(HOMES,hour),at(OFFICES,hour)] as const

/** The lamp behind a window. It goes on at its own moment of the dusk and out at its own hour, and never fades.
 * `chance` is a number that only this window has, and `share` how many burn at this hour. */
export function burning(chance:F,night:F,share:F){
  const dusk=fract(chance.mul(91.7)).mul(.5).add(.02).toVar(),late=fract(chance.mul(57.3))
  return smoothstep(dusk,dusk.add(.04),night).mul(max(night,.45)).mul(step(late,share.add(float(.001))))
}
