import {Color,NeutralToneMapping,PCFShadowMap,type BufferAttribute,type Material,type Object3D,type OrthographicCamera,type PerspectiveCamera,type Texture} from 'three'
import {MeshBasicNodeMaterial,WebGPURenderer,type Node,type NodeBuilder} from 'three/webgpu'
import {Fn,color,float,max,min,renderGroup,renderOutput,screenUV,select,sqrt,texture,toneMappingExposure,uniform,vec4} from 'three/tsl'
import {editionOf} from './nodes.js'
import {paintOnlyFor} from '../view/drawn.js'

/** A `ShaderMaterial` holds GLSL, which WebGPU cannot read. Until it is ported
 * it draws in the flat colour of `userData.plain`, or not at all without one. */
class PlainMaterial extends MeshBasicNodeMaterial {
  override setup(builder:NodeBuilder){
    const plain:unknown=this.userData.plain
    if(plain instanceof Color)this.colorNode=color(plain)
    // One point instead of an empty mask: drivers reject a shader that draws nothing.
    else this.vertexNode=vec4(0,0,0,1)
    super.setup(builder)
  }
}

/** The colour that Three's neutral tone mapping turns into `wanted`. The brightest
 * white stops at .97, or the edges of a sign would outshine what is around it. */
const beforeToneMapping=Fn(([wanted]:[Node<'vec3'>])=>{
  const peak=max(wanted.r,max(max(wanted.g,wanted.b),1e-5)).toVar()
  const open=select(peak.lessThan(.76),peak,float(.0576).div(float(1).sub(min(peak,float(.97)))).add(.52)) as unknown as Node<'float'>
  const c=wanted.mul(open.div(peak)).toVar(),low=min(c.r,min(c.g,c.b)).toVar()
  return c.add(select(low.lessThan(.04),sqrt(max(low,0).div(6.25)).sub(low),float(.04))).div(toneMappingExposure as unknown as Node<'float'>)
})

/** Is Three about to map the tones of this very picture? */
const straight=uniform(0,'float').setGroup(renderGroup).onRenderUpdate(({renderer})=>
  renderer?.getRenderTarget()&&'isPostProcessingRenderTarget' in renderer.getRenderTarget()!?1:0)

/** Three maps the tones of the finished picture, and so forgets `toneMapped=false`.
 * Screens and signs keep their colours this way. Pictures for src/optics and
 * mirrors get the plain colour. */
class SignMaterial extends MeshBasicNodeMaterial {
  override setupOutput(builder:NodeBuilder,output:Node<'vec4'>){
    const lit=super.setupOutput(builder,output) as Node<'vec4'>
    return this.toneMapped?lit:vec4(select(straight.greaterThan(.5),beforeToneMapping(lit.rgb),lit.rgb),lit.a)
  }
}

interface ShadowNodes {colorNode:Node|null;depthNode:Node|null;positionNode:Node|null}
interface Internals {_updateCamera(camera:PerspectiveCamera|OrthographicCamera,xr:boolean):void
  _nodes:{nodeFrame:{update():void};needsRefresh(drawn:Drawn):number;getOutputNode(picture:Texture):Node};_textures:{updateTexture:(...args:unknown[])=>unknown}
  backend:{gl?:WebGL2RenderingContext;createNodeBuilder(...args:unknown[]):Types}}
interface Drawn {object:Object3D&{material?:Material|Material[]};material:Material;getMonitor():{hasNode:boolean}}
interface Types {getTypeFromAttribute(attribute:BufferAttribute):string;getTypeFromLength(length:number):string}

/** The renderer of the game. WebGPU where the browser has it, WebGL 2 otherwise. */
export class Display extends WebGPURenderer {
  /** `autoUpdate` and `needsUpdate` pace the sun map, see view/shadows.ts. */
  declare shadowMap:WebGPURenderer['shadowMap']&{autoUpdate:boolean;needsUpdate:boolean}
  /** What the graphics driver has complained about, oldest first. */
  readonly faults:string[]=[]
  /** Called once when the graphics device is gone. It does not come back. */
  lost:(()=>void)|undefined
  private gone=false
  private epoch=0

  constructor(canvas:HTMLCanvasElement,forceWebGL:boolean){
    super({canvas,forceWebGL,antialias:true,alpha:false,reversedDepthBuffer:true,
      powerPreference:'high-performance',trackTimestamp:new URLSearchParams(location.search).has('gputime')})
    this.info.autoReset=false
    this.toneMapping=NeutralToneMapping
    Object.assign(this.shadowMap,{enabled:true,type:PCFShadowMap,autoUpdate:true,needsUpdate:false})
    this.library.addMaterial(PlainMaterial,'ShaderMaterial')
    this.library.materialNodes.set('MeshBasicMaterial',SignMaterial)
    const complain=this.onError,gone=this.onDeviceLost
    this.onError=fault=>{
      this.faults.push(typeof fault==='string'?fault:JSON.stringify(fault))
      complain.call(this,fault)
    }
    this.onDeviceLost=info=>{
      gone.call(this,info)
      this.gone=true
      const {lost}=this
      this.lost=undefined
      lost?.()
    }
  }
  /** `WebGPU` or `WebGL 2`, known once `init` is done. */
  get api(){return 'isWebGPUBackend' in this.backend?'WebGPU':'WebGL 2'}
  /** The few questions that the checks in qa/ ask of a WebGL context. */
  get health(){
    const {faults,domElement}=this,{gl}=(this as unknown as Internals).backend
    return {getError:()=>faults.length||(gl?.getError()??0),isContextLost:()=>this.gone,
      get drawingBufferWidth(){return domElement.width},get drawingBufferHeight(){return domElement.height}}
  }
  /** Give the graphics memory back at once, while the page closes. The renderer's
   * own `dispose` waits for a promise first, and by then the page may be gone. */
  close(){
    this.lost=undefined
    this.gone=true
    const {backend}=this as unknown as {backend:{device?:GPUDevice;gl?:WebGL2RenderingContext}}
    backend.device?.destroy()
    backend.gl?.flush()
    backend.gl?.getExtension('WEBGL_lose_context')?.loseContext()
  }
  /** Three colours every shadow to find holes in it, with the whole paint of a
   * house. Only what can have holes needs that. */
  _getShadowNodes(material:Material):ShadowNodes{
    const nodes=(super['_getShadowNodes' as never] as (m:Material)=>ShadowNodes).call(this,material)
    const {maskNode,maskShadowNode}=material as Partial<Record<'maskNode'|'maskShadowNode',Node|null>>
    return material.alphaTest||maskNode||maskShadowNode?nodes:{...nodes,colorNode:null}
  }
  /** Give a camera the clip space of this renderer before its first picture, for
   * code that reads its projection earlier. */
  adopt(camera:PerspectiveCamera|OrthographicCamera){(this as unknown as Internals)._updateCamera(camera,false)}
  /** Look up the textures of everything again when it is next drawn. Three skips
   * what has not changed, even when a texture that all share was made anew. */
  rebind(){this.epoch++}
  /** For `createDisplay`: heed `rebind` and `steady`, and paint pictures only for an upload. */
  adjust(){
    const {_nodes,_textures,backend}=this as unknown as Internals,{needsRefresh}=_nodes,seen=new WeakMap<Drawn,number>(),all=2
    _nodes.needsRefresh=drawn=>{
      const {object,material}=drawn,own='isShadowPassMaterial' in material&&object.material&&!Array.isArray(object.material)?object.material:material
      const edition=editionOf(own)
      // Three takes any node for one that changes with every object and frame.
      if(edition!==undefined)drawn.getMonitor().hasNode=false
      const need=needsRefresh.call(_nodes,drawn),now=this.epoch+(edition??0)
      if((seen.get(drawn)??0)===now)return need
      seen.set(drawn,now)
      return all
    }
    // The canvas is opaque. Three would divide the colours by the alpha, which
    // leaves use as a mark and which glass in front of them then changes.
    _nodes.getOutputNode=picture=>renderOutput(vec4(texture(picture,screenUV).rgb,1),this.toneMapping,this.currentColorSpace)
    _textures.updateTexture=paintOnlyFor(_textures.updateTexture.bind(_textures))
    if(!backend.gl)return
    // The shader of the fallback expects whole numbers from bytes and shorts,
    // but three binds them as decimals. The driver then draws nothing.
    const {createNodeBuilder}=backend
    backend.createNodeBuilder=(...args)=>{
      const builder=createNodeBuilder.apply(backend,args),{getTypeFromAttribute}=builder
      builder.getTypeFromAttribute=attribute=>[Int32Array,Uint32Array].some(kind=>attribute.array instanceof kind)?
        getTypeFromAttribute.call(builder,attribute):builder.getTypeFromLength(attribute.itemSize)
      return builder
    }
  }
  /** Three counts a frame per animation callback and updates per-frame nodes
   * once in it. Films and checks draw several frames in one callback. */
  beginFrame(){
    this.info.reset();
    (this as unknown as Internals)._nodes.nodeFrame.update()
  }
}

/** Add `?webgl` to the address to try the WebGL 2 fallback. */
export async function createDisplay(canvas:HTMLCanvasElement,lost?:()=>void){
  const display=new Display(canvas,new URLSearchParams(location.search).has('webgl'))
  display.lost=lost
  await display.init()
  display.adjust()
  return display
}

/** GLSL is left behind in these: a hook is ignored and the plain material drawn.
 * The renderer calls `onBeforeRender` of objects only, never of materials. */
export const holdsGLSL=(material:Material)=>material.type==='ShaderMaterial'||Object.hasOwn(material,'onBeforeCompile')
  ||Object.hasOwn(material,'onBeforeRender')
