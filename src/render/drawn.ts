import {CanvasTexture,type DataTexture,type Texture} from 'three'
import {complete,type Steps} from '../core/works.js'

interface Picture {canvas:HTMLCanvasElement;ahead:()=>Steps}
const painted=new WeakMap<object,Picture>()
/** The canvas behind a drawn picture as it is now, without painting it. */
export const canvasOf=(source:object)=>painted.get(source)?.canvas

/** Paint a drawn picture before its upload, a part at a time where its painter
 * allows that. It stays until it is read, so upload it soon. */
export function* paintAhead(map:Texture):Steps{
  const picture=painted.get(map.source)
  if(picture)yield* picture.ahead()
}

// Three's WebGL 2 fallback looks at the image of every texture in every frame.
// The display says when it uploads, and no other look paints anything.
let uploads:number|undefined
/** Pictures are painted only inside `upload` from now on. */
export function paintOnlyFor<A extends unknown[],R>(upload:(...args:A)=>R){
  uploads??=0
  return (...args:A)=>{
    uploads=(uploads??0)+1
    try{return upload(...args)}finally{uploads--}
  }
}

/** Let go of the numbers of a picture as soon as the graphics chip has them, and tell `gone`. For pictures that never
 * change, that the page does not read again, and that go for good with their shape. The chip keeps what it has when
 * someone asks for an update. If the picture was already taken off the chip, it comes back blank and not as an error. */
export function sendOnce<M extends DataTexture>(map:M,gone=()=>{}){
  map.onUpdate=()=>{
    map.onUpdate=null
    const {data,width,height}=map.image,size=data?.byteLength??0
    map.image={width,height,get data(){return uploads?new Uint8Array(size):null}}
    Object.defineProperty(map,'needsUpdate',{set(){}})
    gone()
  }
  return map
}

/** A picture drawn by the page. It is painted when somebody reads it, which is
 * normally the upload to the graphics chip, and forgotten straight after. A
 * canvas that stays would keep the same picture several times over: in the
 * page, in its drawing surface and in the texture. A picture that has to be
 * uploaded again, as after a lost graphics context, is painted again. So `draw`
 * must cover the whole picture and give the same result each time.
 * Set `needsUpdate` when the result has changed. */
export function drawnPicture(w:number,h:number,draw:(c:CanvasRenderingContext2D,canvas:HTMLCanvasElement)=>Steps|void){
  const canvas=document.createElement('canvas'),map=new CanvasTexture(canvas)
  let whole=false,leaving=false,steps:Steps|undefined
  function* paint():Steps{
    canvas.width=w
    canvas.height=h
    const c=canvas.getContext('2d')
    if(!c)throw new Error('A drawn picture requires a 2D canvas context')
    const parts=draw(c,canvas)
    if(parts)yield* parts
    whole=true
  }
  // Without a page there is no upload to wait for.
  if(typeof matchMedia!=='function'){
    complete(paint())
    return map
  }
  canvas.width=canvas.height=0
  painted.set(map.source,{canvas,*ahead(){
    if(whole)return
    const own=steps??=paint()
    // Someone may read the picture between two parts, and finish it.
    while(steps===own){
      if(own.next().done)steps=undefined
      yield
    }
  }})
  Object.defineProperty(map.source,'data',{configurable:true,enumerable:true,get(){
    if(uploads===0)return canvas
    if(!whole){
      const rest=steps??paint()
      steps=undefined
      complete(rest)
    }
    // The upload copies the picture before the current task ends.
    if(!leaving){
      leaving=true
      queueMicrotask(()=>{
        whole=leaving=false
        canvas.width=canvas.height=0
      })
    }
    return canvas
  }})
  return map
}
