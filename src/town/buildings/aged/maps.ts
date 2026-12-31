import {DataArrayTexture,LinearFilter,LinearMipmapLinearFilter,RepeatWrapping} from 'three'
import type {Node,TextureNode} from 'three/webgpu'
import {abs,clamp,float,max,smoothstep,texture,vec2,vec4} from 'three/tsl'
import {number} from '../../../render/gpu/nodes.js'
import {complete} from '../../../core/works.js'
import {ACROSS,KINDS,SIDE,STEEP,grains} from './grains.js'
import {HIGH,PIPE,SILL,SPANS,rain} from './runs.js'

type F=Node<'float'>
type V2=Node<'vec2'>
type V4=Node<'vec4'>

function sheet(pixels:Uint8Array<ArrayBuffer>,wide:number,high:number,layers:number){
  const map=new DataArrayTexture(pixels,wide,high,layers)
  return Object.assign(map,{wrapS:RepeatWrapping,wrapT:RepeatWrapping,magFilter:LinearFilter,minFilter:LinearMipmapLinearFilter,generateMipmaps:true,anisotropy:8,needsUpdate:true})
}
/** One sheet for all, because a shader may read only so many: first the materials, then the rain below two kinds of edges in each layer. */
const LAYERS=KINDS+SPANS.length/2
const all=texture(sheet(new Uint8Array(4*LAYERS).fill(128),1,1,LAYERS)) as TextureNode
/** 1 as soon as the sheet is here, else 0. Give `agedEdition` to `steady` with every material that reads them. */
export const weathered=number(0),agedEdition=number(0)

const read=(at:V2,layer:number,x:V2,y:V2)=>
  vec4((all as unknown as {sample(at:V2):{depth(layer:F):{grad(x:V2,y:V2):V4}}}).sample(at).depth(float(layer)).grad(x,y))

/** How far a place on the wall moves in a pixel to the right and in one down. Taken before any branch. */
export interface Steps {x:V2;y:V2}
/** The rain below an edge: soot, water, what is washed pale, and rust, algae or broken edges. `along` and `down` are metres. For sills and pipes `along`
 * counts from the end of the sill or the middle of the pipe, and `lot` from 0 to 1 chooses one of the pictures. */
export function stained(kind:number,along:F,down:F,{x,y}:Steps,lot:F=float(0)):V4{
  const {along:wide,down:deep,lots}=SPANS[kind],scale=vec2(1/wide,-.5/deep),own=wide/lots
  // Keep half a hand's width away from the picture beside it, which would shine through from afar.
  const u=kind===SILL||kind===PIPE?lot.mul(lots).floor().min(lots-1).add(.5).div(lots).add(clamp(along,-own*.46,own*.46).div(wide)):along.div(wide).add(lot)
  // Two pictures lie above each other and have nothing to do with each other. A coarse pixel would read both at their seam, and draw a dash of algae
  // out of the broken foot of a wall.
  const rim=max(abs(x.y),abs(y.y)).div(deep).mul(1.5).add(3/HIGH).min(.45),v=clamp(down.div(deep),rim,rim.oneMinus()).add(kind%2).mul(.5)
  // What lies at the rim of a picture must not run on beside it.
  const ends=kind===SILL||kind===PIPE?smoothstep(own*.3,own*.44,abs(along)).oneMinus():float(1)
  return read(vec2(u,v),KINDS+(kind>>1),x.mul(scale),y.mul(scale)).mul(weathered).mul(ends)
}
/** What a wall is made of at a place in metres: how it leans, its shade around 1, and the last number of the sheet. */
export function matterAt(kind:number,p:V2,{x,y}:Steps){
  const s=read(p.div(ACROSS),kind,x.div(ACROSS),y.div(ACROSS)).toVar()
  return {lean:s.xy.mul(255).sub(128).div(STEEP).mul(weathered),shade:s.z.mul(255).sub(128).div(127).mul(weathered),more:s.w}
}

let asked=false
/** Work out the sheet beside the game, once. It takes two seconds of one processor. Where nothing can run beside it, it is done on the spot. */
export function weather(){
  if(asked)return
  asked=true
  const show=(runs:Uint8Array<ArrayBuffer>,own:Uint8Array<ArrayBuffer>)=>{
    const pixels=new Uint8Array(own.length+runs.length)
    pixels.set(own)
    pixels.set(runs,own.length)
    all.value=sheet(pixels,SIDE,SIDE,LAYERS)
    weathered.value=1
    agedEdition.value++
  }
  const here=()=>{show(complete(rain()),complete(grains()))}
  if(typeof Worker==='undefined')return
  const from=(name:string)=>JSON.stringify(new URL(name,import.meta.url).href)
  const script=URL.createObjectURL(new Blob([`import {rain} from ${from('runs.js')};import {grains} from ${from('grains.js')};
const all=steps=>{for(;;){const s=steps.next();if(s.done)return s.value}},a=all(rain()),b=all(grains());postMessage([a,b],[a.buffer,b.buffer])`],{type:'text/javascript'}))
  const worker=new Worker(script,{type:'module'}),end=()=>{worker.terminate();URL.revokeObjectURL(script)}
  worker.onmessage=({data:[a,b]}:MessageEvent<[Uint8Array<ArrayBuffer>,Uint8Array<ArrayBuffer>]>)=>{end();show(a,b)}
  worker.onerror=()=>{end();here()}
}
