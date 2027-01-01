import './core/arrived.js'
import {askAhead} from './core/ahead.js'
import {part,recovering,restart} from './core/part.js'
import {askForDevice,avoidsWebGPU,offersWebGPU} from './render/gpu/device.js'
import {buildOnTitle} from './render/ready-made.js'
import {levels,limitGraphics,liveTitle,recommended,startGraphics,startingReduction,validLevel} from './render/levels.js'
import {createTrace,describe} from './core/trace.js'
import {opening} from './core/browser.js'
import type {MetroStart} from './travel/metro/journey.js'
import {appearance,isAppearance,type Appearance} from './ui/appearance.js'
import {answerLongPress} from './ui/long-press.js'
import {requireNode} from './ui/art.js'
import {MenuControls,conditions,failure,loading,skyNames,tell} from './ui/title.js'
import {clock,helsinkiTime} from './core/clock.js'
import {Today,menuLight} from './render/helsinki.js'
import type {Weather} from './render/weather.js'

import type {Pages} from './ui/pages.js'
import type {StartOptions} from './travel/session.js'
import type {Dialog,Dialogs,DialogHost} from './ui/dialogs.js'
import type {earlyPages} from './ui/early.js'

export type {Player} from './app.js'

type Planner=(host:DialogHost)=>Pages
type Request=Dialog|'trip'

export interface BootShell {
  readonly today:Today
  readonly light:ReturnType<typeof menuLight>
  readonly launch?:Promise<void>
  planning():boolean
  /** The stop where the journey on the trip page would begin. */ begins():{key:string;index:number}|undefined
  readonly metroDeparture?:MetroStart&{shift?:boolean}
  departMetro(options:MetroStart&{shift?:boolean}):void
  readonly pending:string|undefined
  readonly muted:boolean
  readonly reduced:boolean
  readonly motionPaused:boolean
  readonly dialogs?:Dialogs
  readonly requested?:Request
  readonly departure?:StartOptions
  planner(create:Planner):void
  depart(options:StartOptions):void
  readonly graphicsChanged:boolean
  preload():void
  failed(error:unknown):boolean
  share:number
  detach():void
  clearStill():void
  revealWorld():void
}

const journeySlots=['session-east-both','session-east-trunk','session'] as const
const local=['localhost','127.0.0.1','[::1]'].includes(location.hostname)

const getItem=(k:string):unknown=>{try{const raw=localStorage.getItem('ratikka.v1.'+k);return raw===null?null:JSON.parse(raw)}catch{return null}}
const putItem=(k:string,v:unknown)=>{try{localStorage.setItem('ratikka.v1.'+k,JSON.stringify(v));return true}catch{return false}}
const plain=(v:unknown):v is Record<string,unknown>=>typeof v==='object'&&v!==null&&!Array.isArray(v)
function describeSaved(save:Record<string,unknown>){
  const mode=save.mode==='drive'?'Driving':save.mode==='ride'?'On board':'On foot'
  const shift=plain(save.shift)&&Array.isArray(save.shift.legs)&&typeof save.shift.trip==='number'?
    'Shift · Trip '+(save.shift.trip+1)+' of '+save.shift.legs.length:mode
  const at=typeof save.time==='number'&&Number.isFinite(save.time)?clock(save.time):''
  if(save.kind==='metro'&&typeof save.stationName==='string')return [shift,'Metro · '+save.stationName,at].filter(Boolean).join(' · ')
  const line=typeof save.key==='string'?save.key.split('-')[0]:''
  return [shift,line?'Line '+line:'',at].filter(Boolean).join(' · ')
}
function findSaved(){
  for(const slot of journeySlots){
    const raw=getItem(slot)
    if(!plain(raw)||typeof raw.time!=='number'||!Number.isFinite(raw.time))continue
    if(raw.mode!=='drive'&&raw.mode!=='ride'&&raw.mode!=='walk')continue
    if(raw.kind==='metro'&&typeof raw.stationName==='string')return raw
    if(typeof raw.key==='string'&&raw.key)return raw
  }
  return null
}
function shouldBypass(){
  const query=new URLSearchParams(location.search)
  if(local&&(query.has('qa')||query.has('depth')||query.has('stage')))return true
  if(liveTitle&&query.has('screensaver'))return true
  try{
    const back:unknown=JSON.parse(sessionStorage.getItem('ratikka.v1.comeback')??'null')
    if(plain(back)&&back.to)return true
  }catch{}
  return false
}

/** How far loading has come when the page holds more than what it downloaded. */
const BUILT=.26
const journeyMode=(value:unknown)=>value==='ride'||value==='drive'||value==='walk'
function mountShell():BootShell{
  let started=false,release:()=>void=()=>{}
  const launch=!liveTitle?new Promise<void>(resolve=>{release=resolve}):undefined
  const begin=()=>{
    if(!launch||started)return
    started=true
    askAhead()
    // scripts/bundle.mjs lists what the game imports, which a browser otherwise learns file by file.
    const scripts=document.getElementById('game-scripts')
    if(scripts instanceof HTMLTemplateElement)document.head.append(scripts.content)
    void boot(shell)
  }
  const rawPrefs=getItem('preferences'),prefs=plain(rawPrefs)?rawPrefs:{}
  let reduced=typeof prefs.reduced==='boolean'?prefs.reduced:matchMedia('(prefers-reduced-motion: reduce)').matches
  const legacyCustom=!('live' in prefs)&&((typeof prefs.season==='string'&&prefs.season!=='summer')||(typeof prefs.weather==='string'&&prefs.weather!=='clouds'))
  let live=typeof prefs.live==='boolean'?prefs.live:!legacyCustom
  let time=typeof prefs.time==='number'&&prefs.time>=0&&prefs.time<7*86400?prefs.time:null
  const today=new Today()
  today.onObservation=sky=>putItem('lastSky',sky)
  let season:Today['season']=live?today.season:prefs.season==='winter'||prefs.season==='spring'||prefs.season==='autumn'?prefs.season:'summer'
  let weather=typeof prefs.weather==='string'&&Object.hasOwn(skyNames,prefs.weather)?prefs.weather as Weather:'clouds'
  let muted=prefs.muted===true,motionPaused=false
  const themeChoice:Appearance=isAppearance(prefs.appearance)?prefs.appearance:'system'
  const theme=appearance(themeChoice,matchMedia('(prefers-color-scheme: dark)'))
  document.documentElement.classList.toggle('reduce',reduced)

  const still=requireNode('still'),world=requireNode('world')
  const last=getItem('lastSky')
  const sky=typeof last==='string'&&Object.hasOwn(skyNames,last)?last as Weather:'overcast'
  const light=menuLight((time??helsinkiTime())/3600%24,season,live?sky:weather,live?new Date():undefined)
  still.className=[innerWidth<innerHeight?'portrait':'landscape',light.season,light.light].join(' ')
  still.hidden=false
  world.classList.add('booting')
  document.body.dataset.mode='menu'
  const menu=new MenuControls(true),saved=findSaved()
  if(launch)requireNode('title-motion').hidden=true
  menu.display(saved?describeSaved(saved):'')
  const update=()=>{
    menu.paint(muted,reduced||motionPaused,conditions({live,time,season,weather,muted,reduced},today.label))
  }
  update()
  requireNode('load').hidden=true

  let active=true,pending:string|undefined
  let pages:ReturnType<typeof earlyPages>|undefined,requested:Request|undefined
  let failed=false,graphicsChanged=false,unreadable=false
  const root=requireNode('menu')
  let chosen:unknown
  let planner:Planner|undefined,trip:Pages|undefined,departure:StartOptions|undefined
  let metroDeparture:BootShell['metroDeparture']
  const tripButton=root.querySelector<HTMLButtonElement>('[data-do=trip]')!
  const tripLabel=tripButton.lastElementChild!,normal=tripLabel.textContent
  const cancel=()=>{
    if(requested==='trip'){
      tripButton.removeAttribute('aria-busy')
      tripLabel.textContent=normal
    }
    requested=undefined
  }
  const open=(action:Request)=>{
    cancel()
    if(action==='trip'){
      if(!planner&&failed)return unavailable()
      if(!pages||!planner){
        requested=action
        tripButton.setAttribute('aria-busy','true')
        tripLabel.textContent='Loading lines…'
        begin()
        return
      }
      if(!trip){
        trip=planner(pages.dialogs.app)
        trip.tab=pages.dialogs.tab
        pages.dialogs=trip
      }
      root.hidden=true
      trip.show('trip')
      if(chosen)trip.trip.resume(chosen)
      chosen=undefined
      return
    }
    if(!pages){
      requested=action
      if(unreadable)tell('Could not open this page. Reload to try again.')
      return
    }
    root.inert=true
    pages.dialogs.showDialog(action)
  }
  const close=()=>{
    const type=pages?.dialogs.type
    pages?.dialogs.hide()
    root.inert=false
    root.hidden=false
    root.querySelector<HTMLElement>('[data-do="'+type+'"]')?.focus({preventScroll:true})
  }
  const back=()=>{if(!pages?.dialogs.back())close()}
  const unavailable=()=>tell('Helsinki could not load. Reload the game to try again.',5500,true)
  if(live)void today.refresh().then(()=>{if(active)update()})
  const start=(action:string)=>{
    cancel()
    if(failed)return unavailable()
    pending=action
    pages?.dialogs.hide()
    root.inert=false
    root.hidden=true
    loading(action==='continue'?'Resuming your journey':'Preparing Helsinki',true,true,shell.share)
    begin()
    release()
  }
  const onClick=(e:MouseEvent)=>{
    if(pending||!(e.target instanceof Element))return
    if(pages?.dialogs.type){
      const b=e.target.closest<HTMLButtonElement>('#page button')
      if(b?.dataset.do?.startsWith('film-'))start(b.dataset.do)
      else if(b?.dataset.do==='sample')pages.preview(b.dataset.track)
      else if(b?.dataset.do==='close')close()
      else if(e.target===pages.dialogs.screen||b?.dataset.do==='back'){
        back()
      }else if(b)pages.dialogs.act(b.dataset.do??'',b)
      return
    }
    const action=e.target.closest<HTMLButtonElement>('#menu button[data-do]')?.dataset.do
    if(!action)return
    if(action==='trip'||action==='screensaver'||action==='changes'||action==='help'||action==='about'||action==='notebook'||action==='settings')return open(action)
    if(action==='full'){
      const op=document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen()
      void op.catch(()=>{})
      return
    }
    if(action==='mute'||action==='motion'){
      if(action==='mute')muted=!muted
      else if(reduced){
        reduced=false
        document.documentElement.classList.remove('reduce')
      }else motionPaused=!motionPaused
      if(pages)Object.assign(pages.dialogs.settings,{muted,reduced})
      putItem('preferences',{...(pages?.dialogs.settings??prefs),muted,reduced})
      update()
      return
    }
    start(action)
  }
  const onKey=(e:KeyboardEvent)=>{
    if(pending||e.defaultPrevented||e.metaKey||e.ctrlKey)return
    if(e.repeat&&(e.key==='Enter'||e.code==='Escape')){e.preventDefault();return}
    if(pages?.dialogs.type){
      if(e.code==='Escape'||e.code==='KeyM'&&pages.dialogs.type==='trip'&&!(e.target instanceof Element&&e.target.matches('select,input'))){
        if(e.code==='KeyM')close()
        else back()
        e.preventDefault()
      }else pages.pageKey(e)
    }else if(e.code==='Escape')cancel()
    else if(menu.key(e.code))e.preventDefault()
  }
  document.addEventListener('click',onClick)
  document.addEventListener('keydown',onKey)
  const clearStill=()=>{
    world.classList.remove('booting','fading')
    still.hidden=true
  }
  const shell:BootShell={
    today,light,share:0,launch,
    planning:()=>root.hidden&&trip?.type==='trip',
    begins:()=>trip?.type==='trip'?trip.trip.begins:undefined,
    get metroDeparture(){return metroDeparture},
    departMetro(options){
      if(!active||pending)return
      metroDeparture=options
      start('metro')
    },
    get departure(){return departure},
    planner(create){
      if(!active)return
      planner=create
      if(requested==='trip')open(requested)
    },
    depart(options){
      if(!active||pending)return
      if(failed)return unavailable()
      departure=options
      start('depart')
    },
    get requested(){return requested},
    get dialogs(){return pages?.dialogs},
    get graphicsChanged(){return graphicsChanged},
    preload(){
      void part(import('./ui/early.js')).then(({earlyPages})=>{
        if(!active)return
        pages=earlyPages(today,menu,back,(s,key)=>{
          if(key==='graphics')graphicsChanged=true
          muted=s.muted
          reduced=s.reduced
          live=s.live
          season=s.season
          weather=s.weather
          time=s.time
          theme.set(s.appearance)
          update()
        },trace.past.map(describe).join('\n\n'))
        Object.assign(pages.dialogs.settings,{muted,reduced})
        if(requested)open(requested)
      }).catch(error=>{
        unreadable=true
        if(active&&requested)tell('Could not open this page. Reload to try again.')
        console.error(error)
      })
    },
    failed(error){
      if(!active)return false
      failed=true
      window.__ratikkaSmoke='FAIL '+String(error)
      failure(error)
      requireNode('load').hidden=true
      root.hidden=trip?.type==='trip'
      if(pending||requested==='trip'||trip?.type==='trip')unavailable()
      if(requested==='trip')cancel()
      pending=undefined
      return true
    },
    get pending(){return pending},
    get muted(){return muted},
    get reduced(){return reduced},
    get motionPaused(){return motionPaused},
    detach(){
      if(requested==='trip')tripLabel.textContent=normal
      tripButton.removeAttribute('aria-busy')
      active=false
      pages?.dispose()
      requireNode('title-motion').hidden=false
      theme.dispose()
      document.removeEventListener('click',onClick)
      document.removeEventListener('keydown',onKey)
    },
    clearStill,
    revealWorld(){
      if(pending)return clearStill()
      world.classList.add('fading')
      world.classList.remove('booting')
      setTimeout(clearStill,1900)
    },
  }
  // Half a city takes hundreds of megabytes, and a phone closes hidden pages that hold much. Start afresh with the same
  // choice instead. A new page builds nothing before it is seen.
  const dropped=()=>{
    if(!launch||!active||pending||shell.share<BUILT)return
    trace.step('hidden while planning, so the page starts again')
    restart()
  }
  if(launch){
    // A page that is on its way out is hidden as well, and must not turn round.
    let away=false
    document.addEventListener('visibilitychange',()=>{if(document.hidden)setTimeout(()=>{if(!away)dropped()},0)})
    window.addEventListener('pagehide',()=>{away=true})
    window.addEventListener('pageshow',()=>{away=false})
  }
  const savedChoice=recovering(()=>loading('A new version is arriving. One moment.',true,false),
    ()=>({pending,departure,metroDeparture,trip:requested==='trip'||trip?.type==='trip',
      choice:trip?.trip.kept}))
  if(plain(savedChoice)){
    chosen=savedChoice.choice
    const {pending,departure,metroDeparture,trip}=savedChoice
    if(pending==='depart'&&plain(departure)&&typeof departure.key==='string'&&journeyMode(departure.mode))
      shell.depart({...departure,key:departure.key,mode:departure.mode})
    else if(pending==='metro'&&plain(metroDeparture)&&journeyMode(metroDeparture.mode)&&
      typeof metroDeparture.index==='number'&&typeof metroDeparture.time==='number'&&
      (metroDeparture.direction===0||metroDeparture.direction===1))
      shell.departMetro({...metroDeparture,mode:metroDeparture.mode,index:metroDeparture.index,time:metroDeparture.time,direction:metroDeparture.direction})
    else if(pending==='continue'||pending==='film-ride'||pending==='film-lights')start(pending)
    else if(trip)open('trip')
  }
  const film=new URLSearchParams(location.search).get('screensaver')
  if(!pending&&launch&&(film==='ride'||film==='lights'))start('film-'+film)
  return shell
}

async function boot(shell?:BootShell){
  try{
    const app=await part(import('./app.js'))
    await app.start(shell)
  }catch(error){
    if(shell?.failed(error))return
    shell?.clearStill()
    requireNode('menu').hidden=true
    window.__ratikkaSmoke='FAIL '+String(error)
    failure(error)
  }
}

export const trace=createTrace((()=>{try{return localStorage}catch{return undefined}})())
const {type,hop}=opening()
trace.step('page opened · '+(type==='back_forward'?'back':type)+(hop===undefined?'':`, new process after ${hop} ms`))
document.addEventListener('visibilitychange',()=>trace.end(document.hidden?'background':'open'))
window.addEventListener('pagehide',()=>trace.end('closed'))
window.addEventListener('pageshow',()=>trace.end(document.hidden?'background':'open'))

answerLongPress(document)
// Many files of the game build something for the graphics step while they load, so choose it before the first of them comes.
const preferred=getItem('preferences'),wish=plain(preferred)?preferred.graphics:undefined,step=validLevel(wish)?wish:recommended
startGraphics(step-startingReduction(step))
// Only Ultra needs to know this early what the browser can do.
const settled=levels[step].deep?(async()=>{
  limitGraphics(!new URLSearchParams(location.search).has('webgl')&&!avoidsWebGPU()&&await offersWebGPU((navigator as {gpu?:GPU}).gpu,{powerPreference:'high-performance',featureLevel:'compatibility'}))
  startGraphics(step)
})():undefined
if(shouldBypass())void Promise.resolve(settled).then(()=>boot())
else{
  const shell=mountShell()
  // A page that starts again by itself may have run out of room before.
  if(shell.launch&&step===recommended&&type!=='reload'&&!avoidsWebGPU())
    void buildOnTitle(()=>askForDevice((navigator as {gpu?:GPU}).gpu,{powerPreference:'high-performance',featureLevel:'compatibility'}),shell.light.season)
      .catch((error:unknown)=>{console.warn('No shaders were built on the title',error)})
  requestAnimationFrame(()=>requestAnimationFrame(async()=>{
    await settled
    shell.preload()
    if(!shell.launch)void boot(shell)
  }))
}
