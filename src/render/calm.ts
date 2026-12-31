import {MathUtils} from 'three'
import type {Node} from 'three/webgpu'
import {float,mix,smoothstep,texture,vec2} from 'three/tsl'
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

/** Where a film on the water keeps the last air from ruffling it: long smooth lanes that wander along the wind, from 0 to 1. Only calm water has them. */
export function laneAt(p:V2):F{
  const grain=(at:V2)=>texture(grit,at.div(256)).level(float(0)).r
  const way=wind.way,q=vec2(p.dot(way),p.dot(vec2(way.y.negate(),way.x))).toVar()
  const bent=grain(q.mul(vec2(.0042,.0061))).sub(.5).toVar(),torn=grain(q.mul(vec2(.019,.027)).add(31)).sub(.5).toVar()
  const field=grain(vec2(q.x.mul(.0031),q.y.mul(.0135)).add(bent.mul(1.7))).mul(.66).add(grain(vec2(q.x.mul(.0094),q.y.mul(.047)).add(bent.mul(2.3)).add(torn.mul(.7)).add(57)).mul(.34)).add(torn.mul(.15))
  return smoothstep(.47,.62,field).mul(lull) as F
}
/** What is left of the small waves at a place, by how much of a lane it is. Between the lanes the last air still ruffles the water. */
export const ruffled=(waves:F,lane:F,least:number)=>mix(waves,mix(least,.055,lane.div(lull.max(.01))),lull) as F
