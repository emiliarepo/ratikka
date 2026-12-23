import type {MeshBasicMaterial,Texture} from 'three'
import type {Node} from 'three/webgpu'
import {Fn,cameraPosition,dot,modelWorldMatrixInverse,positionLocal,select,uv,varying,vec2,vec3,vec4} from 'three/tsl'
import {dress,painted} from '../../../render/dress.js'
import {steady} from '../../../render/gpu/nodes.js'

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
