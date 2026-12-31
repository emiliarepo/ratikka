import {MathUtils} from 'three'
import type {Node} from 'three/webgpu'
import {float,fwidth,max,mix,smoothstep,texture,vec2} from 'three/tsl'
import {number} from './gpu/nodes.js'
import {grit} from './grit.js'
import {wind} from './wind.js'

type F=Node<'float'>
type V2=Node<'vec2'>
/** How far the breeze over the sea has died down, from 0 to 1. The sun drives it on a fair day, so it goes with the sun and comes back after sunrise. */
export const lull=number()
/** `high` is the height of the sun as a share of the way up, and `hard` the wind of the weather. A wind that comes with the weather does not sleep. */
export function dying(high:number,hard:number){
  lull.value=(1-MathUtils.smoothstep(high,.1,.34))*(1-MathUtils.smoothstep(hard,.38,.56))
}

/** How still the water lies at a place. Land all around keeps a light wind off a bay at any hour, so it mirrors the shore under a grey sky too. `shelter` goes from
 * 0 on the open sea to 1, and `breeze` is the wind in metres a second. */
export const stillAt=(shelter:F,breeze:F)=>max(lull,smoothstep(.06,.42,shelter).mul(smoothstep(5.5,9,breeze).oneMinus()).mul(.9)) as F

/** Where a film on the water keeps the last air from ruffling it, from 0 to 1. Only calm water has such lanes. The wind combs them into several long tongues with
 * frayed ends, which wander and lie beside each other. */
export function laneAt(p:V2,calm:F=lull):F{
  const grain=(at:V2)=>texture(grit,at.div(256)).level(float(0)).r
  const way=wind.way,q=vec2(p.dot(way),p.dot(vec2(way.y.negate(),way.x))).toVar()
  const swing=(east:number,north:number,shift:number,metres:number)=>grain(q.mul(vec2(east,north)).add(shift)).sub(.5).mul(metres)
  const across=q.y.add(swing(.0053,.0021,11,46)).add(swing(.017,.009,23,17)).add(swing(.061,.037,41,5.5)).toVar(),wide=fwidth(across).toVar()
  /** Threads thinner than a point of the picture would flicker, so only their mean is left. */
  const comb=(along:number,over:number,shift:number)=>mix(grain(vec2(q.x.mul(along),across.mul(over)).add(shift)),.5,smoothstep(.2,.7,wide.mul(over)))
  const field=comb(.0037,.0125,0).mul(.52).add(comb(.0083,.049,57).mul(.29)).add(comb(.027,.171,91).mul(.19))
  // The calmer the evening, the wider the smooth fields. In the lee of land they cover most of a bay by day as well.
  return smoothstep(.47,.58,field.add(calm.mul(.05)).add(calm.sub(lull).max(0).mul(.07))).mul(calm) as F
}
/** What is left of the small waves at a place, by how much of a lane it is. Between the lanes the last air still ruffles the water. */
export const ruffled=(waves:F,lane:F,share:number,calm:F=lull)=>mix(waves,mix(calm.sub(lull).max(0).mul(-.55).add(1).mul(share),.055,lane.div(max(calm,.01))),calm) as F
