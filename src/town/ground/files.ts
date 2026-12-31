import {hydrate} from './spatial.js'
import type {TramWays} from '../streets/signals/tracks.js'
import {asset} from '../../core/city-url.js'
import {cityFetch} from '../../core/ahead.js'
import {patiently} from '../../core/patient.js'
export {asset}
export async function cityResponse(url:URL,signal?:AbortSignal){
  const response=await cityFetch(url,{signal})
  if(!response.ok)throw Error('Missing '+new URL(url).pathname+' ('+response.status+')')
  const body=response.body
  if(url.pathname.endsWith('.json')||!body)return response
  // Hosts can decompress RC files. Inspect the first byte, then replay
  // that chunk without buffering a second copy of the whole city file.
  const reader=body.getReader()
  let first
  try{
    do{first=await reader.read()}while(!first.done&&!first.value.length)
  }finally{reader.releaseLock()}
  if(first.done)throw Error('Empty city file '+url.pathname)
  const chunk=first.value
  const stream=body.pipeThrough(new TransformStream<Uint8Array<ArrayBuffer>,Uint8Array<ArrayBuffer>>({
    start(controller){controller.enqueue(chunk)}
  }))
  return new Response(chunk[0]===31?stream.pipeThrough(new DecompressionStream('gzip')):stream)
}

export function fetchCity(url:URL):Promise<unknown>{
  return patiently(async()=>(await cityResponse(url)).json())
}

export const file=(name:string)=>fetchCity(asset(name))

// Fetch on the host for WebKit custom URL schemes, decompress and materialise
// typed arrays off-thread. Transfer the underlying allocation exactly once.
type Tile = ReturnType<typeof hydrate>
interface Job {
  key:string
  resolve:(tile:Tile)=>void
  reject:(error:Error)=>void
}
interface Request {id:number; buffer:ArrayBuffer; trams?:TramWays; lines:boolean}
type Reply = {id:number; tile:Tile} | {id:number; error:string}

export class TileReader{
  jobs:Map<number,Job>
  next:number
  workers:{worker:Worker;owned:Set<number>}[]
  cursor:number
  /** `trams` finds the tracks and signals of the trams in a tile. `lines` traces the kerbs as well. */
  constructor(private readonly trams?:(key:string)=>TramWays,private readonly lines=false){
    this.jobs=new Map<number,Job>()
    this.next=0
    this.workers=[]
    this.cursor=0
    if(typeof Worker==='undefined')return
    const code='import {hydrate} from '+JSON.stringify(new URL('spatial.js',import.meta.url).href)+';('+readTiles.toString()+')(hydrate)'
    const script=URL.createObjectURL(new Blob([code],{type:'text/javascript'}))
    const cores=typeof navigator!=='undefined'&&navigator.hardwareConcurrency?navigator.hardwareConcurrency:2
    const poolSize=Math.min(3,Math.max(1,cores>>1))
    for(let i=0;i<poolSize;i++){
      try{
        const worker=new Worker(script,{type:'module',name:'RC tiles '+i})
        const owned=new Set<number>()
        const slot={worker,owned}
        worker.onmessage=({data}:MessageEvent<Reply>)=>{
          const {id}=data
          owned.delete(id)
          const job=this.jobs.get(id)
          if(!job)return
          this.jobs.delete(id)
          if("error" in data)job.reject(Error(data.error))
          else job.resolve(data.tile)
        }
        worker.onerror=event=>{
          event.preventDefault()
          worker.terminate()
          const idx=this.workers.indexOf(slot)
          if(idx>=0)this.workers.splice(idx,1)
          const retry=[...owned].map(id=>this.jobs.get(id)).filter((j):j is Job=>!!j)
          for(const id of owned)this.jobs.delete(id)
          owned.clear()
          for(const job of retry)this.read(job.key).then(job.resolve,job.reject)
        }
        this.workers.push(slot)
      }catch{break}
    }
    setTimeout(()=>URL.revokeObjectURL(script),15000)
  }
  close(){
    for(const {worker} of this.workers.splice(0))worker.terminate()
  }
  async read(key:string):Promise<Tile>{
    const url=asset('tiles/'+key+'.rc'),trams=this.trams?.(key)
    if(!this.workers.length)return hydrate(await fetchCity(url),false,trams,this.lines)
    const buffer=await patiently(async()=>{
      const res=await fetch(url)
      if(!res.ok)throw Error('Missing city tile '+key)
      return res.arrayBuffer()
    })
    if(!this.workers.length)return hydrate(await fetchCity(url),false,trams,this.lines)
    const slot=this.workers[this.cursor++%this.workers.length]
    return new Promise<Tile>((resolve,reject)=>{
      const id=this.next++
      this.jobs.set(id,{key,resolve,reject})
      slot.owned.add(id)
      slot.worker.postMessage({id,buffer,trams,lines:this.lines} satisfies Request,[buffer])
    })
  }
}
// This function is serialised into the module worker. Its only dependency is
// the imported hydrator. The options form of postMessage works on both globals.
function readTiles(hydrateTile:typeof hydrate){
  self.onmessage=async({data:{id,buffer,trams,lines}}:MessageEvent<Request>)=>{
    try{
      const src=new Uint8Array(buffer)
      const obj:unknown=src[0]===31
        ?await new Response(new Blob([buffer]).stream().pipeThrough(new DecompressionStream('gzip'))).json()
        :JSON.parse(new TextDecoder().decode(buffer))
      const tile=hydrateTile(obj,true,trams,lines)
      const transfer=[tile.h.buffer,tile.ground.buffer,tile.blocked.buffer]
      if(tile.bedrock)transfer.push(tile.bedrock.map.buffer)
      if(tile.bedrock?.backs)transfer.push(tile.bedrock.backs.buffer)
      if(tile.edgePixels)transfer.push(tile.edgePixels.data.buffer)
      if(tile.edges)transfer.push(tile.edges.buffer)
      if(tile.lines)transfer.push(tile.lines.buffer)
      for(const b of tile.buildings){
        transfer.push(b.tri.buffer)
        if(b.renderTri&&b.renderSource)transfer.push(b.renderTri.buffer,b.renderSource.buffer)
      }
      self.postMessage({id,tile} satisfies Reply,{transfer})
    }catch(error){self.postMessage({id,error:String(error)} satisfies Reply)}
  }
}
