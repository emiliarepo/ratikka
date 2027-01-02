import {DepthTexture,GreaterEqualCompare,HalfFloatType,LessEqualCompare,LinearFilter,LinearSRGBColorSpace,NearestFilter,NoBlending,NoToneMapping,RenderTarget,RedFormat,RGBAFormat,type Blending,type PerspectiveCamera,type RenderTargetOptions,type Texture} from 'three'
import {NodeMaterial,QuadMesh,type Node,type TextureNode} from 'three/webgpu'
import {Fn,If,abs,cos,dot,float,fract,frameId,int,interleavedGradientNoise,ivec2,length,max,min,mix,screenCoordinate,select,sin,smoothstep,sqrt,step,texture,uv,vec2,vec4} from 'three/tsl'
import {outputMode} from './marks.js'
import type {Display} from './display.js'
import {number} from './nodes.js'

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
/** Half the width of the sun, as metres of soft edge for each metre to what throws the shadow, and the most metres. */
const DISC=.00465,WIDEST=.42
/** How many times as wide as the disc the bright place is that throws the shadows. A veil of cloud blurs it. */
export const blurred=number(1)
/** The most metres of ground along the view that one pixel looks at. */
const REACH=1.5
/** A map of the sun, for places counted from the top. `way` is 1 for depths that grow towards the sun and -1 for others. */
export interface SunMap {depth(at:V2):Node<'float'>;compare(at:V2,depth:Node<'float'>):Node<'float'>;pixels:V2;way:Node<'float'>|number}
/** How a surface lies in a map of the sun: a metre in the map, a metre in its depths, and how much the depth changes along the
 * map, counted from below. `map` turns places into those of the map, and the normal `n` belongs to the same places. */
export function liesIn(map:Node<'mat4'>,n:Node<'vec3'>){
  const column=(i:number)=>(map as unknown as {element(i:number):Node<'vec4'>}).element(i).xyz
  const m=map.mul(vec4(n,0)).xyz.toVar(),size=column(0).mul(column(0)).add(column(1).mul(column(1))).add(column(2).mul(column(2))).toVar()
  const deep=sqrt(size.z).toVar(),facing=m.z.div(deep).toVar(),steep=select(facing.lessThan(0),-1,1).mul(max(abs(facing),.12)).mul(deep)
  return {metre:vec2(sqrt(size.x),sqrt(size.y)),deep,slope:m.xy.div(size.xy).mul(size.z).div(steep).negate().toVar()}
}
/** The piece of level ground behind a pixel, from its middle to its far end, in metres. At 30 m a pixel is a few centimetres
 * wide, but half a metre long. One place of it is either sun or shade, so the sun between leaves came out torn. `from` goes from
 * the eye to the place, `level` is how much its normal `n` points up, and a pixel is `wide` metres for each metre of distance. */
export function underPixel(from:Node<'vec3'>,n:Node<'vec3'>,level:Node<'float'>,wide:Node<'float'>){
  const far=length(from),along=from.sub(n.mul(dot(from,n))),high=abs(dot(from,n)).div(far).max(.02)
  return along.div(length(along).max(.001)).mul(min(far.mul(wide).div(high),REACH)).mul(smoothstep(.75,.95,level)).mul(.5)
}
const turnAt=(at:V2)=>(interleavedGradientNoise as unknown as (at:Node)=>Node<'float'>)(at).mul(Math.PI*2).toVar()
/** The turn of the looks in this pixel. */
const turnHere=()=>turnAt(screenCoordinate.xy)
/** The same, but another one in each picture that the history of Ultra blends with those before. With the same turn in every picture nothing blends, and
 * half shade lies on a car as a woven pattern. Any other picture stands for itself, and there the pattern may not dance. */
export const turnBlended=()=>turnAt(screenCoordinate.xy.add(select(outputMode.lessThan(-1.5),float(frameId.mod(64)).mul(5.588238),0)))
/** Looks `from` to `to` out of `of` around a place, turned from pixel to pixel, each compared at the depth that the surface has there. */
export function looksAround(sun:SunMap,at:Node<'vec3'>,slope:V2,strip?:V2,turn:Node<'float'>=turnHere()){
  const around=(i:number,n:number)=>{
    const angle=turn.add(i*2.399963)
    return vec2(cos(angle),sin(angle)).mul(Math.sqrt((i+.5)/n))
  }
  // Each look also weighs its four nearest texels.
  const z=at.z.add(dot(abs(slope),vec2(1).div(sun.pixels)).mul(float(sun.way as number).mul(.75))).toVar()
  return {around,lit(ring:V2,from:number,to:number,of:number){
    let sum:Node<'float'>=float(0)
    for(let i=from;i<to;i++){
      const off=around(i,of).mul(ring).toVar()
      // Spread over the whole piece in another order than the ring, and by another start in each pixel.
      if(strip)off.addAssign(strip.mul(turn.div(Math.PI*2).add(i*.618034).fract().mul(2).sub(1)))
      sum=sum.add(sun.compare(at.xy.add(off),z.add(dot(slope,off))))
    }
    return sum
  }}
}
/** The share of the sun that reaches a place on Ultra. A shadow is sharp at the foot of a post and soft where the shadow of a roof
 * ends, so look what stands nearest to the sun: at the place itself and at four around it. They read the map that is compared
 * after, as a map of their own would take the last picture that some materials have room for. `under` is the piece from
 * `underPixel`, and `strip` the same in the map, counted from below. The materials and the last picture both ask here: when the last picture took
 * the sun by one sharp look, the sun between leaves got a dark middle and a bright rim under a cloud. `turn` is `turnBlended` in a material: the last
 * picture comes after the history, so there it stays. */
export function softShade(sun:SunMap,at:Node<'vec3'>,{metre,deep,slope}:ReturnType<typeof liesIn>,under:Node<'vec3'>,strip:V2,turn?:Node<'float'>){
  // The map is read from the top, and the slope counts from below. A wide edge shows that on every wall.
  const down=vec2(1,-1),{around,lit}=looksAround(sun,at,slope.mul(down).toVar(),strip.mul(down).toVar(),turn),way=float(sun.way as number)
  let nearest=sun.depth(at.xy).mul(way)
  for(let i=0;i<4;i++)nearest=max(nearest,sun.depth(at.xy.add(around(i,4).mul(metre).mul(WIDEST))).mul(way))
  const spread=nearest.sub(at.z.mul(way)).div(deep).clamp(0,WIDEST/DISC).mul(DISC).mul(blurred).min(WIDEST*2).toVar()
  // Not below the width of a texel, or the steps of the map show.
  const ring=max(spread.mul(metre),vec2(1).div(sun.pixels).mul(.7)).toVar()
  return Fn(()=>{
    const some=lit(ring,0,5,9).div(5).toVar()
    // Only a wide edge or a long piece of ground needs more looks, and never where all five already agree in open sun or deep shadow.
    const edge=some.greaterThan(.001).and(some.lessThan(.999))
    If(edge.and(spread.greaterThan(.05).or(length(under).greaterThan(.05))).or(spread.greaterThan(.12).and(some.lessThan(.999))),()=>{some.assign(mix(lit(ring,5,9,9).div(4),some,5/9))})
    return some
  })()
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
