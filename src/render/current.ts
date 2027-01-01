import type {Node} from 'three/webgpu'
import {dot,float,floor,max,mix,positionWorld,select,sin,varying,vec2} from 'three/tsl'
import {mains,mainsAt} from './mains.js'

/** What a sign shows by itself without its lamps, in a winter night without current and under a storm by day. */
const UNLIT=.012,BY_DAY=.5
/** Metres between the lamps with batteries in a station, and what is left of its light below one of them and far from all. */
const APART=17,BELOW=.4,BETWEEN=.026
/** What is left of the light of a thing that hangs on the mains. One node for all of them, so that they share their shaders. */
const share=(left:Node<'float'>)=>mix(select(mains.on.greaterThan(0),left,BY_DAY),1,varying(mainsAt(positionWorld.xz))) as unknown as Node<'float'>
/** Each lamp stands somewhere in its own square of the hall and makes a pool of light on whatever is near. */
const pools=()=>{
  const square=positionWorld.xz.div(APART).toVar(),dice=sin(floor(square).x.mul(12.9898).add(floor(square).y.mul(78.233))).mul(vec2(43758.5453,22578.1459)).fract()
  // It has faded out where its square ends.
  const off=square.fract().sub(dice.mul(.2).add(.4)).div(.4).toVar()
  return mix(BETWEEN,BELOW,max(0,dot(off,off).oneMinus()).pow(2.4)) as unknown as Node<'float'>
}
let board:Node<'float'>|undefined,hall:Node<'float'>|undefined
/** That for a sign, or for the walls of a station. */
export const power=(station:boolean)=>station?hall??=share(pools()):board??=share(float(UNLIT))
/** What is left of the light in a station, with the pools of its battery lamps. `stationOnMains` has it for paint and glow, and traced light asks for it. */
export const stationPower=()=>power(true)
