import {gamepads} from '../ui/gamepad/index.js'
import {createWakeLock} from './wake.js'
import {createPadPress} from './pad.js'
import type {Host,Part,Take} from './part.js'

export type Kind='lights'|'ride'|'miniature'|'retro'
const parts:Record<Kind,(host:Host)=>Promise<Part>>={
  miniature:async host=>(await import('./ride/look.js')).styledRide(host,'miniature'),
  retro:async host=>(await import('./ride/look.js')).styledRide(host,'retro'),
  lights:async host=>(await import('./lights/index.js')).createLights(host),
  ride:async host=>(await import('./ride/index.js')).createRide(host),
}
/** Keys that only change others, or the volume, are no wish to stop. */
const idle=new Set(['Shift','Control','Alt','Meta','CapsLock','AudioVolumeUp','AudioVolumeDown','AudioVolumeMute'])
/** Keys that work on the choice while it is open. */
const choosing=new Set(['Tab','Enter',' ','ArrowLeft','ArrowRight','ArrowUp','ArrowDown'])
/** Seconds until the choice closes again and the film goes on alone. */
const PATIENCE=9

/** Runs one part without the interface until the player touches anything. */
export class Screensaver{
  private readonly node=document.createElement('section')
  private readonly wake=document.createElement('button')
  private readonly line=document.createElement('p')
  private readonly choice=document.createElement('nav')
  private readonly listeners=new AbortController()
  private readonly awake=createWakeLock()
  private readonly pad=createPadPress(gamepads)
  private said:string|undefined
  /** Seconds since the choice opened. */
  private asked:number|undefined

  private constructor(private readonly part:Part,private readonly leave:(take?:Take)=>void){
    this.node.id='screensaver'
    this.line.setAttribute('role','status')
    this.wake.setAttribute('aria-label','Screensaver')
    this.wake.onclick=()=>this.press()
    this.choice.setAttribute('aria-label','Screensaver')
    this.node.append(this.wake,this.line,this.choice)
    document.body.append(this.node)
    document.body.classList.add('screensaver')
    this.close()
    const {signal}=this.listeners,options={signal,capture:true}
    window.addEventListener('pointerdown',e=>{
      // The game underneath must not take the same press for a command.
      if(this.asked!==undefined&&e.target instanceof Node&&this.choice.contains(e.target))return
      e.stopImmediatePropagation()
      e.preventDefault()
      this.press()
    },options)
    window.addEventListener('keydown',e=>{
      if(idle.has(e.key))return
      e.stopImmediatePropagation()
      if(this.asked!==undefined&&choosing.has(e.key)){
        this.asked=0
        if(e.key==='Tab'||e.key.startsWith('Arrow')){
          e.preventDefault()
          const forward=e.key==='Tab'?!e.shiftKey:e.key==='ArrowRight'||e.key==='ArrowDown'
          this.step(forward?1:-1)
        }else if(e.repeat)e.preventDefault()
        return
      }
      e.preventDefault()
      if(!e.repeat)this.press()
    },options)
  }
  static async open(kind:Kind,host:Host,leave:(take?:Take)=>void){
    const part=await parts[kind](host)
    try{await part.ready}
    catch(error){await part.dispose();throw error}
    return new Screensaver(part,leave)
  }
  /** The first press offers what the part offers. The next one ends the mode. */
  private press(){
    const offers=this.asked===undefined?this.part.offers?.()??[]:[]
    if(!offers.length)return this.leave()
    const button=(label:string,take?:Take)=>{
      const b=document.createElement('button')
      b.type='button'
      b.textContent=label
      b.addEventListener('click',()=>this.leave(take))
      return b
    }
    this.choice.replaceChildren(...offers.map(({label,take})=>button(label,take)),button('Return to menu'))
    this.wake.hidden=true
    this.choice.hidden=false
    this.asked=0
    document.body.classList.add('asked')
    this.choice.querySelector('button')?.focus({preventScroll:true})
  }
  private step(by:1|-1){
    const list=[...this.choice.querySelectorAll('button')],at=list.findIndex(b=>b===document.activeElement)
    list[(at+by+list.length)%list.length]?.focus({preventScroll:true})
  }
  private close(){
    this.asked=undefined
    this.choice.hidden=true
    this.wake.hidden=false
    this.wake.focus({preventScroll:true})
    document.body.classList.remove('asked')
  }
  frame(seconds:number){
    if(document.hidden||this.listeners.signal.aborted)return
    const pressed=seconds?this.pad():undefined
    if(pressed){
      if(this.asked===undefined||pressed==='other')return this.press()
      this.asked=0
      if(pressed==='accept'){
        const {activeElement}=document
        if(activeElement instanceof HTMLButtonElement&&this.choice.contains(activeElement))activeElement.click()
        return
      }
      this.step(pressed==='next'?1:-1)
    }
    if(this.asked!==undefined&&(this.asked+=seconds)>PATIENCE)this.close()
    this.part.frame(seconds)
    const said=this.part.caption()
    if(said===this.said)return
    this.said=said
    // An old line fades away with its words.
    if(said)this.line.textContent=said
    this.line.classList.toggle('on',!!said)
  }
  async dispose(){
    this.listeners.abort()
    this.awake.release()
    this.node.remove()
    document.body.classList.remove('screensaver','asked')
    await this.part.dispose()
  }
}
