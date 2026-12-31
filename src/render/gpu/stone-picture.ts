import {DataTexture,LinearFilter,LinearMipmapLinearFilter,RepeatWrapping} from 'three'
import {sliced} from '../../core/works.js'
import {heap,type Heap} from '../broken-stone.js'

/** Points along a side of the picture, the metres that it shows, and the depth that its height fits in. */
const SIZE=1024
export const METRES=1.92,DEPTH=.15

let picture:DataTexture|undefined
const waiting:((stones:Heap)=>void)[]=[]
let poured:Heap|undefined
/** Heaped stone from above, one for all tracks. In red and green the slope along x and z, in blue the height, and in alpha how light it is.
 * It is even until somebody draws it first. Then the stones are poured a little at a time. */
export function stonePicture(){
  if(picture)return picture
  const pixels=new Uint8Array(SIZE*SIZE*4)
  for(let i=0;i<pixels.length;i+=4){pixels[i]=pixels[i+1]=128;pixels[i+2]=130;pixels[i+3]=140}
  const made=picture=new DataTexture(pixels,SIZE,SIZE)
  made.wrapS=made.wrapT=RepeatWrapping
  made.generateMipmaps=true
  made.minFilter=LinearMipmapLinearFilter
  made.magFilter=LinearFilter
  made.anisotropy=8
  made.needsUpdate=true
  made.onUpdate=()=>{
    made.onUpdate=null
    void sliced(heap(SIZE,METRES),()=>new Promise(done=>setTimeout(done,12)),3).then(stones=>{
      pixels.set(stones.pixels)
      made.needsUpdate=true
      poured=stones
      for(const tell of waiting.splice(0))tell(stones)
    })
  }
  return made
}
/** Get the stones themselves once they lie. */
export function whenPoured(tell:(stones:Heap)=>void){
  if(poured)tell(poured)
  else waiting.push(tell)
}
