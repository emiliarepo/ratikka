import {Color,NeutralToneMapping,PCFShadowMap,type Material} from 'three'
import {MeshBasicNodeMaterial,WebGPURenderer,type Node,type NodeBuilder} from 'three/webgpu'
import {color,float} from 'three/tsl'
import {paintOnlyFor} from '../view/drawn.js'

/** A `ShaderMaterial` holds GLSL, which WebGPU cannot read. Until it is ported
 * it draws in the flat colour of `userData.plain`, or not at all without one. */
class PlainMaterial extends MeshBasicNodeMaterial {
  override setup(builder:NodeBuilder){
    const plain:unknown=this.userData.plain
    if(plain instanceof Color)this.colorNode=color(plain)
    else this.maskNode=float(0).greaterThan(1)
    super.setup(builder)
  }
}

interface ShadowNodes {colorNode:Node|null;depthNode:Node|null;positionNode:Node|null}
interface Internals {_nodes:{nodeFrame:{update():void}};_textures:{updateTexture:(...args:unknown[])=>unknown}}

/** The renderer of the game. WebGPU where the browser has it, WebGL 2 otherwise. */
export class Display extends WebGPURenderer {
  /** `autoUpdate` and `needsUpdate` pace the sun map, see view/shadows.ts. */
  declare shadowMap:WebGPURenderer['shadowMap']&{autoUpdate:boolean;needsUpdate:boolean}
  /** What the graphics driver has complained about, oldest first. */
  readonly faults:string[]=[]
  /** Called once when the graphics device is gone. It does not come back. */
  lost:(()=>void)|undefined
  private gone=false

  constructor(canvas:HTMLCanvasElement,forceWebGL:boolean){
    super({canvas,forceWebGL,antialias:true,alpha:false,reversedDepthBuffer:true,
      powerPreference:'high-performance',trackTimestamp:new URLSearchParams(location.search).has('gputime')})
    this.info.autoReset=false
    this.toneMapping=NeutralToneMapping
    Object.assign(this.shadowMap,{enabled:true,type:PCFShadowMap,autoUpdate:true,needsUpdate:false})
    this.library.addMaterial(PlainMaterial,'ShaderMaterial')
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
    const {faults,domElement}=this
    return {getError:()=>faults.length,isContextLost:()=>this.gone,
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
  const {_textures}=display as unknown as Internals
  _textures.updateTexture=paintOnlyFor(_textures.updateTexture.bind(_textures))
  return display
}

/** GLSL is left behind in these: a hook is ignored and the plain material drawn. */
export const holdsGLSL=(material:Material)=>material.type==='ShaderMaterial'||Object.hasOwn(material,'onBeforeCompile')
