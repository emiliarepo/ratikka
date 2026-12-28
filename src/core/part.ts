// The inline script in web/index.html also counts a missing entry script.
const KEY='ratikka.refetched'
const CHOICE='ratikka.departure'
const pauses=[3,6,12,24,32,40]
export const MISSING='A part of the game is missing. A new version may have just come out, or the connection was lost.'

let say:(()=>void)|undefined,leaving:Promise<never>|undefined
let waiting:(()=>void)|undefined,choice:(()=>unknown)|undefined
/** A new document must reopen the planner on a phone, or the deferred game never starts. */
export function recovering(notice:()=>void,selected:()=>unknown):unknown{
  waiting=notice
  choice=selected
  try{
    const saved=sessionStorage.getItem(CHOICE)
    sessionStorage.removeItem(CHOICE)
    if(saved)return JSON.parse(saved)
  }catch{/* No stored departure. */}
}
/** Start the page again with what the player has chosen so far. Nothing happens if the next page could not read it. */
export function restart(){
  if(say||leaving)return
  try{
    sessionStorage.setItem(CHOICE,JSON.stringify(choice?.()??null))
    location.reload()
  }catch{/* The page stays as it is, with the choice. */}
}
/** The game has started. From now on a missing part is only told. */
export function started(tell:()=>void){
  say=tell
  waiting=choice=undefined
  try{
    sessionStorage.removeItem(KEY)
    sessionStorage.removeItem(CHOICE)
  }catch{/* No storage, and so nothing to forget. */}
}
function again(){
  if(leaving)return leaving
  try{
    const attempt=Number(sessionStorage.getItem(KEY))
    const seconds=pauses[attempt]
    if(!seconds)return
    // Do not schedule a reload unless the next document can see its limit.
    sessionStorage.setItem(KEY,String(attempt+1))
    waiting?.()
    leaving=new Promise<never>((_,reject)=>{
      setTimeout(()=>{
        if(say)return
        try{
          // The player may have picked a trip during the wait.
          const selected=choice?.()
          if(selected)sessionStorage.setItem(CHOICE,JSON.stringify(selected))
          location.reload()
        }catch(cause){
          // A full tab store must neither lose the trip nor leave the cover up forever.
          reject(Error(MISSING,{cause}))
        }
      },seconds*1000)
    })
    return leaving
  }catch{return}
}
/** A fresh page names the new files and clears the browser's failed module imports. */
export async function part<T>(file:Promise<T>):Promise<T>{
  try{return await file}
  catch(cause){
    if(say)say()
    else{
      const retry=again()
      if(retry)return retry
    }
    throw Error(MISSING,{cause})
  }
}
