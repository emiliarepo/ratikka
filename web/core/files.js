import {hydrate} from './spatial.js'
export const asset=name=>new URL('../city/'+name,import.meta.url)
export async function fetchCity(url){
  const response=await fetch(url)
  if(!response.ok)throw Error('Missing '+new URL(url).pathname+' ('+response.status+')')
  if(url.pathname.endsWith('.json'))return response.json()
  // Allow hosting environments that decode based on content sniffing.
  const data=await response.arrayBuffer()
  if(new Uint8Array(data)[0]!==31)return JSON.parse(new TextDecoder().decode(data))
  return new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'))).json()
}

export const file=name=>fetchCity(asset(name))

// Fetch on the host for WebKit custom URL schemes, decompress and materialise
// typed arrays off-thread. Transfer the underlying allocation exactly once.
export class TileReader{
  constructor(){
    this.jobs=new Map()
    this.next=0
    this.worker=null
    if(typeof Worker==='undefined')return
    const code='import {hydrate} from '+JSON.stringify(new URL('spatial.js',import.meta.url).href)+';('+readTiles.toString()+')(hydrate)'
    const script=URL.createObjectURL(new Blob([code],{type:'text/javascript'}))
    try{
      const worker=this.worker=new Worker(script,{type:'module',name:'RC tiles'})
      worker.onmessage=({data:{id,tile,error}})=>{
        const job=this.jobs.get(id)
        if(!job)return
        this.jobs.delete(id)
        if(error)job.reject(Error(error))
        else job.resolve(tile)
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
  async read(key){
    const url=asset('tiles/'+key+'.rc')
    if(!this.worker)return hydrate(await fetchCity(url))
    const res=await fetch(url)
    if(!res.ok)throw Error('Missing city tile '+key)
    const buffer=await res.arrayBuffer()
    if(!this.worker)return hydrate(await fetchCity(url))
    return new Promise((resolve,reject)=>{
      const id=this.next++
      this.jobs.set(id,{key,resolve,reject})
      this.worker.postMessage({id,buffer},[buffer])
    })
  }
}
function readTiles(hydrate){
  self.onmessage=async({data:{id,buffer}})=>{
    try{
      const src=new Uint8Array(buffer)
      const obj=src[0]===31
        ?await new Response(new Blob([buffer]).stream().pipeThrough(new DecompressionStream('gzip'))).json()
        :JSON.parse(new TextDecoder().decode(buffer))
      const tile=hydrate(obj)
      self.postMessage({id,tile},[tile.h.buffer,tile.ground.buffer,tile.blocked.buffer,...(tile.edgePixels?[tile.edgePixels.data.buffer]:[]),...tile.buildings.map(b=>b.tri.buffer)])
    }catch(error){self.postMessage({id,error:String(error)})}
  }
}
