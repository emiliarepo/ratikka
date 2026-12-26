import type {MeshBasicMaterial,Texture} from 'three'
import type {Node} from 'three/webgpu'
import {Fn,abs,cameraPosition,dot,float,length,max,positionWorld,smoothstep,modelWorldMatrixInverse,positionLocal,select,uv,varying,vec2,vec3,vec4} from 'three/tsl'
import {dress,painted} from '../../../render/dress.js'
import {steady,triple} from '../../../render/gpu/nodes.js'

/** What a finish of floor, wall or ceiling can start from. */
export interface Sight {
  /** The place in the picture of the surface. Most rooms count it in metres along and across them. */
  readonly place:Node<'vec2'>
  /** From the eye to the surface: along the room, up and across it. */
  readonly eyeRay:Node<'vec3'>
  readonly map:Texture
  /** The surface with its paint and baked light, before any gleam. */
  readonly plain:Node<'vec3'>
}
/** The colour of a surface as this eye sees it, with the lamps and signs that it mirrors. */
export type Finish=(sight:Sight)=>Node<'vec3'>|Node<'vec4'>

/** Turn a direction of the station into the axes of a room. */
export const turned=([u,v]:readonly number[],p:Node<'vec3'>)=>vec3(dot(p.xz,vec2(u,v)),p.y,dot(p.zx,vec2(u,-v)))
export const fromEye=()=>positionLocal.sub(modelWorldMatrixInverse.mul(vec4(cameraPosition,1)).xyz)

/** Change a value only where `when` holds. */
export const within=<T>(when:Node<'bool'>,value:Node<T>,change:(value:Node<T>)=>Node<T>):Node<T>=>select(when,change(value),value)

export function gleam(material:MeshBasicMaterial,axis:readonly number[],finish:Finish){
  const {map}=material
  if(map)steady(dress(material,{colorNode:Fn(()=>finish({place:uv(),eyeRay:varying(turned(axis,fromEye())),map,plain:painted}))() as Node<'vec3'>}))
}

/** The first and last car centres of the closest train on either track.
 * Metro platforms are straight. Extend the lit length to the two cabs. */
export const platformTrains=[0,1].map(()=>({front:triple(),rear:triple()}))
export function carriageLight(){
  let glow:Node<'float'>=float(0)
  for(const {front,rear} of platformTrains){
    const axis=front.xz.sub(rear.xz),span=length(axis).toVar()
    const along=axis.div(max(1,span)),offset=positionWorld.sub(rear).toVar()
    const u=dot(offset.xz,along).toVar()
    const side=length(offset.xz.sub(along.mul(u)))
    const end=smoothstep(8,13,max(u.sub(span),u.negate())).oneMinus()
    const spill=smoothstep(1.6,4.7,side).oneMinus().mul(smoothstep(2,4,abs(offset.y)).oneMinus())
    glow=glow.add(spill.mul(end).mul(smoothstep(1,2,span)))
  }
  return vec3(.34,.26,.15).mul(glow)
}
