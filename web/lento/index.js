import {Flight} from './flight.js'
import {button,el} from '../ui/art.js'
import {clamp} from '../core/route.js'
import {tell} from '../ui/title.js'

export const birdPad=`<div id="joystick" data-hold="pad" aria-label="Fly"><i id="lever"></i></div>
  <div id="altitude"><button data-hold="up" aria-label="Rise">↑</button><button data-hold="down" aria-label="Descend">↓</button></div>`

export class Bird extends Flight{
  constructor(app){
    super(app.game.pose,app.stage.city.ground,app.settings.fov)
    this.app=app
    this.wasHidden=app.hidden
    this.returnPoint=app.stage.camera.position.clone()
    this.node=document.createElement('section')
    this.node.id='bird'
    this.node.innerHTML=`<nav aria-label="Bird mode">
      ${button('bird','Return to journey','back','text')}
      ${button('sunset','Sunset preview','sun')}
      ${button('reset','Centre view (V)','reset')}
      ${button('guide','Flight controls','help')}
      </nav>
      <aside>Journey paused · Drag to look · ${app.settings.touch?
        'Pinch to zoom · Left pad to fly · Arrows for height':
        'Scroll to zoom<br>WASD fly · R / F height · Shift fast · Alt slow<br>Space cruise or hover · O orbit · H hide · G return'}</aside>
      <footer><button data-do="pace">Glide</button><button data-do="cruise">Cruise</button><button data-do="orbit">Orbit</button></footer>`
    document.body.append(this.node)
    this.help=this.node.querySelector('aside')
    this.help.hidden=!app.settings.hints
    const mobile=app.settings.touch&&matchMedia('(pointer:coarse)').matches
    this.timer=setTimeout(()=>this.help.hidden=true,mobile?4000:8500)
    this.dismiss=e=>{
      if(!e.target.closest('[data-do="guide"]'))this.help.hidden=true
    }
    if(mobile)document.addEventListener('pointerdown',this.dismiss,true)
    el('notice').hidden=true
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
    el('world').focus({preventScroll:true})
  }
  scroll(delta){this.zoom=clamp(this.zoom+delta*.033,28,90)}
  update(lens,dt,input,settings){
    this.step(dt,input,settings.reduced)
    lens.eye.position.set(this.x,this.y,this.z)
    lens.eye.rotation.set(this.pitch,-this.yaw,0,'YXZ')
    lens.frame(this.fov)
    if(this.lastCruise!==this.cruise){
      this.lastCruise=this.cruise
      this.node.querySelector('[data-do="cruise"]').setAttribute('aria-pressed',this.cruise)
    }
  }
  action(a){
    const app=this.app
    if(['bird','escape','pause','map'].includes(a))return this.leave(a)
    if(a==='hud'){
      this.node.hidden=app.hidden=!app.hidden
      app.input.draw()
    }else if(a==='guide'){
      clearTimeout(this.timer)
      this.help.hidden=!this.help.hidden
    }else if(a==='pace'){
      this.speed=({Slow:'Glide',Glide:'Fast',Fast:'Slow'})[this.speed]
      this.node.querySelector('[data-do="pace"]').textContent=this.speed
    }else if(a==='sunset')this.sunset=!this.sunset
    else if(a==='reset')this.centre()
    else if(a==='orbit')this.circle()
    else if(a==='doors'||a==='cruise'){
      const start=!this.cruise&&!this.orbit
      this.hover()
      this.cruise=start
    }
    this.node.querySelector('[data-do="orbit"]').setAttribute('aria-pressed',!!this.orbit)
    this.node.querySelector('[data-do="sunset"]').setAttribute('aria-pressed',this.sunset)
  }
  async leave(action){
    const {app}=this,{stage}=app
    if(app.loading)return
    app.loading=true
    app.input.clear()
    app.playing=false
    app.input.draw()
    clearTimeout(this.timer)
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
    if(action==='map'||action==='pause'||document.hidden){
      app.stale=true
      app.open(document.hidden?'pause':action)
    }else{
      app.playing=true
      app.game.paused=false
      app.hud.refresh()
      el('world').focus({preventScroll:true})
      stage.sound.resume()?.catch(()=>{})
    }
  }
}
