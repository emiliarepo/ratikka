import type {Object3D} from 'three'
import {dot,mix,normalWorldGeometry,uniform,vec3} from 'three/tsl'
import {tones,windowSun} from '../../render/rainlight/shaders.js'
import {straight,type Shape} from '../../render/gpu/lit.js'

/** Say that the people of this group sit in a vehicle. */
export const seat=(group:Object3D)=>{group.userData.aboard=1}
const aboard=uniform(0,'float').onObjectUpdate(({object})=>object?.parent?.userData.aboard===1?1:0)

/** The light on people on a phone, in a carriage and under the roof of a station. One shader serves both, because each
 * costs a first ride a quarter of a second. Outside a carriage it changes nothing. */
export const onPhone:Shape=({directDiffuse,indirectDiffuse})=>{
  const side=dot(normalWorldGeometry.xz,tones.sunDir.xz).clamp(0,1).mul(windowSun)
  directDiffuse.mulAssign(mix(1,straight.mul(.46),aboard))
  indirectDiffuse.mulAssign(mix(vec3(1),vec3(.85,.89,.97).add(vec3(1.48,1.15,.73).mul(side)),aboard))
}
