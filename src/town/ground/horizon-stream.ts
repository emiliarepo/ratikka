import {sha256} from '../../core/sha256.js'
import {decodeHorizon,PackedHorizon,type HorizonPages,type HorizonTerrain} from './horizon.js'

/** A pinned prefix of a pinned file. It ends after the terrain grids, which
 * lead the pack, so the ground is trusted before the skyline has arrived. */
interface Prefix {bytes:number;sha256:string}
export interface HorizonFile {url:string;sha256:string;prefix?:Prefix}
export type SkylineRequest='skyline'
export type HorizonReply={progress:number}|{terrain:HorizonTerrain}|{pages:HorizonPages}|{error:string}

// Recompute with qa/horizon_prefix.py when a new city is pinned. Without an
// entry the terrain waits for the whole file, as it must.
const prefixes:Readonly<Record<string,Prefix>>={
  'b225b350f444a62eb1fa6efb709f22845bea98fa6acf87cf4b5875d46d192613':
    {bytes:10506240,sha256:'9807800c2b3ddd577c1c2c81f4f80bb57421a633918c26bc3bba67509abb2ca2'},
  'e5606717ff4a8fbd5d9213d347ad15e270c0b0010da9f24aad1448afb7d878da':
    {bytes:10502144,sha256:'145411ac194e5fb69ffb2a861602fe65b4f0c15bca7222a3d2c9c9b51e70c318'},
  '20ea4de8d1b48bca831dda89aa400485f2e2768693b3915cdc5ed2362b0d35bd':
    {bytes:9449472,sha256:'e9bfff0a090194c45fa2525b572ba2390be4bf218b99cf213a666aa2b54dd93e'},
  'f34c936573f15a1e37227a1731578e98550143736b3e1355b4de37ebe90320f7':
    {bytes:20037632,sha256:'285d3d3dbe77a303e73e2c7a638ae3dfe82f8353bb13b6f9843a660925220dd2'},
  '172d4ad7cc8edfd3f98bc20ae748334f04016ee1eaf43f2e3162a6fc2f8085c9':
    {bytes:20115456,sha256:'2c9c344f42cb0c6338f830b8365bf23856862f2271d1ac3e33a103633fd1360e'},
}

/** The pack as one stream. A browser goes on buffering a response nobody
 * reads, so ask for the terrain alone and for the rest once `skyline` settles. */
export async function openHorizon(file:HorizonFile,skyline:Promise<unknown>,get:typeof fetch=fetch){
  const {prefix}=file
  async function load(range?:string){
    // Station building needs the smaller files first.
    const response=await get(file.url,{redirect:'error',priority:'low',...(range&&{headers:{Range:'bytes='+range}})})
    if(!response.ok||!response.body)throw Error('Missing released city role horizon.rc')
    return {partial:response.status===206,body:response.body}
  }
  const first=await load(prefix&&'0-'+(prefix.bytes-1))
  if(!prefix||!first.partial)return first.body
  const {bytes}=prefix
  let reader=first.body.getReader(),last=false,skip=0
  return new ReadableStream<Uint8Array<ArrayBuffer>>({
    async pull(controller){
      for(;;){
        const {value,done}=await reader.read()
        if(!done){
          const part=value.subarray(skip)
          skip=Math.max(0,skip-value.length)
          if(!part.length)continue
          return controller.enqueue(part)
        }
        if(last)return controller.close()
        await skyline
        const rest=await load(bytes+'-')
        // A server may answer any range with the whole file.
        skip=rest.partial?0:bytes
        reader=rest.body.getReader()
        last=true
      }
    },
    cancel(reason){return reader.cancel(reason)},
  },{highWaterMark:0})
}

/** Runs in a worker. Hash, inflate and page the pack without buffering it. */
export async function streamHorizon(file:HorizonFile,body:ReadableStream<Uint8Array<ArrayBuffer>>,
  reply:(value:HorizonReply,transfer?:Transferable[])=>void,skyline:Promise<unknown>=Promise.resolve()){
  const hash=sha256(),reader=body.getReader(),{prefix}=file
  let read=0,trusted=false,grounded=false,ground:HorizonTerrain|undefined
  function release(){
    if(!trusted||!ground)return
    const {h,ground:cover}=ground
    reply({terrain:ground},[h.buffer,cover.buffer])
    ground=undefined
    grounded=true
  }
  const checked=new ReadableStream<Uint8Array<ArrayBuffer>>({
    async pull(controller){
      // Leave the link to the rest of startup once the terrain is out.
      if(grounded)await skyline
      const {value,done}=await reader.read()
      if(done){
        if(hash.digest()!==file.sha256)throw Error('Changed regional role horizon.rc')
        trusted=true
        release()
        return controller.close()
      }
      const cut=prefix&&read<prefix.bytes&&read+value.length>=prefix.bytes?prefix.bytes-read:0
      if(cut){
        hash.update(value.subarray(0,cut))
        if(hash.digest()!==prefix!.sha256)throw Error('Changed regional role horizon.rc')
        trusted=true
        release()
      }
      hash.update(value.subarray(cut))
      read+=value.length
      if(prefix&&read<prefix.bytes)reply({progress:read/prefix.bytes})
      controller.enqueue(value)
    },
    cancel(reason){return reader.cancel(reason)},
  },{highWaterMark:1})
  const {pages}=await decodeHorizon(checked,true,value=>{ground=value;release()})
  if(!(pages instanceof Map))throw Error('Horizon pages need compression streams')
  reply({pages})
}

/** Resolves with the terrain. The skyline follows in `pages` once `skyline`
 * settles. `whole` reads the verified file here where a worker cannot. */
export async function loadHorizon(file:Omit<HorizonFile,'prefix'>,whole:()=>Promise<ArrayBuffer>,progress:(value:number)=>void,
  skyline:Promise<unknown>){
  let again:Promise<PackedHorizon>|undefined
  const local=()=>again??=whole().then(bytes=>decodeHorizon(bytes,true))
  if(typeof Worker==='undefined'||typeof CompressionStream==='undefined')return local()
  let worker:Worker
  try{worker=new Worker(new URL('./horizon-worker.js',import.meta.url),{type:'module',name:'RC horizon'})}
  catch{return local()}
  return new Promise<PackedHorizon>((resolve,reject)=>{
    const pages=new Promise<HorizonPages>((settle,fail)=>{
      function retry(reason:string){
        console.warn('Reading the skyline again',reason)
        worker.terminate()
        // Settles the terrain too, unless the worker already has.
        local().then(data=>{resolve(data);settle(data.pages??new Map())}).catch(error=>{reject(error);fail(error)})
      }
      let grounded=false
      worker.onmessage=({data}:MessageEvent<HorizonReply>)=>{
        if('progress' in data){if(!grounded)progress(data.progress)}
        else if('terrain' in data){
          grounded=true
          const {step,h,ground}=data.terrain
          resolve(new PackedHorizon(step,h,ground,{},{},pages))
        }else if('pages' in data){settle(data.pages);worker.terminate()}
        else retry(data.error)
      }
      worker.onerror=event=>{event.preventDefault();retry(event.message)}
    })
    pages.catch(()=>{})
    worker.postMessage({...file,prefix:prefixes[file.sha256]} satisfies HorizonFile)
    void skyline.then(()=>worker.postMessage('skyline' satisfies SkylineRequest))
  })
}
