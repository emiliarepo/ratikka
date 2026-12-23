// Remembers over a reload that the page already fetched itself again. web/index.html uses the same key.
const KEY='ratikka.refetched'
export const MISSING='A part of the game is missing. A new version may have just come out, or the connection was lost.'

let say:(()=>void)|undefined,leaving=false
/** The game has started. From now on a missing part is only told, and the page never reloads by itself. */
export function started(tell:()=>void){
  say=tell
  try{sessionStorage.removeItem(KEY)}catch{/* No storage, and so nothing to forget. */}
}
/** Reload once. Without a memory of it the page could reload for ever, so then it doesn't. */
function again(){
  // Several parts can be missing at once.
  if(leaving)return true
  try{
    if(sessionStorage.getItem(KEY))return false
    sessionStorage.setItem(KEY,'1')
  }catch{return false}
  leaving=true
  location.reload()
  return true
}
/** Wait for a script that loads only when it is needed. Its file is gone once a new version has replaced it. */
export async function part<T>(file:Promise<T>):Promise<T>{
  try{return await file}
  catch(cause){
    if(say)say()
    // The page goes away, so nothing may go on without the part.
    else if(again())return await new Promise<never>(()=>{})
    throw Error(MISSING,{cause})
  }
}
