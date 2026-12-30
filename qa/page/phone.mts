// Runs inside the page of a phone. Each function is sent as text, so it may use nothing from outside itself.
export interface Report {opened:string;ended:string;steps:string[];latest?:string;facts:Record<string,string|number|boolean>}
export interface Look {
  /** The page we marked is still the same one. */
  here:boolean
  url:string;graphics:string;loading:boolean;problem:string;menu:boolean;riding:boolean;map:boolean;saved:boolean;rate:string;view:string
  /** Points of the picture, as width × height. */
  size:string
  errors:string[];gaps:number[]
  /** Every wait of more than 50 ms: when it began, how long it was and how much of it was script. */
  waits:Wait[]
  /** Every shader pair that took more than 30 ms, from the order until it was there. */
  builds:Build[]
  /** What the graphics card was asked to hold, every two seconds. */
  held:Held[]
  /** The game's own record of this session, and of those before it. */
  now:Report|null;past:Report[]
}
/** Milliseconds: since the page opened, of the whole wait, and of the script in the picture before it. */
export type Wait=[at:number,gap:number,work:number]
export type Build=[at:number,took:number,name:string]
/** Milliseconds since the page opened, and megabytes by kind, the largest first. What shaders and the browser itself take is not in it. */
export type Held=[at:number,all:number,kinds:[name:string,mb:number][]]
interface Marked {phoneCheck?:{mark:string;errors:string[];gaps:number[];waits:Wait[];builds:Build[];held:Held[]}}

/** Mark this page, and keep its errors and the time between its frames from here on. iOS keeps the shaders that it built, so only
 * the first ride after an update shows what they cost. Another `news` makes them all new to the phone: every point and every
 * colour gets a number that is far too small to change the picture. */
export function watch(mark:string,news=0){
  const at=window as unknown as Marked
  if(at.phoneCheck)return
  const errors:string[]=[],gaps:number[]=[],waits:Wait[]=[],builds:Build[]=[],held:Held[]=[],keep=(...all:unknown[])=>{
    if(errors.length<50)errors.push(all.map(one=>one instanceof Error?one.message:String(one)).join(' ').slice(0,300))
  }
  at.phoneCheck={mark,errors,gaps,waits,builds,held}
  window.addEventListener('error',event=>{if(event.message)keep(event.message,event.filename.split('/').pop()+':'+event.lineno)})
  window.addEventListener('unhandledrejection',event=>keep('unhandled',event.reason))
  const say=console.error.bind(console)
  console.error=(...all:unknown[])=>{keep(...all);say(...all)}
  const card=globalThis.GPUDevice?.prototype
  if(card){
    // The length of the code tells which shader it is: a Mac makes the same ones.
    const lengths=new WeakMap<GPUShaderModule,number>(),write=card.createShaderModule,order=card.createRenderPipelineAsync
    const more=`vec4<f32>( ${news}e-24 )`
    card.createShaderModule=function(of){
      const made=write.call(this,news?{...of,code:of.code.replace(/\n\treturn output;/,`\n\toutput.color = output.color + ${more};$&`)
        .replace(/\n\treturn varyings;/,`\n\tvaryings.builtinClipSpace = varyings.builtinClipSpace + ${more};$&`)}:of)
      lengths.set(made,of.code.length)
      return made
    }
    card.createRenderPipelineAsync=function(of){
      const began=performance.now(),name=(of.label??'').replace('renderPipeline_','')+' '+[of.vertex.module,...of.fragment?[of.fragment.module]:[]].map(code=>lengths.get(code)).join('+'),made=order.call(this,of),done=()=>{
        const took=Math.round(performance.now()-began)
        if(took>30&&builds.length<2000)builds.push([Math.round(began),took,name])
      }
      made.then(done,done)
      return made
    }
    const kinds=new Map<string,number>(),hold=(thing:{destroy():void},kind:string,bytes:number)=>{
      kinds.set(kind,(kinds.get(kind)??0)+bytes)
      const end=thing.destroy.bind(thing)
      let gone=false
      thing.destroy=():undefined=>{
        if(!gone)kinds.set(kind,(kinds.get(kind)??0)-bytes)
        gone=true
        end()
      }
    }
    const picture=card.createTexture,block=card.createBuffer
    card.createTexture=function(of){
      const made=picture.call(this,of),{width,height,depthOrArrayLayers:deep,sampleCount:samples,mipLevelCount:levels,format,usage}=made
      // A phone gives no memory to what only lives while a picture is drawn. The flag is new.
      const brief=(usage&32)!==0,[,block=1]=/astc-(\d+)/.exec(format)??[]
      const texel=/astc|bc|etc/.test(format)?16/Number(block)**2:/^r8/.test(format)?1:/^rg8|^r16|depth16/.test(format)?2:/rgba16|rg32|stencil8/.test(format)?8:/rgba32/.test(format)?16:4
      const bytes=brief?0:width*height*deep*samples*texel*(levels>1?4/3:1)
      hold(made,(bytes>2**20&&samples*Number(usage&16)?`drawn ${width}×${height}×${deep}`:'pictures')+(samples>1?' 4 samples':'')+' '+format+(brief?' brief':''),bytes)
      return made
    }
    card.createBuffer=function(of){
      const made=block.call(this,of)
      hold(made,'numbers '+(of.usage&16?'indices':of.usage&32?'corners':of.usage&128?'storage':of.usage&64?'uniforms':of.usage&3?'on their way':'other'),of.size)
      return made
    }
    setInterval(()=>{
      if(held.length>=2000)return
      const all=[...kinds].map(([name,bytes]):[string,number]=>[name,Math.round(bytes/2**20*10)/10]).sort((a,b)=>b[1]-a[1])
      held.push([Math.round(performance.now()),Math.round(all.reduce((sum,[,mb])=>sum+mb,0)),all.filter(([,mb])=>mb>=.5).slice(0,14)])
    },500)
  }
  let last=0,work=0
  // Time what the page does in each picture, too.
  const ask=requestAnimationFrame.bind(window)
  window.requestAnimationFrame=run=>ask(now=>{
    const began=performance.now()
    try{run(now)}finally{work+=performance.now()-began}
  })
  const frame=(now:number)=>{
    if(last&&gaps.length<30000){
      gaps.push(Math.round((now-last)*10)/10)
      if(now-last>50&&waits.length<2000)waits.push([Math.round(last),Math.round(now-last),Math.round(work)])
    }
    last=now
    work=0
    ask(frame)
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
    rate:document.getElementById('rate')?.textContent??'',view:document.getElementById('hud')?.dataset.view??'',
    size:(({width,height})=>width+' × '+height)(document.getElementById('world') as HTMLCanvasElement),
    errors:here&&take?own.errors.splice(0):[],gaps:here&&take?own.gaps.splice(0):[],waits:here&&take?own.waits.splice(0):[],builds:here&&take?own.builds.splice(0):[],held:here&&take?own.held.splice(0):[],
    now:read('trace') as Report|null,past:Array.isArray(past)?past as Report[]:[]}
}

/** Lay out a saved trip, if any, and the settings, so that every version begins at the same place with the same picture. */
export function lay(trip:object|null,settings:object){
  for(const name of Object.keys(localStorage))if(name.startsWith('ratikka.'))localStorage.removeItem(name)
  const put=(name:string,value:unknown)=>localStorage.setItem('ratikka.v1.'+name,JSON.stringify(value))
  if(trip)put('session-east-both',trip)
  put('preferences',settings)
  // Newer versions change the settings of a phone once. These are already chosen.
  put('look',2)
}

/** One finger that turns and tilts the view for so many seconds, as a hand does. */
export function turnView(seconds:number){
  const at=document.getElementById('world')!,began=performance.now()
  // The page cannot hold on to a finger that is not there.
  at.setPointerCapture=()=>{}
  const move=(type:string,x:number,y:number)=>at.dispatchEvent(new PointerEvent(type,{pointerId:77,pointerType:'touch',isPrimary:true,buttons:1,clientX:x,clientY:y,bubbles:true}))
  move('pointerdown',200,300)
  const step=()=>{
    const t=(performance.now()-began)/1000,x=200+260*Math.sin(t*.7),y=300+60*Math.min(t,3)+70*Math.sin(t*.45)
    if(t>seconds){move('pointerup',x,y);return}
    move('pointermove',x,y)
    requestAnimationFrame(step)
  }
  step()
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
