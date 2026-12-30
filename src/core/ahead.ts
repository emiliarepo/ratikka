import {asset,cityRevision} from './city-url.js'

/** What the planner needs before it can show a line, and then the ride, in the order it needs them. Each used to be asked for after the one before it had been read. */
export const PLANNED:readonly string[]=['release.json','city.json','paths-short.rc','timetable.rc','network.rc',
  'trunk/release.json','trunk/city.json','trunk/metro.rc','trunk/metro-world.rc',
  'matinkyla.json','kivenlahti.json','vuosaari.json','mellunmaki.json','minimap.rc','map-index.rc',
  // Every ride needs these, and nobody has to choose one first.
  'horizon.rc','fronts.json','piers.rc','signals.rc','marine.rc']
/** Files on the way at once. All of them together would hold up the code of the game. */
const ABREAST=3
const asked=new Map<string,Promise<Response>>()

/** Ask for files of the city while the game itself is still on its way. Nothing is read or trusted here: the reader checks each. */
export function askAhead(names:readonly string[]=PLANNED,get:(url:URL)=>Promise<Response>=url=>fetch(url,{redirect:'error',priority:'low'})){
  if(!cityRevision)return
  const lanes:Promise<unknown>[]=[]
  for(const [i,name] of names.entries()){
    const url=asset(name),before=lanes[i%ABREAST]??Promise.resolve()
    // Chrome stops a download that nobody reads, so read it here.
    const answer=before.then(()=>get(url)).then(async response=>response.ok?new Response(await response.arrayBuffer()):response)
    // Whoever needs the file asks again and hears of the failure.
    lanes[i%ABREAST]=answer.catch(()=>{})
    asked.set(url.href,answer)
  }
}

/** The answer that is already on its way, for its first reader only. After a failure the reader asks for itself. */
export async function cityFetch(url:URL,options?:RequestInit){
  const early=asked.get(url.href)
  if(early){
    asked.delete(url.href)
    const answer=await early.catch(()=>undefined)
    if(answer?.ok&&!options?.signal?.aborted)return answer
  }
  return fetch(url,options)
}

/** Let go of what nobody came for. */
export const forgetAhead=()=>asked.clear()
