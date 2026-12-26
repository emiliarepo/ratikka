import {initialLevel,limitedMemory} from '../levels.js'
import {Surroundings} from './surroundings.js'
import {LampLighting,Lamplight} from './lamplight.js'
import {Color,CustomToneMapping,Group,NeutralToneMapping,PCFShadowMap,type ArrayCamera,type BufferAttribute,type Camera,type Material,type Object3D,type OrthographicCamera,type PerspectiveCamera,type RenderTarget,type Scene,type Texture} from 'three'
import {MeshBasicNodeMaterial,QuadMesh,StandardDrawingPipeline,WebGPURenderer,type Node,type NodeBuilder} from 'three/webgpu'
import {Fn,color,float,max,min,renderGroup,renderOutput,screenUV,select,sqrt,texture,toneMappingExposure,uniform,vec4} from 'three/tsl'
import {forgetWithShape,type Records} from './forget.js'
import {watchLeaving,type Part} from './leaving.js'
import {drawMoved,type Steps} from './moved.js'
import {tally} from './tally.js'
import {Idle,type Shapes} from './idle.js'
import {keepNarrow,sendWithoutWaiting,uploadChanges,type Uploads,type Widening} from './uploads.js'
import {beforeFilm} from '../film.js'
import {shrinkWithoutBundles,type Shrinker} from './mipmaps.js'
import {editionOf} from './nodes.js'
import {avoidsWebGPU,askForDevice,buildFew,noticeDeath} from './device.js'
import {Recorder,type Drawn as Draw,type Host,type Item} from './record.js'
import {paintOnlyFor} from '../drawn.js'
import {nearView} from './precise.js'
import {staticBoundsOf} from './still.js'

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
 * Screens and signs keep their colours this way. Pictures for src/render/optics and
 * mirrors get the plain colour. */
class SignMaterial extends MeshBasicNodeMaterial {
  override setupOutput(builder:NodeBuilder,output:Node<'vec4'>){
    const lit=super.setupOutput(builder,output) as Node<'vec4'>
    return this.toneMapped?lit:vec4(select(straight.greaterThan(.5),(builder.renderer.toneMapping===CustomToneMapping?beforeFilm:beforeToneMapping)(lit.rgb),lit.rgb),lit.a)
  }
}

interface ShadowNodes {colorNode:Node|null;depthNode:Node|null;positionNode:Node|null}
interface Internals {_updateCamera(camera:PerspectiveCamera|OrthographicCamera,xr:boolean):void
  _pipelines:{isReady(drawn:Drawn&{pipeline:object}):boolean;get(drawn:object):{pipeline?:object}}
  _nodes:{nodeFrame:{update():void};needsRefresh(drawn:Drawn):number;getOutputNode(picture:Texture):Node;getForRenderAsync(drawn:unknown,rest?:()=>void):Promise<unknown>};_textures:{get(map:Texture):{version?:number};updateTexture:(...args:unknown[])=>unknown}
  backend:{get(of:object):{error?:boolean};device?:GPUDevice;gl?:WebGL2RenderingContext;textureUtils:{_getPassUtils():Shrinker};createNodeBuilder(...args:unknown[]):Types
    createRenderPipeline(drawn:{pipeline:object},links:Promise<unknown>[]|null):void;destroyPipeline(pipeline:object):void}}
interface Drawn {object:Object3D&{material?:Material|Material[]};material:Material;getMonitor():{hasNode:boolean}}
/** The name of a shape for the session report, or of what it belongs to. */
function nameOf({object,material}:Drawn){
  let named:Object3D|null=object
  while(named&&!named.name)named=named.parent
  return [named?.name??object.type,material.name].filter(Boolean).join(' / ')
}
interface Types {getTypeFromAttribute(attribute:BufferAttribute):string;getTypeFromLength(length:number):string}

/** Three asks in every frame whether a program is linked. It would never hear about
 * one that was deleted in between, as when its tile has gone, and wait for ever. */
export function keepWhileLinking(backend:Pick<Internals['backend'],'createRenderPipeline'|'destroyPipeline'>){
  const {createRenderPipeline,destroyPipeline}=backend,linking=new WeakMap<object,Promise<unknown>>()
  backend.createRenderPipeline=(drawn,links)=>{
    const own:Promise<unknown>[]=[],{pipeline}=drawn
    createRenderPipeline.call(backend,drawn,links&&own)
    if(!own.length)return
    links?.push(...own)
    linking.set(pipeline,Promise.all(own).finally(()=>linking.delete(pipeline)))
  }
  backend.destroyPipeline=pipeline=>{
    const destroy=()=>destroyPipeline.call(backend,pipeline),link=linking.get(pipeline)
    if(link)void link.then(destroy)
    else destroy()
  }
}

const POWER='high-performance'

/** Shapes on their way to the graphics card. */
export interface Order {
  readonly done:boolean
  /** This shape was given up before the order was done, so its shader may not be there. */
  dropped(shape:Object3D):boolean
}

const shadowMasks=new WeakMap<Node,Node>()

/** Leaves out objects that a depth pass cannot draw before Three tests them
 * against the camera frustum or adds them to the render list, and skips whole
 * frozen static containers whose combined sphere lies outside the frustum or
 * whose branch is known to hold no matching casters. */
class FilteringPipeline extends StandardDrawingPipeline {
  keep:((object:Object3D)=>boolean)|null=null
  skipBranch:((object:Object3D)=>boolean)|null=null
  override project(object:Object3D,camera:Camera,groupOrder:number,renderList:unknown,clippingContext:Parameters<StandardDrawingPipeline['project']>[4]){
    if(!object.visible)return
    if(this.skipBranch?.(object))return
    if(this._bundleDepth===0&&object.frustumCulled&&!(camera as ArrayCamera).isArrayCamera){
      const sphere=staticBoundsOf(object)
      if(sphere&&!this._frustum.intersectsSphere(sphere))return
    }
    super.project(object,camera,groupOrder,renderList,clippingContext)
  }
  override isCulled(object:Object3D,camera:Camera){
    if(this.keep&&!this.keep(object))return true
    return super.isCulled(object,camera)
  }
}

/** The renderer of the game. WebGPU where the browser has it, WebGL 2 otherwise. */
export class Display extends WebGPURenderer {
  /** `autoUpdate` and `needsUpdate` pace the sun map, see render/shadows.ts. */
  declare shadowMap:WebGPURenderer['shadowMap']&{autoUpdate:boolean;needsUpdate:boolean}
  /** What the graphics driver has complained about, oldest first. */
  readonly faults:string[]=[]
  /** Called once when the graphics device is gone. It does not come back. */
  lost:((why:string,api:Display['api'])=>void)|undefined
  /** Lights the street with its lamps. */
  lamps:Lamplight|undefined
  /** Light from all around, in place of an even light from above. */
  surroundings:Surroundings|undefined
  /** Told about each complaint of the graphics card. */
  complained:((what:string)=>void)|undefined
  /** Repeats the draws of what stands still. Only WebGPU can. */
  recorder:Recorder|undefined
  /** Leaves out what Three need not do for a shape that only moved. */
  moved:ReturnType<typeof drawMoved>|undefined
  /** Takes off the graphics card what has not been drawn for a while. Only on phones. */
  idle:Idle|undefined
  /** What the frames ask of the graphics chip. */
  tally:ReturnType<typeof tally>|undefined
  /** Whether what moves is drawn into the shadow map in one pass, or in the usual two steps. Only while they are compared. */
  shadowTurns:{one:boolean}|undefined
  /** Shapes that this frame left out because their shader was still being built. Three says nothing about them. */
  missed=0
  /** Those of them that are a part of the player's own vehicle, which `own` names. */
  missedOwn=0
  own:((shape:Object3D)=>boolean)|undefined
  /** Names what no frame may leave out. If its shader is still being built, the frame waits for it. */
  urgent:((shape:Object3D)=>boolean)|undefined
  /** Frames must not wait for a shader now. A shape without one is left out, and `missed` counts it. */
  patient=false
  /** What is drawn once and kept, such as a shadow map. It is drawn `again` when a picture from `together` had holes, as it
   * may have them too. Some of it takes several pictures, and until then it is not `whole`. */
  kept:{again():void;whole():boolean}|undefined
  /** Goes up with every shader that is ordered and every one that arrives, whoever asked for it. */
  progress=0
  /** The shapes that this frame built a shader for. On a phone, one can take a second. */
  readonly built:string[]=[]
  /** Whether `together` orders all shaders at once. A phone may not hold so many, and draws as usual there. */
  gathers=true
  private gathered:Promise<unknown>[]|undefined
  private gone=false
  private epoch=0
  private orders:Promise<unknown>=Promise.resolve()
  private forgetShape:((shape:Part)=>void)|undefined
  private before:[RenderTarget|null,number,number]|undefined
  private readonly culling=new FilteringPipeline()

  /** Draws with WebGPU on `device`, and with WebGL 2 without one. */
  constructor(canvas:HTMLCanvasElement,device?:GPUDevice){
    super({canvas,device,forceWebGL:!device,antialias:true,alpha:false,reversedDepthBuffer:true,
      powerPreference:POWER,trackTimestamp:new URLSearchParams(location.search).has('gputime')})
    this.drawingPipeline=this.culling
    this.info.autoReset=false
    this.toneMapping=NeutralToneMapping
    Object.assign(this.shadowMap,{enabled:true,type:PCFShadowMap,autoUpdate:true,needsUpdate:false})
    Object.assign(this.contextNode.value as object,{modelViewMatrix:nearView})
    this.library.addMaterial(PlainMaterial,'ShaderMaterial')
    this.library.materialNodes.set('MeshBasicMaterial',SignMaterial)
    const complain=this.onError,gone=this.onDeviceLost
    this.onError=fault=>{
      const what=typeof fault==='string'?fault:JSON.stringify(fault)
      this.faults.push(what)
      this.complained?.(what)
      complain.call(this,fault)
    }
    this.onDeviceLost=info=>{
      gone.call(this,info)
      this.gone=true
      const {lost}=this
      this.lost=undefined
      lost?.([info.reason,info.message].filter(Boolean).join(': ')||'no reason given',this.api)
    }
    if(device)noticeDeath(device,message=>{if(!this.gone)this.onDeviceLost({api:'WebGPU',message,reason:null,originalEvent:null})})
  }
  /** `WebGPU` or `WebGL 2`, known once `init` is done. */
  get api(){return 'isWebGPUBackend' in this.backend?'WebGPU':'WebGL 2'}
  /** The few questions that the checks in qa/ ask of a WebGL context. */
  get health(){
    const {faults,domElement}=this,{gl}=(this as unknown as Internals).backend
    return {getError:()=>faults.length||(gl?.getError()??0),isContextLost:()=>this.gone,
      get drawingBufferWidth(){return domElement.width},get drawingBufferHeight(){return domElement.height}}
  }
  /** Wait until the graphics card has drawn all that it was given. The fallback cannot say. */
  async drawn(){await (this as unknown as {backend:{device?:GPUDevice}}).backend.device?.queue.onSubmittedWorkDone()}
  /** Skip objects that fail `keep` before Three's frustum test during `draw`, and skip whole subtrees where `skipBranch` holds. */
  withKeep<T>(keep:(object:Object3D)=>boolean,draw:()=>T,skipBranch?:(object:Object3D)=>boolean){
    const previous=this.culling.keep,previousSkip=this.culling.skipBranch
    this.culling.keep=keep
    this.culling.skipBranch=skipBranch??null
    try{return draw()}
    finally{
      this.culling.keep=previous
      this.culling.skipBranch=previousSkip
    }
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
   * house. Only what tests alpha or transmits light needs that; a mask node alone
   * only needs its own discard. */
  _getShadowNodes(material:Material):ShadowNodes{
    const nodes=(super['_getShadowNodes' as never] as (m:Material)=>ShadowNodes).call(this,material)
    const {maskNode,maskShadowNode,castShadowNode,alphaTestNode}=material as Partial<Record<'maskNode'|'maskShadowNode'|'castShadowNode'|'alphaTestNode',Node|null>>
    if(material.alphaTest||alphaTestNode||castShadowNode)return nodes
    const mask=maskShadowNode??maskNode
    if(!mask)return {...nodes,colorNode:null}
    let colorNode=shadowMasks.get(mask)
    if(!colorNode){
      const solid=vec4(0,0,0,1)
      colorNode=Fn(()=>{
        (mask as unknown as {not():{discard():void}}).not().discard()
        return solid
      })()
      shadowMasks.set(mask,colorNode)
    }
    return {...nodes,colorNode}
  }
  /** The four samples of a pixel are of no use once they are mixed. Three then need not write them
   * out, and a browser that knows of temporary pictures gives them no memory on a phone. */
  _getFrameBufferTarget():RenderTarget|null{
    const target=(super['_getFrameBufferTarget' as never] as ()=>RenderTarget|null).call(this)
    return target&&Object.assign(target,{storeMultisampledColorBuffer:false,storeMultisampledDepthBuffer:false,storeMultisampledStencilBuffer:false,resolveDepthBuffer:false})
  }
  /** The last pass covers the whole canvas and needs no depth. Three would load the old colours
   * and depth first and store the depth again, which a phone pays for in every picture. */
  _renderScene(scene:Scene|QuadMesh,camera:Camera,buffered=true){
    const draw=()=>{(super['_renderScene' as never] as Display['_renderScene']).call(this,scene,camera,buffered)}
    if(!(scene instanceof QuadMesh)||this.getRenderTarget()||this.getOutputRenderTarget()||buffered&&this.needsFrameBufferTarget)return draw()
    const {depth,stencil,autoClear}=this
    Object.assign(this,{depth:false,stencil:false,autoClear:true})
    try{draw()}
    finally{Object.assign(this,{depth,stencil,autoClear})}
  }
  /** Three draws one sorted list here, opaque or not. */
  _renderObjects(list:readonly Item[],camera:Camera,scene:Scene,lights:object,pass:string|null=null){
    const direct=(items:readonly Item[])=>{(super['_renderObjects' as never] as Display['_renderObjects']).call(this,items,camera,scene,lights,pass)}
    this.idle?.drawn(list)
    if(this.recorder&&!pass)this.recorder.draw(list,camera,scene,lights,direct)
    else direct(list)
  }
  /** Give the picture that the canvas is made from back to the graphics card. The next frame makes it anew. */
  letGo(){
    for(const target of (this as unknown as {_frameBufferTargets:Map<object,RenderTarget>})._frameBufferTargets.values())target.dispose()
    this.rebind()
  }
  /** Give a camera the clip space of this renderer before its first picture, for
   * code that reads its projection earlier. */
  adopt(camera:PerspectiveCamera|OrthographicCamera){(this as unknown as Internals)._updateCamera(camera,false)}
  /** Is this picture on the graphics card as it is now? */
  holds(map:Texture){return (this as unknown as Internals)._textures.get(map).version===map.version}
  /** Draw a picture that nobody sees yet, and order every shader that it lacks at the same time. The usual way builds them one
   * after the other. The picture leaves out what waits, even if it is `urgent`, and `missed` counts it. Says, once all are
   * there, whether the next picture will show more. */
  async together(draw:()=>void){
    if(!this.gathers){draw();return false}
    const links=this.gathered=[] as Promise<unknown>[]
    try{draw()}finally{this.gathered=undefined}
    const holes=links.length>0||this.missed>0
    if(holes)this.kept?.again()
    await Promise.all(links)
    return holes||this.kept?.whole()===false
  }
  /** Wait for a turn to call `compileAsync`. Two at once would mix up their state inside Three. */
  alone<T>(build:()=>Promise<T>){
    const turn=this.orders.then(build)
    this.orders=turn.catch(()=>{})
    return turn
  }
  /** Build the shaders of these shapes and upload all they need, for a camera and
   * target of `scene`. They may be out of view, and what hangs below them is left
   * out. Frames go on in between, and one order is filled at a time. */
  ahead(scene:Scene,view:Camera,shapes:readonly Object3D[],target:RenderTarget|null):Order{
    // A street can be left while its order waits.
    const left=watchLeaving(shapes),order={done:false,dropped:left.dropped}
    void this.alone(async()=>{
      // Three keeps `target` set over several steps of a promise. In a turn of its own,
      // nobody who waits for something else can draw a frame into it in between.
      await new Promise(turn=>setTimeout(turn))
      const wanted=shapes.filter(o=>!order.dropped(o))
      try{if(!this.gone&&wanted.length)await this.offer(scene,view,wanted,target)}
      catch(fault){this.onError(String(fault))}
      left.stop()
      order.done=true
    })
    return order
  }
  /** A street can be left while its shaders are built. Three would put it back on the graphics card then, and nobody would
   * take it off again. */
  override async compileAsync(...args:Parameters<WebGPURenderer['compileAsync']>){
    const shapes:Object3D[]=[]
    args[0].traverseVisible(o=>{if('geometry' in o)shapes.push(o)})
    const left=watchLeaving(shapes)
    try{await super.compileAsync(...args)}
    finally{
      left.stop()
      for(const part of left.parts)this.forgetShape?.(part)
    }
  }
  /** Three collects the shapes before it first waits. Until then they look visible, childless and in view. */
  private offer(scene:Scene,view:Camera,shapes:readonly Object3D[],target:RenderTarget|null){
    const group=new Group(),was=this.target(),{onBeforeRender}=scene
    const own=shapes.map(({children,visible,frustumCulled})=>({children,visible,frustumCulled}))
    group.matrixWorldAutoUpdate=false
    group.children=[...shapes]
    for(const o of shapes)Object.assign(o,{children:[],visible:true,frustumCulled:false})
    scene.onBeforeRender=()=>{}
    try{
      this.setRenderTarget(target)
      return this.compileAsync(group,view,scene)
    }finally{
      this.setRenderTarget(...was)
      scene.onBeforeRender=onBeforeRender
      shapes.forEach((o,i)=>Object.assign(o,own[i]))
    }
  }
  /** This shape was drawn in another way than it should be. A recording must not keep that. */
  makeshift(){
    this.missed++
    const {_currentRenderBundle:bundle,backend}=this as unknown as Host
    if(bundle)(backend.get(bundle) as {version:number}).version=-1
  }
  private target():[RenderTarget|null,number,number]{return [this.getRenderTarget(),this.getActiveCubeFace(),this.getActiveMipmapLevel()]}
  /** Three is building something ahead at this moment, and not drawing. */
  get preparing(){return !!this.before}
  _beginPreCompile(state:{item:unknown}){
    // Three starts on the first shape while its caller still has a target of its own set.
    this.before=state.item?[null,0,0]:this.target();
    (super['_beginPreCompile' as never] as (state:{item:unknown})=>void).call(this,state)
  }
  /** Three would leave its own target in place, and the next frame would be drawn into that. */
  _finishPreCompile(){
    (super['_finishPreCompile' as never] as ()=>void).call(this)
    if(this.before)this.setRenderTarget(...this.before)
    this.before=undefined
  }
  /** Look up the textures of everything again when it is next drawn. Three skips
   * what has not changed, even when a texture that all share was made anew. */
  rebind(){this.epoch++}
  /** For `createDisplay`: heed `rebind` and `steady`, and paint pictures and send numbers only for an upload. */
  adjust(phone=false){
    const {_nodes,_pipelines,_textures,backend}=this as unknown as Internals,{needsRefresh,getForRenderAsync}=_nodes,{isReady}=_pipelines,seen=new WeakMap<Drawn,number>(),looked=new WeakSet<object>(),all=2
    _nodes.needsRefresh=drawn=>{
      const {object,material}=drawn,own='isShadowPassMaterial' in material&&object.material&&!Array.isArray(object.material)?object.material:material
      const edition=editionOf(own)
      // Three takes any node for one that changes with every object and frame.
      const monitor=drawn.getMonitor()
      if(edition!==undefined)monitor.hasNode=false
      // It does the same for `nearView`, which only changes when the shape or the eye moves.
      else if(!looked.has(monitor)){
        looked.add(monitor)
        monitor.hasNode&&=Object.values(material).some((value:unknown)=>typeof value==='object'&&value!==null&&'isNode' in value)
      }
      const need=needsRefresh.call(_nodes,drawn),now=this.epoch+(edition??0)
      if((seen.get(drawn)??0)===now)return need
      seen.set(drawn,now)
      return all
    }
    _pipelines.isReady=drawn=>{
      if(isReady.call(_pipelines,drawn))return true
      const {pipeline}=_pipelines.get(drawn)
      // One that failed never comes.
      if(!pipeline||backend.get(pipeline).error)return false
      // Asked for once more without a list for promises, it is there on return.
      if(!this.gathered&&(drawn.object instanceof QuadMesh||this.urgent?.(drawn.object))){
        backend.createRenderPipeline(drawn,null)
        if(isReady.call(_pipelines,drawn))return true
      }
      this.missed++
      if(this.own?.(drawn.object))this.missedOwn++
      return false
    }
    const {createRenderPipeline}=backend
    backend.createRenderPipeline=(drawn,links)=>{
      if(!links&&!this.preparing&&!this.gathered)this.built.push(nameOf(drawn as {pipeline:object}&Drawn))
      const orders=links??this.gathered??(this.patient&&!('isShadowPassMaterial' in (drawn as {pipeline:object}&Drawn).material)?[]:null),before=orders?.length
      createRenderPipeline.call(backend,drawn,orders)
      for(const order of orders?.slice(before)??[]){
        this.progress++
        void order.then(()=>{this.progress++})
      }
    }
    if(phone&&backend.device)sendWithoutWaiting(backend.device)
    if(!backend.gl&&backend.device)shrinkWithoutBundles(backend.textureUtils._getPassUtils(),backend.device)
    if(!backend.gl){
      this.recorder=new Recorder(this as unknown as Host)
      const look=_nodes.needsRefresh
      _nodes.needsRefresh=drawn=>{
        const need=look(drawn)
        if(need===all)this.recorder?.changed(drawn as unknown as Draw,(drawn as unknown as {scene:Scene}).scene)
        return need
      }
    }
    const letGo=forgetWithShape(this as unknown as Records,record=>this.recorder?.forget(record as Draw&{scene:Scene}))
    this.forgetShape=letGo
    if(phone)this.idle=new Idle(this as unknown as Shapes,letGo)
    uploadChanges(this as unknown as Uploads)
    if(!backend.gl)keepNarrow(backend as unknown as Widening)
    this.moved=drawMoved(this as unknown as Steps,drawn=>this.recorder?.changed(drawn as Draw,(drawn as {scene:Scene}).scene),drawn=>isReady.call(_pipelines,drawn as Drawn&{pipeline:object})?_pipelines.get(drawn).pipeline:undefined)
    // The caller has put its target back by the time this first waits.
    _nodes.getForRenderAsync=async drawn=>{
      const own=this.target()
      await undefined
      this.setRenderTarget(...own)
      // Three would let frames run between the steps of a build. All materials share the
      // node of `map`, so a frame could swap the texture halfway, for one without a filter.
      return getForRenderAsync.call(_nodes,drawn,()=>undefined)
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
    keepWhileLinking(backend)
  }
  /** Three counts a frame per animation callback and updates per-frame nodes
   * once in it. Films and checks draw several frames in one callback. */
  beginFrame(){
    this.info.reset()
    this.missed=this.missedOwn=0
    this.built.length=0
    this.idle?.step(performance.now())
    this.tally?.frame()
    if(this.recorder)this.recorder.repeated=0;
    (this as unknown as Internals)._nodes.nodeFrame.update()
  }
}

/** How many shaders a phone may build at once behind the loading cover, by `?shaders=4` in the address. Without it a
 * phone builds one after the other. */
export function shadersAtOnce(asked:URLSearchParams){
  const most=Number(asked.get('shaders'))
  return Number.isInteger(most)&&most>0?most:undefined
}

/** Add `?webgl` to the address to try the WebGL 2 fallback, `?direct` to draw
 * everything anew in every frame, or `?shadowturns` to compare two ways to draw
 * the shadows, which change places with every line of speed in the session log. `note` hears each step before and after the wait. */
export async function createDisplay(canvas:HTMLCanvasElement,lost?:Display['lost'],note:(step:string)=>void=()=>{}){
  const asked=new URLSearchParams(location.search)
  note('asking for graphics')
  const {device,why}=asked.has('webgl')?{why:'as asked'}:avoidsWebGPU()?{why:'this tab lost the graphics before'}:
    // The types leave the optional parts of `navigator` out.
    await askForDevice((navigator as {gpu?:GPU}).gpu,{powerPreference:POWER,featureLevel:'compatibility'})
  note(device?'graphics device ready':'WebGL 2 instead of WebGPU, '+why)
  const display=new Display(canvas,device)
  display.lost=lost
  if(device)display.tally=tally(device)
  try{await display.init()}
  catch(fault){
    note('no graphics, '+String(fault).slice(0,160))
    throw Error('This browser could not open 3D graphics. Close other tabs, restart the browser and try again.',{cause:fault})
  }
  if(display.api!=='WebGPU')device?.destroy()
  note(display.api+' ready')
  if(display.api==='WebGPU'&&!initialLevel.compact){
    display.lamps=new Lamplight()
    display.surroundings=new Surroundings()
    display.lighting=new LampLighting(display.lamps,display.surroundings)
  }
  display.adjust(limitedMemory)
  if(limitedMemory){
    const most=display.api==='WebGPU'?shadersAtOnce(asked):undefined
    display.gathers=!!most
    if(device&&most)buildFew(device,most)
    if(most)note(`${most} shaders at a time`)
  }
  if(asked.has('shadowturns'))display.shadowTurns={one:false}
  if(asked.has('direct')){
    if(display.recorder)display.recorder.on=false
    if(display.moved)display.moved.on=false
  }
  return display
}

/** GLSL is left behind in these: a hook is ignored and the plain material drawn.
 * The renderer calls `onBeforeRender` of objects only, never of materials. */
export const holdsGLSL=(material:Material)=>material.type==='ShaderMaterial'||Object.hasOwn(material,'onBeforeCompile')
  ||Object.hasOwn(material,'onBeforeRender')
