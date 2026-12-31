import {Euler} from 'three'
import {Bird,type BirdPlayer,type Sky} from './index.js'
import {button,fields,icon,present,pressed,requireNode} from '../art.js'
import {skyNames,tell} from '../title.js'
import {clamp,clock,mod} from '../../core/route.js'
import {initialLevel} from '../../render/levels.js'
import {ages} from '../../render/standing.js'
import {download,snapshot} from '../snapshot.js'
import type {Session} from '../../travel/session.js'
import type {Season,Weather} from '../../render/weather.js'

interface PhotoPlayer extends BirdPlayer {
  game:BirdPlayer['game']&Pick<Session,'view'|'clock'|'walking'>
  settings:BirdPlayer['settings']&{season:Season;weather:Weather}
  stage:BirdPlayer['stage']&{ctx:Pick<Sky,'weather'>&{night:number};frame(dt:number,input:object):void
    /** Follows the light of the street before the camera, until something moves. */
    realLight(on:boolean,failed:()=>void):Promise<void>;readonly halted?:object
    skyAbove():boolean;amongLamps():boolean;readonly display:{readonly api:string}}
  /** A night in 15 seconds, from this camera and back to it. */
  watchNight():void
  /** A year in 30 seconds beside the tracks nearby, where the graphics can show one. */
  watchYear():void
  /** The city back to the land it stands on, and home again. From a seat in the tram if the camera has not left it. */
  watchAges(aboard:boolean):void
}
const seasons:readonly (readonly [Season,string])[]=[['spring','Spring'],['summer','Summer'],['autumn','Autumn'],['winter','Winter']]
// Focal lengths of a full frame camera held level: its picture is 24 mm high.
const fovOf=(mm:number)=>2*Math.atan(12/mm)*180/Math.PI
const mmOf=(fov:number)=>Math.round(12/Math.tan(fov*Math.PI/360))
const remarks=['Kuva tallennettu. Lokki ei antanut lupaa. · Saved. The gull did not consent.',
  'Tallennettu. Kukaan ei hymyillyt, kuten kuuluu. · Saved. Nobody smiled, as is proper.',
  'Tallennettu. Ratikka oli edukseen. · Saved. The tram knew its good side.',
  'Tallennettu. Seuraava vuoro ehti melkein kuvaan. · Saved. The next service nearly photobombed.',
  'Tallennettu. Kiskot näyttivät suorilta. · Saved. The rails held still for it.',
  'Tallennettu. Taivas teki parhaansa. · Saved. The sky did what it could.',
  'Tallennettu. Kaikki pitivät turvavälin. · Saved. Everyone kept a proper distance.']
const isWeather=(value:string):value is Weather=>Object.hasOwn(skyNames,value)
const canShare=()=>!!navigator.canShare?.({files:[new File([''],'a.png',{type:'image/png'})]})

/** Rays need WebGPU. Falling snow, wet stone under lamps and a roof whose lamps nobody knows still look better as the game draws them, so there the button is gone. */
const DUSK=.15
const followed=({stage}:PhotoPlayer)=>initialLevel.passes>1&&!initialLevel.compact&&stage.display.api==='WebGPU'
const dry=({stage}:PhotoPlayer)=>stage.amongLamps()||stage.skyAbove()&&stage.ctx.weather!=='snow'&&(stage.ctx.weather!=='rain'||stage.ctx.night<DUSK)

const controls=(app:PhotoPlayer)=>{
  const {season}=app.settings,{weather}=app.stage.ctx,minutes=Math.round(mod(app.game.clock/60,1440))
  return `<nav aria-label="Photo mode">
      ${button('photo','Return to journey','back','text')}
      ${button('guide','Light and lens','sun')}
      ${followed(app)?button('real','Real light','rays'):''}
      ${button('night','A night in 15 seconds','clock')}
      ${initialLevel.passes>1&&!initialLevel.compact?button('year','A year in 30 seconds','sun'):''}
      ${ages()?button('ages','Through the years','clock'):''}
      ${button('hud','Hide controls (H)','hide')}
      </nav>
      <aside><form>
        <label><span>Time</span><output data-out="time">${clock(minutes*60)}</output><input name="time" type="range" min="0" max="1439" step="1" value="${minutes}"></label>
        <label><span>Lens</span><output data-out="lens"></output><input name="lens" type="range" min="12" max="48" step="1"></label>
        <select name="season" aria-label="Season">${fields(seasons,season)}</select>
        <select name="weather" aria-label="Weather">${fields(Object.entries(skyNames),weather)}</select>
      </form></aside>
      <footer>${canShare()?button('share','Share','share'):''}<button type="button" data-do="shoot" id="shutter" title="Save photo (Space)" aria-label="Save photo">${icon('lens')}</button></footer>`
}

/** Bird mode with a shutter: its own light, a lens, and the picture without the interface. */
export class Photo extends Bird{
  private readonly light:Sky
  private shots=0
  private busy=false
  /** Where the camera stood when it left the seat in the tram. */
  private readonly stepped?:readonly [number,number,number]
  private readonly listeners=new AbortController()
  constructor(private readonly player:PhotoPlayer){
    // The first picture starts from the player's own view.
    const {camera}=player.stage,{x,y,z}=camera.position,{fov}=camera
    const gaze=new Euler().setFromQuaternion(camera.quaternion,'YXZ')
    super(player,controls(player))
    const {game,settings}=player
    this.light={hour:mod(game.clock/3600,24),season:settings.season,weather:player.stage.ctx.weather}
    if(game.walking||game.view==='chase'||game.view==='exterior'){
      this.zoom=this.fov=clamp(fov,28,90)
      this.place(x,z,y,true)
      this.heading=this.yaw=-gaze.y
      this.pitch=this.tilt=gaze.x
    }else{
      // From inside, step out ahead of the vehicle and look back at it.
      const p=game.pose
      this.place(p.x+p.tx*34-p.tz*7,p.z+p.tz*34+p.tx*7,p.y+2.6,true)
      this.aim(this.home)
      this.yaw=this.heading
      this.pitch=this.tilt
      this.stepped=[this.x,this.y,this.z]
    }
    this.node.classList.add('photo')
    const form=this.node.querySelector('form')
    if(!form)throw Error('Missing photo controls')
    form.onsubmit=e=>e.preventDefault()
    form.oninput=e=>{if(e.target instanceof HTMLInputElement||e.target instanceof HTMLSelectElement)this.set(e.target)}
    // The keys fly the camera again after a drag on a slider.
    form.onpointerup=e=>{if(e.target instanceof HTMLInputElement)requireNode('world').focus({preventScroll:true})}
    const canvas=requireNode('world'),{signal}=this.listeners
    let tap=[0,0]
    canvas.addEventListener('pointerdown',e=>{tap=[e.clientX,e.clientY]},{signal})
    canvas.addEventListener('pointerup',e=>{
      // A tap brings hidden controls back. A drag still looks around.
      if(player.hidden&&Math.hypot(e.clientX-tap[0],e.clientY-tap[1])<8)this.action('hud')
    },{signal})
  }
  override get sky(){return this.light}
  private set(field:HTMLInputElement|HTMLSelectElement){
    const {name,value}=field
    if(name==='time'){
      this.light.hour=Number(value)/60
      this.show('time',clock(Number(value)*60))
    }else if(name==='lens')this.zoom=clamp(fovOf(Number(value)),28,90)
    else if(name==='season')this.light.season=seasons.find(([id])=>id===value)?.[0]??this.light.season
    else if(name==='weather'&&isWeather(value))this.light.weather=value
  }
  private show(name:'time'|'lens',text:string){
    const out=this.node.querySelector('[data-out='+name+']')
    if(out&&out.textContent!==text)out.textContent=text
  }
  override update(...args:Parameters<Bird['update']>){
    super.update(...args)
    // The wheel, a pinch and the pad zoom the same lens.
    const mm=mmOf(this.zoom),slider=this.node.querySelector('[name=lens]')
    if(slider instanceof HTMLInputElement&&document.activeElement!==slider)slider.value=String(mm)
    this.show('lens',mm+' mm')
    const node=this.node.querySelector('[data-do=real]')
    if(!(node instanceof HTMLElement))return
    const on=!!this.player.stage.halted
    pressed(node,on)
    present(node,on||dry(this.player))
  }
  private follow(){
    const {stage}=this.player
    this.hover()
    return stage.realLight(!stage.halted,()=>tell('Real light needs more room on the graphics chip. Try a smaller window.'))
  }
  private async shoot(share:boolean){
    if(this.busy)return
    this.busy=true
    try{
      const file=await snapshot(this.player.stage)
      if(!file)return tell('Could not save the photo. Try again.')
      if(share)await navigator.share({files:[file]})
      else{
        download(file)
        tell(remarks[this.shots++%remarks.length],3600)
      }
    }catch(error){
      // Closing the share sheet is not a failure.
      if(!(error instanceof DOMException&&error.name==='AbortError'))tell('Could not share the photo. Try again or save it instead.')
    }finally{this.busy=false}
  }
  override action(a:string):void|Promise<void>{
    if(a==='photo')return this.leave(a)
    // Space, and A on a gamepad.
    if(a==='shoot'||a==='doors'||a==='cruise')return this.shoot(false)
    if(a==='share')return this.shoot(true)
    if(a==='real')return this.follow()
    if(a==='night')return this.player.watchNight()
    if(a==='year')return this.player.watchYear()
    if(a==='ages')return this.player.watchAges(!!this.stepped&&Math.hypot(this.x-this.stepped[0],this.y-this.stepped[1],this.z-this.stepped[2])<.5)
    return super.action(a)
  }
  override leave(action:string){
    this.listeners.abort()
    void this.player.stage.realLight(false,()=>{})
    return super.leave(action)
  }
}
