import {InterleavedBufferAttribute,type BufferAttribute} from 'three'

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

/** Three fills a new buffer through `getMappedRange`. Safari asks its graphics process for that and waits for the answer,
 * which comes only after all shaders that were ordered before, also those that are being built ahead. On an iPhone one
 * takes up to a second. `writeBuffer` does not wait. The buffer outlives the numbers, so it must not hold on to them. */
export function sendWithoutWaiting(device:Pick<GPUDevice,'createBuffer'|'queue'>){
  const {createBuffer}=device,copyTo=8
  device.createBuffer=wanted=>{
    if(!wanted.mappedAtCreation)return createBuffer.call(device,wanted)
    const {size,usage,label}=wanted
    let numbers:ArrayBuffer|undefined=new ArrayBuffer(size)
    const buffer=createBuffer.call(device,{size,usage:usage|copyTo,...(label===undefined?{}:{label})})
    return Object.assign(buffer,{
      getMappedRange(){
        if(!numbers)throw Error('These numbers are sent')
        return numbers
      },
      unmap(){
        if(numbers)device.queue.writeBuffer(buffer,0,numbers)
        numbers=undefined
      }
    })
  }
}

export interface Widening {attributeUtils:{createAttribute(list:BufferAttribute|InterleavedBufferAttribute,usage:number):void}}

/** Three widens whole numbers of 8 and 16 bits to 32 for WebGPU, which takes them as they are
 * when each vertex fills four bytes or a multiple. The people in a street are half as large then. */
export function keepNarrow({attributeUtils}:Widening){
  const {createAttribute}=attributeUtils,vertex=32
  attributeUtils.createAttribute=(list,usage)=>{
    const {normalized}=list
    // Three asks for `false` alone before it widens. Everything else takes a zero for the same.
    const fits=normalized===false&&usage&vertex&&!(list instanceof InterleavedBufferAttribute)&&list.itemSize>1&&list.itemSize*list.array.BYTES_PER_ELEMENT%4===0
    if(fits)Object.assign(list,{normalized:0})
    try{createAttribute.call(attributeUtils,list,usage)}
    finally{if(fits)Object.assign(list,{normalized})}
  }
}
