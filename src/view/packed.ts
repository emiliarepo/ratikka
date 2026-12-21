import {type BufferAttribute, Float16BufferAttribute, Mesh, MeshBasicMaterial, type Object3D, type BufferGeometry,InterleavedBuffer, InterleavedBufferAttribute, StaticDrawUsage} from 'three'

// Static scenery only, before first render. Pack signed unit normals and
// linear colour together in one 12-byte stride. Never quantise positions,
// UVs, procedural IDs, HDR tints or data that can be animated in place.
export function packSurface(geometry:BufferGeometry){
  const {normal,color}=geometry.attributes
  if(!normal||!color||normal.count<1024||normal.count!==color.count)return
  for(const a of [normal,color]){
    if(a instanceof InterleavedBufferAttribute||a.itemSize!==3||a.usage!==StaticDrawUsage||a.normalized||
      !(a.array instanceof Float32Array))return
  }
  const n=normal.array,c=color.array
  const values=new Int16Array(n.length*2)
  for(let i=0,j=0;i<n.length;i+=3,j+=6){
    for(let k=0;k<3;k++){
      const v=n[i+k],t=c[i+k]
      if(!(v>=-1&&v<=1&&t>=0&&t<=1))return
      values[j+k]=Math.round(v*32767)
      values[j+3+k]=Math.round(t*32767)
    }
  }
  const buffer=new InterleavedBuffer(values,6)
  geometry.setAttribute('normal',new InterleavedBufferAttribute(buffer,3,0,true))
  geometry.setAttribute('color',new InterleavedBufferAttribute(buffer,3,3,true))
}

// Baked station lighting can exceed white. Keep the range and leave
// positions, collision indices, UVs and animated attributes alone.
export function packStationLighting(root:Object3D){
  root.traverse(o=>{
    if(!(o instanceof Mesh)||!(o.material instanceof MeshBasicMaterial))return
    const geometry:BufferGeometry=o.geometry
    const color=geometry.attributes.color
    if(!color||color instanceof InterleavedBufferAttribute||color.itemSize!==3||
      color.count<512||color.normalized||color.usage!==StaticDrawUsage||
      !(color.array instanceof Float32Array))return
    const values=color.array
    const packed=new Float16BufferAttribute(values.length,3)
    for(let i=0;i<values.length;i+=3){
      const r=values[i],g=values[i+1],b=values[i+2]
      if(!(Math.max(Math.abs(r),Math.abs(g),Math.abs(b))<=65504))return
      packed.setXYZ(i/3,r,g,b)
    }
    geometry.setAttribute('color',packed)
    storeCold(packed)
  })
}

// Called only on fresh panel geometry, before its arrays escape the builder.
export function storeStationPanels(geometry:BufferGeometry){
  const position=geometry.attributes.position
  if(!position||position.count*12<8192)return
  // Frustum tests must not wake a distant room.
  geometry.computeBoundingSphere()
  geometry.computeBoundingBox()
  for(const attr of [position,geometry.index,geometry.attributes.uv]){
    if(attr&&!(attr instanceof InterleavedBufferAttribute)&&attr.usage===StaticDrawUsage)storeCold(attr)
  }
}

const recent=new Int32Array(4096)
const scratch=new Uint8Array(256*1024)

// One byte per repeated coordinate or shade. A zero tag introduces a literal.
// Compare the underlying bits so even negative zero survives a round trip.
function storeCold(attribute:BufferAttribute){
  const a=attribute.array
  if(a.byteLength<8192||a.byteOffset||a.buffer.byteLength!==a.byteLength)return
  if(!(a instanceof Float32Array||a instanceof Uint16Array||a instanceof Uint32Array))return
  const words=a instanceof Float32Array?new Uint32Array(a.buffer):a
  const width=words.BYTES_PER_ELEMENT
  recent.fill(-256)
  const bytes=a.byteLength<=scratch.length?scratch:new Uint8Array(a.byteLength)
  let n=0,last=0
  for(let i=0;i<words.length;i++){
    const value=words[i]
    const slot=Math.imul(value,0x9e3779b1)>>>20,prev=recent[slot]
    recent[slot]=i
    if(n+width+1>=a.byteLength)return
    if(i-prev<=254&&words[prev]===value)bytes[n++]=i-prev
    else if(value===last+1)bytes[n++]=255
    else{
      bytes[n++]=0
      for(let j=0;j<width;j++)bytes[n++]=value>>>(8*j)
    }
    last=value
  }
  if(n>=a.byteLength*.85)return
  lazyArray(attribute,bytes.slice(0,n),words.length,a instanceof Float32Array,width)
  if(a.buffer instanceof ArrayBuffer){
    const buffer:ArrayBuffer & {transfer?:(size:number)=>ArrayBuffer}=a.buffer
    buffer.transfer?.(0)
  }
}

// Keep the BufferAttribute identity, count and upload callbacks. First CPU
// access or WebGL upload replaces the accessor and releases the compact copy.
function lazyArray(attribute:BufferAttribute,bytes:Uint8Array,length:number,float:boolean,width:number){
  function install(value:BufferAttribute['array']){
    Object.defineProperty(attribute,'array',{value,writable:true,configurable:true,enumerable:true})
    return value
  }
  Object.defineProperty(attribute,'array',{configurable:true,enumerable:true,set:install,get(){
    const words=width===2?new Uint16Array(length):new Uint32Array(length)
    for(let i=0,n=0;i<length;i++){
      const tag=bytes[n++]
      if(tag===255)words[i]=(i?words[i-1]:0)+1
      else if(tag)words[i]=words[i-tag]
      else{
        let value=0
        for(let j=0;j<width;j++)value|=bytes[n++]<<(8*j)
        words[i]=value
      }
    }
    return install(float?new Float32Array(words.buffer):words)
  }})
}
