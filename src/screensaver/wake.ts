/** The part of a page that can hold the screen awake. */
export interface WakePage {
  readonly hidden:boolean
  addEventListener(type:'visibilitychange',on:()=>void):void
  removeEventListener(type:'visibilitychange',on:()=>void):void
}
interface Lock {release():Promise<void>}
export type AskLock=()=>Promise<Lock>
const ask:AskLock|undefined=typeof navigator!=='undefined'&&'wakeLock' in navigator?()=>navigator.wakeLock.request('screen'):undefined

/** Keeps the screen on until `release`. The browser takes the lock back whenever the page is hidden. */
export function createWakeLock(page:WakePage=document,request=ask){
  let held:Promise<Lock|undefined>|undefined,over=false
  const drop=()=>{void held?.then(lock=>lock?.release()).catch(()=>{});held=undefined}
  const take=()=>{
    if(over||page.hidden||!request)return
    drop()
    held=request().catch(()=>undefined)
  }
  page.addEventListener('visibilitychange',take)
  take()
  return {release(){
    over=true
    page.removeEventListener('visibilitychange',take)
    drop()
  }}
}
