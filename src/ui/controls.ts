import {pageKey} from './dialogs.js'
import {walkSpeed,runSpeed} from '../core/stride.js'
import {birdPad} from './photo/index.js'
import {GamepadInput,metroControlMode,type PadPlayer,type PadPreferences,type InputLens} from './gamepad/index.js'
import {MouseLook} from './mouselook.js'
import {driver} from '../vehicles/desk/driver.js'
import {createDesk,type DeskStage,type DeskCommand} from '../vehicles/desk/index.js'
import {clamp} from '../core/route.js'
import {el,icon,button,requireNode} from './art.js'
import {padButton,type PadAction} from './gamepad/input.js'
import type {Prompt} from './prompt.js'
import type {JourneyInput} from '../travel/session.js'

export type ControlAxes=Required<JourneyInput>&{slow:boolean|undefined,lift:number}
export interface ControlSettings extends PadPreferences {
  sensitivity:number
  invert:boolean
  touch:boolean
}
export type ControlCommand=PadAction|DeskCommand|'escape'|'close'|'ticket'|'inspect'|'photo'|`cam${0|1|2|3|4|5}`
export interface ControlPlayer extends PadPlayer {
  stage:DeskStage&{lens:InputLens;hold?:{touched():void}}
  settings:ControlSettings
  title:PadPlayer['title']&{key(code:string):boolean}
  hidden:boolean
  interrupted:boolean
  open(page:'pause'):void
  action:(name:ControlCommand)=>void
}

type Hold=number|'Enter'|' '|'click'
const endEvents:readonly ('pointerup'|'pointercancel'|'lostpointercapture')[]=['pointerup','pointercancel','lostpointercapture']
const commands:Partial<Record<string,ControlCommand>>={
  KeyG:'bird',KeyN:'photo',KeyO:'orbit',Escape:'escape',KeyP:'pause',KeyM:'trip',KeyC:'camera',KeyH:'hud',KeyV:'reset',KeyK:'seats',
  KeyE:'transfer',KeyT:'wait',KeyB:'bell',KeyZ:'wiper',KeyR:'reverse',KeyX:'rate',KeyQ:'take',Space:'doors',KeyL:'ticket',F2:'inspect',
  Digit1:'cam0',Digit2:'cam1',Digit3:'cam2',Digit4:'cam3',Digit5:'cam4',Digit6:'cam5'
}
/** How fast a turn by keys follows them, per second. It has nine tenths of its speed after 0.1 s. */
const turnResponse=24
const move=['KeyW','KeyS','KeyA','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','KeyF','ShiftLeft','ShiftRight']
// Keys follow the player's layout where the browser can tell us about it.
let layout:{get(code:string):string|undefined}|undefined
if(typeof navigator!=='undefined'&&'keyboard' in navigator){
  const keys=navigator.keyboard as {getLayoutMap?():Promise<NonNullable<typeof layout>>}
  keys.getLayoutMap?.().then(map=>{layout=map}).catch(()=>{})
}
const cap=(code:string)=>layout?.get(code)?.trim().toUpperCase()||code.replace(/^Key|^Digit/,'')
const opt=(n1:boolean|undefined,n2:boolean|undefined)=>Math.max(0,Number(n1||n2||0))

export class Controls{
  readonly app:ControlPlayer
  readonly pad:GamepadInput
  readonly canvas:HTMLCanvasElement
  readonly desk:ReturnType<typeof createDesk>
  readonly mouse:MouseLook
  readonly touch:HTMLElement
  keys:Partial<Record<string,boolean>>={}
  readonly pointers=new Map<number,[number,number]>()
  readonly holds=new Map<Hold,HTMLElement>()
  private clickLeft=0
  mx=0
  my=0
  /** Turn by keys, from -1 to 1. It eases in and out, so the view neither starts nor stops with a jerk. */
  private turning=0
  readonly axes:ControlAxes={power:0,brake:0,emergency:false,forward:0,right:0,run:false,slow:undefined,lift:0,turn:0}
  last=''
  stickId:number|null=null
  releasedAt=-Infinity
  private onPad=false
  constructor(app:ControlPlayer){
    this.app=app
    this.pad=new GamepadInput()
    this.canvas=requireNode('world',HTMLCanvasElement)
    this.desk=createDesk(app.stage,a=>app.action(a))
    this.canvas.addEventListener('pointerleave',this.desk.leave)
    this.mouse=new MouseLook(this.canvas,
      ()=>app.playing&&!app.stage.lens.bird&&!app.stage.lens.free&&(!!app.metro||app.game.walking||app.game.inside),
      (dx,dy)=>this.look(dx,dy,.0024),()=>{
        this.releasedAt=performance.now()
        app.open('pause')
      })
    this.touch=requireNode('touch')
    window.addEventListener('keydown',e=>{this.onPad=false;this.keyboard(e)})
    window.addEventListener('pointerdown',()=>{this.onPad=false;app.stage.hold?.touched()},true)
    window.addEventListener('keyup',e=>{this.keys[e.code]=false})
    for(const ev of endEvents){
      this.canvas.addEventListener(ev,e=>{this.mouse.up(e);this.desk.up(e);this.pointers.delete(e.pointerId)})
    }
    this.canvas.onpointerdown=e=>{
      if(!app.playing)return
      this.canvas.focus({preventScroll:true})
      if(e.pointerType==='mouse'&&e.button===2&&app.game.bicycle&&!app.stage.lens.bird&&!app.stage.lens.free){
        app.action('bell')
        return
      }
      if(!app.metro&&!app.stage.lens.bird&&!this.pointers.size&&this.desk.down(e))return
      if(this.mouse.locked)return
      this.mouse.down(e)
      this.pointers.set(e.pointerId,[e.clientX,e.clientY])
      this.canvas.setPointerCapture(e.pointerId)
    }
    this.canvas.onpointermove=e=>{if(app.playing&&!this.mouse.locked&&(app.metro||app.stage.lens.bird||!this.desk.move(e)))this.drag(e)}
    this.canvas.addEventListener('wheel',e=>{
      if(!app.playing)return
      const target=app.metro??app.stage.lens
      target.zoom(e.deltaY*(e.deltaMode===1?20:1))
      e.preventDefault()
    },{passive:false})
    this.canvas.oncontextmenu=e=>e.preventDefault()
    this.canvas.ondblclick=e=>{if(app.playing&&!this.mouse.locked&&(app.metro||app.stage.lens.bird||!this.desk.double(e)))app.action('reset')}
    this.touch.onpointerdown=e=>this.press(e)
    this.touch.onpointermove=e=>this.stick(e)
    this.touch.onkeydown=e=>{
      if(e.key!=='Enter'&&e.key!==' '||e.altKey||e.ctrlKey||e.metaKey)return
      if(!(e.target instanceof HTMLButtonElement&&e.target.dataset.hold))return
      e.preventDefault()
      if(!e.repeat)this.hold(e.key,e.target)
    }
    this.touch.onkeyup=e=>{if(e.key==='Enter'||e.key===' ')this.release(e.key)}
    this.touch.addEventListener('focusout',e=>{
      for(const [id,b] of this.holds)if(typeof id==='string'&&b===e.target)this.release(id)
    })
    this.touch.onclick=e=>{
      // Assistive activation has no corresponding up event. Give it a short press.
      if(e.detail||!(e.target instanceof HTMLButtonElement&&e.target.dataset.hold))return
      this.hold('click',e.target)
      this.clickLeft=.12
    }
    for(const ev of endEvents)this.touch.addEventListener(ev,e=>this.release(e.pointerId))
    window.addEventListener('blur',()=>this.clear())
  }
  /** The control that runs a prompted action on the device in the player's hands. */
  keyFor(action:Prompt['action'],device:'current'|'keyboard'='current'){
    const a=this.app
    if(this.pad.active)this.onPad=true
    if(device==='current'&&this.onPad&&this.pad.context)return padButton(this.pad.context,action==='ticket'?'transfer':action,!!a.settings.padSwap)
    const code=Object.keys(commands).find(k=>commands[k]===action)
    return code&&cap(code)
  }
  clear(){
    this.mouse.clear()
    this.desk.clear()
    for(const [id,b] of this.holds){
      b.classList.remove('pressed')
      if(typeof id==='number'&&b.hasPointerCapture(id))b.releasePointerCapture(id)
    }
    for(const id of this.pointers.keys())if(this.canvas.hasPointerCapture(id))this.canvas.releasePointerCapture(id)
    const g=this.app.game
    if(g.walking||g.standing)g.velocity.x=g.velocity.z=0
    this.keys={}
    this.holds.clear()
    this.pointers.clear()
    this.mx=this.my=this.turning=0
    this.stickId=null
    const lever=el('lever')
    if(lever)lever.style.transform=''
  }
  keyboard(e:KeyboardEvent){
    const a=this.app,c=e.code,command=commands[c]
    const target=e.target instanceof Element?e.target:null
    if(e.defaultPrevented||e.metaKey||e.ctrlKey||a.loading||a.interrupted)return
    if(e.repeat&&e.key==='Enter'){e.preventDefault();return}
    if(e.repeat&&(command||!this.keys[c])){
      if(a.playing&&(command||move.includes(c)))e.preventDefault()
      return
    }
    if(c==='Escape'&&a.pages.type==='pause'&&performance.now()-this.releasedAt<135){
      // Some engines also deliver the unlock keystroke after pointerlockchange.
      e.preventDefault()
      return
    }
    if(a.pages.type==='pause'){
      if(command==='bird'||command==='photo'||command==='trip'||(command==='take'&&(a.metro?.journey.mode??a.game.mode)==='ride')||(command==='seats'&&!a.game.walking)){
        a.action(command);e.preventDefault();return
      }
    }
    if(a.pages.type&&pageKey(e))return
    if(!a.playing){
      if(a.pages.type){
        if(c==='Escape'||(c==='KeyP'&&a.pages.type==='pause')||(c==='KeyM'&&a.pages.type==='trip'&&!target?.matches('select,input'))){
          if(c==='KeyM')a.action('close')
          else a.back()
          e.preventDefault()
        }
      }else if(a.title.key(c))e.preventDefault()
      return
    }
    if(target?.matches('input,select,textarea')&&c!=='Escape')return
    if(!a.stage.lens.free&&target?.matches('button')&&(c==='Enter'||c==='Space')&&target?.matches(':focus-visible'))return
    const free=!!a.stage.lens.free
    this.keys[c]=true
    if((!free||['F2','Escape','KeyH'].includes(c))&&command){
      a.action(command)
      e.preventDefault()
    }else if(move.includes(c)||c==='KeyR')e.preventDefault()
  }
  look(dx:number,dy:number,scale:number){
    this.app.stage.hold?.touched()
    const {sensitivity,invert}=this.app.settings
    const k=scale*sensitivity
    if(this.app.metro)this.app.metro.look(dx*k,dy*k*(invert?-1:1))
    else this.app.stage.lens.look(this.app.game,dx*k,dy*k*(invert?-1:1))
  }
  drag(e:PointerEvent){
    this.mouse.move(e)
    const old=this.pointers.get(e.pointerId)
    if(!old||!this.app.playing)return
    const lens=this.app.metro??this.app.stage.lens
    const x=e.clientX,y=e.clientY
    if(this.pointers.size===2){
      const p=[...this.pointers.entries()].find(([k])=>k!==e.pointerId)?.[1]
      if(!p)return
      lens.zoom((Math.hypot(p[0]-old[0],p[1]-old[1])-Math.hypot(p[0]-x,p[1]-y))*3)
    }else{
      const k=(e.pointerType==='touch'?2.16:1.55)/Math.max(300,Math.min(innerHeight,innerWidth))
      this.look(x-old[0],y-old[1],k)
    }
    this.pointers.set(e.pointerId,[x,y])
  }
  private hold(id:Hold,b:HTMLElement){
    this.release(id)
    this.holds.set(id,b)
    b.classList.add('pressed')
  }
  press(e:PointerEvent){
    if(!(e.target instanceof Element))return
    const b=e.target.closest('[data-hold]')
    if(!(b instanceof HTMLElement))return
    b.setPointerCapture(e.pointerId)
    this.hold(e.pointerId,b)
    if(b.dataset.hold==='pad'){this.stickId=e.pointerId;this.stick(e)}
    e.preventDefault()
  }
  release(id:Hold){
    const b=this.holds.get(id)
    if(!b)return
    this.holds.delete(id)
    if(![...this.holds.values()].includes(b))b.classList.remove('pressed')
    if(this.stickId===id){
      this.stickId=null
      this.mx=this.my=0
      const lever=el('lever')
      if(lever)lever.style.transform=''
    }
  }
  stick(e:PointerEvent){
    if(e.pointerId!==this.stickId)return
    const b=this.holds.get(e.pointerId)?.getBoundingClientRect()
    if(!b)return
    const dx=e.clientX-b.left-b.width/2,dy=e.clientY-b.top-b.height/2
    const scale=Math.max(b.width*.35,Math.hypot(dx,dy))
    this.mx=dx/scale;this.my=-dy/scale
    requireNode('lever').style.transform='translate('+this.mx*b.width*.26+'px,'+-this.my*b.width*.26+'px)'
  }
  draw(){
    const a=this.app,g=a.stage.game
    const mode=metroControlMode(a.metro)??g.mode
    const key=[a.settings.touch,!!a.metro&&mode!=='walk',mode,!!g.bicycle,g.standing,!!a.stage.lens.bird,!!a.stage.lens.bird?.hours,a.playing,!!a.stage.lens.free,a.hidden].join()
    if(key===this.last)return
    this.last=key
    const t=this.touch
    t.hidden=!a.playing||!a.settings.touch||!!a.stage.lens.free||a.hidden
    for(const id of this.holds.keys())this.release(id)
    if(t.hidden)return
    if(a.stage.lens.bird)t.innerHTML=a.stage.lens.bird.hours?'':birdPad
    else if(mode==='walk'||(!a.metro&&g.standing)){
      t.innerHTML=`<div id="joystick" data-hold="pad" aria-label="${g.bicycle?'Pedal, brake and steer':'Walk'}"><i id="lever"></i></div>`
      if(g.bicycle)t.innerHTML+=`<div class="fixed">${button('bell','Bell','bell')}</div>`
    }else if(mode==='drive'){
      t.innerHTML=`<div id="pedals">
        <button data-hold="power">${icon('next')}<span>Power</span></button>
        <button data-hold="brake">${icon('next')}<span>Brake</span></button></div>
        <div class="fixed"><button type="button" id="touch-doors" data-do="doors" hidden>${icon('door')}</button>${
        a.metro?'':button('bell','Bell','bell')+button('reverse','Reverse','swap')}</div>`
    }else t.innerHTML=''
  }
  sample(dt:number):ControlAxes{
    const a=this.app,g=a.stage.game,k=this.keys
    const x=this.axes
    if(this.holds.has('click')){
      if(this.clickLeft<=0)this.release('click')
      else this.clickLeft-=dt
    }
    const pad=this.pad.axes
    let press=pad.power,brake=pad.brake
    for(const b of this.holds.values()){
      if(b.dataset.hold==='power')press=1
      if(b.dataset.hold==='brake')brake=1
    }
    const arrows=Number(!!k.ArrowRight)-Number(!!k.ArrowLeft)
    x.power=Math.max(press,opt(k.KeyW,k.ArrowUp))
    x.brake=Math.max(brake,opt(k.KeyS,k.ArrowDown))
    x.emergency=!!k.KeyF||pad.emergency
    if(!a.metro&&!a.stage.lens.bird)this.desk.sample(x)
    driver.pull(!!x.emergency&&!a.stage.lens.bird&&(a.metro?.journey??g).mode==='drive')
    const walking=a.metro?metroControlMode(a.metro)==='walk':g.walking
    const onFoot=walking||(!a.metro&&g.standing)
    // Blend the outer ring into running without a speed jump at the threshold.
    const radius=Math.hypot(this.mx,this.my)
    const blend=walking&&!g.bicycle&&!a.stage.lens.bird&&!a.stage.lens.free&&!k.ShiftLeft&&!k.ShiftRight&&!pad.run
    const t=clamp((radius-.8)/.2,0,1)
    const scale=blend&&t>0?(walkSpeed+(runSpeed-walkSpeed)*t*t*(3-2*t))/runSpeed:1
    x.forward=clamp(x.power-x.brake+this.my*scale,-1,1)
    x.right=clamp(Number(!!k.KeyD)-Number(!!k.KeyA)+this.mx*scale,-1,1)
    x.run=k.ShiftLeft||k.ShiftRight||radius>(blend?.8:.89)
    x.slow=k.AltLeft||k.AltRight
    x.lift=Number(!!k.KeyR)-Number(!!k.KeyF)
    const goal=arrows+(!onFoot&&!a.stage.lens.free&&!a.stage.lens.bird?x.right:0)
    this.turning=goal+(this.turning-goal)*Math.exp(-turnResponse*dt)
    if(!goal&&Math.abs(this.turning)<.01)this.turning=0
    if(a.stage.lens.bird||onFoot){
      x.forward=clamp(x.forward+pad.forward,-1,1)
      x.right=clamp(x.right+pad.right,-1,1)
      x.run=x.run||pad.run
      // Changing from the pedals to the brake can leave both keys down for a frame.
      if(g.bicycle&&!a.stage.lens.bird&&!a.stage.lens.free&&x.brake)x.forward=-x.brake
    }
    if(a.stage.lens.bird){
      x.lift=clamp(x.lift+pad.lift,-1,1)
      for(const b of this.holds.values())x.lift+=Number(b.dataset.hold==='up')-Number(b.dataset.hold==='down')
      x.run=k.ShiftLeft||k.ShiftRight||pad.run
      x.turn=pad.turn+this.turning*1.72*a.settings.sensitivity
      return x
    }
    const turn=this.turning*(onFoot?2:1.72)*a.settings.sensitivity
    x.turn=onFoot&&!a.stage.lens.free?turn:0
    if(turn&&!x.turn){
      if(a.metro)a.metro.look(turn*dt,0)
      else a.stage.lens.look(g,turn*dt,0)
    }
    if(onFoot&&!a.stage.lens.free)x.turn+=pad.turn
    return x
  }
}
