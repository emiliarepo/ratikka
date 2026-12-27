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
  // Some phones cannot turn Auto-Lock off. Safari may refuse this until something has been pressed.
  const awake=()=>{
    if(!document.hidden)navigator.wakeLock?.request('screen').then(()=>removeEventListener('click',awake,true),()=>{})
  }
  addEventListener('click',awake,true)
  document.addEventListener('visibilitychange',awake)
  awake()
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

/** Lay out a saved trip and the settings, so that every version begins at the same place with the same picture. */
export function lay(trip:object,settings:object){
  for(const name of Object.keys(localStorage))if(name.startsWith('ratikka.'))localStorage.removeItem(name)
  const put=(name:string,value:unknown)=>localStorage.setItem('ratikka.v1.'+name,JSON.stringify(value))
  put('session-east-both',trip)
  put('preferences',settings)
  // Newer versions change the settings of a phone once. These are already chosen.
  put('look',2)
}

export interface Timing {frames:number;gap:number;work:number;width:number;height:number;left:string[];graphics:string;riding:boolean}
interface Timed {phoneTiming?:{at:number;first:number;last:number;frames:number;work:number}}
/** Hold the power lever, and time the page's own part of every frame from here on. */
export function clock(){
  const at=window as unknown as Timed
  window.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyW',key:'w',bubbles:true}))
  if(at.phoneTiming){Object.assign(at.phoneTiming,{at:0,first:0,last:0,frames:0,work:0});return}
  const own=at.phoneTiming={at:0,first:0,last:0,frames:0,work:0},ask=window.requestAnimationFrame.bind(window)
  window.requestAnimationFrame=run=>ask(now=>{
    // Several callbacks can share one frame. The first frame only starts the clock.
    if(now!==own.at){own.at=now;if(own.first)own.frames++;else own.first=now;own.last=now}
    const began=performance.now()
    try{run(now)}finally{if(now!==own.first)own.work+=performance.now()-began}
  })
}
/** What `clock` counted: milliseconds for a whole frame and for its script, and whether the picture was the full one. */
export function timing():Timing{
  const own=(window as unknown as Timed).phoneTiming,frames=own?.frames??0
  const canvas=[...document.querySelectorAll('canvas')].sort((a,b)=>b.width*b.height-a.width*a.height).at(0)
  let left:unknown
  try{left=(JSON.parse(localStorage.getItem('ratikka.v1.steady')??'null') as {out?:unknown}|null)?.out}catch{left=undefined}
  return {frames,gap:own&&frames?(own.last-own.first)/frames:0,work:own&&frames?own.work/frames:0,width:canvas?.width??0,height:canvas?.height??0,
    left:Array.isArray(left)?left.map(String):[],graphics:document.querySelector<HTMLMetaElement>('meta[name="ratikka-graphics"]')?.content??'',
    riding:!!document.getElementById('hud')?.getClientRects().length}
}
