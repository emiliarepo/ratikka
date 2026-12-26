import './core/arrived.js'
import {appearance,isAppearance,type Appearance} from './ui/appearance.js'
import {requireNode} from './ui/art.js'
import {MenuControls,conditions,failure,loading,skyNames} from './ui/title.js'
import {clock,helsinkiTime} from './core/route.js'
import {Today,nightAt} from './render/helsinki.js'
import type {Weather} from './render/weather.js'

export type {Player} from './app.js'

export interface BootShell {
  readonly today:Today
  readonly pending:string|undefined
  readonly muted:boolean
  readonly reduced:boolean
  readonly motionPaused:boolean
  share:number
  detach():void
  clearStill():void
  revealWorld():void
}

const journeySlots=['session-east-both','session-east-trunk','session'] as const
const local=['localhost','127.0.0.1','[::1]'].includes(location.hostname)
const desktop='ratikkaDesktop' in window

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
  if((local||desktop)&&(query.has('qa')||query.has('depth')))return true
  if(query.has('screensaver'))return true
  try{
    const back:unknown=JSON.parse(sessionStorage.getItem('ratikka.v1.comeback')??'null')
    if(plain(back)&&back.to)return true
  }catch{}
  return false
}

function mountShell():BootShell{
  const rawPrefs=getItem('preferences'),prefs=plain(rawPrefs)?rawPrefs:{}
  let reduced=typeof prefs.reduced==='boolean'?prefs.reduced:matchMedia('(prefers-reduced-motion: reduce)').matches
  const legacyCustom=!('live' in prefs)&&((typeof prefs.season==='string'&&prefs.season!=='summer')||(typeof prefs.weather==='string'&&prefs.weather!=='clouds'))
  const live=typeof prefs.live==='boolean'?prefs.live:!legacyCustom
  const time=typeof prefs.time==='number'&&prefs.time>=0&&prefs.time<7*86400?prefs.time:null
  const today=new Today()
  const season=live?today.season:prefs.season==='winter'||prefs.season==='spring'||prefs.season==='autumn'?prefs.season:'summer'
  const weather=typeof prefs.weather==='string'&&Object.hasOwn(skyNames,prefs.weather)?prefs.weather as Weather:'clouds'
  let muted=prefs.muted===true,motionPaused=false
  const themeChoice:Appearance=isAppearance(prefs.appearance)?prefs.appearance:'system'
  const theme=appearance(themeChoice,matchMedia('(prefers-color-scheme: dark)'))
  document.documentElement.classList.toggle('reduce',reduced)

  const hour=((time??helsinkiTime())/3600)%24
  const still=requireNode('still'),world=requireNode('world')
  still.classList.toggle('night',nightAt(hour,season,live?new Date():undefined))
  still.hidden=false
  world.classList.add('booting')
  document.body.dataset.mode='menu'
  const menu=new MenuControls(true),saved=findSaved()
  menu.display(saved?describeSaved(saved):'')
  const update=()=>menu.paint(muted,reduced||motionPaused,conditions({live,time,season,weather,muted,reduced},today.label))
  update()
  requireNode('load').hidden=true

  let active=true,pending:string|undefined
  if(live)void today.refresh().then(()=>{if(active)update()})
  const onClick=(e:MouseEvent)=>{
    if(pending||!(e.target instanceof Element))return
    const action=e.target.closest<HTMLButtonElement>('#menu button[data-do]')?.dataset.do
    if(!action)return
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
      putItem('preferences',{...prefs,muted,reduced})
      update()
      return
    }
    pending=action
    requireNode('menu').hidden=true
    loading(action==='continue'?'Resuming your journey':action==='trip'?'Preparing trip planner':'Preparing Helsinki',true,true,shell.share)
  }
  const onKey=(e:KeyboardEvent)=>{
    if(!pending&&menu.key(e.code))e.preventDefault()
  }
  document.addEventListener('click',onClick)
  document.addEventListener('keydown',onKey)
  const clearStill=()=>{
    world.classList.remove('booting','fading')
    still.hidden=true
  }
  const shell:BootShell={
    today,share:0,
    get pending(){return pending},
    get muted(){return muted},
    get reduced(){return reduced},
    get motionPaused(){return motionPaused},
    detach(){
      active=false
      theme.dispose()
      document.removeEventListener('click',onClick)
      document.removeEventListener('keydown',onKey)
    },
    clearStill,
    revealWorld(){
      if(reduced)return clearStill()
      world.classList.add('fading')
      world.classList.remove('booting')
      setTimeout(clearStill,480)
    },
  }
  return shell
}

async function boot(shell?:BootShell){
  try{
    const app=await import('./app.js')
    await app.start(shell)
  }catch(error){
    shell?.detach()
    shell?.clearStill()
    requireNode('menu').hidden=true
    window.__ratikkaSmoke='FAIL '+String(error)
    failure(error)
  }
}

if(shouldBypass())void boot()
else{
  const shell=mountShell()
  requestAnimationFrame(()=>requestAnimationFrame(()=>void boot(shell)))
}
