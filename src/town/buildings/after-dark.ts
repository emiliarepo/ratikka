import type {Node} from 'three/webgpu'
import {Fn,exp,float,fract,max,mix,select,sin,smoothstep,step,vec2,vec3} from 'three/tsl'
import {initialLevel} from '../../render/levels.js'
import {backFor,darkFor} from '../../render/mains.js'

type F=Node<'float'>
type V2=Node<'vec2'>
type V3=Node<'vec3'>
const one=float(1)

/** Of the homes where somebody is up, how many find a candle, and how many only their phone. */
const CANDLES=.13,PHONES=.05
/** What people light in a room while its mains are off. `at` goes from 0 to 1 across the window and up it, `own` are the three numbers of the room,
 * `up` says whether somebody is awake there, and `pixel` is the width of a pixel in windows. */
export function byHand({at,own,up,pixel,time,place}:{at:V2;own:V3;up:F;pixel:F;time:F;/** Metres of the city. */place:V2}):V3{
  const dark=darkFor(place).toVar(),dice=fract(own.z.mul(311.7).add(own.x.mul(17.3))).toVar(),slow=fract(dice.mul(41.3)).toVar()
  const candle=step(dice,CANDLES).toVar(),phone=step(1-PHONES,dice).toVar()
  // Somebody has to find the matches first. A phone is at hand.
  const lights=smoothstep(0,1.2,dark.sub(mix(3,select(candle.greaterThan(.5),28,14),slow))).mul(up)
  const breath=sin(time.mul(1.9).add(slow.mul(40))).mul(.05).add(sin(time.mul(3.1).add(slow.mul(90))).mul(.035)).add(.92)
  // The hand with the phone wanders about.
  const hand=vec2(sin(time.mul(.37).add(slow.mul(50))).mul(.22),sin(time.mul(.53).add(slow.mul(20))).mul(.1))
  const from=at.sub(select(candle.greaterThan(.5),vec2(slow.mul(.5).add(.25),.24),vec2(.5,.5).add(hand))).toVar(),far=from.dot(from).toVar()
  const wide=max(pixel,.018).toVar(),spot=exp(far.div(wide.mul(wide)).negate()).mul(float(.018).div(wide).pow2())
  const round=one.div(far.mul(14).add(1)).toVar()
  const flame=vec3(1,.47,.13).mul(breath).mul(round.mul(.10).add(spot.mul(1.6))).mul(candle)
  return flame.add(vec3(.72,.86,1).mul(round.mul(.05).add(spot.mul(1.1))).mul(phone)).mul(lights) as unknown as V3
}
/** Seconds until the last shop of a district has its light again. */
export const LATEST=5
/** How a shop comes back after its mains: at its own moment, and with a dip or two in the first second and a half, never more than two a second.
 * `seed` goes from 0 to 1 and `back` counts the seconds since the current returned. */
export function stutter(seed:F,back:F):F{
  const t=back.sub(seed.mul(LATEST)).toVar(),dip=(at:number)=>smoothstep(at-.17,at-.05,t).mul(smoothstep(at+.08,at+.28,t).oneMinus())
  const twice=step(.45,fract(seed.mul(7.31)))
  return smoothstep(0,.18,t).mul(dip(.5).mul(.75).oneMinus()).mul(dip(1.15).mul(.55).mul(twice).oneMinus()) as unknown as F
}
/** The same for a shop at a place in metres of the city. */
export const comesBack=(seed:F,place:V2)=>(initialLevel.detail<2?one:Fn(()=>stutter(seed,backFor(place)))()) as unknown as F
