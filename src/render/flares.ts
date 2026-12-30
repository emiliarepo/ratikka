import {Vector4} from 'three'
import type {Node} from 'three/webgpu'
import {Fn,Loop,dot,exp,float,length,normalize,renderGroup,smoothstep,uniformArray,vec3} from 'three/tsl'
import {number} from './gpu/nodes.js'

type F=Node<'float'>
type V2=Node<'vec2'>
type V3=Node<'vec3'>
type V4=Node<'vec4'>
const COUNT=8
const list=(values:Vector4[])=>uniformArray(values,'vec4').setGroup(renderGroup) as unknown as {element(i:Node<'int'>):V4}
const places=Array.from({length:COUNT},()=>new Vector4()),tints=Array.from({length:COUNT},()=>new Vector4())
const where=list(places),what=list(tints)

/** Lights high in the air that water mirrors as long streaks. Whoever has such lights writes them here in every frame. The fourth number
 * of a place is how many metres the light is across. */
export const flares={live:number(),places,tints}

/** What the waves at a point send towards the eye. `ripple` is their slope there, as far as it can be told, and `away` the metres to the eye. */
export const flaresOnWater=Fn(([at,eye,ripple,away]:[V3,V3,V2,F])=>{
  const sum=vec3(0).toVar(),fine=smoothstep(20,400,away)
  Loop(COUNT,({i})=>{
    const from=where.element(i),to=from.xyz.sub(at).toVar(),far=length(to).toVar(),half=normalize(to.div(far).add(eye)).toVar()
    // The slope that a wave must have here to show the light. Close by single waves do, and far away all of them together.
    const need=half.xz.div(half.y).add(ripple).toVar(),wide=from.w.mul(.25).div(far).add(fine.mul(.035)).add(.045).toVar()
    sum.addAssign(what.element(i).rgb.mul(exp(dot(need,need).div(wide.mul(wide)).negate())).mul(float(.09).div(wide)))
  })
  return sum
})
