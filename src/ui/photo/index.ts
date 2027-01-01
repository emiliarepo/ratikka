import type {Lapse} from '../../core/midnight.js'
import {Flight,type FlightGround,type FlightInput} from './flight.js'
import {button,pressed,requireNode} from '../art.js'
import {clamp} from '../../core/route.js'
import {tell} from '../title.js'

import type {PerspectiveCamera,Vector3} from 'three'
import type {Session} from '../../travel/session.js'
import type {Overlook,Season,Weather} from '../../render/weather.js'
import type {createSoundscape} from '../../audio/index.js'
import type {Lens,LensSettings} from '../../scene/lens.js'

export interface BirdPlayer {
  game:Pick<Session,'pose'|'paused'>
  settings:Pick<LensSettings,'touch'|'fov'>
  stage:{
    city:{ground:FlightGround; prepare(p:Vector3):Promise<unknown>}
    camera:PerspectiveCamera
    sound:Pick<ReturnType<typeof createSoundscape>,'suspend'|'resume'>
    lens:Pick<Lens,'bird'|'cut'|'clearance'>
  }
  input:{clear():void; draw():void}
  pages:{hide():void}
  hud:{refresh():void}
  hidden:boolean; loading:boolean; playing:boolean; stale:boolean; last:number
  save():void
  open(page:'trip'|'pause'):void
}

export interface Sky {hour:number;season:Season;weather:Weather}
/** What a camera shows for which hours pass in seconds, while the journey waits. */
export interface Hours {
  /** The player's own vehicle is not drawn. */
  readonly hollow?:boolean
  /** The journey as it is at the hour of the picture. */
  readonly shown:Session
  /** Whether the eye is still inside the vehicle. */
  readonly aboard:boolean
  /** The eye goes along in the vehicle of `shown`, as it would on the journey. */
  readonly riding?:boolean
  /** What stands in the street changes from one picture to the next, and so does its shade. */
  readonly changing?:boolean
  /** Whether it is behind the glass, where the vehicle is drawn as for somebody who sits in it. */
  readonly inside?:boolean
  /** How much of the street is still heard, from 0 to 1. */
  readonly street:number
  /** How far the ears are up in the wind, where the whole city is one hum, from 0 to 1. */
  readonly air?:number
  /** The rockets of a midnight that goes by in seconds. */
  readonly rockets?:Lapse
  /** Seconds that lie on each other in one picture, for an eye that stands still, and those since the last one. The journey itself has none, as it waits. */
  readonly exposed?:{seconds:number;step:number}
  /** The picture has just been drawn. */
  drawn?():void
}
const nextSpeed:Record<Flight['speed'],Flight['speed']>={Slow:'Glide',Glide:'Fast',Fast:'Slow'}
export const birdPad:string=`<div id="joystick" data-hold="pad" aria-label="Fly"><i id="lever"></i></div>
  <div id="altitude"><button data-hold="up" aria-label="Rise">↑</button><button data-hold="down" aria-label="Descend">↓</button></div>`

const flightControls=(touch:boolean)=>`<nav aria-label="Bird mode">
      ${button('bird','Return to journey','back','text')}
      ${button('sunset','Sunset preview','sun')}
      ${button('reset','Centre view (V)','reset')}
      ${button('guide','Flight controls','help')}
      </nav>
      <aside>${touch?'Left pad to fly · Arrows for height<br>Drag to look · Pinch to zoom':
        'WASD fly · R / F height · Shift fast · Alt slow<br>Drag to look · Scroll to zoom · Space cruise · O orbit'}</aside>
      <footer><button data-do="pace">Glide</button><button data-do="cruise">Cruise</button><button data-do="orbit">Orbit</button></footer>`

export class Bird extends Flight{
  app:BirdPlayer
  wasHidden:boolean
  returnPoint:Vector3
  node:HTMLElement
  help:HTMLElement|null
  dismiss:(e:PointerEvent)=>void
  declare lastCruise?:boolean
  declare hours?:Hours
  /** How the camera sees the city from high above, in the light and the weather of the journey. */
  declare readonly overlook?:Overlook
  /** What the hands do on the journey while it goes on without them. */
  declare readonly journey?:Readonly<{brake?:number}>

  constructor(app:BirdPlayer,controls=flightControls(app.settings.touch)){
    super(app.game.pose,app.stage.city.ground,app.settings.fov,app.stage.lens.clearance)
    this.app=app
    this.wasHidden=app.hidden
    this.returnPoint=app.stage.camera.position.clone()
    this.node=document.createElement('section')
    this.node.id='bird'
    this.node.innerHTML=controls
    document.body.append(this.node)
    this.help=this.node.querySelector('aside')
    if(this.help)this.help.hidden=true
    this.dismiss=e=>{
      if(this.help&&!(e.target instanceof Element&&e.target.closest('[data-do="guide"],aside form')))this.help.hidden=true
    }
    if(app.settings.touch)document.addEventListener('pointerdown',this.dismiss,true)
    requireNode('notice').hidden=true
    app.save()
    app.input.clear()
    app.pages.hide()
    app.playing=true
    app.hidden=false
    app.game.paused=true
    app.stage.sound.suspend()?.catch(()=>{})
    app.stage.lens.bird=this
    app.last=0
    app.hud.refresh()
    requireNode('world',HTMLCanvasElement).focus({preventScroll:true})
  }
  private control(name:'cruise'|'pace'|'orbit'|'sunset'){
    return this.node.querySelector<HTMLButtonElement>('[data-do="'+name+'"]')
  }
  private mark(name:'cruise'|'orbit'|'sunset',on:boolean){
    const node=this.control(name)
    if(node)pressed(node,on)
  }
  /** Light and weather for this camera only. The journey keeps its own. */
  get sky():Sky|null{
    return this.sunset?{hour:21.51,season:'summer',weather:'clouds'}:null
  }
  scroll(delta:number){this.zoom=clamp(this.zoom+delta*.033,28,90)}
  update(lens:Pick<Lens,'eye'|'frame'>,dt:number,input:FlightInput,settings:Pick<LensSettings,'reduced'>){
    this.step(dt,input,settings.reduced)
    lens.eye.position.set(this.x,this.y,this.z)
    lens.eye.rotation.set(this.pitch,-this.yaw,0,'YXZ')
    lens.frame(this.fov,0,0,.5)
    if(this.lastCruise!==this.cruise){
      this.lastCruise=this.cruise
      this.mark('cruise',this.cruise)
    }
  }
  action(a:string):void|Promise<void>{
    const app=this.app
    if(['bird','escape','pause','trip'].includes(a))return this.leave(a)
    if(a==='hud'){
      this.node.hidden=app.hidden=!app.hidden
      app.input.draw()
    }else if(a==='guide'){
      if(this.help)this.help.hidden=!this.help.hidden
    }else if(a==='pace'){
      this.speed=nextSpeed[this.speed]
      const pace=this.control('pace')
      if(pace)pace.textContent=this.speed
    }else if(a==='sunset')this.sunset=!this.sunset
    else if(a==='reset')this.centre()
    else if(a==='orbit')this.circle()
    else if(a==='doors'||a==='cruise'){
      const start=!this.cruise&&!this.orbit
      this.hover()
      this.cruise=start
    }
    this.mark('orbit',!!this.orbit)
    this.mark('sunset',this.sunset)
  }
  async leave(action:string){
    const {app}=this,{stage}=app
    if(app.loading)return
    app.loading=true
    app.input.clear()
    app.playing=false
    app.input.draw()
    document.removeEventListener('pointerdown',this.dismiss,true)
    this.node.hidden=false
    this.node.innerHTML='<aside>Returning to your journey…</aside>'
    // Keep the last frame on screen while the original neighbourhood streams
    // back in. Never recreate the session from a rounded save or timetable.
    try{
      const p=this.returnPoint
      if(Math.hypot(p.x-this.x,p.z-this.z)>90)await stage.city.prepare(p)
    }catch{
      tell('Some scenery could not load. Your journey is still here.')
    }
    this.node.remove()
    stage.lens.bird=null
    stage.lens.cut=true
    app.loading=false
    app.last=0
    app.hidden=this.wasHidden
    if(action==='trip'||action==='pause'||document.hidden){
      app.stale=true
      app.open(!document.hidden&&action==='trip'?'trip':'pause')
    }else{
      app.playing=true
      app.game.paused=false
      app.hud.refresh()
      requireNode('world',HTMLCanvasElement).focus({preventScroll:true})
      stage.sound.resume()?.catch(()=>{})
    }
  }
}
