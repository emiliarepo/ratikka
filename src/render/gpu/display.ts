import type {Behind} from '../behind.js'
import {initialLevel,limitedMemory,ultraShare} from '../levels.js'
import {SHOP_ROWS,ShopAir} from './shop-air.js'
import {Surroundings} from './surroundings.js'
import {LampLighting,Lamplight} from './lamplight.js'
import {capped} from './lit.js'
import {CanvasTexture,Color,CustomToneMapping,DepthTexture,Group,NeutralToneMapping,PCFShadowMap,Quaternion,Sphere,Vector3,type ArrayCamera,type BufferAttribute,type BufferGeometry,type Camera,type InterleavedBufferAttribute,type InstancedMesh,type Material,type Object3D,type OrthographicCamera,type PerspectiveCamera,type RenderTarget,type Scene,type Texture} from 'three'
import {CodeNode,MeshBasicNodeMaterial,QuadMesh,StandardDrawingPipeline,WebGPURenderer,type Node,type NodeBuilder,type StorageBufferAttribute} from 'three/webgpu'
import {Fn,color,float,max,min,renderOutput,screenUV,select,sqrt,texture,toneMappingExposure,vec4} from 'three/tsl'
import {forgetWithShape,type Records} from './forget.js'
import {watchLeaving,type Part} from './leaving.js'
import {drawMoved,type Steps} from './moved.js'
import {tally} from './tally.js'
import {Idle,IdlePictures,type Pictures,type Shapes} from './idle.js'
import {Sheets} from './sheets.js'
import {Sending,type Books} from './sending.js'
import {FrameQueue} from './queue.js'
import {coalesceUniformUploads,keepNarrow,keepPacked,sendChangedLists,uploadChanges,type BindingUploader,type Uploads,type Widening} from './uploads.js'
import {sizeOf} from '../cold.js'
import {beforeFilm} from '../film.js'
import {shrinkWithoutBundles,type Shrinker} from './mipmaps.js'
import {drawnKey,keepMarks,outputMode} from './marks.js'
import {also,editionOf} from './nodes.js'
import {sameOrder,type Books as SharedBlocks} from './same-order.js'
import {avoidsWebGPU,askForDevice,dropQuestions,noticeDeath} from './device.js'
import {ownRecords,type Keeping} from './own-records.js'
import {Recorder,type Drawn as Draw,type Host,type Item} from './record.js'
import {paintOnlyFor} from '../drawn.js'
import './varyings.js'
import './slender.js'
import '../standing.js'
import {nearView} from './precise.js'
import {noneWithin} from './spread.js'
import {staticBoundsOf,staticLayerOf,syncStaticLayer,type StaticEntry,type StaticLayer} from './still.js'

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

/** Three maps the tones of the finished picture, and so forgets `toneMapped=false`.
 * Screens and signs keep their colours this way. Pictures for src/render/optics and
 * mirrors get the plain colour. */
class SignMaterial extends MeshBasicNodeMaterial {
  override setupOutput(builder:NodeBuilder,output:Node<'vec4'>){
    const lit=super.setupOutput(builder,output) as Node<'vec4'>
    if(this.toneMapped)return lit
    const direct=outputMode.greaterThan(.5)
    const rgb=select(direct,(builder.renderer.toneMapping===CustomToneMapping?beforeFilm:beforeToneMapping)(lit.rgb),lit.rgb)
    // An opaque printed sign or display has no transparency to preserve.
    // Mark it above the foliage and coverage range in the raw HDR picture.
    const alpha=this.map&&!this.transparent?select(outputMode.lessThan(0),2,lit.a):lit.a
    return vec4(rgb,alpha)
  }
}

interface ShadowNodes {colorNode:Node|null;depthNode:Node|null;positionNode:Node|null}
interface Internals {_geometries:{has(shape:BufferGeometry):boolean;initGeometry(shape:BufferGeometry):void}
  _attributes:{get(of:object):{version?:number};update(of:object,kind:number):void};_precompilationState:object|null;_updateCamera(camera:PerspectiveCamera|OrthographicCamera,xr:boolean):void
  _pipelines:{isReady(drawn:Drawn&{pipeline:object}):boolean;get(drawn:object):{pipeline?:object}}
  _nodes:{nodeFrame:{update():void};needsRefresh(drawn:Drawn):number;getCustomProgramCacheKey(material:Material,scene:Scene):string|number;getOutputNode(picture:Texture):Node};_textures:{has(map:Texture):boolean;get(map:Texture):{version?:number;initialized?:boolean;isDefaultTexture?:boolean;generation?:number;onDispose?:()=>void};updateTexture:(map:Texture,...args:unknown[])=>unknown}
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
/** What Three calls a list that shaders read. */
const STORAGE=3

/** Shapes on their way to the graphics card. */
export interface Order {
  readonly ready:Promise<void>
  readonly done:boolean
  /** This shape was given up before the order was done, so its shader may not be there. */
  dropped(shape:Object3D):boolean
}

const shadowMasks=new WeakMap<Node,Node>()

/** Camera translation (m) and rotation (rad) margin for reusing a flat candidate list.
 * Any sphere outside the frustum by more than `M_POS + M_ROT * dist(c, P0)` is guaranteed
 * to stay outside for every pose within this margin. */
/** On Ultra the lens turns by less than a point from picture to picture. The margin below covers that. */
const SHAKE=.004
const M_POS=8,M_POS2=M_POS*M_POS,M_ROT=.06,COS_HALF_ROT=Math.cos(M_ROT/2)
const ball=new Sphere(),camPos=new Vector3(),camScale=new Vector3(),camQuat=new Quaternion()

interface ViewCache {
  version:number
  px:number;py:number;pz:number
  qx:number;qy:number;qz:number;qw:number
  m0:number;m5:number;m8:number;m9:number;m10:number;m14:number
  candidates:StaticEntry[]
}

/** Leaves out objects that a depth pass cannot draw before Three tests them
 * against the camera frustum or adds them to the render list, skips whole
 * frozen static containers whose combined sphere lies outside the frustum or
 * whose branch is known to hold no matching casters, and projects static layers
 * through a flat, margin-cached visibility list. */
class FilteringPipeline extends StandardDrawingPipeline {
  keep:((object:Object3D)=>boolean)|null=null
  skipBranch:((object:Object3D)=>boolean)|null=null
  /** Shapes whose radius is a smaller share of their distance than this are left out. */
  least=0
  /** Metres from the eye beyond which `keep` holds for nothing. Whole squares and containers out there are skipped. */
  reach=Infinity
  /** The repeated shapes that views with a `least` have drawn, by what those are drawn on. */
  private readonly shown=new WeakMap<RenderTarget,WeakMap<InstancedMesh,Material|Material[]>>()
  private readonly caches=new WeakMap<Camera,WeakMap<StaticLayer,ViewCache>>()
  private p0x=0;private p0y=0;private p0z=0;private p0d=0
  private p1x=0;private p1y=0;private p1z=0;private p1d=0
  private p2x=0;private p2y=0;private p2z=0;private p2d=0
  private p3x=0;private p3y=0;private p3z=0;private p3d=0
  private p4x=0;private p4y=0;private p4z=0;private p4d=0
  private p5x=0;private p5y=0;private p5z=0;private p5d=0
  private zm2=0;private zm6=0;private zm10=0;private zm14=0
  private cx=0;private cy=0;private cz=0
  private qx=0;private qy=0;private qz=0;private qw=1
  private m0=0;private m5=0;private m8=0;private m9=0;private m10=0;private m14=0

  override begin(camera:Camera,renderContext:Parameters<StandardDrawingPipeline['begin']>[1]){
    super.begin(camera,renderContext)
    const [p0,p1,p2,p3,p4,p5]=this._frustum.planes
    this.p0x=p0.normal.x;this.p0y=p0.normal.y;this.p0z=p0.normal.z;this.p0d=p0.constant
    this.p1x=p1.normal.x;this.p1y=p1.normal.y;this.p1z=p1.normal.z;this.p1d=p1.constant
    this.p2x=p2.normal.x;this.p2y=p2.normal.y;this.p2z=p2.normal.z;this.p2d=p2.constant
    this.p3x=p3.normal.x;this.p3y=p3.normal.y;this.p3z=p3.normal.z;this.p3d=p3.constant
    this.p4x=p4.normal.x;this.p4y=p4.normal.y;this.p4z=p4.normal.z;this.p4d=p4.constant
    this.p5x=p5.normal.x;this.p5y=p5.normal.y;this.p5z=p5.normal.z;this.p5d=p5.constant
    const ps=this._projScreenMatrix.elements
    this.zm2=ps[2];this.zm6=ps[6];this.zm10=ps[10];this.zm14=ps[14]
    camera.matrixWorld.decompose(camPos,camQuat,camScale)
    this.cx=camPos.x;this.cy=camPos.y;this.cz=camPos.z
    this.qx=camQuat.x;this.qy=camQuat.y;this.qz=camQuat.z;this.qw=camQuat.w
    const pm=camera.projectionMatrix.elements
    this.m0=pm[0];this.m5=pm[5];this.m8=pm[8];this.m9=pm[9];this.m10=pm[10];this.m14=pm[14]
  }
  private inFrustum(x:number,y:number,z:number,r:number){
    const neg=-r
    return this.p0x*x+this.p0y*y+this.p0z*z+this.p0d>=neg
      &&this.p1x*x+this.p1y*y+this.p1z*z+this.p1d>=neg
      &&this.p2x*x+this.p2y*y+this.p2z*z+this.p2d>=neg
      &&this.p3x*x+this.p3y*y+this.p3z*z+this.p3d>=neg
      &&this.p4x*x+this.p4y*y+this.p4z*z+this.p4d>=neg
      &&this.p5x*x+this.p5y*y+this.p5z*z+this.p5d>=neg
  }
  private inMargin(x:number,y:number,z:number,r:number){
    const dx=x-this.cx,dy=y-this.cy,dz=z-this.cz
    const neg=-(r+M_POS+M_ROT*Math.sqrt(dx*dx+dy*dy+dz*dz))
    return this.p0x*x+this.p0y*y+this.p0z*z+this.p0d>=neg
      &&this.p1x*x+this.p1y*y+this.p1z*z+this.p1d>=neg
      &&this.p2x*x+this.p2y*y+this.p2z*z+this.p2d>=neg
      &&this.p3x*x+this.p3y*y+this.p3z*z+this.p3d>=neg
      &&this.p4x*x+this.p4y*y+this.p4z*z+this.p4d>=neg
      &&this.p5x*x+this.p5y*y+this.p5z*z+this.p5d>=neg
  }
  private beyond(x:number,y:number,z:number,r:number){
    const dx=x-this.cx,dy=y-this.cy,dz=z-this.cz,far=this.reach+r
    return dx*dx+dy*dy+dz*dz>far*far
  }
  private tiny(x:number,y:number,z:number,r:number){
    const dx=x-this.cx,dy=y-this.cy,dz=z-this.cz
    return r*r<this.least*this.least*(dx*dx+dy*dy+dz*dz)
  }
  private emit(entry:StaticEntry,camera:Camera,camMask:number,layerOrder:number,sortObjects:boolean,renderList:unknown,clippingContext:Parameters<StandardDrawingPipeline['project']>[4],keep:((object:Object3D)=>boolean)|null){
    const {object}=entry
    if(!object.visible||(object.layers.mask&camMask)===0)return
    if(keep&&!keep(object))return
    const {ancestors}=entry
    if(ancestors){
      for(let i=0;i<ancestors.length;i++)if(!ancestors[i].visible)return
    }
    if(object.frustumCulled){
      if(entry.customIntersects){
        if(this.isCulled(object,camera))return
      }else if(!this.inFrustum(entry.cx,entry.cy,entry.cz,entry.r)||this.least&&this.tiny(entry.cx,entry.cy,entry.cz,entry.r))return
    }
    const {geometry,material}=object
    const z=sortObjects?this.zm2*entry.zx+this.zm6*entry.zy+this.zm10*entry.zz+this.zm14:0
    const order=entry.groupOrder??layerOrder
    if(Array.isArray(material)){
      const {groups}=geometry
      for(let i=0;i<groups.length;i++){
        const group=groups[i],groupMaterial=group.materialIndex!==undefined?material[group.materialIndex]:undefined
        if(groupMaterial&&groupMaterial.visible)this.pushRenderItem(renderList,object,geometry,groupMaterial,order,z,group,clippingContext)
      }
    }else if(material.visible){
      this.pushRenderItem(renderList,object,geometry,material,order,z,null,clippingContext)
    }
  }
  private projectLayer(object:Object3D,layer:StaticLayer,camera:Camera,groupOrder:number,renderList:unknown,clippingContext:Parameters<StandardDrawingPipeline['project']>[4]){
    if(layer.dirty||layer.childCount!==object.children.length)syncStaticLayer(object)
    const layerOrder=object.layers.test(camera.layers)?object.renderOrder:groupOrder
    const camMask=camera.layers.mask,sortObjects=this.renderer!.sortObjects===true,{keep}=this
    if(!keep){
      let byLayer=this.caches.get(camera)
      if(!byLayer)this.caches.set(camera,byLayer=new WeakMap())
      let cache=byLayer.get(layer)
      const dx=cache?this.cx-cache.px:Infinity,dy=cache?this.cy-cache.py:0,dz=cache?this.cz-cache.pz:0
      const dot=cache?Math.abs(this.qx*cache.qx+this.qy*cache.qy+this.qz*cache.qz+this.qw*cache.qw):0
      if(!cache||cache.version!==layer.version||dx*dx+dy*dy+dz*dz>M_POS2||dot<COS_HALF_ROT
        ||cache.m0!==this.m0||cache.m5!==this.m5||Math.abs(cache.m8-this.m8)>SHAKE||Math.abs(cache.m9-this.m9)>SHAKE||cache.m10!==this.m10||cache.m14!==this.m14){
        const candidates:StaticEntry[]=layer.unbounded.slice()
        const {cells}=layer
        for(let i=0;i<cells.length;i++){
          const cell=cells[i]
          if(!this.inMargin(cell.cx,cell.cy,cell.cz,cell.r))continue
          const {entries}=cell
          for(let j=0;j<entries.length;j++){
            const entry=entries[j]
            if(this.inMargin(entry.cx,entry.cy,entry.cz,entry.r))candidates.push(entry)
          }
        }
        if(!cache)byLayer.set(layer,cache={version:layer.version,px:this.cx,py:this.cy,pz:this.cz,qx:this.qx,qy:this.qy,qz:this.qz,qw:this.qw,
          m0:this.m0,m5:this.m5,m8:this.m8,m9:this.m9,m10:this.m10,m14:this.m14,candidates})
        else{
          cache.version=layer.version;cache.px=this.cx;cache.py=this.cy;cache.pz=this.cz
          cache.qx=this.qx;cache.qy=this.qy;cache.qz=this.qz;cache.qw=this.qw
          cache.m0=this.m0;cache.m5=this.m5;cache.m8=this.m8;cache.m9=this.m9;cache.m10=this.m10;cache.m14=this.m14
          cache.candidates=candidates
        }
      }
      const {candidates}=cache
      for(let i=0;i<candidates.length;i++)this.emit(candidates[i],camera,camMask,layerOrder,sortObjects,renderList,clippingContext,null)
    }else{
      const {unbounded,cells}=layer
      for(let i=0;i<unbounded.length;i++)this.emit(unbounded[i],camera,camMask,layerOrder,sortObjects,renderList,clippingContext,keep)
      for(let i=0;i<cells.length;i++){
        const cell=cells[i]
        if(!this.inFrustum(cell.cx,cell.cy,cell.cz,cell.r)||this.beyond(cell.cx,cell.cy,cell.cz,cell.r))continue
        const {entries}=cell
        for(let j=0;j<entries.length;j++)this.emit(entries[j],camera,camMask,layerOrder,sortObjects,renderList,clippingContext,keep)
      }
    }
    const {dynamic}=layer
    for(let i=0;i<dynamic.length;i++)this.project(dynamic[i],camera,layerOrder,renderList,clippingContext)
  }
  override project(object:Object3D,camera:Camera,groupOrder:number,renderList:unknown,clippingContext:Parameters<StandardDrawingPipeline['project']>[4]){
    if(!object.visible)return
    if(this.skipBranch?.(object))return
    const {children}=object
    if(children.length){
      if(this._bundleDepth===0&&!(camera as ArrayCamera).isArrayCamera){
        const layer=staticLayerOf(object)
        if(layer&&object.frustumCulled&&!(clippingContext as {cacheKey?:string}|null)?.cacheKey){
          this.projectLayer(object,layer,camera,groupOrder,renderList,clippingContext)
          return
        }
        if(object.frustumCulled){
          const sphere=staticBoundsOf(object)
          if(sphere&&(!this.inFrustum(sphere.center.x,sphere.center.y,sphere.center.z,sphere.radius)||this.beyond(sphere.center.x,sphere.center.y,sphere.center.z,sphere.radius)))return
        }
      }
      const any=object as Object3D&{isGroup?:boolean;isClippingGroup?:boolean;isBundleGroup?:boolean}
      if(any.isGroup&&!any.isClippingGroup&&!any.isBundleGroup){
        if(object.layers.test(camera.layers))groupOrder=object.renderOrder
        for(let i=0;i<children.length;i++){
          const child=children[i]
          if(child.visible)this.project(child,camera,groupOrder,renderList,clippingContext)
        }
        return
      }
    }else if((object as Object3D&{isGroup?:boolean;isBundleGroup?:boolean}).isGroup&&!(object as Object3D&{isBundleGroup?:boolean}).isBundleGroup)return
    super.project(object,camera,groupOrder,renderList,clippingContext)
  }
  override isCulled(object:Object3D,camera:Camera){
    if(this.keep&&!this.keep(object))return true
    if(super.isCulled(object,camera))return true
    const {geometry,isInstancedMesh}=object as Object3D&{geometry?:BufferGeometry;isInstancedMesh?:boolean}
    if(!this.least)return false
    if(isInstancedMesh){
      // Its first drawing in such a view gets its shader ready, so that nothing comes late when a copy gets there.
      const target=this.renderer!.getRenderTarget(),mesh=object as InstancedMesh
      if(!target)return false
      let shown=this.shown.get(target)
      if(!shown)this.shown.set(target,shown=new WeakMap())
      if(shown.get(mesh)===mesh.material)return noneWithin(mesh,this._frustum.planes)
      shown.set(mesh,mesh.material)
      return false
    }
    if(!object.frustumCulled||!geometry?.boundingSphere)return false
    const {center,radius}=ball.copy(geometry.boundingSphere).applyMatrix4(object.matrixWorld)
    return this.tiny(center.x,center.y,center.z,radius)
  }
}

interface Sampler {shaderStage:string|null
  _generateTextureSample(map:Texture,name:string,at:string,layer:string|null,offset:string|null,stage?:string|null):string
  generateTextureBias(map:Texture,name:string,at:string,by:string,layer:string|null,offset:string|null,stage?:string|null):string
  generateTextureGrad(map:Texture,name:string,at:string,across:[string,string],...rest:unknown[]):string
  getMethod(method:string,type?:string|null):string;getType(type:string):string;addInclude(code:CodeNode):void}
/** How the card calls what changes from one point to the next. */
const SLOPES:Partial<Record<string,string>>={dFdx:'dpdx',dFdy:'-dpdy',fwidth:'fwidth'}
/** A picture with fewer points than the screen would also get coarser scans of stone and leaves, and wider joints. Read them as finely
 * as the screen asks for, and scans a little finer still: the pictures before bring the points in between. */
function readFiner(backend:{createNodeBuilder(...args:unknown[]):object},share:number){
  const {createNodeBuilder}=backend,EXTRA=.5,by=(Math.log2(share)-EXTRA).toFixed(3),slopes=new Map<string,CodeNode>()
  backend.createNodeBuilder=(...args)=>{
    const builder=createNodeBuilder.apply(backend,args) as Sampler
    const [plain,along,method]=[builder._generateTextureSample.bind(builder),builder.generateTextureGrad.bind(builder),builder.getMethod.bind(builder)]
    builder._generateTextureSample=(map,name,at,layer,offset,stage=builder.shaderStage)=>stage==='fragment'&&!(map instanceof DepthTexture)?
      builder.generateTextureBias(map,name,at,by,layer,offset,stage):plain(map,name,at,layer,offset,stage)
    builder.generateTextureGrad=(map,name,at,[x,y],...rest)=>{
      const finer=(way:string)=>`( ${way} ) * ${(2**-EXTRA).toFixed(3)}`
      return along(map,name,at,[finer(x),finer(y)],...rest)
    }
    // A pass over the whole picture has the points of what it draws on.
    if(!(args[0] instanceof QuadMesh))builder.getMethod=(name,type=null)=>{
      const slope=SLOPES[name]
      if(!slope||!type)return method(name,type)
      const own=`${name}_on_screen_${type}`,wgsl=builder.getType(type)
      let code=slopes.get(own)
      if(!code)slopes.set(own,code=new CodeNode(`fn ${own}( v : ${wgsl} ) -> ${wgsl} { return ${slope}( v ) * ${share}; }`))
      code.build(builder as unknown as NodeBuilder)
      builder.addInclude(code)
      return own
    }
    return builder
  }
}

/** The renderer of the game. WebGPU where the browser has it, WebGL 2 otherwise. */
export class Display extends WebGPURenderer {
  readonly limitedMemory=limitedMemory
  /** On a phone, what stands behind the houses. */
  behind?:Behind
  /** The same for the picture that a window mirrors. */
  aside?:Behind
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
  /** Keeps the records of each picture apart, on a computer. */
  apart:ReturnType<typeof ownRecords>|undefined
  /** Repeats the draws of what stands still. Only WebGPU can. */
  recorder:Recorder|undefined
  /** Leaves out what Three need not do for a shape that only moved. */
  moved:ReturnType<typeof drawMoved>|undefined
  /** Takes off the graphics card what has not been drawn for a while. Only on phones. */
  idle:Idle|undefined
  /** On a phone, what is new goes to the graphics card a few megabytes at a time. */
  sending:Sending|undefined
  /** Takes canvas pictures off the graphics card once they are far behind. */
  idlePictures:IdlePictures|undefined
  /** On a phone, large painted sheets are small until somebody is near. */
  sheets:Sheets|undefined
  /** What the frames ask of the graphics chip. */
  tally:ReturnType<typeof tally>|undefined
  /** Shapes that this frame left out because their shader was still being built. Three says nothing about them. */
  missed=0
  /** Those of them that are a part of the player's own vehicle, which `own` names. */
  missedOwn=0
  own:((shape:Object3D)=>boolean)|undefined
  /** Names what no frame may leave out. If its shader is still being built, the frame waits for it. */
  urgent:((shape:Object3D)=>boolean)|undefined
  /** Skip draws while their shaders build. With 'all', even urgent shapes can wait. */
  patient:boolean|'all'=false
  /** The page has drawn a picture anew that was shown before, such as the speed on a desk, since somebody last set this back. */
  redrawn=false
  /** Shadows are being drawn. One may come a moment late. */
  casting=false
  /** Must the frame build this now? */
  private pressing(o:Object3D){return !this.casting&&(o instanceof QuadMesh||this.patient!=='all'&&!!this.urgent?.(o))}
  /** What is drawn once and kept, such as a shadow map. It is drawn `again` when a picture from `together` had holes, as it
   * may have them too. Some of it takes several pictures, and until then it is not `whole`. */
  kept:{again():void;whole():boolean}|undefined
  /** Goes up with every shader that is ordered and every one that arrives, whoever asked for it. */
  progress=0
  /** The shapes that this frame itself built a shader for, and not those that it only ordered. On a phone, one can take a second. */
  readonly built:string[]=[]
  /** Whether `together` orders all shaders at once. A phone may not hold so many, and draws as usual there. */
  gathers=true
  private gathered:Promise<unknown>[]|undefined
  private gone=false
  private epoch=0
  private orders:Promise<unknown>=Promise.resolve()
  private forgetShape:((shape:Part)=>void)|undefined
  private readonly culling=new FilteringPipeline()

  /** Draws with WebGPU on `device`, and with WebGL 2 without one. */
  constructor(canvas:HTMLCanvasElement,device?:GPUDevice){
    super({canvas,device,forceWebGL:!device,antialias:true,alpha:false,reversedDepthBuffer:true,powerPreference:POWER})
    this.drawingPipeline=this.culling
    this.info.autoReset=false
    this.toneMapping=NeutralToneMapping
    Object.assign(this.shadowMap,{enabled:true,type:PCFShadowMap,autoUpdate:true,needsUpdate:false})
    Object.assign(this.contextNode.value as object,{modelViewMatrix:nearView})
    this.library.addMaterial(PlainMaterial,'ShaderMaterial')
    this.library.materialNodes.set('MeshBasicMaterial',SignMaterial)
    for(const [name,material] of Object.entries(capped))this.library.materialNodes.set(name,material)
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
    if(!device)return
    dropQuestions(device)
    noticeDeath(device,message=>{if(!this.gone)this.onDeviceLost({api:'WebGPU',message,reason:null,originalEvent:null})})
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
  /** On a phone, the frames that its card has not finished yet. */
  queue:FrameQueue|undefined
  override setDrawingBufferSize(width:number,height:number,ratio:number){
    super.setDrawingBufferSize(width,height,ratio)
    this.queue?.owe()
  }
  override setSize(width:number,height:number,style?:boolean){
    super.setSize(width,height,style)
    this.queue?.owe()
  }
  /** Skip objects that fail `keep` before Three's frustum test during `draw`, and skip whole subtrees where `skipBranch` holds. `keep` holds for
   * nothing whose sphere is more than `reach` metres from the eye. */
  withKeep<T>(keep:(object:Object3D)=>boolean,draw:()=>T,skipBranch?:(object:Object3D)=>boolean,reach=Infinity){
    const previous=this.culling.keep,previousSkip=this.culling.skipBranch,previousReach=this.culling.reach
    this.culling.reach=reach
    this.culling.keep=keep
    this.culling.skipBranch=skipBranch??null
    try{return draw()}
    finally{
      this.culling.keep=previous
      this.culling.skipBranch=previousSkip
      this.culling.reach=previousReach
    }
  }
  /** `draw` begins with the eye of the last picture of `scene`, and nothing has moved since. */
  same=false
  /** Draw the scene once more for the same eye, before anything has moved. Places stay, and `render/screen.ts` hides what it hid. */
  again(scene:Scene,draw:()=>void){
    const {updateMatrixWorld}=scene
    // Only the first look at all places is spared. Pictures within this one, such as the sun's, take their own.
    scene.updateMatrixWorld=()=>{scene.updateMatrixWorld=updateMatrixWorld}
    this.same=true
    try{draw()}
    finally{
      this.same=false
      scene.updateMatrixWorld=updateMatrixWorld
    }
  }
  /** Leave out shapes during `draw` whose radius is a smaller share of their distance than `least`. */
  withLeast<T>(least:number,draw:()=>T){
    const previous=this.culling.least
    this.culling.least=least
    try{return draw()}
    finally{this.culling.least=previous}
  }
  /** Give the graphics memory back at once, while the page closes. The renderer's
   * own `dispose` waits for a promise first, and by then the page may be gone. */
  close(){
    this.lost=undefined
    this.gone=true
    const {backend}=this as unknown as {backend:{device?:GPUDevice;gl?:WebGL2RenderingContext}}
    // A canvas that is set up for drawing keeps its pictures, apart from all that the device made.
    if(backend.device)(this.domElement.getContext('webgpu') as GPUCanvasContext|null)?.unconfigure()
    backend.device?.destroy()
    backend.gl?.flush()
    backend.gl?.getExtension('WEBGL_lose_context')?.loseContext()
    this.domElement.width=this.domElement.height=1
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
    this.idle?.drawn(list,pass?undefined:camera)
    this.idlePictures?.drawn(list,pass?undefined:camera)
    this.sheets?.drawn(list)
    const seen=pass||scene.overrideMaterial?list:this.behind?.clear(list,camera)??list
    // A phone has no room for the points of what is out of view, and a filter leaves out what is in view.
    if(this.recorder&&!pass)this.recorder.draw(seen,camera,scene,lights,direct,!this.limitedMemory&&!this.culling.keep)
    else direct(seen)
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
  /** Send a list that shaders read, as it is now. */
  sendList(list:StorageBufferAttribute){(this as unknown as Internals)._attributes.update(list,STORAGE)}
  /** Send the numbers of a shape before it is drawn, and say how many bytes those are. */
  sendShape(shape:BufferGeometry){
    const {_geometries,_attributes}=this as unknown as Internals
    if(_geometries.has(shape))return 0
    _geometries.initGeometry(shape)
    let bytes=0
    const send=(list:BufferAttribute|InterleavedBufferAttribute,kind:1|2)=>{
      if('isStorageBufferAttribute' in list)return
      const held='data' in list?list.data:list
      // The parts of a tram share their numbers.
      if(_attributes.get(held).version===undefined)bytes+=sizeOf(held)
      _attributes.update(held,kind)
    }
    for(const list of Object.values(shape.attributes))send(list,1)
    if(shape.index)send(shape.index,2)
    return bytes
  }
  /** Draw what may come a moment late, such as drops and leaves. It leaves out what waits for its shader. Built within the picture, one of
   * them stops the graphics process of a browser, and the whole game with it, for up to a second. */
  unhurried(draw:()=>void){
    const {patient}=this
    this.patient='all'
    try{draw()}finally{this.patient=patient}
  }
  /** Nobody sees the picture that is being drawn, so it may take long and jump. */
  get unseen(){return !!this.gathered}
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
  /** Draw something that nobody sees, and order the shaders that it lacks. Says when they are there. */
  order(draw:()=>void):Promise<unknown>{
    const links=this.gathered=[] as Promise<unknown>[]
    try{draw()}finally{this.gathered=undefined}
    return Promise.all(links)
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
    const left=watchLeaving(shapes)
    let done=false
    const ready=this.alone(async()=>{
      const wanted=shapes.filter(o=>!left.dropped(o))
      try{if(!this.gone&&wanted.length)await this.offer(scene,view,wanted,target)}
      catch(fault){this.onError(String(fault))}
      left.stop()
      done=true
    })
    return {ready,get done(){return done},dropped:left.dropped}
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
  /** This shape was drawn in another way than it should be. A recording must not keep that. The loading cover
   * waits for the rest, unless it does without. */
  makeshift(covered=true){
    if(covered)this.missed++
    const {_currentRenderBundle:bundle,backend}=this as unknown as Host
    if(bundle)(backend.get(bundle) as {version:number}).version=-1
  }
  private target():[RenderTarget|null,number,number]{return [this.getRenderTarget(),this.getActiveCubeFace(),this.getActiveMipmapLevel()]}
  /** Three is building something ahead at this moment, and not drawing. */
  get preparing(){return !!(this as unknown as Internals)._precompilationState}
  /** Look up the textures of everything again when it is next drawn. Three skips
   * what has not changed, even when a texture that all share was made anew. */
  rebind(){this.epoch++}
  /** For `createDisplay`: heed `rebind` and `steady`, and paint pictures and send numbers only for an upload. */
  adjust(lowMemory=false){
    const {_nodes,_pipelines,_textures,backend}=this as unknown as Internals,{needsRefresh}=_nodes,{isReady}=_pipelines,seen=new WeakMap<Drawn,number>(),matEpoch=new WeakMap<Material,number>(),looked=new WeakSet<object>(),all=2
    const textureEdition=(map:Texture)=>{
      const data=_textures.get(map)
      if(!data.initialized||data.isDefaultTexture||map.isRenderTargetTexture)return undefined
      if(data.version!==map.version)_textures.updateTexture(map)
      return data.generation
    }
    let ownChanged=false
    _nodes.needsRefresh=drawn=>{
      ownChanged=false
      const {object,material}=drawn,own='isShadowPassMaterial' in material&&object.material&&!Array.isArray(object.material)?object.material:material
      const edition=editionOf(own,textureEdition)
      // Three takes any node for one that changes with every object and frame.
      const monitor=drawn.getMonitor()
      if(edition!==undefined)monitor.hasNode=false
      // It does the same for `nearView`, which only changes when the shape or the eye moves.
      else if(!looked.has(monitor)){
        looked.add(monitor)
        monitor.hasNode&&=Object.values(material).some((value:unknown)=>typeof value==='object'&&value!==null&&'isNode' in value)
      }
      const need=needsRefresh.call(_nodes,drawn),now=also(also(edition??0,matEpoch.get(own)??0),this.epoch)
      if(need===all)ownChanged=true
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
      if(!this.gathered&&this.pressing(drawn.object)){
        const {patient}=this
        this.patient=false
        try{backend.createRenderPipeline(drawn,null)}finally{this.patient=patient}
        if(isReady.call(_pipelines,drawn))return true
      }
      this.missed++
      if(this.own?.(drawn.object))this.missedOwn++
      return false
    }
    if(backend.gl)keepWhileLinking(backend)
    else keepMarks(backend as unknown as Parameters<typeof keepMarks>[0])
    const {createRenderPipeline}=backend
    backend.createRenderPipeline=(drawn,links)=>{
      const {object}=drawn as {pipeline:object}&Drawn
      const orders=links??this.gathered??(this.patient&&!this.pressing(object)?[]:null),before=orders?.length
      if(!orders&&!this.preparing)this.built.push(nameOf(drawn as {pipeline:object}&Drawn)+(this.casting?' / shadow':''))
      createRenderPipeline.call(backend,drawn,orders)
      for(const order of orders?.slice(before)??[]){
        this.progress++
        void order.then(()=>{this.progress++})
      }
    }
    if(!backend.gl&&backend.device)shrinkWithoutBundles(backend.textureUtils._getPassUtils(),backend.device)
    if(!backend.gl){
      this.recorder=new Recorder(this as unknown as Host)
      const look=_nodes.needsRefresh
      _nodes.needsRefresh=drawn=>{
        const need=look(drawn)
        if(need===all&&ownChanged)this.recorder?.changed(drawn as unknown as Draw,(drawn as unknown as {scene:Scene}).scene)
        return need
      }
    }
    const letGo=forgetWithShape(this as unknown as Records,record=>this.recorder?.forget(record as Draw&{scene:Scene}))
    this.forgetShape=letGo
    if(lowMemory)this.idle=new Idle(this as unknown as Shapes,letGo)
    if(!backend.gl)this.idlePictures=new IdlePictures(this as unknown as Pictures,lowMemory?15:30,materials=>{
      for(const m of materials)matEpoch.set(m,(matEpoch.get(m)??0)+1)
    })
    sameOrder((this as unknown as {_bindings:SharedBlocks})._bindings)
    const pictures=this.idlePictures
    if(pictures&&lowMemory)this.sheets=new Sheets({
      holds:map=>this.holds(map),
      has:map=>pictures.there(map),
      renew:map=>{if(map instanceof CanvasTexture)pictures.renew(map,()=>{this.initTexture(map)})},
      height:()=>this.domElement.height,
      waits:(map,halvings)=>!!this.sending?.paint(map,halvings),
    })
    if(pictures){
      const {_bindings}=this as unknown as Records,{getForRender}=_bindings
      _bindings.getForRender=record=>{
        const groups=getForRender.call(_bindings,record),{_sourceMaterial,material}=record as {_sourceMaterial:Material|null;material:Material}
        pictures.bound(record,_sourceMaterial??material,groups)
        return groups
      }
    }
    uploadChanges(this as unknown as Uploads)
    if(!backend.gl&&initialLevel.passes===3)readFiner(backend,ultraShare)
    if(!backend.gl){
      keepNarrow(backend as unknown as Widening)
      keepPacked(this as unknown as Parameters<typeof keepPacked>[0],backend as unknown as Parameters<typeof keepPacked>[1])
      coalesceUniformUploads(backend as unknown as BindingUploader)
      sendChangedLists(backend as unknown as BindingUploader)
    }
    this.moved=drawMoved(this as unknown as Steps,drawn=>this.recorder?.changed(drawn as Draw,(drawn as {scene:Scene}).scene),drawn=>isReady.call(_pipelines,drawn as Drawn&{pipeline:object})?_pipelines.get(drawn).pipeline:undefined)
    // The canvas is opaque. Three would divide the colours by the alpha, which
    // leaves use as a mark and which glass in front of them then changes.
    _nodes.getOutputNode=picture=>renderOutput(vec4(texture(picture,screenUV).rgb,1),this.toneMapping,this.currentColorSpace)
    const {getCustomProgramCacheKey}=_nodes
    _nodes.getCustomProgramCacheKey=(material,scene)=>getCustomProgramCacheKey.call(_nodes,material,scene)+drawnKey(material)
    const send=paintOnlyFor(_textures.updateTexture.bind(_textures))
    _textures.updateTexture=(map,...rest)=>{
      const {isDefaultTexture:blank,version}=_textures.has(map)?_textures.get(map):{},done=send(map,...rest)
      if(map instanceof CanvasTexture&&!blank&&version!==undefined&&version!==map.version)this.redrawn=true
      // Until a picture has something to show, all that reads it is bound to a blank one. What stands still would keep that, as streets first drawn
      // by day did with the lamps of the night.
      if(blank&&!_textures.get(map).isDefaultTexture)this.rebind()
      return done
    }
    if(lowMemory&&!backend.gl)this.queue=new FrameQueue(()=>this.drawn())
    if(lowMemory&&!backend.gl)this.sending=new Sending(this as unknown as Books,()=>this.drawn(),()=>{this.progress++})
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
    this.info.reset()
    this.missed=this.missedOwn=0
    this.built.length=0
    this.idle?.step(performance.now())
    this.sending?.step(performance.now())
    this.idlePictures?.step(performance.now())
    this.tally?.frame()
    this.apart?.step()
    if(this.recorder)this.recorder.repeated=0;
    (this as unknown as Internals)._nodes.nodeFrame.update()
  }
}

/** Checks add `?webgl` to the address to test the WebGL 2 fallback. `note` hears each step before and after the wait. */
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
    const ultra=initialLevel.passes===3
    display.surroundings=new Surroundings(ultra?SHOP_ROWS:0)
    if(ultra)display.lamps.air=new ShopAir(display.surroundings,display.lamps)
    display.lighting=new LampLighting(display.lamps,display.surroundings)
  }
  display.adjust(display.limitedMemory)
  if(display.limitedMemory)display.gathers=false
  // A phone has no room for more records, and few pictures beside the street.
  if(!initialLevel.compact)display.apart=ownRecords(display as unknown as Keeping)
  return display
}

/** GLSL is left behind in these: a hook is ignored and the plain material drawn.
 * The renderer calls `onBeforeRender` of objects only, never of materials. */
export const holdsGLSL=(material:Material)=>material.type==='ShaderMaterial'||Object.hasOwn(material,'onBeforeCompile')
  ||Object.hasOwn(material,'onBeforeRender')
