/** What came of asking: a device, or why there is none. */
export type Answer={device:GPUDevice;why?:undefined}|{device?:undefined;why:string}

/** `featureLevel` is newer than the types. */
export type Wish=GPURequestAdapterOptions&{featureLevel?:'core'|'compatibility'}

const LIMIT=5000,GRACE=250
const rest=(ms:number)=>new Promise<void>(resolve=>setTimeout(resolve,ms))

/** Ask the browser for a graphics device with all its adapter can do, as Three
 * would. A browser whose graphics process is stuck never answers, and the game
 * would wait for ever. A device that comes too late is given back at once. */
export async function askForDevice(gpu:Pick<GPU,'requestAdapter'>|undefined,options:Wish={},limit=LIMIT):Promise<Answer>{
  if(!gpu)return {why:'the browser has no WebGPU'}
  let late=false,waiting='adapter'
  const ask=async():Promise<Answer>=>{
    const adapter=await gpu.requestAdapter(options)
    if(!adapter)return {why:'no adapter'}
    if(late)return {why:'too late'}
    waiting='device'
    const device=await adapter.requestDevice({requiredFeatures:[...adapter.features] as GPUFeatureName[]})
    if(late)device.destroy()
    return {device}
  }
  const giveUp=async():Promise<Answer>=>{
    await rest(limit)
    // A page busy with its own work may have the answer in the queue behind this.
    await rest(GRACE)
    late=true
    return {why:`no ${waiting} after ${limit/1000} s`}
  }
  return Promise.race([ask().catch((fault:unknown)=>({why:`${waiting} refused, ${String(fault).slice(0,120)}`})),giveUp()])
}

/** Whether this page can hope for WebGPU. An adapter that says nothing for `limit` still counts, as `askForDevice` waits longer. */
export async function offersWebGPU(gpu:Pick<GPU,'requestAdapter'>|undefined,options:Wish={},limit=1500){
  if(!gpu)return false
  try{return await Promise.race([gpu.requestAdapter(options).then(adapter=>!!adapter),rest(limit).then(()=>true)])}
  catch{return false}
}

/** A device should say when it is lost. In Safari it can stay silent when the graphics process ends, and from then on
 * refuses to start any work, which no device in order ever does. Ask once more after `again`, then tell. */
export function noticeDeath(device:Pick<GPUDevice,'createCommandEncoder'>,dead:(why:string)=>void,again=1000){
  const open=device.createCommandEncoder.bind(device)
  let asked=false
  device.createCommandEncoder=how=>{
    try{return open(how)}
    catch(fault){
      if(!asked){
        asked=true
        setTimeout(()=>{
          try{
            open()
            asked=false
          }catch(still){dead('takes no work, '+String(still).slice(0,120))}
        },again)
      }
      throw fault
    }
  }
}

/** Three asks after every pipeline whether it went well. A device that is lost meanwhile drops the question with an error
 * that nobody catches. It has no fault to tell of then, and `lost` has said the rest. */
export function dropQuestions(device:Pick<GPUDevice,'popErrorScope'|'lost'>){
  const ask=device.popErrorScope.bind(device)
  let gone=false
  void device.lost.then(()=>{gone=true})
  device.popErrorScope=()=>ask().catch(async(fault:unknown)=>{
    // The answer to a question may come a moment before the news of the loss.
    if(!gone)await Promise.race([device.lost,rest(GRACE)])
    if(gone)return null
    throw fault
  })
}

const slot='ratikka.v1.webgl'
/** A phone keeps its tabs for weeks. A later visit tries WebGPU again. */
const WHILE=3600_000
type Store=Pick<Storage,'getItem'|'setItem'>
const tabStore=():Store|undefined=>{try{return sessionStorage}catch{return undefined}}

export function avoidsWebGPU(store=tabStore(),now=Date.now()){
  try{
    const age=now-Number(store?.getItem(slot)??NaN)
    return age>=0&&age<WHILE
  }catch{return false}
}
/** Start with WebGL 2 in this tab for the next hour. Returns false when that
 * was so already, or cannot be remembered. */
export function avoidWebGPU(store=tabStore(),now=Date.now()){
  if(!store||avoidsWebGPU(store,now))return false
  try{store.setItem(slot,String(now));return true}catch{return false}
}
