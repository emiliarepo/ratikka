import {DepthTexture,GreaterEqualCompare,HalfFloatType,LessEqualCompare,LinearFilter,LinearSRGBColorSpace,NearestFilter,NoBlending,NoToneMapping,RenderTarget,RedFormat,RGBAFormat,type Blending,type PerspectiveCamera,type RenderTargetOptions,type Texture} from 'three'
import {NodeMaterial,QuadMesh,type Node,type TextureNode} from 'three/webgpu'
import {cos,float,fract,int,ivec2,max,min,select,sin,smoothstep,sqrt,step,texture,uv,vec2,vec4} from 'three/tsl'
import type {Display} from './display.js'

type V2=Node<'vec2'>
/** Place on a screen-sized pass, from the lower left corner. Three counts from the upper one. */
export const place=vec2(uv().x,float(1).sub(uv().y))
/** Read a rendered picture at a place counted from the lower left corner. */
export const look=(map:TextureNode,at:V2)=>map.sample(vec2(at.x,float(1).sub(at.y))).level(float(0)) as unknown as Node<'vec4'>
/** The nearest pixel of a picture of `size` pixels, also of one that has no filter or several samples. */
export const pick=(map:TextureNode,at:V2,size:V2)=>
  map.load(ivec2(vec2(at.x,float(1).sub(at.y)).mul(size).clamp(vec2(0),size.sub(1)))) as unknown as Node<'vec4'>
/** Share of the light that passes a depth map, for a place in the light's clip space. */
export const passes=(map:TextureNode,at:Node<'vec3'>)=>
  map.sample(vec2(at.x,float(1).sub(at.y))).compare(at.z) as unknown as Node<'float'>
/** How much of the detailed sun map counts at a place in it, from 1 to 0 at its edge. Over the last thirteen metres of its 152 it hands over to the map of
 * the distance. Whoever asks one of the two goes by this, or the shade changes in a straight line across the street. */
export const inDetail=(at:Node<'vec3'>,wide:Node<'float'>|number=.085)=>{
  const rim=min(at,at.oneMinus()).toVar()
  return smoothstep(0,wide,min(min(rim.x,rim.y),rim.z))
}
/** The sun and the glow around it, as metres of soft edge for each metre from what throws the shadow, and the most metres. */
const GLOW=.05,SOFT=6
/** Another place for each step `i` along a view, spread evenly over a disc of `SOFT` metres. */
export const besides=(i:Node<'float'>)=>vec2(cos(i.mul(2.399963)),sin(i.mul(2.399963))).mul(sqrt(fract(i.mul(.754878))).mul(SOFT))
/** Whether the sun reaches a place in the air, or one up to `aside` metres beside it: the further away what stands before the
 * sun, the further. Many steps along a view together see a tower's soft shadow and a twig's sharp one. `metre` is the size of a
 * metre in the map, below 0 for a depth that grows away from the sun. Only WebGPU can read the depth of such a map. */
export const softSun=(map:TextureNode,at:Node<'vec3'>,metre:Node<'vec3'>,aside:Node<'vec2'>)=>{
  const size=vec2(map.size(int(0) as unknown as Node) as unknown as Node<'vec2'>).toVar(),off=aside.mul(metre.xy).toVar()
  const gap=(q:Node<'vec2'>)=>pick(map,q,size).r.sub(at.z).div(metre.z)
  const here=gap(at.xy).toVar(),far=max(select(here.greaterThan(0),here,gap(at.xy.add(off))),0)
  return step(gap(at.xy.add(off.mul(min(1,far.mul(GLOW/SOFT))))),0)
}
/** The map of a light, of which only the depth is read. An empty one also stands in where no map
 * exists yet. The depth has to belong to its target: it then follows the size of the target, and
 * does not get the several samples of the canvas, which no shader can compare. */
export function lightMap({reversedDepthBuffer}:{reversedDepthBuffer?:boolean}){
  const depthTexture=new DepthTexture(1,1)
  depthTexture.compareFunction=reversedDepthBuffer?GreaterEqualCompare:LessEqualCompare
  depthTexture.minFilter=depthTexture.magFilter=LinearFilter
  return Object.assign(new RenderTarget(1,1,{format:RedFormat,depthTexture}),{depthTexture})
}
/** Draws anything into such a map. The same kind of material as Three's own sun map, so that all share their shaders. */
export const shadowPaint=()=>Object.assign(new NodeMaterial(),{name:'ShadowMaterial',colorNode:vec4(0,0,0,1),isShadowPassMaterial:true,blending:NoBlending,fog:false})
export const pictureNode=(map:Texture)=>texture(map) as TextureNode

/** A place for the scene to be drawn into. Three builds the shaders of the whole
 * scene again for every other format, colour space, sample count or kind of depth. All pictures of
 * the scene therefore look alike, down to the picture that Three itself makes when
 * it draws straight to the screen. The samples are gone after each drawing, so what
 * draws on top of an earlier one has to ask for `storeMultisampledColorBuffer`.
 * Without a depth texture of its own, the depth samples are discarded too. */
export const scenePicture=(w:number,h:number,options:RenderTargetOptions={})=>{
  const discardDepth=options.depthTexture?{}:{storeMultisampledDepthBuffer:false,storeMultisampledStencilBuffer:false,resolveDepthBuffer:false}
  return new RenderTarget(w,h,{type:HalfFloatType,format:RGBAFormat,samples:4,colorSpace:LinearSRGBColorSpace,generateMipmaps:false,storeMultisampledColorBuffer:false,...discardDepth,...options})
}
/** A picture made by a pass. */
export const passPicture=(options:RenderTargetOptions={})=>
  new RenderTarget(1,1,{type:HalfFloatType,depthBuffer:false,...options})
/** One number for each pixel, at full precision. */
export const numberPicture=(options:RenderTargetOptions)=>
  passPicture({minFilter:NearestFilter,magFilter:NearestFilter,...options})

/** One triangle over a whole picture. */
export class Pass {
  readonly material=new NodeMaterial()
  private readonly quad=new QuadMesh(this.material)
  constructor(name:string,colour:Node<'vec4'>,blending:Blending=NoBlending){
    this.quad.name=this.material.name=name
    Object.assign(this.material,{fragmentNode:colour,depthTest:false,depthWrite:false,fog:false,lights:false,blending})
  }
  draw(display:Display,target:RenderTarget|null){
    display.setRenderTarget(target)
    this.quad.render(display)
  }
  /** The last pass. It does the tones and colours of the screen itself. */
  finish(display:Display){
    const {toneMapping,outputColorSpace}=display
    display.toneMapping=NoToneMapping
    display.outputColorSpace='srgb-linear'
    try{this.draw(display,null)}
    finally{Object.assign(display,{toneMapping,outputColorSpace})}
  }
  dispose(){this.material.dispose()}
}

/** What turns depth into metres along the view axis, `x/(depth+y)`, for any
 * projection of a camera that the display has drawn with. */
export function metresOf(camera:PerspectiveCamera,out:{x:number;y:number}){
  const [,,,,,,,,,,a,,,,b]=camera.projectionMatrix.elements
  // Without control over clip space WebGL 2 stores half of -1 to 1.
  const half=camera.coordinateSystem===2000&&!camera.reversedDepth
  out.x=half?b/2:b
  out.y=half?(a-1)/2:a
}
export const depthOf=(target:RenderTarget)=>pictureNode(target.depthTexture as DepthTexture)
