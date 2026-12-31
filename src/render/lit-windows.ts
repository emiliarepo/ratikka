import type {Node} from 'three/webgpu'
import {float,fract,mix,smoothstep,step} from 'three/tsl'
import {mod,smooth} from '../core/route.js'
import {number} from './gpu/nodes.js'

type F=Node<'float'>
/** How many of the lamps behind windows burn after dark, at every full hour. Homes go to bed from ten on, and
 * few are up at two. Offices empty out after five, and the cleaners and the stairs stay. */
const HOMES=[.32,.15,.06,.045,.045,.08,.46,.84,.78,.6,.5,.48,.5,.5,.55,.7,.86,.96,1,1,1,.95,.74,.46]
const OFFICES=[.09,.07,.06,.06,.08,.16,.38,.78,1,1,1,1,1,1,1,1,1,.84,.58,.42,.3,.22,.16,.11]
const at=(row:readonly number[],hour:number)=>{
  const h=mod(hour,24),i=Math.floor(h)
  return row[i]+(row[(i+1)%24]-row[i])*(h-i)
}
export const awake=(hour:number)=>[at(HOMES,hour),at(OFFICES,hour)] as const
/** 1 from the end of the night until noon, when homes wake up in another order than they went to bed. One takes over from the other while hardly a lamp burns. */
export const waking=number(0)
export const wakes=(hour:number)=>{const h=mod(hour,24);return h<12?smooth((h-3)/1.6):0}
/** One window in three is a kitchen. */
const KITCHENS=.34

/** Whether somebody is behind this window at this hour. `chance` is a number that only this window has, and `share` how many are there. */
export const occupied=(chance:F,share:F)=>step(fract(chance.mul(57.3)),share.add(float(.001)))
/** The place of a home among those that wake up, from 0 to 1. The lamps of kitchens go on first. */
function risen(chance:F){
  const turn=fract(chance.mul(131.3)).toVar()
  return fract(chance.mul(23.9)).lessThan(KITCHENS).select(turn.mul(KITCHENS),turn.mul(1-KITCHENS).add(KITCHENS)) as unknown as F
}
/** Whether the lamp of a home burns. It goes on at its own moment of the dusk and out at its own hour, and never fades.
 * `dark` goes from 0 by day to 1 at night. */
export function burning(chance:F,dark:F,share:F){
  const dusk=fract(chance.mul(91.7)).mul(.5).add(.02).toVar()
  return smoothstep(dusk,dusk.add(.04),dark).mul(step(mix(fract(chance.mul(57.3)),risen(chance),waking),share.add(float(.001))))
}
