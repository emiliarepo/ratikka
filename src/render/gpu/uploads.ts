import {InterleavedBufferAttribute,type BufferAttribute,type DataTexture} from 'three'
import {glance,lend} from '../cold.js'

/** Three's books on what the graphics card holds of each list of numbers. */
export interface Uploads {_attributes:{get(of:object):{version?:number};update(of:BufferAttribute,kind:unknown):void}}

/** Three sends a list marked `DynamicDrawUsage` whole in every picture, changed or
 * not. For the people in a street that is 4 MB a frame. Send it when its version
 * has gone up, as WebGL always has. The mark itself may stay. */
export function uploadChanges({_attributes}:Uploads){
  const {update}=_attributes
  _attributes.update=(list,kind)=>{
    const {version}=_attributes.get(list)
    if(version===undefined||version<list.version)update.call(_attributes,list,kind)
  }
}

const width=glance((list:BufferAttribute)=>list.array.BYTES_PER_ELEMENT)
export interface Widening {attributeUtils:{createAttribute(list:BufferAttribute|InterleavedBufferAttribute,usage:number):void}}

/** Three widens whole numbers of 8 and 16 bits to 32 for WebGPU, which takes them as they are
 * when each vertex fills four bytes or a multiple. The people in a street are half as large then. */
export function keepNarrow({attributeUtils}:Widening){
  const {createAttribute}=attributeUtils,vertex=32
  attributeUtils.createAttribute=(list,usage)=>{
    const {normalized}=list
    // Three asks for `false` alone before it widens. Everything else takes a zero for the same.
    const fits=normalized===false&&usage&vertex&&!(list instanceof InterleavedBufferAttribute)&&list.itemSize>1&&list.itemSize*width(list)%4===0
    if(fits)Object.assign(list,{normalized:0})
    try{createAttribute.call(attributeUtils,list,usage)}
    finally{if(fits)Object.assign(list,{normalized})}
  }
}

/** Maximum element gap between adjacent dirty uniform ranges to upload in one writeBuffer call.
 * Std140 vec3 uniforms leave 1-float padding gaps and small uniforms sit a few floats apart inside
 * the same CPU mirror buffer; merging them writes identical bytes with far fewer WebGPU IPC calls. */
const UNIFORM_MERGE_GAP=96

export interface UniformBinding {
  isUniformsGroup?:boolean
  buffer:ArrayBufferView|ArrayLike<number>
  updateRanges:readonly {start:number;count:number}[]
}
export interface BindingUploader {
  device:GPUDevice
  get(of:object):{buffer:GPUBuffer}
  bindingUtils:{updateBinding(binding:UniformBinding):void}
}

/** Three issues a separate `writeBuffer` for every non-contiguous uniform range, so each std140
 * `vec3` (3 floats followed by 1 float of padding) triggers its own IPC call. Coalesce nearby
 * ranges of a `UniformsGroup` since `binding.buffer` already mirrors the full GPU buffer. */
export function coalesceUniformUploads(backend:BindingUploader){
  const {bindingUtils}=backend,{updateBinding}=bindingUtils
  bindingUtils.updateBinding=binding=>{
    const {updateRanges,buffer:array}=binding
    if(!binding.isUniformsGroup||updateRanges.length<=1||!ArrayBuffer.isView(array)){
      updateBinding.call(bindingUtils,binding)
      return
    }
    const gpu=backend.get(binding).buffer,bpe=(array as Float32Array).BYTES_PER_ELEMENT||1,queue=backend.device.queue
    let start=updateRanges[0].start
    for(let i=0,l=updateRanges.length;i<l;i++){
      const range=updateRanges[i],next=updateRanges[i+1],end=range.start+range.count
      if(next!==undefined&&next.start>=end&&next.start-end<=UNIFORM_MERGE_GAP)continue
      queue.writeBuffer(gpu,start*bpe,array as Float32Array<ArrayBuffer>,start,end-start)
      if(next!==undefined)start=next.start
    }
  }
}

type Numbers=Float32Array|Uint32Array|Int32Array
/** Three sends a list of a shader whole whenever it looks at it, changed or not: the colours of the ground and
 * the lamps of the street once for each shader in each pass. Send it when its numbers are not those on the card. */
export function sendChangedLists(backend:Pick<BindingUploader,'bindingUtils'|'get'>){
  const {bindingUtils}=backend,{updateBinding}=bindingUtils,sent=new WeakMap<object,Numbers>()
  bindingUtils.updateBinding=binding=>{
    const {buffer:now,updateRanges}=binding
    if(binding.isUniformsGroup||updateRanges.length||!(now instanceof Float32Array||now instanceof Uint32Array||now instanceof Int32Array)){
      updateBinding.call(bindingUtils,binding)
      return
    }
    // By the buffer on the card, as a binding that comes back after a rest gets a new one.
    const {buffer}=backend.get(binding),last=sent.get(buffer)
    if(last?.length===now.length){
      let i=0
      while(i<now.length&&last[i]===now[i])i++
      if(i===now.length)return
      last.set(now)
    }else sent.set(buffer,now.slice())
    updateBinding.call(bindingUtils,binding)
  }
}

interface Glancing extends Widening {
  attributeUtils:Widening['attributeUtils']&{updateAttribute(list:BufferAttribute):void;getVertexBufferLayout(drawn:object):unknown}
  draw(...args:unknown[]):void
  createNodeBuilder(...args:unknown[]):{getTypeFromAttribute(list:BufferAttribute):unknown}
}
interface Books extends Uploads {_objects:{createRenderObject(...args:unknown[]):object}}

/** Numbers that are packed away stay so while Three draws them. It asks for their kind in every picture, and needs
 * the numbers themselves only to send them. */
export function keepPacked(display:Books,backend:Glancing){
  const {_attributes,_objects}=display,{attributeUtils}=backend
  _attributes.update=glance(_attributes.update.bind(_attributes))
  attributeUtils.createAttribute=lend(attributeUtils.createAttribute.bind(attributeUtils))
  attributeUtils.updateAttribute=lend(attributeUtils.updateAttribute.bind(attributeUtils))
  attributeUtils.getVertexBufferLayout=glance(attributeUtils.getVertexBufferLayout.bind(attributeUtils))
  backend.draw=glance(backend.draw.bind(backend))
  const {createNodeBuilder}=backend
  backend.createNodeBuilder=(...args)=>{
    const builder=createNodeBuilder.apply(backend,args)
    builder.getTypeFromAttribute=glance(builder.getTypeFromAttribute.bind(builder))
    return builder
  }
  // Every shape asks for its key, first of all as it is made.
  const {createRenderObject}=_objects
  let known=false
  _objects.createRenderObject=glance((...args:unknown[])=>{
    const drawn=createRenderObject.apply(_objects,args)
    if(!known){
      known=true
      const kind=Object.getPrototypeOf(drawn) as {getGeometryCacheKey(this:object):string},{getGeometryCacheKey}=kind
      const look=glance((of:object)=>getGeometryCacheKey.call(of))
      kind.getGeometryCacheKey=function(){return look(this)}
    }
    return drawn
  })
}

interface Card {backend:{device?:GPUDevice;get(of:object):{texture?:GPUTexture}}}
/** Send the first `width` texels of some rows of a map with four channels, from `row` on. Three can only send all of it, and still does
 * for a map that is new, when this says no, and for WebGL. */
export function sendRows(display:object,map:DataTexture,numbers:Float32Array<ArrayBuffer>|Uint8Array<ArrayBuffer>,row:number,width:number){
  const {backend}=display as Card,{device}=backend,texel=4*numbers.BYTES_PER_ELEMENT
  if(!device)return map.needsUpdate=true
  const {texture}=backend.get(map)
  if(!texture)return false
  device.queue.writeTexture({texture,origin:[0,row]},numbers,{bytesPerRow:width*texel},[width,numbers.byteLength/texel/width])
  return true
}
