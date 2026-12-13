import {icon,button,el,write} from './art.js'
import {clock} from '../core/route.js'

const prints=[
  ['ilta','Ilta','Kruunuvuorensilta'],
  ['ilma','Ilma','Korkeasaari'],
  ['tori','Tori','Rautatientori']
]
let which=0,timeout=0
export function loading(label,first=false){
  clearTimeout(timeout)
  if(!first){
    which=(which+1)%prints.length
    const [image,title,place]=prints[which]
    const prev=el('print'),img=prev.cloneNode(false)
    img.src='./prints/'+image+'.svg'
    prev.replaceWith(img)
    write('print-name',title)
    write('print-place',place)
  }
  write('state',label)
  progress(0)
  el('load').hidden=false
  el('load').classList.remove('out')
  el('problem').hidden=true
}
export function progress(n){
  const pos=Math.max(0,Math.min(100,Math.round(n*100)))
  write('percent',pos+'%')
  el('progress').style.setProperty('--done',pos+'%')
}
export function reveal(){
  progress(1)
  el('load').classList.add('out')
  timeout=setTimeout(()=>{el('load').hidden=true},460)
}
export function failure(e){
  console.error(e)
  el('load').hidden=false
  el('load').classList.remove('out')
  el('problem').hidden=false
  write('reason',e.message||String(e))
}
let clear
export function tell(message,ms=2400){
  clearTimeout(clear)
  const n=el('notice')
  n.hidden=false
  n.textContent=message
  clear=setTimeout(()=>{n.hidden=true},ms)
}
const choices=[['drive','Drive'],['ride','Ride along'],['walk','Explore on foot']]
export class Title{
  constructor(player){
    this.app=player
    el('foot').innerHTML=button('settings','Settings','settings','text tool')+
      button('help','Controls','key','text tool')+button('about','Credits','info','text tool')+
      button('mute','Mute audio','speaker')+(document.fullscreenEnabled?button('full','Full screen','full'):'')
  }
  show(){
    el('menu').hidden=false
    const local=this.app.saved
    const actions=local?[['continue','Continue'],...choices]:choices
    el('journeys').innerHTML=actions.map(([key,name])=>{
      const sub=key==='continue'?'<small>'+this.app.describe(local)+'</small>':''
      return `<button type="button" class="depart ${sub?'resume':''}" data-do="${key}">
        <span class="line-icon">${icon(key)}</span><span>${name}${sub}</span>
        <span class="marker">${icon('arrow')}</span></button>`
    }).join('')
    this.buttons=Array.from(el('journeys').children)
    this.buttons.forEach((b,i)=>{
      b.onfocus=b.onpointerenter=()=>this.select(i)
    })
    this.select(0)
    this.update()
  }
  select(i){
    this.selected=i
    this.buttons.forEach((b,j)=>b.classList.toggle('on',j===i))
  }
  update(){
    const muted=this.app.settings.muted,still=this.app.settings.reduced||this.app.stage.game.paused
    const b=el('foot').querySelector('[data-do="mute"]')
    const silent=muted||!this.app.score.ctx
    b.setAttribute('aria-label',b.title=silent?'Enable audio':'Mute audio')
    b.innerHTML=icon(silent?'mute':'speaker')
    const m=el('title-motion')
    m.innerHTML=icon(still?'play':'pause')
    m.setAttribute('aria-label',m.title=still?'Play scene':'Pause scene')
  }
  key(key){
    const d=({ArrowUp:-1,KeyW:-1,KeyS:1,ArrowDown:1})[key]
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
    write('menu-clock',clock(game.clock).replace(':','.'))
    el('wash').style.opacity=this.app.settings.reduced||this.app.motionPaused?'0':String(Math.max(0,1-Math.min(titleTime,28-titleTime)*1.62))
  }
}
