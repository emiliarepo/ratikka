import {mix,mod,smooth} from '../../core/route.js'
import {sunDay} from '../../render/helsinki.js'
import {FILM,MIDSUMMER,dayAt,seasonOn,weatherOn,yearOn} from '../../render/year.js'
import type {SkyTime} from '../../render/weather.js'
import {species} from '../../town/flora/trees.js'
import {evergreen} from '../../town/flora/habits.js'
import {Bird,type BirdPlayer} from '../../ui/photo/index.js'
import {button} from '../../ui/art.js'
import {Film,films} from '../hours/film.js'
import type {Session} from '../../travel/session.js'
import type {Stage} from '../stage.js'
import {choose,type Stand,type Tree} from './place.js'

export interface YearPlayer extends BirdPlayer {game:Session;stage:Stage}
/** Seconds in which the street is made ready behind the picture, at least, and in which the picture comes and goes. */
const READY=1.6,FADE=.5
/** So many times as fast as on the timetable the trams run. */
const RUSH=7
/** The sun stands at this share of the way from noon to its setting, every day, so that its shadows only sweep. */
const LATE=.4
const LATITUDE=60.17*Math.PI/180
/** Metres that the camera glides forward and back in the whole year. */
const GLIDE=1.1

const controls=`<nav aria-label="Time-lapse">${button('year','Return to journey','back','text')}${films()?button('film','Save the film','share'):''}</nav>`
/** The hour at which the film looks at a day, in the time that Helsinki has then. */
export function hourOn(date:Date){
  const {declination,noon}=sunDay('summer',date)
  return noon+LATE*Math.acos(Math.max(-1,Math.min(1,-Math.tan(LATITUDE)*Math.tan(declination))))*12/Math.PI
}

/** A whole year over one street in thirty seconds, from midsummer to midsummer in one take. The journey stands still meanwhile. */
export class YearFilm extends Bird {
  /** Seconds since midsummer. Before that, the street is made ready. */
  t=-READY
  private readonly light:SkyTime
  private readonly time:number
  private readonly clouds:number
  private readonly stand:Stand
  private readonly start:number
  private reel?:Film
  private whole=false
  private over=0
  override hours:{shown:Session;aboard:boolean;street:number;drawn():void}

  /** Undefined if no street near the player has trees and tracks. */
  static at(player:YearPlayer,before?:Bird){
    const {stage}=player,{ground}=stage.city,{x,z}=stage.camera.position,trees:Tree[]=[]
    for(const tile of ground.tiles.values())for(const [x,,z,height,name] of tile.plants){
      const id=species.indexOf(name as typeof species[number])
      if(id>=0&&(id<4||id>=7))trees.push({x,z,height,sheds:!evergreen(id)})
    }
    const stand=choose({x,z},{lines:Object.entries(stage.routes).filter(([key,route])=>/^\d/.test(key)&&!route.beyond(route.nearest(x,z).s,x,z,420)).map(([,route])=>route),trees,
      floor:(x,z,y)=>{const at=ground.surface(x,z,y);return at.blocked?undefined:at.y},crossed:(a,b)=>stage.lens.clearance.crossed(a,b,.35)})
    return stand&&new YearFilm(player,stand,before)
  }
  constructor(private readonly player:YearPlayer,stand:Stand,private readonly before?:Bird){
    super(player,controls)
    const {stage,game}=player
    this.stand=stand
    this.node.classList.add('night')
    if(before)before.node.hidden=true
    this.time=stage.ctx?.time??0
    this.clouds=stage.sky.u.cloudPhase.value
    this.start=Math.floor(game.clock/86400)*86400+14*3600
    this.light={time:this.time,hour:14,season:'summer',weather:'clouds'}
    this.lit(0)
    stage.life.blur={gone:1,seconds:0}
    ;[this.x,this.y,this.z]=[stand.x,stand.y,stand.z]
    const shown:Session=Object.create(game)
    this.hours={shown,aboard:false,street:.3,drawn:()=>this.expose()}
    if(films())this.reel=new Film(stage.display.domElement,['A year'],stage.level.compact?1280:1600)
  }
  override get sky(){return this.light}
  override look(){}
  override scroll(){}
  /** Everything that hangs on the day. */
  private lit(t:number){
    const day=dayAt(t),date=new Date(MIDSUMMER+day*864e5),{stage}=this.player
    Object.assign(this.light,weatherOn(day),{date,hour:mod(hourOn(date),24),season:seasonOn(day),year:yearOn(day),time:this.time+t})
    stage.sky.u.cloudPhase.value=this.clouds+t*2.2
  }
  override update(lens:Parameters<Bird['update']>[0],dt:number){
    const {stage}=this.player,{shown}=this.hours,{x,y,z,yaw,pitch,fov}=this.stand
    this.t=this.t<0&&!this.whole?Math.min(-1e-6,this.t+dt):this.t+dt
    const t=Math.max(0,Math.min(FILM,this.t)),glide=GLIDE*(.5-.5*Math.cos(2*Math.PI*t/FILM))
    this.lit(t)
    // The timetable runs on, so trams come, stand for a moment and go.
    shown.clock=this.start+t*RUSH
    shown.mode='walk'
    shown.traffic=stage.table.at(shown.clock).filter(({key})=>/^\d/.test(key))
    lens.eye.position.set(x+Math.sin(yaw)*glide,y,z-Math.cos(yaw)*glide)
    lens.eye.rotation.set(pitch,-yaw,0,'YXZ')
    lens.frame(fov,0,0,.3)
    const shade=mix(this.t<0?0:smooth(this.t/FADE),0,smooth((this.t-FILM)/FADE))
    this.node.style.background=shade<1?`rgba(0,0,0,${(1-shade).toFixed(3)})`:''
    if(this.t>=FILM+FADE&&!this.over++)void this.leave('year')
  }
  private expose(){
    const {stage}=this.player
    this.whole||=this.t>=-1e-3&&!stage.display.missed&&!stage.city.changingStreets
    if(this.t<0)return
    if(this.t<FILM)this.reel?.take()
    else void this.reel?.end()
  }
  override action(a:string):void|Promise<void>{
    if(a==='film'&&this.reel){
      this.reel.wanted=!this.reel.wanted
      this.node.querySelector('[data-do="film"]')?.setAttribute('aria-pressed',String(this.reel.wanted))
      return
    }
    if(['year','bird','photo','escape','pause','trip'].includes(a))return this.leave(a)
  }
  override async leave(action:string){
    const {stage}=this.player
    stage.life.blur=undefined
    stage.sky.u.cloudPhase.value=this.clouds
    void this.reel?.end()
    if(this.before){
      document.removeEventListener('pointerdown',this.dismiss,true)
      this.node.remove()
      stage.lens.bird=this.before
      stage.lens.cut=true
      this.before.node.hidden=false
      return action==='year'?undefined:this.before.leave(action)
    }
    await super.leave(action)
  }
}
