import {unit} from '../../audio/voices.js'
import {mix,mod,smooth} from '../../core/route.js'
import {sunDay} from '../../render/helsinki.js'
import {createYearSound} from '../../audio/year.js'
import {FILM,MIDSUMMER,birdsOn,dayAt,hoursAt,seasonOn,weatherAt,yearOn} from '../../render/year.js'
import type {SkyTime} from '../../render/weather.js'
import {species} from '../../town/flora/trees.js'
import {evergreen} from '../../town/flora/habits.js'
import {Bird,type BirdPlayer} from '../../ui/photo/index.js'
import {button} from '../../ui/art.js'
import {Film,films} from '../hours/film.js'
import type {Session} from '../../travel/session.js'
import type {Stage} from '../stage.js'
import {createIcicles} from './icicles.js'
import {HIGH,choose,type Stand,type Tree} from './place.js'

export interface YearPlayer extends BirdPlayer {game:Session;stage:Stage;settings:BirdPlayer['settings']&{volume:number;effects?:number;muted:boolean}}
/** Seconds in which the street is made ready behind the picture, at least, and in which the picture comes and goes. */
const READY=1.6,FADE=.5
/** Seconds behind the picture after everything is there, and of the exposure until the film begins, so that nothing half drawn is left in its first picture. */
const SETTLED=.5,BRIEF=.1
/** So many times as fast as on the timetable the trams run. */
const RUSH=5
/** Seconds of the film among which it looks for its beginning. */
const SEARCH=400
/** Seconds of the film that lie on each other in one picture. Whatever stands still is sharp, and whatever passes is a streak. */
const EXPOSED=.9
/** The sun stands at this share of the way from noon to its setting, every day, so that its shadows only sweep. */
const LATE=.4
const LATITUDE=60.17*Math.PI/180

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
  private readonly icicles:ReturnType<typeof createIcicles>
  private reel?:Film
  private sound?:ReturnType<typeof createYearSound>
  private whole=false
  private over=0
  override hours:{shown:Session;aboard:boolean;street:number;exposed:{seconds:number;step:number};drawn():void}

  /** Undefined if no stop is near the player. */
  static at(player:YearPlayer,before?:Bird){
    const {stage}=player,{ground}=stage.city,{x,z}=stage.camera.position,trees:Tree[]=[]
    for(const tile of ground.tiles.values())for(const [x,,z,height,name] of tile.plants){
      const id=species.indexOf(name as typeof species[number])
      if(id>=0&&(id<4||id>=7))trees.push({x,z,height,sheds:!evergreen(id)})
    }
    const stand=choose({x,z},{stops:stage.track.furniture,tracks:Object.entries(stage.routes).filter(([key,route])=>/^\d/.test(key)&&!route.beyond(route.nearest(x,z).s,x,z,430)).map(([,route])=>route),trees,
      floor:(x,z,y)=>ground.surface(x,z,y).y??y,crossed:(a,b)=>stage.lens.clearance.crossed(a,b,.35)})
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
    this.start=this.begin(Math.floor(game.clock/86400)*86400+14*3600)
    this.light={time:this.time,hour:14,season:'summer',weather:'clouds'}
    this.icicles=createIcicles(stand.stop,stand.y-HIGH)
    stage.scene.add(this.icicles.mesh)
    this.lit(0)
    ;[this.x,this.y,this.z]=[stand.x,stand.y,stand.z]
    const shown:Session=Object.create(game)
    this.hours={shown,aboard:false,street:.3,exposed:{seconds:EXPOSED,step:0},drawn:()=>this.expose()}
    void this.listen().then(sound=>{
      if(films()&&stage.lens.bird===this&&this.t<0)this.reel=new Film(stage.display.domElement,['A year'],1920,sound)
    })
  }
  /** The moment from which trams stand at the stop in autumn and in the thaw, and leave the first picture, the snow and the low sun free. */
  private begin(clock:number){
    const {stage}=this.player,{x,z}=this.stand,row=Array.from({length:SEARCH+FILM},(_,i)=>stage.table.at(clock+i*RUSH).reduce((most,{key,s,speed})=>{
      if(!/^\d/.test(key)||stage.routes[key].beyond(s,x,z,45))return most
      return Math.max(most,speed<1?1:.6)
    },0))
    const worth=(from:number)=>row.slice(from,from+FILM).reduce((sum,near,t)=>sum+near*(t<2||t>27?-3:t>15&&t<23?-2:t>4?1:0),0)
    let best=0
    for(let i=1;i<SEARCH;i++)if(worth(i)>worth(best))best=i
    return clock+best*RUSH
  }
  override get sky(){return this.light}
  override look(){}
  override scroll(){}
  /** Everything that hangs on the day. */
  private lit(t:number){
    const day=dayAt(t),date=new Date(MIDSUMMER+day*864e5),{stage}=this.player
    Object.assign(this.light,weatherAt(t),{date,hour:mod(hourOn(date)+hoursAt(t),24),season:seasonOn(day),year:yearOn(day),time:this.time+t})
    this.icicles.grow(yearOn(day).ice)
    stage.sky.u.cloudPhase.value=this.clouds+t*2.2
  }
  override update(lens:Parameters<Bird['update']>[0],dt:number){
    const {stage}=this.player,{shown}=this.hours,{x,y,z,yaw,pitch,fov}=this.stand
    this.t=this.t<0&&!this.whole?Math.min(-1e-6,this.t+dt):this.t+dt
    const t=Math.max(0,Math.min(FILM,this.t))
    this.hours.exposed.step=dt
    this.hours.exposed.seconds=this.t<0?BRIEF:EXPOSED
    this.lit(t)
    this.hear(t)
    // The timetable runs on, so trams come, stand for a moment and go.
    shown.clock=this.start+t*RUSH
    shown.mode='walk'
    shown.traffic=stage.table.at(shown.clock).filter(({key})=>/^\d/.test(key))
    lens.eye.position.set(x,y,z)
    lens.eye.rotation.set(pitch,-yaw,0,'YXZ')
    lens.frame(fov,0,0,.3)
    const shade=mix(this.t<0?0:smooth(this.t/FADE),0,smooth((this.t-FILM)/FADE))
    this.node.style.background=shade<1?`rgba(0,0,0,${(1-shade).toFixed(3)})`:''
    if(this.t>=FILM+FADE&&!this.over++)void this.leave('year')
  }
  private async listen(){
    const {sound}=this.player.stage,{volume,muted}=this.player.settings
    if(!volume||muted)return
    await sound.resume()
    const c=sound.context()
    if(c?.state!=='running'||this.player.stage.lens.bird!==this)return
    this.sound=createYearSound(c)
    // The street of the journey is not heard, as it stands still.
    this.hours.street=0
    return this.sound.stream()
  }
  /** What there is to hear now. */
  private hear(t:number){
    const {settings,stage}=this.player,{x,z,yaw}=this.stand,{year,turning,hour}=this.light
    this.sound?.frame({rain:turning?.weather==='rain'?turning.fall:0,snow:year?.snow??0,wind:turning?.wind??0,birds:birdsOn(year?.day??0)*(hour>4&&hour<22?1:.15),
      volume:settings.muted?0:settings.volume*(settings.effects??1)*smooth(this.t/FADE+1)*(1-smooth((this.t-FILM)/FADE)),
      trams:t>0?this.hours.shown.traffic.flatMap(({key,s,speed})=>{
        const at=stage.routes[key].pose(s-14),dx=at.x-x,dz=at.z-z,d=Math.hypot(dx,dz)
        return d<90?[{near:1/(1+(d/22)**2),fast:unit(speed/9),pan:(dx*Math.cos(yaw)+dz*Math.sin(yaw))/Math.max(8,d)*.8}]:[]
      }):[]})
  }
  private expose(){
    const {stage}=this.player
    if(!this.whole&&this.t>=-1e-3&&!stage.display.missed&&!stage.city.changingStreets&&stage.city.flora.passes){
      this.whole=true
      this.t=-SETTLED
    }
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
    stage.sky.u.cloudPhase.value=this.clouds
    this.icicles.dispose()
    this.sound?.leave()
    this.sound=undefined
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
