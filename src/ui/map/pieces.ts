import {patiently} from '../../core/patient.js'

export const PIECE=2**20
/** The file in pieces, each fetched when the last one is used up. A browser that gets
 * all 29 MB at once keeps them in memory, however slowly the page reads. */
export async function* pieces(url:string,wait?:(ms:number)=>Promise<void>){
  for(let at=0;;at+=PIECE){
    const got=await patiently(async()=>{
      const response=await fetch(url,{headers:{Range:`bytes=${at}-${at+PIECE-1}`}})
      if(at&&response.status===416)return
      if(!response.ok||!response.body)throw Error('Missing map atlas')
      return response.status===206?new Uint8Array(await response.arrayBuffer()):response.body
    },wait)
    if(!got)return
    if(got instanceof Uint8Array){
      if(got.length)yield got
      if(got.length<PIECE)return
      continue
    }
    // Some hosts send only whole files.
    const input=got.getReader()
    try{
      for(let part=await input.read();!part.done;part=await input.read())yield part.value
    }finally{await input.cancel().catch(()=>{})}
    return
  }
}
