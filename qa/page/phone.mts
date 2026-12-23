// Runs inside the page of a phone. Each function is sent as text, so it may use nothing from outside itself.
export interface Report {opened:string;ended:string;steps:string[];latest?:string;facts:Record<string,string|number|boolean>}
export interface Look {
  /** The page we marked is still the same one. */
  here:boolean
  url:string;graphics:string;loading:boolean;problem:string;menu:boolean;riding:boolean;map:boolean;saved:boolean;rate:string
  errors:string[];gaps:number[]
  /** The game's own record of this session, and of those before it. */
  now:Report|null;past:Report[]
}
interface Marked {phoneCheck?:{mark:string;errors:string[];gaps:number[]}}

/** Mark this page, and keep its errors and the time between its frames from here on. */
export function watch(mark:string){
  const at=window as unknown as Marked
  if(at.phoneCheck)return
  const errors:string[]=[],gaps:number[]=[],keep=(...all:unknown[])=>{
    if(errors.length<50)errors.push(all.map(one=>one instanceof Error?one.message:String(one)).join(' ').slice(0,300))
  }
  at.phoneCheck={mark,errors,gaps}
  window.addEventListener('error',event=>{if(event.message)keep(event.message,event.filename.split('/').pop()+':'+event.lineno)})
  window.addEventListener('unhandledrejection',event=>keep('unhandled',event.reason))
  const say=console.error.bind(console)
  console.error=(...all:unknown[])=>{keep(...all);say(...all)}
  let last=0
  const frame=(now:number)=>{
    if(last&&gaps.length<30000)gaps.push(Math.round((now-last)*10)/10)
    last=now
    requestAnimationFrame(frame)
  }
  requestAnimationFrame(frame)
}

/** How the page stands. `take` also hands over the errors and frames, and starts to count anew. */
export function look(mark:string,take:boolean):Look{
  const own=(window as unknown as Marked).phoneCheck,here=own?.mark===mark
  const shown=(find:string)=>[...document.querySelectorAll<HTMLElement>(find)].some(one=>!!one.getClientRects().length)
  const read=(name:string):unknown=>{try{return JSON.parse(localStorage.getItem('ratikka.v1.'+name)??'null')}catch{return null}}
  const past=read('trace.past')
  return {here,url:location.href,graphics:document.querySelector<HTMLMetaElement>('meta[name="ratikka-graphics"]')?.content??'',
    loading:shown('#load'),problem:shown('#problem')?document.getElementById('reason')?.textContent??'no reason given':'',
    menu:shown('#journeys [data-do="trip"]'),riding:shown('#hud'),map:shown('#screen'),saved:shown('#journeys [data-do="continue"]'),
    rate:document.getElementById('rate')?.textContent??'',
    errors:here&&take?own.errors.splice(0):[],gaps:here&&take?own.gaps.splice(0):[],
    now:read('trace') as Report|null,past:Array.isArray(past)?past as Report[]:[]}
}
