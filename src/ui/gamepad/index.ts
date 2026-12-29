import {step,tabStops} from '../spatial.js'
import {Controller,type PadAction,type PadNavigation} from './input.js'
import type {Session} from '../../travel/session.js'
import type {Lens} from '../../scene/lens.js'

export type InputLens=Pick<Lens,'bird'|'free'|'look'|'zoom'>
export interface PadPreferences {
  gamepad?:boolean
  padSpeed?:number
  padInvert?:boolean
  padSwap?:boolean
}
export interface PadPlayer {
  metro?:{journey:{mode:'drive'|'ride'|'walk'},inputMode?:'drive'|'ride'|'walk',look(dx:number,dy:number):void,zoom(delta:number):void}
  playing:boolean
  loading:boolean
  game:Session
  stage:{lens:InputLens}
  settings:PadPreferences
  pages:{type:string}
  title:{buttons:readonly HTMLElement[],selected:number}
  action:(name:PadAction)=>void
  back:()=>void
}

// Input presentation is independent from ownership of a stopped train.
export const metroControlMode=(metro:PadPlayer['metro'])=>metro?.inputMode??metro?.journey.mode

function navigation(action:PadAction|PadNavigation):action is PadNavigation{
  return action==='back'||action==='accept'||action==='main'||action==='previous'||action==='next'||action==='left'||action==='right'||action==='up'||action==='down'
}

function highlight(element:Element|null){
  if(!(element instanceof HTMLElement)||element.dataset.padFocus!==undefined)return
  element.dataset.padFocus=''
  element.addEventListener('blur',()=>delete element.dataset.padFocus,{once:true})
  element.scrollIntoView({block:'nearest',inline:'nearest'})
}

type Menu=Pick<PadPlayer,'title'|'pages'|'back'>

function navigate(app:Menu,action:PadNavigation){
  const page=app.pages.type
  if(action==='back'){
    if(page)app.back()
    return
  }
  const root=document.getElementById(page?'screen':'menu')
  if(!root)return
  if(action==='main'){
    const main=root.querySelector('[data-main],footer .confirm')
    if(main instanceof HTMLButtonElement)main.click()
    else if(!page)app.title.buttons[app.title.selected]?.click()
    return
  }
  const items=tabStops(root)
  const active=document.activeElement
  const current=active instanceof HTMLElement&&items.includes(active)?active:page?null:app.title.buttons[app.title.selected]
  if(action==='previous'||action==='next'){
    const i=current?items.indexOf(current):-1
    if(action==='next')items[i+1===items.length?0:i+1]?.focus()
    else items.at(i<=0?-1:i-1)?.focus()
    return
  }
  if(current instanceof HTMLCanvasElement){
    const key=action==='accept'?'Enter':'Arrow'+action[0].toUpperCase()+action.slice(1)
    current.dispatchEvent(new KeyboardEvent('keydown',{key}))
    return
  }
  if(action==='accept'){
    if(current instanceof HTMLButtonElement||current instanceof HTMLAnchorElement||current?.matches('summary')||
      (current instanceof HTMLInputElement&&current.type==='checkbox'))current.click()
    return
  }
  if(action==='up'||action==='down'){
    const scroll=current?.matches('.scroll')?current:!current&&page!=='notebook'?root.querySelector('.scroll[tabindex]'):null
    if(scroll instanceof HTMLElement){
      const down=action==='down'
      if(down?scroll.scrollTop+scroll.clientHeight<scroll.scrollHeight-1:scroll.scrollTop>0){
        scroll.focus({preventScroll:true})
        scroll.scrollTop+=(down?1:-1)*scroll.clientHeight*.72
        return
      }
    }
  }
  const delta=action==='up'||action==='left'?-1:1
  if(action==='left'||action==='right'){
    if(current instanceof HTMLSelectElement){
      let i=current.selectedIndex+delta
      while(current.options[i]?.disabled)i+=delta
      if(current.options[i]){
        current.selectedIndex=i
        current.dispatchEvent(new Event('change',{bubbles:true}))
      }
      return
    }
    if(current instanceof HTMLInputElement){
      if(current.type==='range'){
        current.stepUp(delta)
        current.dispatchEvent(new Event('input',{bubbles:true}))
        return
      }
      if(current.id==='time'||current.id==='set-time'){
        const [h,m]=current.value.split(':').map(Number)
        const t=(60*h+m+delta*5+1440)%1440
        if(Number.isFinite(t)){
          current.value=[Math.floor(t/60),t%60].map(n=>String(n).padStart(2,'0')).join(':')
          current.dispatchEvent(new Event('change',{bubbles:true}))
        }
        return
      }
    }
  }
  if(!page&&current!==active&&current instanceof HTMLElement)current.focus({preventScroll:true})
  step(root,action)
}

export function menuAction(app:Menu,action:PadNavigation){
  navigate(app,action)
  // A change can rebuild the page and focus a replacement control.
  const active=document.activeElement
  if(active?.closest('#menu,#screen'))highlight(active)
}

export function gamepads(){
  try{return navigator.getGamepads?.()??[]}catch{return []}
}

/** The front page and the title work before a game loop exists. Poll only while a pad is connected. */
export function watchMenuPad(accept:(action:PadNavigation)=>void){
  const pad=new Controller()
  let frame=0
  function poll(now:number){
    const pads=gamepads()
    if(document.hidden||!document.hasFocus())pad.reset()
    else{
      const action=pad.sample(pads,'ui',now,false)
      if(action&&navigation(action))accept(action)
    }
    frame=pads.some(p=>p?.connected)?requestAnimationFrame(poll):0
  }
  function connect(){if(!frame)frame=requestAnimationFrame(poll)}
  const reset=()=>pad.reset()
  window.addEventListener('blur',reset)
  window.addEventListener('gamepadconnected',connect)
  connect()
  return ()=>{
    window.removeEventListener('blur',reset)
    window.removeEventListener('gamepadconnected',connect)
    cancelAnimationFrame(frame)
  }
}

export class GamepadInput extends Controller{
  constructor(){
    super()
    window.addEventListener('blur',()=>this.reset())
    window.addEventListener('gamepaddisconnected',e=>{
      if(this.id===e.gamepad.index+':'+e.gamepad.id)this.reset()
    })
    document.addEventListener('visibilitychange',()=>this.reset())
  }
  poll(app:PadPlayer,now:number,dt:number){
    const {game,settings,stage:{lens}}=app
    if(settings.gamepad===false||app.loading||document.hidden||!document.hasFocus()||lens.free||
      !document.getElementById('load')?.hidden)return this.reset()
    const mode=!app.playing?'ui':metroControlMode(app.metro)??(game.mode==='menu'?'ui':lens.bird?'bird':game.mode)
    const action=this.sample(gamepads(),mode,now,!!settings.padSwap,mode==='walk'&&!app.metro&&!!game.bicycle)
    if(mode==='ui'){
      if(action&&navigation(action))menuAction(app,action)
      return
    }
    if(!this.context)return
    const axes=this.axes
    const speed=Math.min(2,Math.max(.2,Number(settings.padSpeed)||1))
    axes.turn*=speed
    // Walking yaw belongs to the fixed-step simulation. Pitch and the
    // stationary camera consume angles, not rates.
    const yaw=mode==='bird'||mode==='walk'||(!app.metro&&game.standing)?0:axes.turn
    if(yaw||axes.pitch){
      const pitch=axes.pitch*speed*dt*(settings.padInvert?-1:1)
      if(app.metro)app.metro.look(yaw*dt,pitch)
      else lens.look(game,yaw*dt,pitch)
    }
    if(axes.zoom)(app.metro??lens).zoom(axes.zoom*dt)
    if(action&&!navigation(action)){
      app.action(action)
      if(!app.playing||(metroControlMode(app.metro)??(lens.bird?'bird':game.mode))!==mode)this.reset()
    }
  }
}
