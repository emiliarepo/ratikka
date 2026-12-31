import {CanvasTexture,NormalBlending,type Material,type Texture} from 'three'
import {Node,NodeMaterial,type NodeBuilder} from 'three/webgpu'
import {float,output,renderGroup,select,smoothstep,uniform,vec4} from 'three/tsl'
import {bareReach,grows,initialLevel} from '../levels.js'

type F=Node<'float'>
/** Is Three about to map the tones of this very picture (1), or does its fourth part take marks (-1, and -2 with swapping models too)?
 * A map of shadows has no picture at all. */
export const outputMode=uniform(0,'float').setGroup(renderGroup).onRenderUpdate(({renderer})=>{
  const target=renderer?.getRenderTarget(),marks:unknown=target?.textures[0]?.userData.marks
  if(typeof marks==='number')return -marks
  return target&&'isPostProcessingRenderTarget' in target?1:0
})

interface Into {context:{textures:Texture[]|null}}
interface Blend {color:object;alpha:object}
interface Mixing {
  getRenderCacheKey(drawn:Into):string
  createRenderPipeline(drawn:Into,links:Promise<unknown>[]|null):void
  pipelineUtils:{_getBlending(look:Material):Blend}
}
/** What shows through a pane keeps its own mark. A pane that mixed its share of it in made a house wall look like wires, and the light pass then drew
 * the wall in stripes along its windows. `drawn` may be a pane in a picture without marks too, so the two have a pipeline each. */
export function keepMarks(backend:Mixing){
  const {getRenderCacheKey,createRenderPipeline,pipelineUtils}=backend,{_getBlending}=pipelineUtils
  const marked=({context}:Into)=>typeof context.textures?.[0]?.userData.marks==='number'
  let into=false
  backend.getRenderCacheKey=drawn=>getRenderCacheKey.call(backend,drawn)+(marked(drawn)?',marks':'')
  backend.createRenderPipeline=(drawn,links)=>{
    into=marked(drawn)
    try{createRenderPipeline.call(backend,drawn,links)}finally{into=false}
  }
  pipelineUtils._getBlending=look=>{
    const mix=_getBlending.call(pipelineUtils,look)
    return into&&look.blending===NormalBlending?{...mix,alpha:{srcFactor:'zero',dstFactor:'one',operation:'add'}}:mix
  }
}

/** The mark of a model that comes or goes point by point while its `share` lies between 0 and 1. The paint that stands for it has the other points, as
 * a fine mesh. Ultra evens the two out by this share. Three lets no mark below 0 through the steps in between. */
export const withSwap=(share:F,rest:Node<'vec4'>=output)=>vec4(rest.rgb,select(outputMode.lessThan(-1.5).and(share.greaterThan(0)).and(share.lessThan(.999)),share.add(4),rest.a))
export const swapping=(mark:F)=>mark.greaterThan(3)

const standIns=new WeakSet<Texture>()
/** This picture only stands in for one that the page draws. */
export const standsForDrawing=<P extends Texture>(map:P)=>{standIns.add(map);return map}
/** Has the page drawn this picture itself? Then it can draw it anew at any time: a speed, a next stop, a departure. */
const drawn=(map:unknown)=>map instanceof CanvasTexture||standIns.has(map as Texture)
/** Tells the shaders of drawn and of other pictures apart. Three takes them for the same. */
export const drawnKey=(material:object)=>initialLevel.passes===3&&Object.values(material).some(drawn)?'drawn':''
/** So far above 1 that the wires before such a surface have room for their marks, clear of an edge that holds three samples of it and one of a wall. */
export const DRAWN=1.28
/** Does a surface with a drawn picture stand here? Ultra builds such a place anew where the picture has just changed. */
export const mayChange=(mark:F)=>mark.greaterThan(1.1).and(swapping(mark).not())
/** The colour of a surface, with that mark if its shader has read a drawn picture. By now all of the shader is written but its last line. */
class Marked extends Node<'vec4'> {
  constructor(readonly plain:Node<'vec4'>,readonly marked:Node<'vec4'>){super('vec4')}
  override generate(builder:NodeBuilder){
    const written=(node:Node<'vec4'>)=>node.build(builder,'vec4') as string,plain=written(this.plain),read=(builder as unknown as {uniforms:Record<string,{node?:{value?:unknown}}[]>}).uniforms.fragment
    return read.some(({node})=>drawn(node?.value))?written(this.marked):plain
  }
}
const all=NodeMaterial.prototype,{setupOutput}=all
all.setupOutput=function(builder,colour){
  const lit=setupOutput.call(this,builder,colour) as Node<'vec4'>
  if(initialLevel.passes<3||this.fragmentNode||this.transparent||this.alphaTest>0||this.alphaToCoverage)return lit
  return new Marked(lit,vec4(lit.rgb,select(outputMode.lessThan(-1.5),lit.a.mul(DRAWN),lit.a))) as unknown as Node<'vec4'>
}
/** So much of the mark behind it does a wire leave. Most of what lies behind shows through a wire, but the depth is that of the wire. */
export const THIN=.99
/** Does a wire hang here, if only in one of the four samples of the point? Leaves and their edges leave far smaller marks. Most houses have a picture
 * that the page draws. Before these a wire has a share of their mark, and one that was not known for a wire cut a bar out of the haze. */
export const thin=(mark:F)=>mark.greaterThan(.8).and(mark.lessThan(.9985)).or(mark.greaterThan(1.2125).and(mark.lessThan(1.2782)))
/** Do leaves hang here, if only in one of the four samples of the point? */
export const leafy=(mark:F)=>mark.lessThan(.8)
/** How much of a crown `away` metres from the eye is its flat picture. Such a card takes no shade from the detailed map of the sun, where its
 * neighbours are cards too. */
export const pictured=(mark:F,away:F)=>grows()?select(leafy(mark),smoothstep(bareReach()-8,bareReach(),away),0):float(0)
