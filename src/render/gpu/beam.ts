import type {Node} from 'three/webgpu'
import {initialLevel} from '../levels.js'
import {bool,cos,exp,float,fract,inverseSqrt,max,min,pow,select,sin,smoothstep,sqrt} from 'three/tsl'

type F=Node<'float'>
type V3=Node<'vec3'>
/** A beam that reaches farther than this, in metres, is a full beam. */
export const FULL=64
/** Metres that the dipped lamps of a car reach, of which the last fifteen hardly show. Those of trams and trains hang higher, reach 45 and point further down. */
export const DIPS=55
/** How many times as strong a dipped beam is in its middle as a lamp that shines all around. */
export const BEAM=90
/** A dipped beam has no edge to the sides. Most of its light lies within ten degrees, and a little of it reaches the snow banks beside the track.
 * The film shows bright light only a little brighter, so even a hundredth of the beam is seen on snow. `aside` is the cosine of the angle. */
const CORE=.035,WIDE_LIGHT=.05
/** Nothing of a dipped beam lies further to the side than this. */
export const LAST=.72
/** The lamps of a car are made to spread: twice as far for half of the light. */
const SPREAD=.13
export const beamSide=(cos:number)=>{
  const q=2*(1-cos),end=Math.min(1,Math.max(0,(cos-LAST)/(.93-LAST)))
  return (Math.exp(-q/CORE)*(1-WIDE_LIGHT)+WIDE_LIGHT/(1+q*q*120))*end*end*(3-2*end)
}
/** How far to the side the last of it lies, for each metre ahead. */
export const BESIDE=Math.sqrt(1/LAST**2-1)
/** The lamps of a car point this far down, as a sine, which is 16 m ahead. Below that the light falls off within about as much again, so that the road is lit evenly from
 * 5 to 20 m and brightest around 12. */
const AIM=.036,FALLS=.02
/** On the side of the kerb the edge of the light climbs by 15 degrees, up to this. It shows the people there, and keeps out of the eyes that come the other way. */
const CLIMB=.27,CLIMBED=.03
/** The direction of a beam is stored in steps of this many to a radian. What is left of a step holds how far the vehicle tips up, from -.25 to .25. */
const STEPS=1024
export const packed=(ahead:number,tip=0)=>(Math.floor((ahead+4)*STEPS)+.5+Math.min(.24,Math.max(-.24,tip))*2)/STEPS

/** The part of the grazing light of a beam that a film of water keeps from the stone. The lamps of a car spread their light, and some of it gets through. */
export const FILMED=[.6,.25] as const
/** Wet stone and kerbs show the lamps of a car as lines already. This much of the glint of single grains is left beside them, or a kerb far ahead is a white bar. */
export const GLINT=.1
/** What a surface takes of the light of a car, by how squarely it faces the lamps. The road lies so flat in the beam that a kerb which faces it gets thirty times as much.
 * A film has no room for both, and kerbs and the joints of walls turned white. */
export const taken=(facing:F)=>float(1).div(facing.mul(2.5).add(1))
/** A bank that a plough threw up is loose all through, its dirt too: this much of the light is scattered there, whatever its colour. */
export const LOOSE=.85
/** The share of that light which something as white as snow scatters over its small slopes. Without that each was either lit or black, like torn paper. The thin grey snow at the edge of the road counts too. */
export const scattered=(own:V3)=>smoothstep(.14,.5,min(own.x,min(own.y,own.z))).mul(LOOSE)
/** What the film takes of a beam on something that white. In a dark street the snow beside the road was brighter than anything but the lamps. */
export const HELD=.6
/** How squarely the lumps of such a bank face a lamp, all together, where the bank as a whole faces it by `level`. A side that leans a little away still has lumps that look back. */
const LEANS=.3
export const lumps=(level:F)=>{
  const over=max(level.add(LEANS),0)
  return max(level,select(level.lessThan(LEANS),over.mul(over).div(LEANS*4),0))
}
/** Whether a beam comes from the lamps of a car. */
export const ofCar=(reach:F)=>initialLevel.passes>1?reach.greaterThan(DIPS-1).and(reach.lessThanEqual(FULL)):bool(false)
/** How strong a beam is from its lamp towards a place, beside a lamp that shines all around. `l` is the way from the place to the lamp, `down` the metres from the
 * lamp down to it, and `way` the number that `packed` made. `soft` is for wet stone, which mixes what comes from many heights. */
export function beamOf(l:V3,way:F,reach:F,down:F,soft=false):F{
  const turn=way.sub(4),tip=fract(way.mul(STEPS)).sub(.5).div(2),flat=inverseSqrt(max(float(1).sub(l.y.mul(l.y)),.01))
  const ahead=l.x.mul(sin(turn)).add(l.z.mul(cos(turn))).negate(),aside=ahead.mul(flat)
  // On a hill the road rises or falls with the beam.
  const low=l.y.add(tip.mul(aside)),own=ofCar(reach)
  // A dipped beam is brightest a few degrees below its lamp and faint before the nose. Little of it goes straight ahead, or a platform
  // edge would be white along its whole length. It does not reach a station below.
  const steep=max(low.sub(.03),0).div(.055),tram=smoothstep(0,.08,low).mul(.97).add(.03).div(steep.mul(steep).add(1))
  // To the right of the way ahead.
  const right=l.x.mul(cos(turn)).sub(l.z.mul(sin(turn))).mul(flat),cut=low.add(min(max(right,0).mul(CLIMB),CLIMBED))
  const under=max(low.sub(AIM),0).div(FALLS),car=smoothstep(-.004,.02,cut).mul(.9985).add(.0015).div(pow(under,2.3).add(1))
  // A full beam goes straight ahead and a little above, so masts and trunks catch it far away and the track before the nose hardly.
  const tilt=low.sub(.015),across=tilt.div(select(tilt.greaterThan(0),.03,.07)),high=across.mul(across).add(1)
  const dipped=select(own,car,tram),level=select(reach.greaterThan(FULL),float(1).div(high.mul(high)),soft?sqrt(dipped):dipped).mul(smoothstep(6,3,down))
  const off=aside.oneMinus().mul(2),core=exp(off.div(-CORE)).mul(1-WIDE_LIGHT).add(float(WIDE_LIGHT).div(off.mul(off).mul(120).add(1)))
  const side=select(own,exp(off.div(-CORE)).add(exp(off.div(-SPREAD))).div(2),core).mul(smoothstep(LAST,.93,aside))
  return side.mul(level).mul(BEAM)
}
