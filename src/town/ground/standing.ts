import type {Node} from 'three/webgpu'
import {float,max,mix,smoothstep} from 'three/tsl'

type F=Node<'float'>
type V2=Node<'vec2'>
interface Place {
  p:V2
  /** The noise of the city at a place, a scale and a shift. */
  grown(p:V2,scale:number,shift?:number):F
  /** Millimetres that a stone or a grain stands above the ground around it. */
  stone:F
  /** Wheel pressure, water channel along a kerb and steepness, from 0 to 1. */
  mark:F;gutter:F;steep:F
  /** How much a crown or a roof keeps off. */
  lee:F
  rain:F;falling:F
}
const one=float(1)

/** Water on paving by the height of the ground. Rain fills the hollows and wets the rest. Then the level falls: a pool shrinks round its
 * deepest place and stones come through it, the thin skin breaks up, and dark damp ground turns light over half a metre. Wheels and high
 * places go first, gutters, ruts and joints last. */
export function standing({p,grown,stone,mark,gutter,steep,lee,rain,falling}:Place){
  const since=one.sub(rain).toVar()
  const wide=grown(p,.37).sub(.5).toVar(),middle=grown(p,1.3,.3).sub(.5),fine=grown(p,5.1,.6).sub(.5).toVar()
  // Millimetres, without the single stones.
  const ground=wide.mul(9).add(middle.mul(4)).add(fine.mul(1.5)).sub(mark.mul(4)).sub(gutter.mul(12)).toVar()
  const level=float(1).sub(since.mul(12)).sub(steep.mul(9)).sub(lee.mul(6))
  const pool=smoothstep(-.9,1.1,level.sub(ground).sub(stone)).toVar()
  const late=float(.62).add(ground.div(-22).clamp(-.35,.35)).add(fine.mul(.22)).sub(stone.mul(.03).clamp(-.18,.18)).sub(mark.mul(.42)).clamp(.12,.93)
  const over=since.sub(mix(late,1.1,falling)).add(lee.mul(mix(.3,1.05,falling))).toVar()
  // Nothing falls below a roof.
  const covered=smoothstep(.68,.8,lee).oneMinus().toVar()
  return {pool:pool.mul(covered).toVar(),skin:smoothstep(-.55,-.12,over).oneMinus().mul(covered).toVar(),
    damp:max(pool,smoothstep(-.24,.24,over).oneMinus()).mul(smoothstep(0,.2,rain)).mul(covered).toVar()}
}
