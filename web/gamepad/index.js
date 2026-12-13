// @ts-check
import {Controller} from './input.js'

/**
 * @typedef {{mode:'drive'|'ride'|'walk'|'menu',walking:boolean,standing:boolean}} Game
 * @typedef {{bird:unknown,free:unknown,look:(game:Game,x:number,y:number)=>void,zoom:(amount:number)=>void}} Lens
 * @typedef {{gamepad?:boolean,padSpeed?:number,padInvert?:boolean,padSwap?:boolean}} Preferences
 * @typedef {{playing:boolean,loading:boolean,game:Game,stage:{lens:Lens},settings:Preferences,
 *   pages:{type:string},title:{buttons:HTMLButtonElement[],selected:number},
 *   action:(name:string)=>void,back:()=>void}} Player
 */

/** @param {Element|null} element */
function highlight(element){
  if(!(element instanceof HTMLElement)||element.dataset.padFocus!==undefined)return
  element.dataset.padFocus=''
  element.addEventListener('blur',()=>delete element.dataset.padFocus,{once:true})
  element.scrollIntoView({block:'nearest',inline:'nearest'})
}

/** @param {Player} app @param {string} action */
function navigate(app,action){
  const page=app.pages.type
  if(action==='back'){
    if(page)app.back()
    return
  }
  const root=document.getElementById(page?'screen':'menu')
  if(!root)return
  const items=Array.from(root.querySelectorAll('button,input,select,a[href],[tabindex="0"]'))
    .filter(el=>el instanceof HTMLElement&&el.getClientRects().length&&!el.matches(':disabled,[aria-disabled=true]'))
  const active=document.activeElement
  const current=active&&items.includes(active)?active:page?null:app.title.buttons[app.title.selected]
  if(action==='accept'){
    if(current instanceof HTMLButtonElement||current instanceof HTMLAnchorElement||
      (current instanceof HTMLInputElement&&current.type==='checkbox'))current.click()
    return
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
  const i=current?items.indexOf(current):delta>0?-1:0
  const next=items[(i+items.length+delta)%items.length]
  if(next instanceof HTMLElement){
    next.focus({preventScroll:true})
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
  /** @param {Player} app @param {number} now @param {number} dt */
  poll(app,now,dt){
    const {game,settings,stage:{lens}}=app
    if(settings.gamepad===false||app.loading||document.hidden||!document.hasFocus()||lens.free||
      !document.getElementById('load')?.hidden)return this.reset()
    let pads
    try{pads=navigator.getGamepads?.()}catch{return this.reset()}
    if(!pads)return this.reset()
    const mode=!app.playing||game.mode==='menu'?'ui':lens.bird?'bird':game.mode
    const action=this.sample(pads,mode,now,!!settings.padSwap)
    if(mode==='ui'){
      if(action){
        navigate(app,action)
        // A form change can rebuild the page and restore focus to a new node.
        if(!app.playing&&document.activeElement?.matches('button,input,select,a[href],[tabindex="0"]'))
          highlight(document.activeElement)
      }
      return
    }
    if(!this.context)return
    const axes=this.axes
    const speed=Math.min(2,Math.max(.2,Number(settings.padSpeed)||1))
    axes.turn*=speed
    // Walking yaw belongs to the fixed-step simulation. Pitch and the
    // stationary camera consume angles, not rates.
    const yaw=mode==='bird'||game.walking||game.standing?0:axes.turn
    if(yaw||axes.pitch)lens.look(game,yaw*dt,axes.pitch*speed*dt*(settings.padInvert?-1:1))
    if(axes.zoom)lens.zoom(axes.zoom*dt)
    if(action){
      app.action(action)
      if(!app.playing||(lens.bird?'bird':game.mode)!==mode)this.reset()
    }
  }
}
