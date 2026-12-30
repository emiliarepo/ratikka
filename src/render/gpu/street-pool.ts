import type {Node} from 'three/webgpu'
import {max,mix,smoothstep} from 'three/tsl'

type F=Node<'float'>
const smooth=(a:number,b:number,x:number)=>{const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t)}
/** A street lamp fades as if it hung this much higher, squared, so that a tram roof half
 * way up is not much brighter than the road. `EVEN` keeps the road 8 m below as it was. */
export const HEAD=30,EVEN=(64+HEAD)/67.5
/** How strong all lamps are, and how many times as strong those of a street are on Ultra. */
export const POWER=2.8,POSTS=1.52,ULTRA=2
/** Concentrate street lighting under the post, leaving gaps between pools. */
export const streetPool={reach:.71,power:1.68} as const
/** How much of its light a lamp sends down at an angle, `up` being 1 right below it. */
const cone=(up:number)=>smooth(-.2,.52,up)*.9+.1

/** Metres that a street lamp on Ultra lights a wall beyond its short pool, and how many times as strongly as the road below. */
const WALL=12,WALLS=1.4
/** On Ultra a street lamp reaches past the next post, 25 to 35 m on, and is no brighter below than its short pool. */
export function softPool(reach:number,watt:number){
  const down=Math.min(8,reach*.62)**2,left=(r:number)=>(1-down/(r*r))**2
  return [reach*2+9,watt*.5*left(reach)/left(reach+WALL)] as const
}
/** The lantern of a street throws this many times as much light along the road as straight down, as otherwise the road
 * halfway to the next post would get a twentieth of what lies below one. With more of it the pools would melt into an even band. Houses stand to the side of that, so walls, people and trams get what they had. */
const THROWN=1.6,WIDEST=[.92,.45] as const,CUT=[.05,.3] as const
export const along=(up:number)=>1+(THROWN-1)*smooth(...WIDEST,up)*smooth(...CUT,up)
const alongNode=(up:F)=>smoothstep(...WIDEST,up).mul(smoothstep(...CUT,up)).mul(THROWN-1).add(1)
/** What becomes of the plain falloff of a street lamp, `left` squared, at a distance whose square is `d`. `flat` is 1 for level ground. */
export function roadLight({up,left,d,reach,flat}:{up:F;left:F;d:F;reach:F;flat:F}){
  const wide=left.negate().add(2),end=reach.sub(9).div(2).add(WALL),short=max(d.div(end.mul(end)).oneMinus(),0).div(left)
  const wall=short.mul(short).mul(WALLS).toVar()
  return {wall,all:mix(wall,wide.mul(wide).mul(alongNode(up)),flat)}
}

/** Light over level ground, for a lamp at a height and a distance along the ground. */
export type Shape=(high:number,far:number,reach:number)=>number
/** The light of any lamp, as `Lamplight` works it out. */
export const over=(power:number,head:number,even:number):Shape=>(high,far,reach)=>{
  const d=high*high+far*far,left=1-d/(reach*reach)
  if(left<=0)return 0
  const up=high/Math.sqrt(d)
  return left*left*cone(up)*even/(d+head)*power*up
}
/** The light of a street lamp on Ultra. */
export const road:Shape=(high,far,reach)=>{
  const [wide,watt]=softPool(reach*streetPool.reach,streetPool.power*POSTS*ULTRA),d=high*high+far*far,q=d/(wide*wide)
  if(q>=1)return 0
  const up=high/Math.sqrt(d)
  return (1-q*q)**2*cone(up)*along(up)*EVEN/(d+HEAD)*POWER*watt*up
}
