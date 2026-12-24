import {createWakeLock} from './wake.js'
import type {Host,Part} from './part.js'

export type Kind='lights'|'ride'
const parts:Record<Kind,(host:Host)=>Promise<Part>>={
  lights:async host=>(await import('./lights/index.js')).createLights(host),
  ride:async host=>(await import('./ride/index.js')).createRide(host),
}
/** What ends the mode. A key that only changes others, such as Shift, does not. */
const ends=['pointerdown','keydown'] as const
const idle=new Set(['Shift','Control','Alt','Meta','CapsLock','AudioVolumeUp','AudioVolumeDown','AudioVolumeMute'])

/** Runs one part without the interface until the player touches anything. */
export class Screensaver{
  private readonly node=document.createElement('section')
  private readonly line=document.createElement('p')
  private readonly listeners=new AbortController()
  private readonly awake=createWakeLock()
  private said:string|undefined

  private constructor(private readonly part:Part,private readonly leave:()=>void){
    this.node.id='screensaver'
    this.line.setAttribute('role','status')
    this.node.append(this.line)
    document.body.append(this.node)
    document.body.classList.add('screensaver')
    const {signal}=this.listeners
    for(const type of ends)window.addEventListener(type,e=>{
      if(e instanceof KeyboardEvent&&(e.repeat||idle.has(e.key)))return
      // The game underneath must not take the same press for a command.
      e.preventDefault()
      e.stopImmediatePropagation()
      this.leave()
    },{signal,capture:true})
  }
  static async open(kind:Kind,host:Host,leave:()=>void){
    const part=await parts[kind](host)
    try{await part.ready}
    catch(error){await part.dispose();throw error}
    return new Screensaver(part,leave)
  }
  frame(seconds:number){
    if(document.hidden)return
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
    document.body.classList.remove('screensaver')
    await this.part.dispose()
  }
}
