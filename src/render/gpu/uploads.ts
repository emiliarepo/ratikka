import {InterleavedBufferAttribute,type BufferAttribute} from 'three'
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
