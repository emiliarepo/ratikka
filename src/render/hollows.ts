import type {Node} from 'three/webgpu'
import {sin,vec2} from 'three/tsl'
import {initialLevel} from './levels.js'

/** Texels of the noise to a metre that say where a street has sunk. */
export const SUNKEN=.293
/** How far the edges of hollows wander east and south, in metres: how far, and the two paces and the start of each wave. */
const EAST=[[.6,.37,.93,.3],[.17,-1.1,2.6,1.9]] as const,SOUTH=[[.6,.88,-.41,2.1],[.17,2.3,1.4,.7]] as const

/** Where to ask the noise for the hollows at a place. It has one value to 3.4 m and straight lines between, so without this a pool was a square with an edge as
 * of a ruler, and all of them in the city lay the same way. Whoever draws water, or stands in it, must ask here. Only Ultra bends them, as it alone is seen so sharply. */
export function hollowAt(p:Node<'vec2'>):Node<'vec2'>{
  if(!initialLevel.deep)return p
  const [x,z]=[EAST,SOUTH].map(waves=>waves.map(([far,a,b,from])=>sin(p.x.mul(a).add(p.y.mul(b)).add(from)).mul(far)).reduce((a,b)=>a.add(b)))
  return p.add(vec2(x,z))
}
/** The same without a graphics card. */
export function hollowNear(x:number,z:number):readonly [number,number]{
  if(!initialLevel.deep)return [x,z]
  const wander=(waves:typeof EAST|typeof SOUTH)=>waves.reduce((sum,[far,a,b,from])=>sum+Math.sin(x*a+z*b+from)*far,0)
  return [x+wander(EAST),z+wander(SOUTH)]
}
