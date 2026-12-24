import type {Node} from 'three/webgpu'
import {cameraPosition,exp,float,mix,positionWorld,pow,smoothstep,vec2,vec3} from 'three/tsl'
import {number} from '../../render/gpu/nodes.js'

type V3=Node<'vec3'>
/** What all shapes of the map read, set once for a picture. */
export const u={
  /** Seconds since the start. */
  time:number(),
  /** Metres that one pixel covers at a metre from the eye. */
  pixel:number(.001),
}

/** The sky at the end of dusk: red at the horizon, most of it in the west, and dark blue above. */
export const skyAt=(towards:V3):V3=>{
  const west=smoothstep(-1,.9,towards.xz.dot(vec2(-.93,.36))),up=towards.y.max(0)
  const low=mix(vec3(.09,.018,.045),vec3(.4,.05,.065),west)
  return mix(low,vec3(.012,.013,.042),float(1).sub(exp(up.mul(-5.5)))) as V3
}
const away=():V3=>positionWorld.sub(cameraPosition) as V3
/** How much of a light comes through the air to the eye, from 1 down to 0. */
export const clear=()=>exp(pow(away().length().div(15000),1.7).negate())
export const inAir=(colour:V3):V3=>{
  const from=away().normalize()
  return mix(skyAt(vec3(from.x,.02,from.z)).mul(.5),colour,clear()) as V3
}
