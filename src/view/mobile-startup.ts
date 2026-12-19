/** Large city bundles inflate to several times their download size. On a
 * touch device, keep only one fetch/verify/inflate/parse pipeline in flight,
 * and let the loading screen paint between them. Small assets stay parallel. */
export function queueMobileStartup(mobile:boolean,paint:()=>Promise<unknown>){
  let tail=Promise.resolve()
  return <T>(load:()=>Promise<T>):Promise<T>=>{
    if(!mobile)return load()
    const result=tail.then(load)
    tail=result.then(()=>paint(),()=>{}).then(()=>{},()=>{})
    return result
  }
}
