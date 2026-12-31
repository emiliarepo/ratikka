import type {Node} from 'three/webgpu'
import {Fn,If,dot,float,max,min,mix,normalWorldGeometry,positionWorld,smoothstep,texture,vec2,vec3} from 'three/tsl'
import {blizzard,plastered} from './blizzard.js'
import {rime} from './frost.js'
import {grit} from './grit.js'
import {initialLevel} from './levels.js'
import {SNOW} from './materials.js'

type F=Node<'float'>
type V3=Node<'vec3'>
/** Needles of ice throw back nearly all light, and scatter the blue best. */
export const NEEDLES=vec3(.84,.885,.94)
/** Phones and the lower levels keep their shaders as they are. Ask only while a shader is built, as the level is chosen after this file is read. */
export const frosts=()=>!initialLevel.compact&&initialLevel.detail===2
/** Hoarfrost on cold metal. It grows towards the open sky and against the little air that moves, evenly but for its grain, and least of all from below. Strong
 * paint shows through, or nobody could read a sign. `share` is how much of it stays on. */
export function rimed(colour:V3,share:F|number=1):V3{
  if(initialLevel.compact)return colour
  return Fn(()=>{
    if(!frosts())return vec3(colour)
    const at=vec2(positionWorld.x.add(positionWorld.z),positionWorld.y).toVar(),grains=texture(grit,at.mul(.09)).r.mul(.45).add(texture(grit,at.mul(.41)).g.mul(.55))
    const open=dot(normalWorldGeometry,vec3(-.42,.62,.37)),own=vec3(colour).toVar(),top=max(own.r,max(own.g,own.b)),deep=top.sub(min(own.r,min(own.g,own.b))).mul(smoothstep(.02,.2,top)).div(max(top,.01))
    const white=mix(own,NEEDLES,smoothstep(-.95,.45,open.add(grains.sub(.5).mul(.7))).mul(deep.mul(-.62).add(1)).mul(rime).mul(share))
    if(initialLevel.passes!==3)return white
    // What stands in a snowstorm is white on one side, all of it on the same, and on top.
    const thrown=float(0).toVar()
    If(blizzard.deep.greaterThan(0),()=>{thrown.assign(max(plastered(positionWorld,normalWorldGeometry,float(0),1.5),smoothstep(.55,.9,normalWorldGeometry.y).mul(smoothstep(.01,.05,blizzard.deep))))})
    return mix(white,vec3(...SNOW).mul(.95),thrown)
  })()
}
