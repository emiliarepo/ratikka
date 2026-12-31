import {abs,exp,float,mix,normalWorldGeometry,normalize,sign,smoothstep,texture,transformNormalToView,vec3} from 'three/tsl'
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
 * `fresh` and `stop` tell from 0 to 1 how new the stone is and whether trains stand there. */
export function granite(at:V2,offset:F,tone:F,fresh:F=float(0),stop:F=float(0)){
  const patch=grain(at.mul(.31)).toVar(),dust=wheelDust(offset).mul(stop.mul(.2).add(.72)).add(patch.mul(.2)).mul(fresh.mul(-.8).add(1)).toVar()
  const stone=mix(vec3(.262,.257,.247),vec3(.3,.232,.196),smoothstep(.55,.8,grain(at.mul(23).add(7))).mul(.6))
  // Under the middle of the trains oil has dripped for years. It lies in long spots, not everywhere.
  const oil=smoothstep(.62,.2,offset).mul(smoothstep(mix(.52,.18,stop),mix(.78,.6,stop),patch)).mul(mix(.45,.68,stop))
  return mix(stone,vec3(.15,.106,.076),dust).mul(tone).mul(fresh.mul(.5).add(1.5)).mul(oil.oneMinus()).mul(surfaceWater.mul(-.42).add(1))
}

/** Broken stone between the rails, `offset` metres from the middle of the track. The dust of the wheels has browned what lies beside them.
 * `height` is 0 at the bottom of the bed and 1 at its highest stone, and `normal` follows the bed where it slopes.
 * `shown` finds the place in the picture, for a bed so far from the middle of the city that metres lose their last digits. */
export function ballast(at:V2,offset:F,fresh?:F,stop?:F,shown=at){
  const t=texture(stonePicture(),shown.div(METRES)).toVar()
  const v=t.rg.mul(255).sub(128).div(127).toVar(),slope=v.div(one.sub(abs(v)).max(.08))
  const dirt=grain(at.mul(1.7)).mul(.3).add(grain(at.mul(7)).mul(.3)).add(.7)
  const sleeper=mix(vec3(.25,.24,.222),vec3(.14,.105,.08),wheelDust(offset).mul(.6).add(.12)).mul(dirt)
  return {colour:granite(at,offset,t.a,fresh,stop),sleeper,height:t.b,normal:transformNormalToView(normalize(normalWorldGeometry.mul(sign(normalWorldGeometry.y)).sub(vec3(slope.x,0,slope.y))))}
}
