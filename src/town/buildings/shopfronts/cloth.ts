import type {Node} from 'three/webgpu'
import {Fn,dot,min,sin,smoothstep,vec3} from 'three/tsl'
import {blow,wind} from '../../../render/wind.js'
import {number} from '../../../render/gpu/nodes.js'
import type {SkyUniforms} from '../../../render/weather.js'

type F=Node<'float'>
type V2=Node<'vec2'>
type V3=Node<'vec3'>

/** 1 while all awnings are rolled up against the wall. */
export const furled=number()
/** The share of its depth and of its height that a rolled awning keeps. */
export const ROLL={deep:.12,high:.3} as const

/** How far the cloth of an awning has moved. `ground` is where on the ground a point of it is, and `along` how far along the shop, in metres.
 * `belly` is 1 in the middle between the wall and the bar in front and 0 at both. `hem` is 1 at the loose edge below the bar and 0 at the bar.
 * `out` points away from the wall or towards it. The sheet fills in a gust and falls after it. Rain makes it heavy, and under snow it keeps still. */
export const billow=(u:Pick<SkyUniforms,'t'|'rain'|'snow'>)=>Fn(([ground,along,belly,hem,out]:[V2,F,F,F,V3])=>{
  const blows=min(blow(ground),1.5).toVar(),wet=u.rain.mul(u.snow.oneMinus()).toVar()
  const live=smoothstep(.07,.42,blows).mul(wet.mul(.55).oneMinus()).mul(u.snow.mul(.85).oneMinus()).mul(blows.mul(1.3).div(blows.add(.45))).toVar()
  const breath=sin(u.t.mul(2.3).add(ground.x.add(ground.y).mul(.5))).mul(.3).add(1)
  const fills=live.mul(breath).mul(.2).sub(wet.mul(.03)).sub(u.snow.mul(.025)).mul(belly)
  const flaps=sin(u.t.mul(13).add(along.mul(5.5))).mul(.6).add(sin(u.t.mul(8.3).sub(along.mul(3.1))).mul(.4)).mul(.085).mul(live)
  const leans=dot(wind.way,out.xz).mul(live).mul(.12)
  return out.mul(flaps.add(leans).mul(hem)).add(vec3(0,fills.add(live.mul(hem).mul(.012)),0))
}) as unknown as (ground:V2,along:F,belly:F,hem:F,out:V3)=>V3
