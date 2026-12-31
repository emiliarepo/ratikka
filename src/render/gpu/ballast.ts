import {abs,exp,float,mix,normalize,smoothstep,texture,transformNormalToView,vec3} from 'three/tsl'
import type {Node} from 'three/webgpu'
import {surfaceWater} from '../materials.js'
import {grain} from './grain.js'
import {METRES,stonePicture} from './stone-picture.js'

type F=Node<'float'>
type V2=Node<'vec2'>
const one=float(1)

/** How much of the dust of wheels and brakes lies `offset` metres from the middle of a track, from 0 to 1. */
export const wheelDust=(offset:F)=>exp(offset.sub(.76).div(.26).pow2().negate())

/** The colour of broken granite that is `tone` light: most of it grey, some red, browned beside the rail, and black with oil in places.
 * `wet` is from 0 to 1. */
export function granite(at:V2,offset:F,tone:F,wet:F=surfaceWater){
  const patch=grain(at.mul(.31)).toVar(),dust=wheelDust(offset).mul(.72).add(patch.mul(.2)).toVar()
  const stone=mix(vec3(.262,.257,.247),vec3(.3,.232,.196),smoothstep(.55,.8,grain(at.mul(23).add(7))).mul(.6))
  // Under the middle of the trains oil has dripped for years. It lies in long spots, not everywhere.
  const oil=smoothstep(.55,.2,offset).mul(smoothstep(.52,.78,patch)).mul(.55)
  return mix(stone,vec3(.165,.098,.06),dust).mul(tone).mul(1.5).mul(oil.oneMinus()).mul(wet.mul(-.42).add(1))
}

/** Broken stone between the rails, `offset` metres from the middle of the track. The dust of the wheels has browned what lies beside them.
 * `height` is 0 at the bottom of the bed and 1 at its highest stone, and `normal` is for a bed that lies level. */
export function ballast(at:V2,offset:F){
  const t=texture(stonePicture(),at.div(METRES)).toVar()
  const v=t.rg.mul(255).sub(128).div(127).toVar(),slope=v.div(one.sub(abs(v)).max(.08))
  const dirt=grain(at.mul(1.7)).mul(.3).add(grain(at.mul(7)).mul(.3)).add(.7)
  const sleeper=mix(vec3(.25,.24,.222),vec3(.15,.1,.066),wheelDust(offset).mul(.6).add(.12)).mul(dirt)
  return {colour:granite(at,offset,t.a),sleeper,height:t.b,normal:transformNormalToView(normalize(vec3(slope.x.negate(),1,slope.y.negate())))}
}
