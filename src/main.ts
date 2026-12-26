import './core/arrived.js'
import {appearance,isAppearance,type Appearance} from './ui/appearance.js'
import {button,el,icon,requireNode,write,type IconName} from './ui/art.js'
import {step,type Way} from './ui/spatial.js'
import {Today} from './render/helsinki.js'
import type {Weather} from './render/weather.js'

export type {Player} from './app.js'

export interface BootShell {
  readonly today:Today
  readonly covering:boolean
  readonly skipMenuScene:boolean
  readonly pending:string|undefined
  readonly changesOpen:boolean
  readonly muted:boolean|undefined
  readonly motionPaused:boolean|undefined
  progress(share:number):void
  detach():void
  clearStill():void
  revealWorld():void
}

const skyNames:Readonly<Record<Weather,string>>={clear:'Clear',clouds:'Partly cloudy',overcast:'Overcast',mist:'Sea mist',rain:'Rain',snow:'Snowfall'}
const ways:Partial<Record<string,Way>>={ArrowUp:'up',KeyW:'up',ArrowDown:'down',KeyS:'down',ArrowLeft:'left',KeyA:'left',ArrowRight:'right',KeyD:'right'}
const pantograph='<svg class="collector" viewBox="200 0 69 28" aria-hidden="true"><path d="M201 28 238 15 216 4H200V0h68v4h-42l22 10 1 4-28 10Z"/></svg>'
const journeySlots=['session-east-both','session-east-trunk','session'] as const
const local=['localhost','127.0.0.1','[::1]'].includes(location.hostname)
const desktop='ratikkaDesktop' in window

const getItem=(k:string):unknown=>{try{const raw=localStorage.getItem('ratikka.v1.'+k);return raw===null?null:JSON.parse(raw)}catch{return null}}
const putItem=(k:string,v:unknown)=>{try{localStorage.setItem('ratikka.v1.'+k,JSON.stringify(v));return true}catch{return false}}
const plain=(v:unknown):v is Record<string,unknown>=>typeof v==='object'&&v!==null&&!Array.isArray(v)
const clock=(s:number)=>{const m=Math.floor((((s%86400)+86400)%86400)/60);return String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0')}
function helsinkiTime(now=new Date()){
  const parts=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Helsinki',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'}).formatToParts(now)
  const part=(type:string)=>Number(parts.find(p=>p.type===type)?.value??0)
  return part('hour')*3600+part('minute')*60+part('second')
}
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
function fail(error:unknown){
  console.error(error)
  const load=requireNode('load')
  load.hidden=false
  load.classList.remove('out')
  requireNode('problem').hidden=false
  write('reason',error instanceof Error?error.message:String(error))
}

function shouldBypass(){
  const query=new URLSearchParams(location.search)
  if((local||desktop)&&(query.has('qa')||query.has('depth')))return true
  if(query.has('screensaver'))return true
  try{if(sessionStorage.getItem('ratikka.v1.comeback'))return true}catch{}
  return false
}

const stills={
  ld:'../identity/menu-landscape.webp',
  ln:'../identity/menu-landscape-night.webp',
  pd:'../identity/menu-portrait.webp',
  pn:'../identity/menu-portrait-night.webp',
} as const

function mountShell():BootShell{
  const rawPrefs=getItem('preferences'),prefs=plain(rawPrefs)?rawPrefs:{}
  const reduced=typeof prefs.reduced==='boolean'?prefs.reduced:matchMedia('(prefers-reduced-motion: reduce)').matches
  const legacyCustom=!('live' in prefs)&&((typeof prefs.season==='string'&&prefs.season!=='summer')||(typeof prefs.weather==='string'&&prefs.weather!=='clouds'))
  const live=typeof prefs.live==='boolean'?prefs.live:!legacyCustom
  const time=typeof prefs.time==='number'&&Number.isFinite(prefs.time)?prefs.time:null
  const today=new Today()
  const season=typeof prefs.season==='string'?prefs.season:today.season
  const weather=(typeof prefs.weather==='string'&&prefs.weather in skyNames?prefs.weather:today.weather) as Weather
  let muted=typeof prefs.muted==='boolean'?prefs.muted:false
  let mutedTouched:boolean|undefined
  let motionPaused=false
  let motionTouched:boolean|undefined
  const themeChoice:Appearance=isAppearance(prefs.appearance)?prefs.appearance:'system'
  const theme=appearance(themeChoice,matchMedia('(prefers-color-scheme: dark)'))
  document.documentElement.classList.toggle('reduce',reduced)

  const hour=((time??helsinkiTime())/3600)%24
  const night=hour<6||hour>=20
  const portrait=matchMedia('(orientation: portrait)').matches
  const still=el('still')
  const world=requireNode('world')
  world.classList.add('booting')
  if(still instanceof HTMLImageElement){
    still.src=stills[(portrait?'p':'l')+(night?'n':'d') as keyof typeof stills]
    still.hidden=false
  }

  write('menu-title','Helsinki’s trams, Metro and trains')
  if(!document.querySelector('.brand [data-do="notebook"]'))
    requireNode('now').insertAdjacentHTML('afterend',button('notebook','Spotter’s notebook','notebook','tool text'))
  requireNode('foot').innerHTML=button('help','Controls','key','text tool')+button('about','Credits','info','text tool')+
    button('screensaver','Screensaver','screen','text tool')+button('mute','Mute audio','speaker')+
    (document.fullscreenEnabled?button('full','Full screen','full'):'')

  const saved=findSaved()
  const actions:Array<{key:string;name:string;glyph:IconName;detail:string}>=[
    {key:'trip',name:'Choose a trip',glyph:'map',detail:''},
    {key:'settings',name:'Settings',glyph:'settings',detail:''},
  ]
  if(saved)actions.unshift({key:'continue',name:'Continue',glyph:'play',detail:describeSaved(saved)})
  const dock=requireNode('journeys')
  dock.style.setProperty('--n',String(actions.length))
  dock.innerHTML=pantograph+'<i class="current"></i>'+actions.map(({key,name,glyph,detail})=>{
    const sub=detail?'<small>'+detail.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')+'</small>':''
    return `<button type="button" class="depart ${sub?'resume':''}" data-do="${key}">
      <span class="line-icon">${icon(glyph)}</span><span>${name}${sub}</span></button>`
  }).join('')
  const buttons=Array.from(dock.querySelectorAll('button.depart')).filter((b):b is HTMLButtonElement=>b instanceof HTMLButtonElement)
  let selected=0
  const select=(i:number)=>{
    selected=i
    dock.style.setProperty('--at',String(i))
    buttons.forEach((b,j)=>b.classList.toggle('on',j===i))
  }
  buttons.forEach((b,i)=>{b.onfocus=b.onpointerenter=()=>select(i)})
  select(0)

  const updateNow=()=>{
    const at=clock(time??helsinkiTime())
    write('now',live?['Now in Helsinki '+at,today.label].filter(Boolean).join(' · '):[at,season,skyNames[weather].toLowerCase()].join(' · '))
  }
  const updateControls=()=>{
    const b=requireNode('foot').querySelector('[data-do="mute"]')
    if(b instanceof HTMLButtonElement){
      b.setAttribute('aria-label',b.title=muted?'Enable audio':'Mute audio')
      b.innerHTML=icon(muted?'mute':'speaker')
    }
    const m=requireNode('title-motion')
    const paused=reduced||motionPaused
    m.innerHTML=icon(paused?'play':'pause')
    m.setAttribute('aria-label',m.title=paused?'Play scene':'Pause scene')
    updateNow()
  }
  updateControls()
  if(live)void today.refresh().then(()=>{if(active)updateNow()})

  document.body.dataset.mode='menu'
  requireNode('menu').hidden=false
  requireNode('load').hidden=true

  let active=true,covering=false,skipMenuScene=false,changesOpen=false,pending:string|undefined,lastShare=0
  const setProgress=(share:number)=>{
    lastShare=share
    const pos=Math.max(0,Math.min(100,Math.round(share*100)))
    write('percent',pos+'%')
    requireNode('progress').style.setProperty('--done',pos+'%')
  }
  const showCover=(label:string)=>{
    covering=true
    requireNode('menu').hidden=true
    const screen=requireNode('screen')
    screen.hidden=true
    changesOpen=false
    write('state',label)
    setProgress(lastShare)
    const load=requireNode('load')
    load.classList.remove('out','indeterminate')
    requireNode('problem').hidden=true
    load.hidden=false
  }
  const showNotice=(message:string)=>{
    const n=requireNode('notice')
    n.hidden=false
    n.textContent=message
    n.classList.remove('long')
  }
  const closeChanges=()=>{
    if(!changesOpen)return
    changesOpen=false
    requireNode('screen').hidden=true
    requireNode('menu').inert=false
  }
  async function openChanges(){
    const [{releases},{head}]=await Promise.all([import('./ui/releases.js'),import('./ui/head.js')])
    if(!active)return
    const calendar=new Intl.DateTimeFormat('en-GB',{dateStyle:'long',timeZone:'UTC'})
    requireNode('page').innerHTML=head('What’s new')+`<div class="scroll releases" tabindex="0" role="region" aria-label="Release history">
      ${releases.map(({version,date,notes})=>`<article>
        <h3>Version ${version}</h3>
        <time datetime="${date}">${calendar.format(new Date(date))}</time>
        <ul>${notes.map(note=>`<li>${note}</li>`).join('')}</ul>
      </article>`).join('')}</div>`
    const screen=requireNode('screen')
    screen.className=''
    screen.hidden=false
    requireNode('menu').inert=true
    changesOpen=true
    el('heading')?.focus({preventScroll:true})
  }

  const onClick=(e:MouseEvent)=>{
    if(!active)return
    const b=e.target instanceof Element?e.target.closest('button[data-do]'):null
    if(!(b instanceof HTMLButtonElement)){
      if(e.target===el('screen'))closeChanges()
      return
    }
    const action=b.dataset.do
    if(!action)return
    if(action==='close'||action==='back'){closeChanges();return}
    if(action==='mute'){
      muted=!muted
      mutedTouched=muted
      putItem('preferences',{...prefs,muted})
      updateControls()
      return
    }
    if(action==='full'){
      if(document.fullscreenElement)void document.exitFullscreen().catch(()=>{})
      else void document.documentElement.requestFullscreen?.().catch(()=>{})
      return
    }
    if(action==='motion'){
      motionPaused=!motionPaused
      motionTouched=motionPaused
      updateControls()
      return
    }
    if(action==='changes'){
      void openChanges()
      return
    }
    if(action==='continue'||action==='trip'||action==='screensaver'){
      pending=action
      skipMenuScene=true
      showCover(action==='continue'?'Resuming your journey':action==='trip'?'Preparing trip planner':'Preparing screensaver')
      return
    }
    if(action==='settings'||action==='notebook'||action==='help'||action==='about'){
      pending=action
      const labels:Record<string,string>={settings:'Settings',notebook:'Spotter’s notebook',help:'Controls',about:'Credits'}
      showNotice('Opening '+labels[action]+'…')
    }
  }
  const onKey=(e:KeyboardEvent)=>{
    if(!active)return
    if(changesOpen){
      if(e.code==='Escape'){e.preventDefault();closeChanges()}
      return
    }
    const way=ways[e.code],menu=requireNode('menu'),at=document.activeElement
    if(way){
      e.preventDefault()
      if(menu.contains(at))step(menu,way)
      else buttons[selected]?.focus()
    }else if(e.code==='Enter'&&document.activeElement?.tagName!=='BUTTON'){
      e.preventDefault()
      buttons[selected]?.click()
    }
  }
  document.addEventListener('click',onClick)
  document.addEventListener('keydown',onKey)

  const clearStill=()=>{
    world.classList.remove('booting','fading')
    if(still instanceof HTMLImageElement){
      still.hidden=true
      still.removeAttribute('src')
    }
  }
  const revealWorld=()=>{
    if(reduced||matchMedia('(prefers-reduced-motion: reduce)').matches){
      clearStill()
      return
    }
    world.classList.add('fading')
    world.classList.remove('booting')
    setTimeout(clearStill,480)
  }

  return {
    today,
    get covering(){return covering},
    get skipMenuScene(){return skipMenuScene},
    get pending(){return pending},
    get changesOpen(){return changesOpen},
    get muted(){return mutedTouched},
    get motionPaused(){return motionTouched},
    progress:setProgress,
    detach(){
      if(!active)return
      active=false
      theme.dispose()
      document.removeEventListener('click',onClick)
      document.removeEventListener('keydown',onKey)
    },
    clearStill,
    revealWorld,
  }
}

if(shouldBypass()){
  void import('./app.js').then(m=>m.start()).catch(fail)
}else{
  const shell=mountShell()
  // Let the interactive menu paint over the still before loading and parsing the 3D engine.
  requestAnimationFrame(()=>requestAnimationFrame(()=>{
    void import('./app.js').then(m=>m.start(shell)).catch(error=>{
      shell.detach()
      shell.clearStill()
      fail(error)
    })
  }))
}
