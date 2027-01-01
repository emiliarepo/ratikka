import {SRGBColorSpace} from 'three'
import {drawnPicture} from '../../render/drawn.js'
import type {Poster} from './choice.js'

export const WIDE=640,HIGH=960
const COLUMNS=3,ROWS=2
/** Plain card under the posters, for the mounts. */
const CARD=16
/** An empty case, as dark as its mount. */
const EMPTY='#23272a'
const width=COLUMNS*WIDE,height=ROWS*HIGH+CARD
/** The plain card on a sheet, as [x, height, y, x]. */
export const card=[.6,.4*CARD/height,.3*CARD/height,.4] as const
/** One poster on a sheet, as [left, bottom, right, top]. */
export function cell(i:number){
  const u=i%COLUMNS/COLUMNS,v=1-(Math.floor(i/COLUMNS)+1)*HIGH/height,edge=1.5
  return [u+edge/width,v+edge/height,u+(WIDE-edge)/width,v+(HIGH-edge)/height] as const
}

const file=(name:Poster)=>new URL('../../adverts/'+name+'.webp',import.meta.url)
let held=false
const queued:Array<()=>void>=[]

/** Hold poster image fetches until boot has shown the menu (or a journey begins). */
export function deferAdverts(on:boolean){
  held=on
  if(!on)while(queued.length)queued.shift()!()
}

async function picture(name:Poster,scale:number,signal:AbortSignal){
  const response=await fetch(file(name),{signal})
  if(!response.ok)throw Error('No poster '+name)
  return createImageBitmap(await response.blob(),{resizeWidth:WIDE*scale,resizeHeight:HIGH*scale,resizeQuality:'high'})
}

/** Up to six posters on one texture. `ready` calls back when they can be hung, and with white paper if they cannot be fetched. */
export function posterSheet(names:readonly Poster[],scale:number){
  const leaving=new AbortController()
  let pictures:(ImageBitmap|undefined)[]=[],shown=false,blank=false
  function release(){
    // The painter can be paused between two posters. Empty its iterator too.
    for(const image of pictures)image?.close()
    pictures.length=0
  }
  const load=async()=>{
    pictures=await Promise.all(names.map(name=>picture(name,scale,leaving.signal).catch(()=>undefined)))
    blank=!pictures.some(Boolean)
    if(leaving.signal.aborted)release()
  }
  const map=drawnPicture(width*scale,height*scale,function*(c){
    c.scale(scale,scale)
    c.fillStyle='#fff'
    c.fillRect(0,0,width,height)
    // The pictures went after the first upload. A sheet that left the card while nobody saw it asks for them again, and
    // so does a lost graphics context. Until they are back the cases are dark. White ones lit a whole tunnel.
    if(!pictures.length&&shown&&!blank){
      c.fillStyle=EMPTY
      c.fillRect(0,0,width,height-CARD)
      load().then(()=>{if(!leaving.signal.aborted)map.needsUpdate=true})
    }
    for(const [i,image] of pictures.entries()){
      if(!image)continue
      c.drawImage(image,i%COLUMNS*WIDE,Math.floor(i/COLUMNS)*HIGH,WIDE,HIGH)
      yield
    }
  })
  map.anisotropy=4
  map.colorSpace=SRGBColorSpace
  map.onUpdate=()=>{
    release()
    shown=true
  }
  function ready(hang:()=>void){
    const done=()=>{if(!leaving.signal.aborted)hang()}
    if(typeof createImageBitmap!=='function'){done();return}
    const start=()=>{if(!leaving.signal.aborted)load().then(done)}
    if(held)queued.push(start)
    else start()
  }
  return {map,ready,dispose(){
    leaving.abort()
    release()
    map.dispose()
  }}
}
