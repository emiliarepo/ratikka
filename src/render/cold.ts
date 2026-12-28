import {Line,Mesh,Points,StaticDrawUsage,type BufferAttribute,type InterleavedBuffer,type InterleavedBufferAttribute,type Object3D} from 'three'
import type {Work} from '../core/works.js'

// Shapes far away, and those that the graphics chip already has, wait as a quarter of their bytes. An iPhone closes a
// page at 1536 MB and counts what the page has on the graphics chip as well.

type Numbers=BufferAttribute['array']
type Kind=new(buffer:ArrayBufferLike|number,at?:number,length?:number)=>Numbers
type Holder=BufferAttribute|InterleavedBuffer

/** Shorter lists are not worth the trouble. */
const LEAST=8192,RUN=64,LITERAL=128
const seen=new Int32Array(65536),scratch=new Uint8Array(1<<20)
const slot=(word:number)=>Math.imul(word,0x9e3779b1)>>>16

/** Shapes repeat whole corners, normals and colours. Write each word of 32 bits as it is, or as a run that stood up to
 * 65535 words earlier. Undefined when that saves less than a sixth. */
export function pack(words:Uint32Array):Uint8Array|undefined{
  const count=words.length,most=Math.floor(count*4*.85)
  // A run costs up to three bytes, and a stretch of literals one more than its words.
  const out=most+LITERAL*4+8<=scratch.length?scratch:new Uint8Array(most+LITERAL*4+8)
  let n=0,literal=0,i=0
  const flush=(to:number)=>{
    while(literal<to&&n<=most){
      const end=Math.min(to,literal+LITERAL)
      out[n++]=end-literal-1
      for(;literal<end;literal++){
        const word=words[literal]
        out[n++]=word;out[n++]=word>>>8;out[n++]=word>>>16;out[n++]=word>>>24
      }
    }
    return n<=most
  }
  seen.fill(-1)
  while(i<count){
    const word=words[i],at=slot(word),j=seen[at],back=i-j
    seen[at]=i
    if(j<0||words[j]!==word||back>65535){i++;continue}
    let run=1
    while(run<RUN&&i+run<count&&words[j+run]===words[i+run])run++
    if(!flush(i))return
    if(back<256){out[n++]=LITERAL-1+run;out[n++]=back}
    else{out[n++]=LITERAL+RUN-1+run;out[n++]=back;out[n++]=back>>>8}
    for(let k=1;k<run;k++)seen[slot(words[i+k])]=i+k
    literal=i+=run
  }
  return flush(count)?out.slice(0,n):undefined
}

export function unpack(bytes:Uint8Array,count:number,words=new Uint32Array(count)):Uint32Array<ArrayBuffer>{
  for(let i=0,n=0;i<count;){
    const tag=bytes[n++]
    if(tag<LITERAL){
      for(const end=i+tag+1;i<end;n+=4)words[i++]=bytes[n]|bytes[n+1]<<8|bytes[n+2]<<16|bytes[n+3]<<24
      continue
    }
    const far=tag>=LITERAL+RUN,run=tag-(far?LITERAL+RUN:LITERAL)+1,back=far?bytes[n++]|bytes[n++]<<8:bytes[n++]
    for(const end=i+run;i<end;i++)words[i]=words[i-back]
  }
  return words
}

/** Three only asks what kind of numbers a list has, and how long it is. */
let glancing=false
/** Three copies the numbers to the graphics chip and does not keep them. */
let lending=false
/** So what it borrows shares one block, unless it is longer. A phone would keep each of them until its next collection. */
const LOAN=1<<21
let loan:ArrayBuffer|undefined
const guard=(look:boolean)=>
  <A extends unknown[],R>(run:(...args:A)=>R):(...args:A)=>R=>(...args)=>{
    const glanced=glancing,lent=lending
    glancing=look;lending=!look
    try{return run(...args)}finally{glancing=glanced;lending=lent}
  }
export const glance=guard(true)
export const lend=guard(false)

const getter=(list:object)=>Object.getOwnPropertyDescriptor(list,'array')?.get
/** Whether these numbers are packed away. Reading them would unpack them for good. */
export const isPacked=(list:object)=>!!getter(list)
/** Bytes of a list once it is unpacked. */
export const sizeOf=(list:{readonly array:ArrayBufferView})=>glance(()=>list.array.byteLength)()

// The corners of the next quad are those of the last one plus four, and a quad has six of them.
const QUAD=6
function step(list:Numbers,by:1|-1){
  if(by<0)for(let i=list.length-1;i>=QUAD;i--)list[i]-=list[i-QUAD]
  else for(let i=QUAD;i<list.length;i++)list[i]+=list[i-QUAD]
}

/** Somebody read these again, and would each time. */
const woken=new WeakSet<Holder>()

/** Pack a list without loss. It stays the same object, and the first look at its numbers brings them back.
 * Nobody else may hold `array` and write to it later. */
export function chill(list:Holder,corners=false){
  if(isPacked(list))return
  const {array}=list,{length,byteLength:bytes}=array
  // Differences of fractions would be rounded.
  const index=corners&&(array instanceof Uint32Array||array instanceof Uint16Array)
  if(bytes<LEAST||array.byteOffset||array.buffer.byteLength!==bytes)return
  const Kind=array.constructor as Kind,whole=bytes+3>>2<<2
  let words:Uint32Array
  if(index||whole!==bytes){
    const copy=new Uint8Array(whole)
    copy.set(new Uint8Array(array.buffer))
    if(index)step(new Kind(copy.buffer),-1)
    words=new Uint32Array(copy.buffer)
  }else words=new Uint32Array(array.buffer)
  const packed=pack(words)
  if(!packed)return
  woken.delete(list)
  let hollow:Numbers|undefined,lent:Numbers|undefined
  const install=(value:Numbers)=>{
    Object.defineProperty(list,'array',{value,writable:true,configurable:true,enumerable:true})
    return value
  }
  Object.defineProperty(list,'array',{configurable:true,enumerable:true,
    get(){
      if(glancing)return hollow??=Object.defineProperty(new Kind(0),'byteLength',{value:bytes})
      if(lending&&whole<=LOAN){
        loan??=new ArrayBuffer(LOAN)
        unpack(packed,whole/4,new Uint32Array(loan,0,whole/4))
        const value=new Kind(loan,0,length)
        if(index)step(value,1)
        return lent=value
      }
      const {buffer}=unpack(packed,whole/4),value=new Kind(whole===bytes?buffer:buffer.slice(0,bytes))
      if(index)step(value,1)
      if(lending)return lent=value
      woken.add(list)
      return install(value)
    },
    set(value:Numbers){
      // Three writes back what it has just read.
      if(value!==lent)install(value)
      lent=undefined
    }})
}

/** Pack all shapes below `root` that never change. What moves within them wakes by itself. What somebody has read since
 * it was packed stays open, unless those who read it are `done`, as when a place has just been built. */
export function* chillShapes(root:Object3D,done=false):Work{
  const rest=[root]
  let work=0
  while(rest.length){
    const o=rest.pop()!
    rest.push(...o.children)
    if(!(o instanceof Mesh||o instanceof Line||o instanceof Points))continue
    const {geometry}=o,{attributes,index}=geometry
    for(const [list,corners] of [...Object.values(attributes).map(a=>[a,false] as const),[index,true] as const]){
      if(!list||'isStorageBufferAttribute' in list)continue
      const held:Holder='data' in list?(list as InterleavedBufferAttribute).data:list
      // Three raises the version of normals that it works out for a new shape.
      const fresh=!held.version||held===attributes.normal&&held.version===1&&!(attributes.position as BufferAttribute).version
      if(held.usage!==StaticDrawUsage||!fresh||!done&&woken.has(held)||isPacked(held)||held.array.byteLength<LEAST)continue
      // The view must not wake a distant shape to learn where it is.
      if(!geometry.boundingSphere&&attributes.position)geometry.computeBoundingSphere()
      if(!geometry.boundingBox&&attributes.position)geometry.computeBoundingBox()
      chill(held,corners)
      if((work+=held.count)<20000)continue
      work=0
      yield
    }
  }
}
