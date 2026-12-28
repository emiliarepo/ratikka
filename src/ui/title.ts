import {icon,button,requireNode,write} from './art.js'
import type {SessionSave} from '../travel/session.js'
import {clock,helsinkiTime} from '../core/clock.js'
import type {MetroSave} from '../travel/metro/journey.js'
import type {IconName} from './art.js'
import {step,type Way} from './spatial.js'
import type {Weather} from '../render/weather.js'

const prints:readonly (readonly [string,string,string])[]=[
  ['ilta','Ilta','Kruunuvuorensilta'],
  ['ilma','Ilma','Korkeasaari'],
  ['tori','Tori','Rautatientori'],
  ['satama','Satama','Eteläsatama'],
  ['torni','Torni','Kallio']
]
let which=0,timeout=0,rotation=0,sequence=0
function nextPrint(){
  const request=++sequence
  const index=(which+1)%prints.length
  const [image,title,place]=prints[index]
  const prev=requireNode('print',HTMLImageElement),img=new Image()
  img.id='print'
  img.alt=''
  img.onload=()=>{
    if(request!==sequence||!prev.isConnected||requireNode('load').hidden)return
    which=index
    prev.replaceWith(img)
    write('print-name',title)
    write('print-place',place)
  }
  img.src='../prints/'+image+'.svg'
}
export function loading(label:string,first=false,measured=true,initial=0){
  clearTimeout(timeout)
  clearInterval(rotation)
  if(!first)nextPrint()
  rotation=setInterval(()=>{
    if(!document.hidden&&!document.documentElement.classList.contains('reduce')&&!matchMedia('(prefers-reduced-motion: reduce)').matches)nextPrint()
  },5500)
  write('state',label)
  progress(initial)
  requireNode('load').hidden=false
  requireNode('load').classList.remove('out')
  requireNode('load').classList.toggle('indeterminate',!measured)
  requireNode('problem').hidden=true
}
export function progress(n:number){
  const pos=Math.max(0,Math.min(100,Math.round(n*100)))
  write('percent',pos+'%')
  requireNode('progress').style.setProperty('--done',pos+'%')
}
/** Fade the cover out, or take it away `atOnce`. A cover that fades keeps full-screen pictures of its own, and a phone has the
 * least room in the first moments of a ride. */
export function reveal(atOnce=false){
  clearInterval(rotation)
  progress(1)
  requireNode('load').classList.add('out')
  if(atOnce)requireNode('load').hidden=true
  else timeout=setTimeout(()=>{requireNode('load').hidden=true},460)
}
export function failure(e:unknown){
  clearInterval(rotation)
  sequence++
  clearTimeout(timeout)
  console.error(e)
  requireNode('load').hidden=false
  requireNode('load').classList.remove('out')
  requireNode('problem').hidden=false
  write('reason',(typeof e==='object'&&e!==null&&'message' in e&&e.message)?String(e.message):String(e))
}
let clear:number|undefined
/** `long` gives a message of several lines the full width of a phone. */
export function tell(message:string,ms=2400,long=false){
  clearTimeout(clear)
  const n=requireNode('notice')
  n.hidden=false
  n.textContent=message
  n.classList.toggle('long',long)
  clear=setTimeout(()=>{n.hidden=true},ms)
}
export const skyNames:Readonly<Record<Weather,string>>={clear:'Clear',clouds:'Partly cloudy',overcast:'Overcast',mist:'Sea mist',rain:'Rain',snow:'Snowfall'}
const ways:Partial<Record<string,Way>>={ArrowUp:'up',KeyW:'up',ArrowDown:'down',KeyS:'down',ArrowLeft:'left',KeyA:'left',ArrowRight:'right',KeyD:'right'}
// The wordmark's pantograph, which follows the selected button along the wire.
const pantograph='<svg class="collector" viewBox="200 0 69 28" aria-hidden="true"><path d="M201 28 238 15 216 4H200V0h68v4h-42l22 10 1 4-28 10Z"/></svg>'
interface TitlePlayer {
  hasMetro?:boolean
  saved:SessionSave|MetroSave|null
  describe(save:SessionSave|MetroSave):string
  settings:{muted:boolean,reduced:boolean,live:boolean,time:number|null,season:string,weather:Weather}
  today:{label:string}
  askWeather():Promise<void>
  stage:{game:{clock:number,paused:boolean},titleTime:number}
  motionPaused:boolean
}

/** What a trip started now would meet: the real Helsinki, or the player's own choice. */
export function conditions({live,time,season,weather}:TitlePlayer['settings'],label:string){
  const at=clock(time??helsinkiTime())
  return live?['Now in Helsinki '+at,label].filter(Boolean).join(' · '):[at,season,skyNames[weather].toLowerCase()].join(' · ')
}
export class MenuControls{
  buttons:HTMLButtonElement[]=[]
  selected=0
  constructor(hasMetro:boolean){
    write('menu-title',hasMetro?'Helsinki’s trams, Metro and trains':'Helsinki tram simulator')
    if(requireNode('foot').childElementCount)return
    requireNode('foot').innerHTML=button('help','Controls','key','text tool')+button('about','Credits','info','text tool')+
      button('mute','Mute audio','speaker')+(document.fullscreenEnabled?button('full','Full screen','full'):'')
  }
  display(detail:string){
    requireNode('menu').hidden=false
    const actions:Array<{key:string;name:string;glyph:IconName;detail:string}>=[
      {key:'trip',name:'Choose a trip',glyph:'map',detail:''},
      {key:'notebook',name:'Spotter’s notebook',glyph:'notebook',detail:''},
      {key:'screensaver',name:'Screensaver',glyph:'screen',detail:''},
      {key:'settings',name:'Settings',glyph:'settings',detail:''}]
    if(detail)actions.unshift({key:'continue',name:'Continue',glyph:'play',detail})
    const dock=requireNode('journeys')
    dock.style.setProperty('--n',String(actions.length))
    const current=dock.querySelector<HTMLButtonElement>('button.on')
    const reuse=dock.querySelectorAll('button.depart').length===actions.length
    const resume=dock.querySelector('small')
    if(reuse&&resume)resume.textContent=detail
    if(!reuse)dock.innerHTML=pantograph+'<i class="current"></i>'+actions.map(({key,name,glyph,detail})=>{
      const sub=detail?'<small>'+detail.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')+'</small>':''
      return `<button type="button" class="depart ${sub?'resume':''}" data-do="${key}">
        <span class="line-icon">${icon(glyph)}</span><span>${name}${sub}</span></button>`
    }).join('')
    this.buttons=Array.from(dock.querySelectorAll('button.depart')).filter(b=>b instanceof HTMLButtonElement)
    this.buttons.forEach((b,i)=>{
      b.onfocus=b.onpointerenter=()=>this.select(i)
    })
    this.select(current?Math.max(0,this.buttons.indexOf(current)):0)
  }
  select(i:number){
    this.selected=i
    requireNode('journeys').style.setProperty('--at',String(i))
    this.buttons.forEach((b,j)=>b.classList.toggle('on',j===i))
  }
  paint(muted:boolean,still:boolean,now:string){
    const b=requireNode('foot').querySelector('[data-do="mute"]')
    if(!(b instanceof HTMLButtonElement))throw new Error('Missing mute control')
    const silent=muted
    b.setAttribute('aria-label',b.title=silent?'Unmute audio':'Mute audio')
    b.innerHTML=icon(silent?'mute':'speaker')
    write('now',now)
    const m=requireNode('title-motion')
    m.innerHTML=icon(still?'play':'pause')
    m.setAttribute('aria-label',m.title=still?'Play scene':'Pause scene')
  }
  key(key:string){
    const way=ways[key],menu=requireNode('menu'),at=document.activeElement
    if(!this.buttons.length)return false
    if(way){
      if(menu.contains(at))step(menu,way)
      else this.buttons[this.selected].focus()
    }else if(key==='Enter'&&!at?.matches('button,a[href]')){
      this.buttons[this.selected].click()
    }else return false
    return true
  }
}

export class Title extends MenuControls{
  private minute=0
  private opening=true
  constructor(private readonly app:TitlePlayer){super(!!app.hasMetro)}
  show(){
    this.display(this.app.saved?this.app.describe(this.app.saved):'')
    this.update()
  }
  update(){
    const {settings,stage,today}=this.app
    this.paint(settings.muted,settings.reduced||stage.game.paused,conditions(settings,today.label))
  }
  tick(){
    const minute=Math.floor(Date.now()/60000)
    if(minute!==this.minute){
      this.minute=minute
      void this.app.askWeather()
    }
    const {titleTime}=this.app.stage
    if(titleTime>=1)this.opening=false
    const elapsed=titleTime%28
    requireNode('wash').style.opacity=this.opening||this.app.settings.reduced||this.app.motionPaused?'0':String(Math.max(0,1-Math.min(elapsed,28-elapsed)*1.62))
  }
}
