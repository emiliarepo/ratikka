/** A WebGPU device for Node that draws nothing. It keeps what the buffers hold,
 * and notes for each draw all that the shader would have read. */

interface Store {bytes:Uint8Array;stamp:number;hash:string;hashed:number}
interface Picture {kind:string;writes:number;hash:string}
interface Entry {resource:{buffer?:Store;picture?:Picture}}
interface Program {name:string;takes:number;binds:number}
interface Bound {pipeline:Program|undefined;groups:Entry[][];lists:(Store|undefined)[];index?:Store;how:string}

/** Words of WGSL, now or in future, that somebody could take for the name of an attribute. A real card refuses them. */
const RESERVED=new Set(('active as asm auto await catch class common compile concept const default delete do enum export extern filter final from get goto import inline interface layout let '+
  'macro match meta mod module move new null of operator package partial pass patch premerge priv private public ref regardless require resource return self set shared sizeof smooth static super switch target '+
  'template this throw trait try type union unless use using var virtual volatile where while with yield').split(' '))

/** Stands in a note for what was read after it had been thrown away. */
export const GONE='thrown away'

function digest(bytes:Uint8Array){
  let h=2166136261
  for(const b of bytes)h=Math.imul(h^b,16777619)
  return bytes.length+'#'+(h>>>0).toString(36)
}
function contents(store:Store){
  if(store.hashed!==store.stamp)Object.assign(store,{hashed:store.stamp,hash:digest(store.bytes)})
  return store.hash
}
const view=(from:ArrayBuffer|ArrayBufferView)=>from instanceof ArrayBuffer?new Uint8Array(from):new Uint8Array(from.buffer,from.byteOffset,from.byteLength)
const nobody=():Bound=>({pipeline:undefined,groups:[],lists:[],how:''})

class Encoder {
  private bound=nobody()
  readonly kept:Bound[]=[]
  constructor(private readonly into:Bound[]|undefined=undefined){}
  setPipeline(pipeline:Program|undefined){
    // As a browser does for one that is still being built.
    if(!pipeline)throw TypeError("Failed to execute 'setPipeline': parameter 1 is not of type 'GPURenderPipeline'")
    this.bound.pipeline=pipeline
  }
  setBindGroup(at:number,group:Entry[]){this.bound.groups[at]=group}
  setVertexBuffer(at:number,list:Store){this.bound.lists[at]=list}
  setIndexBuffer(list:Store,format:string){Object.assign(this.bound,{index:list,how:format})}
  draw(...how:number[]){this.note('draw '+how.join())}
  drawIndexed(...how:number[]){this.note(this.bound.how+' '+how.join())}
  drawIndexedIndirect(list:Store,from:number){
    this.note('indirect '+from)
    ;(this.into??this.kept).at(-1)!.lists.push(list)
  }
  executeBundles(bundles:Encoder[]){
    for(const {kept} of bundles)(this.into??this.kept).push(...kept)
    this.bound=nobody()
  }
  private note(how:string){
    // What an earlier draw left in the other places is not read.
    const {groups,lists,pipeline}=this.bound;
    (this.into??this.kept).push({...this.bound,groups:groups.slice(0,pipeline?.binds),lists:lists.slice(0,pipeline?.takes),how})
  }
  setViewport(){}
  setScissorRect(){}
  setStencilReference(){}
  setBlendConstant(){}
  beginOcclusionQuery(){}
  endOcclusionQuery(){}
  end(){}
  finish(){return this}
}

export function createCard(){
  const answers=new WeakSet<Store>()
  const waiting:Bound[]=[],notes:string[]=[],pipelines:string[]=[]
  let sent=0,recordings=0,building:Promise<unknown>|undefined
  const seen=({resource:{buffer,picture}}:Entry)=>buffer?contents(buffer):picture?picture.kind+'×'+picture.writes+picture.hash:'sampler'
  // A shader reads the buffers as they are when the work is handed over.
  function submit(){
    for(const {pipeline,groups,lists,index,how} of waiting)notes.push([pipeline?.name,how,index?contents(index):'',lists.map(list=>list?contents(list):'').join(),
      groups.map(group=>group.map(seen).join()).join(' | ')].join('  '))
    waiting.length=0
  }
  const picture=({size,format,label,mipLevelCount=1}:{size:{width?:number;height?:number;depthOrArrayLayers?:number};format:string;label?:string;mipLevelCount?:number})=>{
    const own:Picture={kind:[label,size.width,size.height,size.depthOrArrayLayers,format].join('/'),writes:0,hash:''}
    return {picture:own,width:size.width??1,height:size.height??1,depthOrArrayLayers:size.depthOrArrayLayers??1,mipLevelCount,format,createView:()=>({picture:own}),destroy(){own.hash=GONE}}
  }
  const features=new Set(['core-features-and-limits','float32-filterable','rg11b10ufloat-renderable'])
  const limits={maxBindGroups:4,maxUniformBufferBindingSize:65536,maxStorageBufferBindingSize:2**27,maxSampledTexturesPerShaderStage:16,maxTextureDimension2D:8192,
    maxTextureArrayLayers:256,maxVertexAttributes:16,maxVertexBuffers:8,minUniformBufferOffsetAlignment:256}
  const nothing=()=>({})
  type Stage={module:{code:string};targets?:unknown;buffers?:unknown[]}
  function createRenderPipeline({layout,vertex,fragment,primitive,depthStencil,multisample}:{layout:{binds:number};vertex:Stage;fragment?:Stage;primitive:unknown;depthStencil:unknown;multisample:unknown}){
    // WebGPU refuses a blend that reads the alpha of a format without one.
    for(const {format,blend} of (fragment?.targets??[]) as {format?:string;blend?:unknown}[])
      if(format==='rg11b10ufloat'&&JSON.stringify(blend??'').includes('src-alpha'))throw Error('No alpha in '+format)
    const all=[vertex.module.code,fragment?.module.code,JSON.stringify([fragment?.targets,primitive,depthStencil,multisample])].join('\n')
    let at=pipelines.indexOf(all)
    if(at<0)at=pipelines.push(all)-1
    return {name:'pipeline '+at,takes:vertex.buffers?.length??0,binds:layout.binds,getBindGroupLayout:nothing}
  }
  const device={features,limits,lost:new Promise(()=>{}),addEventListener(){},pushErrorScope(){},popErrorScope:()=>Promise.resolve(null),destroy(){},
    createBuffer({size}:{size:number}){
      const store={bytes:new Uint8Array(size),stamp:1,hash:'',hashed:0,size,getMappedRange:()=>store.bytes.buffer,mapAsync:()=>Promise.resolve(),unmap(){store.stamp++},
        destroy(){Object.assign(store,{hash:GONE,hashed:store.stamp})}}
      return store
    },
    createTexture:picture,createSampler:nothing,createBindGroupLayout:nothing,createPipelineLayout:({bindGroupLayouts}:{bindGroupLayouts:unknown[]})=>({binds:bindGroupLayouts.length}),createQuerySet:()=>({destroy(){}}),
    createBindGroup:({entries}:{entries:Entry[]})=>entries.map(({resource})=>({resource})),
    createShaderModule:({code}:{code:string})=>{
      const taken=[...code.matchAll(/@location\( \d+ \)(?: @interpolate\([^)]*\))? (\w+) :/g)].map(([,name])=>name).filter(name=>RESERVED.has(name))
      if(taken.length)throw Error(`A shader cannot call an attribute ${taken.join(' or ')}`)
      return {code,getCompilationInfo:()=>Promise.resolve({messages:[]})}
    },
    createRenderPipeline,
    createRenderPipelineAsync:async(plan:Parameters<typeof createRenderPipeline>[0])=>{
      // Three takes the plan apart again before this is done.
      const made=createRenderPipeline(plan)
      await building
      return made
    },
    createRenderBundleEncoder(){
      recordings++
      return new Encoder()
    },
    createCommandEncoder:()=>({beginRenderPass:()=>new Encoder(waiting),finish:nothing,
      copyTextureToTexture(){},copyBufferToTexture(){},copyTextureToBuffer(){},
      // Everything that asks whether it is hidden is seen.
      resolveQuerySet(_set:unknown,_first:number,_count:number,store:Store){answers.add(store);store.bytes.fill(1)},
      copyBufferToBuffer(from:Store,_at:number,to:Store){if(answers.has(from))to.bytes.set(from.bytes)}}),
    queue:{submit,onSubmittedWorkDone:()=>Promise.resolve(),
      writeBuffer(store:Store,offset:number,data:ArrayBuffer|ArrayBufferView,from=0,size?:number){
        const step='BYTES_PER_ELEMENT' in data?Number(data.BYTES_PER_ELEMENT):1
        const part=view(data).subarray(from*step,size===undefined?undefined:(from+size)*step)
        store.bytes.set(part,offset)
        store.stamp++
        sent+=part.length
      },
      writeTexture({texture}:{texture:{picture:Picture}},data:ArrayBuffer|ArrayBufferView){
        texture.picture.writes++
        texture.picture.hash='#'+digest(view(data))
      },
      copyExternalImageToTexture(_:unknown,{texture}:{texture:{picture:Picture}}){texture.picture.writes++}}}
  const context={configure(){},unconfigure(){},getCurrentTexture:()=>picture({size:{width:canvas.width,height:canvas.height},format:'bgra8unorm',label:'canvas'})}
  const canvas={width:320,height:180,clientWidth:320,clientHeight:180,style:{},addEventListener(){},removeEventListener(){},setAttribute(){},getContext:()=>context}
  return {
    canvas:canvas as unknown as HTMLCanvasElement,
    /** What was drawn since the last call. */
    take:()=>notes.splice(0),
    /** Shaders that are built ahead are not ready before this is. */
    slow(until:Promise<unknown>){building=until},
    /** Bytes sent to buffers so far. */
    sent:()=>sent,
    /** How often draws were recorded so far. */
    recordings:()=>recordings,
    /** The next renderer that asks for a graphics card gets this one. */
    plug(){
      Object.defineProperty(globalThis,'navigator',{configurable:true,value:{userAgent:'node',gpu:{getPreferredCanvasFormat:()=>'bgra8unorm',
        requestAdapter:()=>Promise.resolve({features,limits,requestDevice:()=>Promise.resolve(device)})}}})
    },
  }
}

/** What a page has and Node has not, as far as the renderer and the vehicles ask. */
export function bePage(){
  const flags=(...names:string[])=>Object.fromEntries(names.map((name,i)=>[name,1<<i]))
  const noop=()=>{}
  const paper=()=>({width:1,height:1,style:{},setAttribute:noop,addEventListener:noop,
    getContext:()=>new Proxy({createLinearGradient:()=>({addColorStop:noop}),createRadialGradient:()=>({addColorStop:noop}),measureText:()=>({width:10})},{get:(target,key):unknown=>Reflect.get(target,key)??noop})})
  Object.assign(globalThis,{self:globalThis,location:{search:''},matchMedia:()=>({matches:true,addEventListener:noop}),
    document:{createElement:paper,createElementNS:paper},requestAnimationFrame:()=>0,cancelAnimationFrame:noop,GPURenderBundleEncoder:Encoder,
    GPUShaderStage:flags('VERTEX','FRAGMENT','COMPUTE'),GPUMapMode:flags('READ','WRITE'),
    GPUBufferUsage:flags('MAP_READ','MAP_WRITE','COPY_SRC','COPY_DST','INDEX','VERTEX','UNIFORM','STORAGE','INDIRECT','QUERY_RESOLVE'),
    GPUTextureUsage:flags('COPY_SRC','COPY_DST','TEXTURE_BINDING','STORAGE_BINDING','RENDER_ATTACHMENT')})
}
