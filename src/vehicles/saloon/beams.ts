import {abs,cameraPosition,dot,float,fract,max,mix,modelWorldMatrixInverse,normalLocal,normalize,positionGeometry,sign,smoothstep,step,varying,vec4} from 'three/tsl'
import type {Node} from 'three/webgpu'
import {passing} from '../../render/gpu/lamplight.js'

type V3=Node<'vec3'>

const one=float(1),place=varying(positionGeometry)
/** Where light meets the side of a car, as the height and the way along it: 1 in a window and 0 behind its frame. Y and Z of `heights` are its edges. */
export function sidePane(at:Node<'vec2'>,heights:V3){
  const lower=smoothstep(heights.y.sub(.09),heights.y.add(.09),at.x)
  const upper=smoothstep(heights.z.sub(.1),heights.z.add(.1),at.x).oneMinus()
  const frame=smoothstep(.018,.11,abs(fract(at.y.div(1.54)).sub(.5)))
  return lower.mul(upper).mul(frame)
}
const lamp=varying(modelWorldMatrixInverse.mul(vec4(cameraPosition.add(passing.xyz),1)).xyz)
/** The light of the nearest street lamp in a car whose side is `half` metres from the middle. It wanders over the seats as the car moves. */
export function through(half:number,heights:V3){
  const way=lamp.sub(place).toVar(),aside=max(abs(way.x),.06)
  const share=float(half).sub(place.x.mul(sign(way.x))).div(aside).toVar(),at=place.yz.add(way.yz.mul(share))
  const facing=dot(normalLocal,normalize(way)).mul(.85).add(.15).max(0)
  return sidePane(at,heights).mul(facing).mul(smoothstep(.02,.2,abs(normalize(way).x))).mul(passing.w.div(passing.w.add(.15))).mul(one.sub(smoothstep(.9,1,share)))
}
/** The cover of a lamp along the ceiling: brightest under its tube, duller at the edges and at the end of each `strip.z` metres.
 * X and Y of `strip` say how far it is from the middle of the car, and half its width. */
export const lampCover=(strip:V3)=>{
  const from=abs(abs(place.x).sub(strip.x)).div(strip.y).toVar(),end=one.sub(abs(fract(place.z.div(strip.z)).sub(.5)).mul(2)).mul(strip.z).mul(.5)
  const shade=float(1.13).sub(from.mul(from).mul(.36)).mul(smoothstep(-.02,.09,end).mul(.3).add(.7))
  return mix(1,shade,one.sub(step(1.1,from)))
}
