import {CompressedTexture,RGBA_ASTC_4x4_Format,type Texture} from 'three'
import type {Steps} from '../core/works.js'
import type {Packed,Unpacked} from './astc-worker.js'
import {packNothing,type Size} from './astc.js'
import {drawnPicture,foretell} from './drawn.js'

type Paint=(c:CanvasRenderingContext2D,canvas:HTMLCanvasElement)=>Steps|void
export interface Repainted {readonly map:Texture;repaint():void}

let able=false
/** Told once the graphics chip is known. */
export function pressPictures(on:boolean){able=on&&typeof Worker==='function'}

function press(picture:Unpacked):Promise<Size[]>{
  return new Promise((resolve,reject)=>{
    const worker=new Worker(new URL('./astc-worker.js',import.meta.url),{type:'module',name:'RC pictures'})
    worker.onmessage=({data}:MessageEvent<Packed>)=>{
      worker.terminate()
      resolve(data.sizes)
    }
    worker.onerror=event=>{
      event.preventDefault()
      worker.terminate()
      reject(Error(event.message||'The picture worker stopped'))
    }
    worker.postMessage(picture,[picture.px.buffer])
  })
}

/** A picture drawn by the page that a phone keeps at a quarter of the size. The graphics chip never sees it in full.
 * A new season paints it again, and the old one stays until the new one is packed. */
export function pressedPicture(width:number,height:number,draw:Paint):Repainted{
  if(!able){
    const map=drawnPicture(width,height,draw)
    return {map,repaint(){map.needsUpdate=true}}
  }
  // Three's own stand-in is one pixel, and no packed picture can be that small.
  const map=new CompressedTexture(packNothing(width,height),width,height,RGBA_ASTC_4x4_Format)
  map.needsUpdate=true
  let wanted=1,shown=0,steps:Steps|undefined
  function* make():Steps{
    while(shown!==wanted){
      const edition=wanted,canvas=document.createElement('canvas')
      canvas.width=width
      canvas.height=height
      const c=canvas.getContext('2d',{willReadFrequently:true})
      if(!c)throw Error('A drawn picture requires a 2D canvas context')
      let packed:Size[]|undefined,fault:unknown
      try{
        const parts=draw(c,canvas)
        if(parts)yield* parts
        const {data}=c.getImageData(0,0,width,height)
        const at=performance.now();press({px:data,width,height}).then(sizes=>{packed=sizes;(globalThis as {PL?:{errors:string[]}}).PL?.errors.push('packing '+Math.round(performance.now()-at)+' ms')},(why:unknown)=>{fault=why})
      }finally{canvas.width=canvas.height=0}
      while(!packed&&!fault)yield 'wait'
      if(!packed)throw fault
      map.mipmaps=packed
      map.needsUpdate=true
      shown=edition
    }
  }
  /** Whoever waits for the picture drives it on. Nobody does after a change of season, so it also drives itself. */
  function drive(){
    if(!steps)return
    if(advance())setTimeout(drive,8)
  }
  function advance(){
    if(!steps)return false
    if(!steps.next().done)return true
    steps=undefined
    return false
  }
  function begin(){
    if(steps)return
    steps=make()
    setTimeout(drive,8)
  }
  foretell(map,width,height,function*(){
    if(shown!==wanted)begin()
    while(advance())yield 'wait'
  })
  return {map,repaint(){
    wanted++
    begin()
  }}
}
