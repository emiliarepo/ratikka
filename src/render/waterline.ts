import type {Node} from 'three/webgpu'
import {Fn,If,float,max,mix,positionWorld,smoothstep,vec2,vec3} from 'three/tsl'
import {rime} from './frost.js'
import {grain} from './gpu/grain.js'
import {initialLevel} from './levels.js'

type F=Node<'float'>
type V3=Node<'vec3'>
/** No wave wets a wall higher than this, in metres above the zero of the map. The sea stands at about .2. */
export const SPLASHED=1.1

/** What the sea does to stone, from the water up: weed as far as it always stands, green slime above that in patches, and a dark wet band where the waves
 * reach, with a ragged edge and trickles that run down from it. All go from 0 to 1. */
export function waterline(at:V3){
  const along=at.x.add(at.z.mul(.83)).toVar(),broad=grain(vec2(along.mul(.55),at.z.mul(.31))).toVar(),fine=grain(vec2(along.mul(6.3),at.y.mul(3.1))).toVar()
  const weed=smoothstep(.36,.22,at.y.add(fine.sub(.5).mul(.12)).add(broad.sub(.5).mul(.1)))
  const wet=smoothstep(.95,.62,at.y.add(broad.sub(.5).mul(.34)).add(fine.sub(.5).mul(.14)))
  const slime=smoothstep(.6,.38,at.y.add(fine.sub(.5).mul(.16)).add(broad.sub(.5).mul(.26))).mul(smoothstep(.3,.6,fine.mul(.45).add(broad.mul(.55))))
  return {weed:weed as F,wet:wet as F,slime:slime as F}
}
/** The colour of dry stone, soaked and grown over. Water fills the pores, so stone gets darker and richer. */
export const steeped=(dry:V3,{weed,wet,slime}:ReturnType<typeof waterline>)=>{
  const dark=mix(dry.mul(mix(vec3(1),vec3(.43,.42,.4),wet)),vec3(.034,.046,.018).add(dry.mul(.26)),slime.mul(.72))
  return mix(dark,vec3(.022,.026,.011).add(dry.mul(.2)),weed.mul(.8)) as V3
}
/** The same for whatever stands in the sea: piles, piers and the feet of bridges. In deep frost rime covers it. Only Ultra draws it. */
export function seaworn(colour:V3):V3{
  if(!initialLevel.deep)return colour
  return Fn(()=>{
    const own=vec3(colour).toVar()
    If(positionWorld.y.lessThan(SPLASHED),()=>{own.assign(mix(own,steeped(own,waterline(positionWorld)),max(float(1).sub(rime.mul(.8)),0)))})
    return own
  })() as unknown as V3
}
