import {PhongLightingModel,PhysicalLightingModel,type LightingModel,type Node} from 'three/webgpu'
import {cameraViewMatrix,clamp,diffuseColor,diffuseContribution,dot,exp2,float,inverseSqrt,max,normalView,normalWorld,positionViewDirection,roughness,specularColor,specularColorBlended,specularF90,sqrt,vec3,vec4} from 'three/tsl'
import {ShapedSheen,plainLambert} from './lit.js'

type F=Node<'float'>
type V3=Node<'vec3'>
/** What a surface makes of one lamp, before the strength and colour of its light. */
export interface Taken {
  /** The share that the body of the surface scatters, and with `own` the share that it scatters in its second colour. */
  body:F
  own?:F
  /** What gleams, without the colour of the light. */
  gloss?:V3
}
/** A surface under many lamps. Everything that is the same for each of them is worked out once, before the first, and the colour of the surface comes in after the last.
 * Three works out the whole surface for each lamp, and by night a street has twenty of those to a pixel. The sums are the same. */
export interface LampSum {
  /** The colour that all scattered light takes, divided by pi, and that of its `own` share. */
  readonly colour:V3
  readonly own?:V3
  /** `l` is the way to the lamp in the world, `met` how squarely the surface faces it and `light` what arrives. */
  take(l:V3,met:F,light:()=>V3):Taken
}
/** A direction as the camera sees it, in the world. */
export const inWorld=(way:V3)=>vec4(way,0).mul(cameraViewMatrix).xyz

const EXTRAS=['clearcoat','sheen','iridescence','anisotropy','retroreflection','diffuseRoughness']
/** Three's lights for stone, paint, metal and cloth, or nothing for a surface that answers a lamp in a way of its own. */
export function lampSum(model:LightingModel|undefined):LampSum|undefined{
  const special=(model as {lamps?():LampSum|undefined}|undefined)?.lamps?.()
  if(special)return special
  if(plainLambert(model))return {colour:diffuseColor.rgb.div(Math.PI),take:(_l,met)=>({body:max(met,0)})}
  if(!(model instanceof PhysicalLightingModel)||![PhysicalLightingModel.prototype.direct,ShapedSheen.prototype.direct].includes(model.direct))return
  if(EXTRAS.some(extra=>(model as unknown as Record<string,boolean>)[extra]))return
  const {multiScatteringCompensation:more}=model as unknown as {multiScatteringCompensation:V3},own=specularColor as unknown as V3
  return {colour:diffuseContribution.div(Math.PI),take:polished(inWorld(positionViewDirection).toVar(),dot(normalView,positionViewDirection).toVar(),roughness,
    vec3(specularColorBlended as unknown as V3).mul(more).toVar(),specularF90.mul(more.g).toVar(),own.g,specularF90)}
}
/** Three's `BRDF_GGX` and its loss of scattered light, in single numbers: `v` is the way to the eye and `turned` how squarely the surface faces that. It mirrors `straight` from
 * above and `grazing` from the side, and keeps `held` and `edge` of them from the light that it scatters. */
export function polished(v:V3,turned:F,rough:F,straight:V3,grazing:F,held:F,edge:F):LampSum['take']{
  const nv=clamp(turned,0,1).toVar(),a=rough.max(.045).toVar(),a2=a.mul(a).mul(a).mul(a).toVar(),rest=a2.oneMinus().toVar(),mine=sqrt(a2.add(rest.mul(nv).mul(nv))).toVar()
  return (l,met)=>{
    const nl=clamp(met,0,1).toVar(),both=dot(l,v).add(1).toVar(),short=inverseSqrt(max(both.mul(2),1e-6)).toVar()
    const nh=clamp(met.add(turned).mul(short),0,1).toVar(),vh=both.mul(short).min(1).toVar(),low=exp2(vh.mul(-5.55473).sub(6.98316).mul(vh)).toVar()
    const spread=nh.mul(nh).mul(rest).oneMinus().toVar(),hides=max(nl.mul(mine).add(nv.mul(sqrt(a2.add(rest.mul(nl).mul(nl))))),1e-6)
    const peak=a2.mul(nl).div(spread.mul(spread).mul(hides)).mul(.5/Math.PI).toVar()
    return {body:nl.mul(held.mul(low.oneMinus()).add(edge.mul(low)).oneMinus()),gloss:straight.mul(peak.mul(low.oneMinus())).add(grazing.mul(peak).mul(low))}
  }
}
