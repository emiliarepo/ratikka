import type {Node} from 'three/webgpu'
import {cameraPosition,dot,exp,length,min,sin,vec2,vec3} from 'three/tsl'
import {number,pair} from './gpu/nodes.js'
import {wind} from './wind.js'

type F=Node<'float'>
type V2=Node<'vec2'>
type V3=Node<'vec3'>

/** What all shaders know of a snowstorm. `src/scene/blizzard` writes it from its one plan in every frame, and on every other day all of it is 0. */
export const blizzard={
  /** How far the sky is that of the storm, how hard it snows, and the gust that blows now. */
  on:number(),hard:number(),gust:number(),
  /** Metres of its snow on open, level ground. It stays for the rest of the ride. */
  deep:number(),
  /** Metres that the driven snow has gone. */
  gone:pair(),
}
/** Metres of snow that a whole storm leaves on open, level ground. */
export const DEPTH=.24
/** Metres after which the pattern repeats, so that numbers stay small. */
export const FIELD=4096
const TURN=Math.PI*2/FIELD
/** Waves to the field, along the wind and across it: curtains some 60 m apart, and shreds of some 23 m. */
const CURTAINS=[[67,-29],[-31,71]] as const,SHREDS=[[178,-61],[-97,181]] as const
/** What driven snow takes from the view on each metre, between two gusts and in the thick of one. */
const THIN=.0055,THICK=.034
/** Metres that count: what lies behind them is lost in any gust. */
const REACH=190

/** How thick the driven snow is at a place on the ground, from 0 to 1. It comes in curtains across the wind, which hide the far end of a street and
 * let it out again. */
export function curtain(at:V2){
  const p=at.sub(blizzard.gone).mul(TURN).toVar(),wave=([a,b]:readonly [number,number])=>dot(p,vec2(a,b))
  const broad=sin(wave(CURTAINS[0]).add(sin(wave(CURTAINS[1])).mul(1.3))).mul(.5).add(.5),torn=sin(wave(SHREDS[0]).add(sin(wave(SHREDS[1])).mul(1.6))).mul(.5).add(.5)
  return broad.mul(torn.mul(.45).add(.55)).mul(blizzard.gust.mul(.7).add(.3)) as F
}
/** The share of the view that driven snow takes on the way to a point. High above the street there is less of it. */
export function whiteout(point:V3){
  const q=point.sub(cameraPosition).toVar(),far=length(q).toVar(),seen=min(far,REACH).toVar(),way=q.xz.div(far.max(.01)).toVar()
  let thick:F=curtain(cameraPosition.xz.add(way.mul(seen.mul(.12))))
  for(const share of [.36,.62,.88])thick=thick.add(curtain(cameraPosition.xz.add(way.mul(seen.mul(share)))))
  const high=exp(q.y.max(0).mul(-.016))
  return exp(seen.mul(thick.mul((THICK-THIN)/4).add(THIN)).mul(high).mul(blizzard.hard).negate()).oneMinus() as F
}
/** Its colour, from that of the haze: a flat grey with a little yellow in it. */
export const drivenColour=(haze:V3)=>haze.mul(vec3(1.02,1,.945)) as unknown as V3

/** Lets the curtains move on. Once a picture. */
export function blow(seconds:number){
  const {x,y}=blizzard.gone.value,far=seconds>0&&seconds<.5?(6+9*wind.strength.value)*seconds:0
  blizzard.gone.value.set((x+wind.way.value.x*far)%FIELD,(y+wind.way.value.y*far)%FIELD)
}
