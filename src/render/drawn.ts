import {CanvasTexture,type Texture} from 'three'
import {complete,type Steps} from '../core/works.js'

interface Picture {readonly canvas?:HTMLCanvasElement;readonly width:number;readonly height:number;ahead:()=>Steps}
const painted=new WeakMap<object,Picture>()
/** The canvas behind a drawn picture as it is now, without painting it. */
export const canvasOf=(source:object)=>painted.get(source)?.canvas

/** Paint a drawn picture before its upload, a part at a time where its painter
 * allows that. It stays until it is read, so upload it soon. */
export function* paintAhead(map:Texture):Steps{
  const picture=painted.get(map.source)
  if(picture)yield* picture.ahead()
}

/** Tell of a picture that comes in another way, for those who paint ahead and those who ask for its size. */
export function foretell(map:Texture,width:number,height:number,ahead:()=>Steps){
  painted.set(map.source,{canvas:undefined,width,height,ahead})
}

const halvings=new WeakMap<Texture,number>()
/** Halve the sides of this drawn picture so many times whenever it is uploaded from now on. */
export function shrink(map:Texture,times:number){if(times)halvings.set(map,times);else halvings.delete(map)}
/** The full size of a drawn picture, and whether it goes up smaller. */
export function shrunk(map:Texture){
  const {width=0,height=0}=painted.get(map.source)??{}
  return {width,height,small:halvings.has(map)}
}
/** How many pixels a drawn picture has in full. */
export function drawnSize(map:Texture){
  const picture=painted.get(map.source)
  return picture&&picture.width*picture.height
}
/** The picture that is uploaded now. Another picture may be painted from it at the same time, and gets it in full. */
let uploading:Texture|undefined
/** Halve it as often as this. One step to a quarter would leave out pixels. */
function halved(canvas:HTMLCanvasElement,times:number){
  let from=canvas
  for(let i=1;i<=times;i++){
    const to=document.createElement('canvas'),width=Math.max(1,canvas.width>>i),height=Math.max(1,canvas.height>>i)
    to.width=width
    to.height=height
    const c=to.getContext('2d')
    if(!c)throw new Error('A drawn picture requires a 2D canvas context')
    c.imageSmoothingQuality='high'
    c.drawImage(from,0,0,width,height)
    if(from!==canvas)from.width=from.height=0
    from=to
  }
  return from
}

// Three's WebGL 2 fallback looks at the image of every texture in every frame.
// The display says when it uploads, and no other look paints anything.
let uploads:number|undefined
/** Pictures are painted only inside `upload` from now on. */
export function paintOnlyFor<A extends [Texture,...unknown[]],R>(upload:(...args:A)=>R){
  uploads??=0
  return (...args:A)=>{
    const before=uploading
    uploads=(uploads??0)+1
    uploading=args[0]
    try{return upload(...args)}finally{uploads--;uploading=before}
  }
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
  let whole=false,leaving=false,steps:Steps|undefined,small:HTMLCanvasElement|undefined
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
  painted.set(map.source,{canvas,width:w,height:h,*ahead(){
    if(whole)return
    const own=steps??=paint()
    // Someone may read the picture between two parts, and finish it.
    while(steps===own){
      // One picture may show another, which is then painted as well.
      const before=uploads
      if(uploads!==undefined)uploads++
      try{if(own.next().done)steps=undefined}finally{uploads=before}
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
        if(small)small.width=small.height=0
        small=undefined
      })
    }
    const times=uploading?.source===map.source?halvings.get(uploading):undefined
    if(times)return small??=halved(canvas,times)
    return canvas
  }})
  return map
}
