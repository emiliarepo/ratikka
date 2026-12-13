import {clamp} from '../core/route.js'
import {el,icon,button} from './art.js'

const commands={
  Escape:'escape',KeyP:'pause',KeyM:'map',KeyC:'camera',KeyH:'hud',KeyV:'reset',KeyK:'seats',
  KeyE:'transfer',KeyT:'wait',KeyB:'bell',KeyR:'reverse',KeyX:'rate',KeyQ:'take',Space:'doors',F2:'inspect',
  Digit1:'cam0',Digit2:'cam1',Digit3:'cam2',Digit4:'cam3',Digit5:'cam4',Digit6:'cam5'
}
const move=['KeyW','KeyS','KeyA','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','KeyF','ShiftLeft','ShiftRight']
const opt=(n1,n2)=>Math.max(0,Number(n1||n2||0))

export class Controls{
  constructor(app){
    this.app=app
    this.canvas=el('world')
    this.touch=el('touch')
    this.keys={}
    this.pointers=new Map()
    this.holds=new Map()
    this.mx=this.my=0
    this.axes={}
    this.last=''
    window.addEventListener('keydown',e=>this.keyboard(e))
    window.addEventListener('keyup',e=>{this.keys[e.code]=false})
    for(const ev of ['pointerup','pointercancel','lostpointercapture']){
      this.canvas.addEventListener(ev,e=>{this.pointers.delete(e.pointerId)})
    }
    this.canvas.onpointerdown=e=>{
      if(!app.playing)return
      this.canvas.focus({preventScroll:true})
      this.pointers.set(e.pointerId,[e.clientX,e.clientY])
      this.canvas.setPointerCapture(e.pointerId)
    }
    this.canvas.onpointermove=e=>this.drag(e)
    this.canvas.addEventListener('wheel',e=>{
      if(!app.playing)return
      app.stage.lens.zoom(e.deltaY*(e.deltaMode===1?20:1))
      e.preventDefault()
    },{passive:false})
    this.canvas.oncontextmenu=e=>e.preventDefault()
    this.canvas.ondblclick=()=>{if(app.playing)app.action('reset')}
    this.touch.onpointerdown=e=>this.press(e)
    this.touch.onpointermove=e=>this.stick(e)
    for(const ev of ['pointerup','pointercancel','lostpointercapture'])this.touch.addEventListener(ev,e=>this.release(e))
    window.addEventListener('blur',()=>this.clear())
  }
  clear(){
    this.keys={}
    this.holds.clear()
    this.pointers.clear()
    this.mx=this.my=0
    this.stickId=null
    if(el('lever'))el('lever').style.transform=''
  }
  keyboard(e){
    const a=this.app,c=e.code
    if(e.defaultPrevented||e.metaKey||e.ctrlKey||a.loading)return
    if(c==='Tab'&&a.pages.type){
      const nodes=Array.from(el('screen').querySelectorAll('button,input,select,[tabindex="0"]')).filter(n=>n.getClientRects().length&&!n.disabled)
      if(!nodes.length)return
      const first=nodes[0],last=nodes.at(-1),cur=document.activeElement
      if(e.shiftKey&&(cur===first||!nodes.includes(cur))){last.focus();e.preventDefault()}
      else if(!e.shiftKey&&cur===last){first.focus();e.preventDefault()}
      return
    }
    if(!a.playing){
      if(a.pages.type){
        if(c==='Escape'||(c==='KeyM'&&a.pages.type==='map'&&!e.target.matches('select,input'))){
          a.back();e.preventDefault()
        }
      }else if(a.title.key(c))e.preventDefault()
      return
    }
    if(e.target.matches('input,select,textarea')&&c!=='Escape')return
    if(!a.stage.lens.free&&e.target.matches('button')&&(c==='Enter'||c==='Space')&&e.target.matches(':focus-visible'))return
    if(e.repeat&&commands[c]){e.preventDefault();return}
    const free=!!a.stage.lens.free
    this.keys[c]=true
    if((!free||['F2','Escape','KeyH'].includes(c))&&commands[c]){
      a.action(commands[c])
      e.preventDefault()
    }else if(move.includes(c)||c==='KeyR')e.preventDefault()
  }
  drag(e){
    const old=this.pointers.get(e.pointerId)
    if(!old||!this.app.playing)return
    const lens=this.app.stage.lens
    const x=e.clientX,y=e.clientY
    if(this.pointers.size===2){
      const [,p]=[...this.pointers.entries()].find(([k])=>k!==e.pointerId)
      lens.zoom((Math.hypot(p[0]-old[0],p[1]-old[1])-Math.hypot(p[0]-x,p[1]-y))*3)
    }else{
      const k=(e.pointerType==='touch'?2.16:1.55)/Math.max(300,Math.min(innerHeight,innerWidth))
      const {sensitivity,invert}=this.app.settings
      lens.look(this.app.stage.game,(x-old[0])*k*sensitivity,(y-old[1])*k*sensitivity*(invert?-1:1))
    }
    this.pointers.set(e.pointerId,[x,y])
  }
  press(e){
    const b=e.target.closest('[data-hold]')
    if(!b)return
    b.setPointerCapture(e.pointerId)
    b.classList.add('pressed')
    this.holds.set(e.pointerId,b)
    if(b.dataset.hold==='pad'){this.stickId=e.pointerId;this.stick(e)}
    e.preventDefault()
  }
  release(e){
    const b=this.holds.get(e.pointerId)
    if(b)b.classList.remove('pressed')
    this.holds.delete(e.pointerId)
    if(this.stickId===e.pointerId){
      this.stickId=null
      this.mx=this.my=0
      if(el('lever'))el('lever').style.transform=''
    }
  }
  stick(e){
    if(e.pointerId!==this.stickId)return
    const b=this.holds.get(e.pointerId)?.getBoundingClientRect()
    if(!b)return
    const dx=e.clientX-b.left-b.width/2,dy=e.clientY-b.top-b.height/2
    const scale=Math.max(b.width*.35,Math.hypot(dx,dy))
    this.mx=dx/scale;this.my=-dy/scale
    el('lever').style.transform='translate('+this.mx*b.width*.26+'px,'+-this.my*b.width*.26+'px)'
  }
  draw(){
    const a=this.app,g=a.stage.game
    const key=[a.settings.touch,g.mode,a.playing,!!a.stage.lens.free,a.hidden].join()
    if(key===this.last)return
    this.last=key
    const t=this.touch
    t.hidden=!a.playing||!a.settings.touch||!!a.stage.lens.free||a.hidden
    if(t.hidden)return
    if(g.mode==='walk'){
      t.innerHTML=`<div id="joystick" data-hold="pad" aria-label="Walk"><i id="lever"></i></div>`
    }else if(g.mode==='drive'){
      t.innerHTML=`<div id="pedals">
        <button data-hold="power">${icon('next')}<span>Power</span></button>
        <button data-hold="brake">${icon('next')}<span>Brake</span></button></div>
        <div class="fixed">${button('bell','Bell','bell')}${button('reverse','Reverse','swap')}</div>`
    }else t.innerHTML=''
  }
  sample(dt){
    const a=this.app,g=a.stage.game,k=this.keys
    const x=this.axes
    let press=0,brake=0
    for(const b of this.holds.values()){
      if(b.dataset.hold==='power')press=1
      if(b.dataset.hold==='brake')brake=1
    }
    const arrows=Number(!!k.ArrowRight)-Number(!!k.ArrowLeft)
    x.power=Math.max(press,opt(k.KeyW,k.ArrowUp))
    x.brake=Math.max(brake,opt(k.KeyS,k.ArrowDown))
    x.emergency=!!k.KeyF
    x.forward=clamp(x.power-x.brake+this.my,-1,1)
    x.right=clamp(Number(!!k.KeyD)-Number(!!k.KeyA)+this.mx,-1,1)
    x.run=k.ShiftLeft||k.ShiftRight||Math.hypot(this.mx,this.my)>.89
    x.slow=k.AltLeft||k.AltRight
    x.lift=Number(!!k.KeyR)-Number(!!k.KeyF)
    const horizontal=arrows+(!g.walking&&!a.stage.lens.free?x.right:0)
    if(horizontal)a.stage.lens.look(g,horizontal*1.72*dt*a.settings.sensitivity,0)
    return x
  }
}
