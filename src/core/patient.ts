const WAITS=[500,1000,2000,4000,8000] as const
const pause=(ms:number)=>new Promise<void>(resolve=>setTimeout(resolve,ms))

/** Fetch a file and read it to its end. When the connection drops on the way, as a phone's does in a tunnel,
 * fetch it again, for about 15 seconds. Browsers report a lost connection as a TypeError. An answer such as
 * "not found", a wrong file or a cancelled request stays the error it is. */
export async function patiently<T>(get:()=>Promise<T>,wait=pause):Promise<T>{
  for(const ms of WAITS){
    try{return await get()}
    catch(error){
      if(!(error instanceof TypeError))throw error
      console.warn('The connection was lost. Trying again.',error)
    }
    await wait(ms)
  }
  return get()
}
