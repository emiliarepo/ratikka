import type {Node} from 'three/webgpu'
import {cameraPosition,dot,exp,length,min,sin,smoothstep,step,texture,vec2,vec3} from 'three/tsl'
import {number,pair} from './gpu/nodes.js'
import {grit} from './grit.js'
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
  /** Whether nobody has driven or walked there since it began, from 0 to 1. Then it lies even and deep over streets and tracks. */
  rest:number(),
  /** The way that it blew, one metre long. Drifts and white walls keep it when the wind turns later. */
  way:pair(-.8,-.6),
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
const THIN=.0055,THICK=.046
/** The same on top in the hardest gusts. */
const BLIND=.055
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
  // For some seconds the hardest gusts leave nothing but what is within reach.
  const blind=smoothstep(.72,1,blizzard.gust).mul(BLIND)
  return exp(seen.mul(thick.mul((THICK-THIN)/4).add(THIN).add(blind)).mul(high).mul(blizzard.hard).negate()).oneMinus() as F
}
/** Its colour, from that of the haze: a flat grey with a little yellow in it. */
export const drivenColour=(haze:V3)=>haze.mul(vec3(1.02,1,.945)) as unknown as V3

/** Lets the curtains move on. Once a picture. */
export function blow(seconds:number){
  const {x,y}=blizzard.gone.value,far=seconds>0&&seconds<.5?(6+9*wind.strength.value)*seconds:0
  blizzard.gone.value.set((x+wind.way.value.x*far)%FIELD,(y+wind.way.value.y*far)%FIELD)
}

/** The share of a wall that is white with snow which the storm has thrown at it. It holds on the side that faces the wind, in torn patches that follow
 * the rough places of the wall, and hardly on glass. On a post, a pillar or a sign it is one smooth plate instead, thin at its rim. */
export function plastered(at:V3,out:V3,glass:F,/** A thin post holds more than a wall. */much=1){
  const along=at.x.mul(out.z).sub(at.z.mul(out.x)),read=(metres:number,lean:number)=>texture(grit).sample(vec2(along.add(at.y.mul(lean)),at.y).div(metres*256)) as unknown as Node<'vec4'>
  const faces=smoothstep(.12,.85,dot(out.xz,blizzard.way).negate()).mul(smoothstep(.75,.3,out.y.abs())),rough=read(1.9,.35).x.mul(.42).add(read(.31,.2).y.mul(.36)).add(read(.045,0).z.mul(.22))
  const holds=faces.mul(min(blizzard.deep.mul(1.35/DEPTH),1)).mul(glass.mul(-.75).add(1)).mul(.62*much)
  if(much>1)return smoothstep(.06,.42,holds.add(read(1.9,.35).x.sub(.5).mul(.12))).mul(step(.001,holds)).mul(.92) as F
  return smoothstep(-.05,.07,holds.sub(rough)).mul(step(.001,holds)).mul(.92) as F
}
