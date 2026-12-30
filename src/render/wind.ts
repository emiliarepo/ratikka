import {MathUtils,Vector4} from 'three'
import type {Node} from 'three/webgpu'
import {Fn,dot,exp,max,min,select,sin,smoothstep,vec2} from 'three/tsl'
import {four,number,pair} from './gpu/nodes.js'

/** The one wind of the city. Whatever it moves asks `blow` in a shader or `blowAt` in plain numbers, and both give the same answer.
 *
 * Gusts are patches of stronger wind that travel over the ground. They reach the trees of a row one after the other. A squall is the
 * front of a storm: a line across its own way, behind which it blows harder. */

/** Metres after which the pattern of gusts repeats, so that numbers stay small however long the wind has blown. */
const FIELD=4096,TURN=Math.PI*2/FIELD
/** Waves to the field, east and south: broad gusts of some 70 m and what bends them, and puffs of some 17 m with theirs. */
const BROAD=[43,39] as const,BENT=[-17,19] as const,PUFF=[150,-190] as const,TORN=[80,43] as const
/** The share of the wind that blows between two gusts, and metres a second at which gusts travel in a strong wind. */
const LULL=.28,PACE=9.5
/** Metres before a front in which the wind comes up, and behind it in which it goes down again. */
const EDGE=26,TAIL=420

type V2=Node<'vec2'>
type F=Node<'float'>
export interface Squall {
  /** Any place on the front, and the way it goes, one metre long. Whoever makes the storm moves it. */
  x:number;z:number;east:number;south:number
  /** What it adds to `strength` behind the front. */
  force:number
}

/** Which way it blows, one metre long. */
const way=pair(.912,-.411)
/** From 0, still air, over .5, a fair day, and .9, rain, to 2, a storm. */
const strength=number(.5)
/** How far the gusts have travelled. */
const gone=pair()
const front=four(0,0,1,0),force=number()
let last=NaN

/** Nodes for shaders. Set none of them: `blowing` does. */
export const wind={way,strength} as const

/** Let the air move on to a time, in seconds. Once a picture, before anything asks. */
export function blowing(time:number,hard:number,squall?:Squall,towards?:readonly [east:number,south:number]){
  if(towards){
    const long=Math.hypot(...towards)||1
    way.value.set(towards[0]/long,towards[1]/long)
  }
  strength.value=MathUtils.clamp(hard,0,2.5)
  force.value=squall?.force??0
  if(squall)(front.value as Vector4).set(squall.x,squall.z,squall.east,squall.south)
  const dt=time-last
  last=time
  // A jump of the clock lands at the same gusts every time.
  const far=dt>=0&&dt<.5?PACE*(.35+.65*strength.value)*dt:PACE*.6*(Number.isFinite(time)?time%FIELD:0)
  const from=dt>=0&&dt<.5?gone.value:{x:0,y:0}
  gone.value.set((from.x+way.value.x*far)%FIELD,(from.y+way.value.y*far)%FIELD)
}

/** How hard it blows at a place now: up to `strength` in a gust and about a quarter of it between two. */
export function blowAt(x:number,z:number){
  const u=(x-gone.value.x)*TURN,v=(z-gone.value.y)*TURN,wave=([a,b]:readonly [number,number])=>u*a+v*b
  const broad=.5+.5*Math.sin(wave(BROAD)+1.4*Math.sin(wave(BENT))),puff=.5+.5*Math.sin(wave(PUFF)+1.7*Math.sin(wave(TORN)))
  const gust=broad*(.62+.38*puff),{x:px,y:pz,z:ex,w:sz}=front.value as Vector4,ahead=(x-px)*ex+(z-pz)*sz
  const storm=force.value*(1-MathUtils.smoothstep(ahead,0,EDGE))*Math.exp(Math.min(0,ahead)/TAIL)
  return (strength.value+storm)*(LULL+(1-LULL)*gust)
}

/** The same in a shader. `at` is a place on the ground, east and south. */
export const blow=Fn(([at]:[V2])=>{
  const p=at.sub(gone).mul(TURN).toVar(),wave=([a,b]:readonly [number,number])=>dot(p,vec2(a,b))
  const broad=sin(wave(BROAD).add(sin(wave(BENT)).mul(1.4))).mul(.5).add(.5),puff=sin(wave(PUFF).add(sin(wave(TORN)).mul(1.7))).mul(.5).add(.5)
  const gust=broad.mul(puff.mul(.38).add(.62)),ahead=dot(at.sub(front.xy),front.zw).toVar()
  const storm=select(force.greaterThan(0),force.mul(smoothstep(0,EDGE,ahead).oneMinus()).mul(exp(min(0,ahead).div(TAIL))),0)
  return strength.add(storm).mul(gust.mul(1-LULL).add(LULL))
}) as unknown as (at:V2)=>F

/** How far something gives way that bends less the further it is bent: about `v` in a light wind and never beyond 1. */
export const yields=(v:F)=>v.div(max(v,0).add(1)) as F
