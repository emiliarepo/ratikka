import {hydrate} from './spatial.js'
export const asset=(name:string)=>new URL('../city/'+name,import.meta.url)
export async function fetchCity(url:URL):Promise<unknown>{
  const response=await fetch(url)
  if(!response.ok)throw Error('Missing '+new URL(url).pathname+' ('+response.status+')')
  const body=response.body
  if(url.pathname.endsWith('.json')||!body)return response.json()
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
  return new Response(chunk[0]===31?stream.pipeThrough(new DecompressionStream('gzip')):stream).json()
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
interface Request {id:number; buffer:ArrayBuffer}
type Reply = {id:number; tile:Tile} | {id:number; error:string}

export class TileReader{
  jobs:Map<number,Job>
  next:number
  worker:Worker|null
  constructor(){
    this.jobs=new Map<number,Job>()
    this.next=0
    this.worker=null
    if(typeof Worker==='undefined')return
    const code='import {hydrate} from '+JSON.stringify(new URL('spatial.js',import.meta.url).href)+';('+readTiles.toString()+')(hydrate)'
    const script=URL.createObjectURL(new Blob([code],{type:'text/javascript'}))
    try{
      const worker=this.worker=new Worker(script,{type:'module',name:'RC tiles'})
      worker.onmessage=({data}:MessageEvent<Reply>)=>{
        const {id}=data
        const job=this.jobs.get(id)
        if(!job)return
        this.jobs.delete(id)
        if("error" in data)job.reject(Error(data.error))
        else job.resolve(data.tile)
      }
      worker.onerror=event=>{
        event.preventDefault()
        worker.terminate()
        this.worker=null
        const jobs=[...this.jobs.values()]
        this.jobs.clear()
        for(const job of jobs)this.read(job.key).then(job.resolve,job.reject)
      }
    }catch{this.worker=null}
    setTimeout(()=>URL.revokeObjectURL(script),15000)
  }
  async read(key:string):Promise<Tile>{
    const url=asset('tiles/'+key+'.rc')
    if(!this.worker)return hydrate(await fetchCity(url))
    const res=await fetch(url)
    if(!res.ok)throw Error('Missing city tile '+key)
    const buffer=await res.arrayBuffer()
    const worker=this.worker
    if(!worker)return hydrate(await fetchCity(url))
    return new Promise<Tile>((resolve,reject)=>{
      const id=this.next++
      this.jobs.set(id,{key,resolve,reject})
      worker.postMessage({id,buffer} satisfies Request,[buffer])
    })
  }
}
// This function is serialised into the module worker. Its only dependency is
// the imported hydrator. The options form of postMessage works on both globals.
function readTiles(hydrateTile:typeof hydrate){
  self.onmessage=async({data:{id,buffer}}:MessageEvent<Request>)=>{
    try{
      const src=new Uint8Array(buffer)
      const obj:unknown=src[0]===31
        ?await new Response(new Blob([buffer]).stream().pipeThrough(new DecompressionStream('gzip'))).json()
        :JSON.parse(new TextDecoder().decode(buffer))
      const tile=hydrateTile(obj)
      const transfer=[tile.h.buffer,tile.ground.buffer,tile.blocked.buffer]
      if(tile.edgePixels)transfer.push(tile.edgePixels.data.buffer)
      for(const b of tile.buildings){
        transfer.push(b.tri.buffer)
        if(b.renderTri&&b.renderSource)transfer.push(b.renderTri.buffer,b.renderSource.buffer)
      }
      self.postMessage({id,tile} satisfies Reply,{transfer})
    }catch(error){self.postMessage({id,error:String(error)} satisfies Reply)}
  }
}
