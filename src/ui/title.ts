import {icon,button,requireNode,write} from './art.js'
import {clock} from '../core/route.js'
import {releases} from './releases.js'
import type {SessionSave} from '../core/session.js'
import type {MetroSave} from '../metro/journey.js'
import type {IconName} from './art.js'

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
  img.src='./prints/'+image+'.svg'
}
export function loading(label:string,first=false,measured=true){
  clearTimeout(timeout)
  clearInterval(rotation)
  if(!first)nextPrint()
  rotation=setInterval(()=>{
    if(!document.hidden&&!document.documentElement.classList.contains('reduce')&&!matchMedia('(prefers-reduced-motion: reduce)').matches)nextPrint()
  },5500)
  write('state',label)
  progress(0)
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
export function reveal(){
  clearInterval(rotation)
  progress(1)
  requireNode('load').classList.add('out')
  timeout=setTimeout(()=>{requireNode('load').hidden=true},460)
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
export function tell(message:string,ms=2400){
  clearTimeout(clear)
  const n=requireNode('notice')
  n.hidden=false
  n.textContent=message
  clear=setTimeout(()=>{n.hidden=true},ms)
}
const choices:readonly (readonly [IconName,string])[]=[['drive','Drive'],['ride','Ride along'],['walk','Explore on foot']]
interface TitlePlayer {
  hasMetro?:boolean
  saved:SessionSave|MetroSave|null
  savedCabPractice:MetroSave|null
  savedLegacyCab:MetroSave|null
  describe(save:SessionSave|MetroSave,practice?:boolean):string
  settings:{muted:boolean,reduced:boolean}
  stage:{game:{clock:number,paused:boolean},titleTime:number}
  motionPaused:boolean
}

export class Title{
  buttons:HTMLButtonElement[]=[]
  selected=0
  constructor(private readonly app:TitlePlayer){
    if(app.hasMetro)write('menu-title','Helsinki trams & metro')
    write('release-version','v'+releases[0].version)
    requireNode('foot').innerHTML=button('settings','Settings','settings','text tool')+
      button('help','Controls','key','text tool')+button('about','Credits','info','text tool')+
      button('mute','Mute audio','speaker')+(document.fullscreenEnabled?button('full','Full screen','full'):'')
  }
  show(){
    requireNode('menu').hidden=false
    const {saved:local,savedCabPractice:cab,savedLegacyCab:old}=this.app
    const resumes:Array<{key:string;name:string;glyph:IconName;detail:string}>= []
    if(local)resumes.push({key:'continue',name:'Continue',glyph:'continue',detail:this.app.describe(local)})
    if(cab)resumes.push({key:'continue-cab',name:'Continue Cab Practice',glyph:'metro',detail:this.app.describe(cab,true)})
    if(old)resumes.push({key:'continue-legacy-cab',name:'Continue in Cab Practice',glyph:'drive',
      detail:'Older Metro save · original kept'})
    const actions=[...resumes,...choices.map(([key,name])=>({key,name,glyph:key,detail:''}))]
    requireNode('journeys').innerHTML=actions.map(({key,name,glyph,detail})=>{
      const sub=detail?'<small>'+detail.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')+'</small>':''
      return `<button type="button" class="depart ${sub?'resume':''}" data-do="${key}">
        <span class="line-icon">${icon(glyph)}</span><span>${name}${sub}</span>
        <span class="marker">${icon('arrow')}</span></button>`
    }).join('')
    this.buttons=Array.from(requireNode('journeys').querySelectorAll('button.depart')).filter(b=>b instanceof HTMLButtonElement)
    this.buttons.forEach((b,i)=>{
      b.onfocus=b.onpointerenter=()=>this.select(i)
    })
    this.select(0)
    this.update()
  }
  select(i:number){
    this.selected=i
    this.buttons.forEach((b,j)=>b.classList.toggle('on',j===i))
  }
  update(){
    const muted=this.app.settings.muted,still=this.app.settings.reduced||this.app.stage.game.paused
    const b=requireNode('foot').querySelector('[data-do="mute"]')
    if(!(b instanceof HTMLButtonElement))throw new Error('Missing mute control')
    const silent=muted
    b.setAttribute('aria-label',b.title=silent?'Enable audio':'Mute audio')
    b.innerHTML=icon(silent?'mute':'speaker')
    const m=requireNode('title-motion')
    m.innerHTML=icon(still?'play':'pause')
    m.setAttribute('aria-label',m.title=still?'Play scene':'Pause scene')
  }
  key(key:string){
    const d=key==='ArrowUp'||key==='KeyW'?-1:key==='KeyS'||key==='ArrowDown'?1:0
    if(!this.buttons.length)return false
    if(d){
      const n=this.buttons.length
      this.buttons[(this.selected+n+d)%n].focus()
    }else if(key==='Enter'&&document.activeElement?.tagName!=='BUTTON'){
      this.buttons[this.selected].click()
    }else return false
    return true
  }
  tick(){
    const {game,titleTime}=this.app.stage
    const elapsed=titleTime%28
    write('menu-clock',clock(game.clock).replace(':','.'))
    requireNode('wash').style.opacity=this.app.settings.reduced||this.app.motionPaused?'0':String(Math.max(0,1-Math.min(elapsed,28-elapsed)*1.62))
  }
}
