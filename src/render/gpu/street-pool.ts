import type {Node} from 'three/webgpu'
import {cos,float,floor,fract,inverseSqrt,max,mix,sin,smoothstep} from 'three/tsl'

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

/** Metres that a street lamp on Ultra reaches beyond its short pool before it is as weak as that at its end. */
const WALL=12
/** On Ultra a street lamp reaches past the next post, 25 to 35 m on, and is no brighter below than its short pool. */
export function softPool(reach:number,watt:number){
  const down=Math.min(8,reach*.62)**2,left=(r:number)=>(1-down/(r*r))**2
  return [reach*2+9,watt*.5*left(reach)/left(reach+WALL)] as const
}
/* The lantern of a street on Ultra, as diodes behind their lenses throw it: two long wings along the street, a short one across it, and nothing above
 * the horizon. A wall beside it is bright at the height of a door, and dark from a little below the lamp upwards. `up` is 1 right below the lamp. */
/** From where to where a wing ends, along the street and across it. */
export const ALONG=[.07,.3] as const,ACROSS=[.16,.62] as const
/** How many times as much light the wings throw as the lantern sends straight down, and from where to where they rise. With much more the pools melt into an even band. */
export const THROWN=1.2,WIDEST=[.92,.45] as const
/** Metres, squared, that keep the light of a lantern finite, and what makes up for them on a road 8 m below. */
export const NEAR=14,LEVEL=(64+NEAR)/67.5
/** The light of a lantern at an angle. `wide` is 1 along the street and 0 across it. */
export const lantern=(up:number,wide:number)=>{
  const across=smooth(...ACROSS,up),along=smooth(...ALONG,up)*(1+(THROWN-1)*smooth(...WIDEST,up))
  return across+(along-across)*wide
}
/** Ways that a street can run, of half a turn. */
export const TURNS=64
/** How a lamp keeps the way of its street in one number below zero: `turn` around the vertical, where half a turn is the same street, and how `sure` that is. */
export const wayOf=(turn:number,sure:number)=>{
  const part=turn/Math.PI-Math.floor(turn/Math.PI)
  return -1-Math.round(part*TURNS)%TURNS-Math.min(1,Math.max(0,sure))*.9
}
/** How far a direction `l` from a place to a lamp lies along the street of that lamp. */
export const alongWay=(way:F,l:Node<'vec3'>)=>{
  const own=way.negate().sub(1).toVar(),turn=floor(own).mul(Math.PI/TURNS),sure=fract(own).div(.9)
  const side=l.x.mul(sin(turn)).add(l.z.mul(cos(turn))).mul(inverseSqrt(max(float(1).sub(l.y.mul(l.y)),.0001))).toVar()
  return mix(.5,side.mul(side),sure)
}
/** What a street lamp sends to a place, before its colour and the angle there: `l` is the way to the lamp, `d` the square of the metres and `left` what its reach leaves. */
export const lanternLight=(l:Node<'vec3'>,d:F,left:F,way:F)=>{
  const up=l.y,across=smoothstep(...ACROSS,up),along=smoothstep(...ALONG,up).mul(smoothstep(...WIDEST,up).mul(THROWN-1).add(1)),fade=left.mul(left.negate().add(2)).toVar()
  return mix(across,along,alongWay(way,l)).mul(fade.mul(fade)).mul(POWER*LEVEL).div(d.add(NEAR))
}
/** The share of that light which shines on dry stone. Where it comes in low it would gloss like water. */
export const glossOf=(up:F,d:F,left:F,reach:F)=>{
  const end=reach.sub(9).div(2).add(WALL),short=max(d.div(end.mul(end)).oneMinus(),0),fade=left.mul(left.negate().add(2))
  return short.mul(short).div(max(fade.mul(fade),.0001)).mul(smoothstep(ACROSS[0],ACROSS[1],up)).min(1)
}
/** Which way the street of a lamp runs, by the lamps around it: a row lies along its street. The nearest count most, and `sure` is 0 where they stand all around. */
export function streetOf(x:number,z:number,around:Iterable<readonly [x:number,y:number,z:number,...rest:unknown[]]>){
  let c=0,s=0,all=0
  for(const [u,,w] of around){
    const dx=u-x,dz=w-z,d=dx*dx+dz*dz
    if(d<9||d>ROW*ROW)continue
    // Twice the angle, so that a lamp ahead and one behind agree.
    const share=(1-d/(ROW*ROW))/d
    c+=share*(dz*dz-dx*dx)/d
    s+=share*2*dx*dz/d
    all+=share
  }
  return {turn:Math.atan2(s,c)/2,sure:all?Math.hypot(c,s)/all:0}
}
/** Metres within which a lamp belongs to the same row. */
export const ROW=50

/** Light over level ground, for a lamp at a height and a distance along the ground. */
export type Shape=(high:number,far:number,reach:number)=>number
/** The light of any lamp, as `Lamplight` works it out. */
export const over=(power:number,head:number,even:number):Shape=>(high,far,reach)=>{
  const d=high*high+far*far,left=1-d/(reach*reach)
  if(left<=0)return 0
  const up=high/Math.sqrt(d)
  return left*left*cone(up)*even/(d+head)*power*up
}
/** The light of a street lamp on Ultra, on average over all sides. */
export const road:Shape=(high,far,reach)=>{
  const [wide,watt]=softPool(reach*streetPool.reach,streetPool.power*POSTS*ULTRA),d=high*high+far*far,q=d/(wide*wide)
  if(q>=1)return 0
  const up=high/Math.sqrt(d)
  return (1-q*q)**2*lantern(up,.5)*LEVEL/(d+NEAR)*POWER*watt*up
}
