import {CanvasTexture} from 'three'

const painted=new WeakMap<object,HTMLCanvasElement>()
/** The canvas behind a drawn picture as it is now, without painting it. */
export const canvasOf=(source:object)=>painted.get(source)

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

/** A picture drawn by the page. It is painted when somebody reads it, which is
 * normally the upload to the graphics chip, and forgotten straight after. A
 * canvas that stays would keep the same picture several times over: in the
 * page, in its drawing surface and in the texture. A picture that has to be
 * uploaded again, as after a lost graphics context, is painted again. So `draw`
 * must cover the whole picture and give the same result each time.
 * Set `needsUpdate` when the result has changed. */
export function drawnPicture(w:number,h:number,draw:(c:CanvasRenderingContext2D,canvas:HTMLCanvasElement)=>void){
  const canvas=document.createElement('canvas'),map=new CanvasTexture(canvas)
  let whole=false
  function paint(){
    canvas.width=w
    canvas.height=h
    const c=canvas.getContext('2d')
    if(!c)throw new Error('A drawn picture requires a 2D canvas context')
    whole=true
    draw(c,canvas)
    return canvas
  }
  // Without a page there is no upload to wait for.
  if(typeof matchMedia!=='function'){
    paint()
    return map
  }
  canvas.width=canvas.height=0
  painted.set(map.source,canvas)
  Object.defineProperty(map.source,'data',{configurable:true,enumerable:true,get(){
    if(whole||uploads===0)return canvas
    paint()
    // The upload copies the picture before the current task ends.
    queueMicrotask(()=>{
      whole=false
      canvas.width=canvas.height=0
    })
    return canvas
  }})
  return map
}
