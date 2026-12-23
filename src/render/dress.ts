import {MeshPhongMaterial,MeshStandardMaterial,type MeshBasicMaterial,type MeshLambertMaterial} from 'three'
import type {Node} from 'three/webgpu'
import {attribute,materialColor} from 'three/tsl'
import {GlossMaterial,LitMaterial,SheenMaterial,type Shape} from './gpu/lit.js'

type Plain=MeshBasicMaterial|MeshLambertMaterial|MeshPhongMaterial|MeshStandardMaterial
export interface Dress {
  /** Takes the place of the whole colour. Start from `painted` to keep what the material and its vertices have. */
  colorNode?:Node<'vec3'>|Node<'vec4'>
  /** Start from `materialEmissive` to keep the glow of the material. */
  emissiveNode?:Node<'vec3'>
  /** Where the surface is there at all. */
  maskNode?:Node<'bool'>
}

/** The colour of the vertices, and that colour with the tint and picture of the material. */
export const ink=attribute<'vec3'>('color','vec3')
export const painted=(materialColor as unknown as Node<'vec4'>).rgb.mul(ink)

/** Give a plain material nodes of its own and a last word on its light. It stays the
 * object it was, so whoever holds it can set its glow or dress it again. Three
 * takes all of this over when it builds the shader. */
export function dress<M extends Plain>(material:M,nodes:Dress,shape?:Shape){
  const names:(string|number)[]=Object.values(nodes).map((node:Node)=>node.id)
  Object.assign(material,nodes)
  // Three would multiply them in once more.
  if(nodes.colorNode)material.vertexColors=false
  if(shape){
    const Kind=material instanceof MeshStandardMaterial?SheenMaterial:material instanceof MeshPhongMaterial?GlossMaterial:LitMaterial
    const model=new Kind(shape)
    Object.assign(material,{setupLightingModel:()=>model.setupLightingModel()})
    names.push(model.customProgramCacheKey())
  }
  // It would also give one shader to all materials that look alike without their nodes.
  const key=[material.customProgramCacheKey(),...names].join(' ')
  material.customProgramCacheKey=()=>key
  material.needsUpdate=true
  return material
}
