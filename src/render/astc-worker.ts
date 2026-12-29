import {packAll,turnOver,type Size} from './astc.js'

export interface Unpacked {px:Uint8ClampedArray<ArrayBuffer>;width:number;height:number}
export type Packed={sizes:Size[]}

self.onmessage=({data:{px,width,height}}:MessageEvent<Unpacked>)=>{
  const sizes=packAll(turnOver(px,width,height),width,height)
  self.postMessage({sizes} satisfies Packed,{transfer:sizes.map(size=>size.data.buffer)})
}
