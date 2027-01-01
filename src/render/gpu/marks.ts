import {CanvasTexture,NormalBlending,type Material,type Texture} from 'three'
import {Node,NodeMaterial,type NodeBuilder} from 'three/webgpu'
import {Fn,If,diffuseColor,emissive,float,metalness,mix,abs,normalWorld,output,positionView,renderGroup,roughness,select,shininess,smoothstep,sqrt,step,uniform,property,vec3,vec4} from 'three/tsl'
import {bareReach,grows,initialLevel} from '../levels.js'

type F=Node<'float'>
/** Is Three about to map the tones of this very picture (1), or does its fourth part take marks (-1, and -2 with swapping models too)?
 * A map of shadows has no picture at all. */
export const outputMode=uniform(0,'float').setGroup(renderGroup).onRenderUpdate(({renderer})=>{
  const target=renderer?.getRenderTarget(),marks:unknown=target?.textures[0]?.userData.marks,surface:unknown=target?.textures[0]?.userData.surface
  if(typeof surface==='number')return -10-surface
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
/** The mark of paint in a room whose light is traced. Signs have 2, so this is clear of them. */
export const ROOMY=2.6
export const roomy=(mark:F)=>mark.greaterThan(2.3).and(mark.lessThan(3))

/** The mark of a window: the room behind it and the street in its glass. No mix of four samples of a wall, a drawn wall or a leaf with it is a wire or a room. */
const PANED=1.58
export const paned=(mark:F)=>mark.greaterThan(1.5).and(mark.lessThan(1.66))
/** Marks the points where `inside` holds as a window. A room paints its own light, and the glass before it mirrors a street in the sun. The light pass
 * found neither in the dark of the house behind, and left a seventh of both. */
export const withPane=(inside:Node<'bool'>,rest:Node<'vec4'>=output):Node<'vec4'>=>
  initialLevel.passes===3?vec4(rest.rgb,select(outputMode.lessThan(-.5).and(outputMode.greaterThan(-2.5)).and(inside),PANED,rest.a)):rest

/** The mark of a hall of a station that has its light in its paint. It counts as a window for everything but the shade of an eye in there. A ticket hall at the
 * level of the street got the light of a street without a sky on top, and its floor was black by day. */
const PAINTED=1.53
export const selfLit=(mark:F)=>mark.greaterThan(1.5).and(mark.lessThan(1.555))
export const withOwnLight=(rest:Node<'vec4'>=output):Node<'vec4'>=>
  initialLevel.passes===3?vec4(rest.rgb,select(outputMode.lessThan(-.5).and(outputMode.greaterThan(-2.5)),PAINTED,rest.a)):rest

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
export const mayChange=(mark:F)=>mark.greaterThan(1.1).and(mark.lessThan(2.3))
/** The colour of a surface, with that mark if its shader has read a drawn picture. By now all of the shader is written but its last line. */
class Marked extends Node<'vec4'> {
  constructor(readonly plain:Node<'vec4'>,readonly marked:Node<'vec4'>){super('vec4')}
  override generate(builder:NodeBuilder){
    const written=(node:Node<'vec4'>)=>node.build(builder,'vec4') as string,plain=written(this.plain),read=(builder as unknown as {uniforms:Record<string,{node?:{value?:unknown}}[]>}).uniforms.fragment
    return read.some(({node})=>drawn(node?.value))?written(this.marked):plain
  }
}
/** What a picture of the surfaces holds in place of their light, as `userData.surface` of its texture: the colour of the paint, the way it faces with its finish,
 * or what it sends out by itself. The shaders are the same, so nothing has to be built when somebody asks. */
export const COLOUR=1,SHAPE=2,GLOW=3
/** Or the ray along which it mirrors the street, see `rainlight/walked.ts`. */
export const WAY=4
export const askedWays=outputMode.lessThan(-13.5)
/** The ray of this point, and zero for what mirrors nothing. */
export const mirrorWay=property('vec3','mirrorWay')
const mirrors=new Set<string>()
const keys=new WeakMap<Material,{version:number;key:string}>()
/** Materials with one shader share a name here, as Three builds that only once. */
const nameOf=(material:Material)=>{
  const known=keys.get(material)
  if(known?.version===material.version)return known.key
  const key='isNodeMaterial' in material?material.type+material.customProgramCacheKey():material.uuid
  keys.set(material,{version:material.version,key})
  return key
}
/** Does one of these mirror the street? That is known once its shader is written. */
export const mirrorsStreet=(material:Material|readonly Material[]):boolean=>Array.isArray(material)?material.some(mirrorsStreet):mirrors.has(nameOf(material as Material))
/** The ray of a mirror. It tells whose shader has one. */
export class Mirroring extends Node<'vec3'> {
  constructor(readonly way:Node<'vec3'>){super('vec3')}
  override generate(builder:NodeBuilder){
    const {material,object}=builder as unknown as {material:Material;object?:{material?:Material|Material[]}}
    for(const one of [material,object?.material].flat())if(one)mirrors.add(nameOf(one))
    return this.way.build(builder,'vec3') as string
  }
}
/** A point in a picture of such rays. What is clear and mirrors nothing leaves those behind it. */
const wayHere=(see:boolean)=>vec4(mirrorWay,see?step(.5,abs(mirrorWay.z)):1)
/** In such a picture panes and paint leave out what they mirror. Whoever asks for the surfaces follows the light by itself. */
export const mirroring=select(outputMode.lessThan(-10.5),0,1)
/** Added to the finish of leaves, through which light passes, and the steps in which metal is told. */
export const LEAFY=32,METAL=2
/** The roughness of a pane. Nothing else is as smooth. */
export const GLASS=.01
/** Stands before the metres to a sheet of glass that has something behind it. The depth of the picture is that of what is behind. */
export const SHEET=64
/** The share of light that a sheet of glass keeps. */
const KEEPS=.3
const sheet=(n:Node<'vec3'>)=>vec4(n.xy,positionView.length().add(SHEET).mul(mix(-1,1,step(0,n.z))),1)
/** A sheet of glass before a room, for its `outputNode`. Who asks for shapes gets the one of the glass, whole, and its light goes over what is behind. */
export const sheetOver=(own:Node<'vec4'>,n:Node<'vec3'>)=>
  select(askedWays,wayHere(true),select(outputMode.lessThan(-11.5).and(outputMode.greaterThan(-12.5)),sheet(n),own)) as unknown as Node<'vec4'>
/** Something thin behind a sheet of glass, for its `outputNode`, already dimmed by its alpha. The glass keeps the shape, and this has the colour `paint`. */
export const behindGlass=(own:Node<'vec4'>,paint:Node<'vec3'>)=>
  select(outputMode.greaterThan(-10.5),own,select(outputMode.greaterThan(-11.5),vec4(paint.mul(own.a),own.a),select(outputMode.greaterThan(-12.5),vec4(0),select(askedWays,vec4(0),vec4(0,0,0,own.a))))) as unknown as Node<'vec4'>
/** For a material that paints shade on the ground. As light of its own, such a dark blue lay in a violet patch around the feet in Real light. */
export const paintsShade=<M extends Material>(material:M)=>Object.assign(material,{shades:true})
/** Clear glass, as vehicles and shelters have it. */
const clear=(m:Finish)=>m.transparent&&(m.isMeshStandardNodeMaterial?!m.roughnessNode&&(m.roughness??1)<=.2:!!m.isMeshPhongNodeMaterial&&(m.shininess??0)>1000)
const surfaces=()=>initialLevel.passes>=2
type Finish=NodeMaterial&{emissiveNode?:Node|null;roughness?:number;shininess?:number;isMeshStandardNodeMaterial?:boolean;isMeshPhongNodeMaterial?:boolean;isMeshLambertNodeMaterial?:boolean;
  /** How much of a point is a leaf, and how much is clear glass. */
  translucent?:Node<'float'>;glazed?:Node<'float'>;
  /** How rough a polished floor is that draws its mirror by itself. */
  polish?:Node<'float'>;roughnessNode?:Node|null;
  /** It only paints the shade that something else throws. Who follows the light finds that by itself. */
  shades?:boolean}
/** The shape is the first two parts of the way that a surface faces in the world. The third holds its roughness, METAL times seven steps of metal and LEAFY,
 * below zero where it faces down along Z. It is zero where nothing is known but the light, as for the sky. */
function surfaceOf(material:Finish,drawn:Node<'vec4'>,lit:Node<'vec4'>){
  const solid=!material.fragmentNode&&(material.isMeshStandardNodeMaterial||material.isMeshPhongNodeMaterial||material.isMeshLambertNodeMaterial)
  const see=material.transparent||material.alphaTest>0||material.alphaToCoverage
  return Fn(()=>{
    const out=lit.toVar()
    const surface=()=>{
      if(material.shades){
        out.assign(vec4(0))
        return
      }
      const alpha=solid?diffuseColor.a:drawn.a
      if(!solid){
        out.assign(select(outputMode.lessThan(-12.5),drawn,vec4(0,0,0,see?0:1)))
        return
      }
      if(clear(material)){
        out.assign(select(outputMode.lessThan(-11.5).and(outputMode.greaterThan(-12.5)),sheet(normalWorld),vec4(0,0,0,alpha.min(KEEPS))))
        return
      }
      const metal=material.isMeshStandardNodeMaterial?metalness:float(0)
      const rough=material.isMeshStandardNodeMaterial?roughness:material.isMeshPhongNodeMaterial?sqrt(float(2).div(shininess.add(2))):material.polish??float(1)
      const finish=(material.glazed?mix(rough,GLASS,step(.5,material.glazed)):rough).clamp(GLASS,1).add(metal.clamp(0,1).mul(7).round().mul(METAL)).add(material.translucent?material.translucent.round().mul(LEAFY):0)
      const shape=vec3(normalWorld.xy,finish.mul(mix(-1,1,step(0,normalWorld.z))))
      out.assign(vec4(select(outputMode.lessThan(-12.5),material.emissiveNode||'emissive' in material?emissive:vec3(0),select(outputMode.lessThan(-11.5),shape,diffuseColor.rgb)),alpha))
    }
    if(initialLevel.passes===3)If(askedWays,()=>{out.assign(wayHere(material.transparent))}).ElseIf(outputMode.lessThan(-10.5),surface)
    else If(outputMode.lessThan(-10.5),surface)
    return out
  })()
}
const all=NodeMaterial.prototype,{setupOutput}=all
all.setupOutput=function(builder,colour){
  const lit=marked.call(this,builder,colour)
  return surfaces()?surfaceOf(this as Finish,colour as Node<'vec4'>,lit) as unknown as Node<'vec4'>:lit
}
function marked(this:NodeMaterial,...[builder,colour]:Parameters<typeof setupOutput>):Node<'vec4'>{
  const lit=setupOutput.call(this,builder,colour) as Node<'vec4'>
  if(initialLevel.passes<3||this.fragmentNode||this.transparent||this.alphaTest>0||this.alphaToCoverage)return lit
  return new Marked(lit,vec4(lit.rgb,select(outputMode.lessThan(-1.5).and(lit.a.lessThan(1.5)),lit.a.mul(DRAWN),lit.a))) as unknown as Node<'vec4'>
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
