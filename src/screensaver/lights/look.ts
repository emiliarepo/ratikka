import type {Node} from 'three/webgpu'
import {cameraPosition,exp,float,floor,fract,hash,mix,positionWorld,pow,sin,smoothstep,step,vec2,vec3} from 'three/tsl'
import {number} from '../../render/gpu/nodes.js'

type V3=Node<'vec3'>
/** What all shapes of the map read, set once for a picture. */
export const u={
  /** Seconds since the start. */
  time:number(),
  /** Metres that one pixel covers at a metre from the eye. */
  pixel:number(.001),
}

/** The sky at the end of dusk: rose at the horizon, warmest in the west, and deep blue above. */
export const skyAt=(towards:V3):V3=>{
  const west=smoothstep(-1,.9,towards.xz.dot(vec2(-.93,.36))),up=towards.y.max(0)
  const low=mix(vec3(.13,.036,.075),vec3(.37,.072,.075),west),middle=mix(vec3(.045,.028,.085),vec3(.085,.036,.09),west)
  return mix(mix(low,middle,smoothstep(0,.085,up)),vec3(.0085,.0165,.056),smoothstep(.035,.25,up)) as V3
}
/** A few stars, high enough to be clear of the haze. */
export const starsAt=(towards:V3):V3=>{
  const net=towards.xz.div(towards.y.max(0).add(.35)).mul(46),cell=floor(net).add(400)
  const own=hash(cell.x.add(cell.y.mul(811))),two=hash(cell.y.add(cell.x.mul(577)))
  const off=fract(net).sub(.5).sub(vec2(own,two).sub(.5).mul(.7)).length()
  const breath=sin(u.time.mul(two.mul(.7).add(.3)).add(own.mul(40))).mul(.25).add(.75)
  return vec3(.8,.88,1).mul(smoothstep(.075,.01,off).mul(step(.76,hash(own.mul(8191)))).mul(two.mul(two)).mul(breath).mul(smoothstep(.06,.2,towards.y))) as V3
}
const away=():V3=>positionWorld.sub(cameraPosition) as V3
/** How much of a light comes through the air to the eye, from 1 down to 0. */
export const clear=()=>exp(pow(away().length().div(21000),1.9).negate())
export const inAir=(colour:V3):V3=>{
  const from=away().normalize()
  // The air close by is dark, and far away it takes the colour of the sky behind it.
  const through=clear(),sky=skyAt(vec3(from.x,.0,from.z)).mul(mix(float(1),float(.22),pow(through,.35)))
  return mix(sky,colour,through) as V3
}
