import {Quaternion,Vector2,type PerspectiveCamera} from 'three'
import {clamp,mod} from '../../core/route.js'
import type {Work} from '../../core/works.js'
import {Exposure} from '../../core/exposure.js'
import {createRoadLight,createTrails,type RoadLight,type Trails} from '../../render/trails.js'
import {peak,share} from '../../life/traffic/flow/day.js'
import {metroService} from '../../travel/metro/service.js'
import {INSIDE} from '../fleet.js'
import {Bird,type BirdPlayer} from '../../ui/photo/index.js'
import {button} from '../../ui/art.js'
import {createDaySound,type DaySound} from '../../audio/day.js'
import {overlooked} from '../../render/levels.js'
import {fairSky} from '../../render/passing.js'
import {Film,films} from './film.js'
import {DAY,LENGTH,Pace,TURN} from './pace.js'
import {lanes} from './roads.js'
import {Runs} from './runs.js'
import {compose,roomFor,Way,WIDTH,type View} from './way.js'
import {around} from './window.js'

import type {SkyTime} from '../../render/weather.js'
import type {Session} from '../../travel/session.js'
import type {Stage} from '../stage.js'

export interface DayPlayer extends BirdPlayer {game:Session;stage:Stage;settings:BirdPlayer['settings']&Pick<SkyTime,'season'|'weather'>&{volume:number;effects?:number;muted:boolean}}
type Settings=Parameters<Bird['update']>[3]

/** Seconds that the picture takes to get home when the player has seen enough, and the part of the way that it flies then. */
const HOME=2.5,DESCENT=17
/** From high above the camera sees this many times as far, takes in so much more light of the lamps and so much of the sun's, and looks at a place so many metres ahead. */
const OVER={sight:2.4,shutter:3.2,iris:.7,ahead:1000}
/** The speed of time at which the first vehicle turns into a streak, and how much later the last one does. */
const BLUR=14,LATE=12
const smooth=(x:number)=>{const t=clamp(x,0,1);return t*t*(3-2*t)}
/** How far the speed of time has come from one to another, counted in doublings. */
const between=(rate:number,from:number,to:number)=>smooth(Math.log(Math.max(rate,1e-3)/from)/Math.log(to/from))
const chance=(id:string)=>{let h=7;for(const c of id)h=Math.imul(h^c.charCodeAt(0),16777619);return (h>>>0)/4294967296}

/** A film of a minute waits in memory until it is saved, so only the larger steps have one. */
const filmed=({level}:Stage)=>!level.compact&&films()
const controls=(stage:Stage)=>`<nav aria-label="Time-lapse">${button('day','Return to journey','back','text')}${filmed(stage)?button('film','Save the film','share'):''}</nav>`

/** A whole day of the city in a minute, from the seat of the player and back into it. The journey stands still meanwhile. */
export class Day extends Bird {
  t=0
  private readonly eye:PerspectiveCamera
  private readonly from:{position:PerspectiveCamera['position'];lean:Quaternion;shift:readonly [number,number];near:number;inside:boolean}
  private readonly pace:Pace
  private readonly way:Way
  private readonly light:SkyTime
  private readonly apart:boolean
  private readonly time:number
  private readonly exposure=new Exposure()
  private readonly runs:Runs
  private readonly making:Work<void>
  private trails?:Trails
  private roads?:RoadLight
  private made=false
  private readonly clouds:number
  private stream=0
  private gone=0
  /** The timetable at the moment when the journey stopped. */
  private first?:Map<string,ReturnType<Stage['table']['at']>[number]>
  private homeward?:{at:number;to:number;since:number;passed:number;from:View}
  private readonly size=new Vector2()
  private readonly over=new AbortController()
  private rest=0
  /** The buttons show for a moment whenever somebody moves. */
  private readonly wake=()=>{
    this.node.classList.add('awake')
    clearTimeout(this.rest)
    this.rest=setTimeout(()=>this.node.classList.remove('awake'),2600)
  }
  private sound?:DaySound
  private reel?:Film
  override hours:{shown:Session;aboard:boolean;street:number;drawn():void}

  constructor(private readonly player:DayPlayer,private readonly before?:Bird){
    const {stage,game}=player,eye=stage.camera,{position}=eye,q=eye.quaternion.clone(),gaze=eye.getWorldDirection(position.clone())
    const yaw=Math.atan2(gaze.x,-gaze.z),pitch=Math.asin(clamp(gaze.y,-1,1)),view=eye.view?.enabled?eye.view:undefined
    const inside=!before&&!game.walking&&INSIDE.includes(game.view)
    super(player,controls(stage))
    this.node.classList.add('day')
    if(before)before.node.hidden=true
    this.wake()
    addEventListener('pointermove',this.wake,{signal:this.over.signal})
    addEventListener('pointerdown',this.wake,{signal:this.over.signal})
    this.eye=eye
    const free=new Quaternion().setFromEuler(eye.rotation.clone().set(pitch,-yaw,0,'YXZ'))
    this.from={position:position.clone(),lean:q.multiply(free.invert()),shift:view?[view.offsetX/view.fullWidth,view.offsetY/view.fullHeight]:[0,0],near:eye.near,inside}
    const {season,weather,date,wind,wet,time}=stage.ctx??{season:player.settings.season,weather:player.settings.weather,time:0}
    this.time=time
    // The light of a photo can be that of another hour than the journey's.
    const own=mod(game.clock/3600,24),hour=before?.sky?.hour??own,apart=Math.abs(hour-own)>.02
    this.light={season,weather,date,wind,wet,time,hour:apart?hour:own}
    this.apart=apart
    this.pace=new Pace(apart?Math.floor(game.clock/DAY)*DAY+hour*3600:game.clock,this.light)
    const start={x:position.x,y:position.y,z:position.z,yaw,pitch,fov:eye.fov},{relief}=stage
    const lines:number[]=[]
    for(const [key,route] of Object.entries(stage.table.routes)){
      const runs=stage.table.runs[key][mod(Math.floor(game.clock/DAY),7)].length
      if(runs)for(let s=0;s<route.length;s+=250){const p=route.pose(s);lines.push(p.x,p.z,runs)}
    }
    const {fleet}=stage,room=roomFor(overlooked(stage.level.tiles).coarse)
    this.way=new Way({eye:start,clearance:stage.lens.clearance,...inside&&fleet.player?{walls:around(fleet.player.group,start),people:fleet.passengers}:{}},
      compose(start,{lines:new Float32Array(lines),sea:(x,z)=>(relief(x,z)??1)<=.05},room.back,Math.atan(WIDTH*eye.aspect)),room,start.y-(relief(start.x,start.z)??start.y))
    this.runs=new Runs(stage.table,stage.metro?metroService(stage.metro):undefined,this.exposure)
    this.making=this.make()
    this.clouds=stage.sky.u.cloudPhase.value
    // The streets around the player stay as they are, so that nothing has to be built again for the way home.
    stage.city.overlook(position,gaze)
    const shown:Session=Object.create(game)
    this.hours={shown,aboard:inside,street:1,drawn:()=>this.reel?.take(this.t)}
    void this.listen().then(sound=>{
      if(filmed(stage)&&stage.lens.bird===this)this.reel=new Film(stage.display.domElement,this.title(),sound)
    })
  }
  /** The light of all lines and roads, bit by bit while the camera leaves. */
  private *make():Work<void>{
    const {stage}=this.player,{x,z}=this.from.position
    yield* this.runs.lay()
    this.trails=createTrails(this.exposure,stage.sky.u)
    stage.scene.add(this.trails.mesh)
    this.trails.mesh.visible=false
    yield
    const net=stage.life.traffic?.flow.net
    if(!net)return
    this.roads=createRoadLight(lanes(net,x,z,stage.level.compact?3600:6500,stage.relief),stage.sky.u)
    stage.scene.add(this.roads.mesh)
    this.roads.mesh.visible=false
  }
  /** The street goes on sounding until it is out of hearing. */
  private async listen(){
    const {sound}=this.player.stage
    if(!this.player.settings.volume||this.player.settings.muted)return
    await sound.resume()
    const c=sound.context()
    if(c?.state!=='running'||this.player.stage.lens.bird!==this)return
    this.sound=createDaySound(c)
    return this.sound.stream()
  }
  /** What a film of this day is called: the line, the stop and the date. */
  private title(){
    const {game}=this.player,{route}=game,{s}=game.train
    const stop=[...route.stops].sort((a,b)=>Math.abs(a.s-s)-Math.abs(b.s-s))[0]
    return [game.walking?'Helsinki':[route.line,stop?.name].filter(Boolean).join('  '),new Date().toLocaleDateString('en-GB',{day:'numeric',month:'long',year:'numeric'})]
  }
  private hear(rate:number){
    const {settings,stage}=this.player,{position}=this.eye,height=clamp((position.y-this.from.position.y)/90,0,1),{elements:e}=this.eye.matrixWorld
    this.hours.street=(1-height)**2*(1-between(rate,2,60))
    this.sound?.frame({height,pace:between(rate,20,1500),hour:this.light.hour,light:1-stage.sky.u.night.value,busy:Math.min(1,this.runs.count/210),
      volume:settings.volume*(settings.effects??1),departures:this.runs.fresh.map(({line,x,z})=>{
        const dx=x-position.x,dz=z-position.z,far=Math.hypot(dx,dz)
        return {line,pan:(dx*e[0]+dz*e[2])/Math.max(far,1),near:1/(1+far/1500)}
      })})
    this.runs.fresh.length=0
  }
  override get sky(){return this.light}
  override look(){}
  override scroll(){}
  override update(lens:Parameters<Bird['update']>[0],dt:number,_:Parameters<Bird['update']>[2],settings:Settings){
    this.advance(dt,settings)
    const {seen,v}=this.view(),{shift,lean,near}=this.from,{eye}=lens
    // The tilt and the crop of the seat go as the camera leaves it.
    const held=1-smooth((seen<LENGTH/2?seen:LENGTH-seen)/1.6)
    eye.position.set(v.x,v.y,v.z)
    eye.rotation.set(v.pitch,-v.yaw,0,'YXZ')
    if(held)eye.quaternion.premultiply(new Quaternion().slerp(lean,held))
    this.hours.aboard=this.from.inside&&!this.way.outside(seen)
    const up=smooth((v.y-this.from.position.y-30)/230)
    this.light.over=up?{x:v.x+Math.sin(v.yaw)*OVER.ahead*up,z:v.z-Math.cos(v.yaw)*OVER.ahead*up,sight:1+(OVER.sight-1)*up,shutter:1+(OVER.shutter-1)*up,iris:1+(OVER.iris-1)*up}:undefined
    lens.frame(v.fov,shift[0]*held,shift[1]*held,this.hours.aboard||!this.from.inside&&held?near:.3)
  }
  /** Where the camera is, and the moment of its way that belongs to that. */
  private view():{seen:number;v:View}{
    const {way,homeward:home}=this
    if(!home||this.t===home.to)return {seen:this.t,v:way.at(this.t)}
    // Whoever has seen enough falls straight home, in one turn, whatever the hour does meanwhile.
    const {from,to,passed}=home,near=to?Math.max(home.at,LENGTH-DESCENT):Math.min(home.at,DESCENT)
    const seen=near+(to-near)*passed,v=way.at(seen),start=way.at(near),end=way.at(to),left=1-smooth(passed*2.5)
    for(const k of ['x','y','z'] as const)v[k]+=(from[k]-start[k])*left
    for(const k of ['yaw','pitch','fov'] as const)v[k]=from[k]+(end[k]-from[k])*passed
    return {seen,v}
  }
  private advance(dt:number,{reduced}:Settings){
    const {pace,homeward:home}=this,before=this.gone
    if(home){
      home.since+=dt
      home.passed=smooth(reduced?1:home.since/HOME)
      this.t=home.at+(home.to-home.at)*home.passed
    }else this.t=Math.min(LENGTH,this.t+dt)
    const {t}=this,gone=this.gone=pace.at(t),rate=dt>0?Math.abs(gone-before)/dt:0
    if(!this.made){
      const until=performance.now()+5
      while(!this.made&&(rate>1||performance.now()<until))this.made=!!this.making.next().done
    }
    this.player.stage.city.raiseSkyline(4)
    this.film(dt,before,gone,rate)
    this.traffic(gone,rate)
    this.hear(rate)
    const {u}=this.player.stage.sky
    this.light.hour=mod((pace.start+gone)/3600,24)
    if(this.light.weather==='clear')this.light.turning=fairSky(this.light.hour,smooth((t-5)/8)*(1-smooth((t-57)/6)))
    // The sea moves on, and is back where it was at the end.
    this.light.time=this.time+22*Math.sin(Math.PI*t/LENGTH)
    u.cloudPhase.value=this.clouds+pace.clouds(t)/9
    if(home?t===home.to:t>=LENGTH)void this.leave('day')
  }
  /** What the open shutter sees of everything that runs between two moments. */
  private film(dt:number,before:number,gone:number,rate:number){
    const {trails,roads,pace,eye}=this,high=this.player.stage.display.getDrawingBufferSize(this.size).y
    if(!trails||!this.made)return
    const from=pace.service(Math.min(before,gone)),to=pace.service(Math.max(before,gone))
    // The timetable went back a day between the two.
    if(to<from)this.runs.cut()
    else this.runs.pass(from,to)
    this.exposure.take(dt)
    trails.show(eye,high,between(rate,4,50))
    this.stream+=Math.min(14*rate,330)*dt
    roads?.show(eye,high,between(rate,6,70),this.stream,share(to)/peak)
  }
  /** Vehicles and people near the street as long as time is slow. Each goes at another moment, so nobody sees it. */
  private traffic(gone:number,rate:number){
    const {stage,game}=this.player,{shown}=this.hours,seconds=gone<DAY/2?gone:gone-DAY
    stage.life.blur={gone:between(rate,3,BLUR),seconds:clamp(seconds,-12,12)}
    // A clock at which nothing runs hides the Metro before it would flicker.
    shown.clock=rate>BLUR?Math.floor(game.clock/DAY)*DAY+TURN:game.clock+seconds
    if(rate>BLUR*LATE){shown.traffic=[];shown.mode='walk';return}
    const stays=(uid:string)=>rate<BLUR*LATE**chance(uid)
    shown.mode=stays('own')?game.mode:'walk'
    // In the light of another hour the timetable has other vehicles, so these only wait for time to blur them.
    if(this.apart){shown.traffic=game.traffic.filter(({uid})=>stays(uid));return}
    const now=new Map(stage.table.at(this.pace.service(gone)).map(t=>[t.uid,t])),then=this.first??=new Map(stage.table.at(game.clock).map(t=>[t.uid,t]))
    // Whoever is late or early at first keeps to the timetable a minute later.
    const kept=Math.exp(-Math.abs(seconds)/60)
    shown.traffic=game.traffic.filter(({uid})=>stays(uid)).map(t=>{
      const a=now.get(t.uid),b=then.get(t.uid),{length}=stage.routes[t.key]
      return a&&b&&a.key===t.key?{...t,s:clamp(a.s+(t.s-b.s)*kept,0,length),speed:a.speed,doors:seconds?a.doors:t.doors}:t
    })
    if(game.walking||!('speed' in game.train))return
    const s=clamp(game.train.s+game.train.speed*(game.train.direction??1)*clamp(seconds,-40,40),0,game.route.length)
    shown.train={...game.train,s}
    if(seconds)stage.fleet.player.pose(shown.car.s,shown.car,stage.ctx)
  }
  override action(a:string):void|Promise<void>{
    if(a==='pause'||a==='trip')return this.leave(a)
    if(a==='film'&&this.reel){
      this.reel.wanted=!this.reel.wanted
      const node=this.node.querySelector('[data-do="film"]')
      return void node?.setAttribute('aria-pressed',String(this.reel.wanted))
    }
    // Whatever else is pressed, the camera falls home.
    if(['day','bird','photo','escape'].includes(a)&&!this.homeward)this.homeward={at:this.t,to:this.t<LENGTH/4?0:LENGTH,since:0,passed:0,from:this.view().v}
  }
  override async leave(action:string){
    const {stage}=this.player,{x,y,z}=this.from.position,whole=action==='day'
    ;[this.x,this.y,this.z]=[x,y,z]
    stage.sky.u.cloudPhase.value=this.clouds
    stage.life.blur=undefined
    stage.city.overlook()
    this.over.abort()
    clearTimeout(this.rest)
    void this.reel?.end()
    this.sound?.leave()
    this.sound=undefined
    for(const light of [this.trails,this.roads])if(light){stage.scene.remove(light.mesh);light.dispose()}
    this.trails=this.roads=undefined
    this.made=true
    if(this.before){
      document.removeEventListener('pointerdown',this.dismiss,true)
      this.node.remove()
      stage.lens.bird=this.before
      this.before.node.hidden=false
      stage.sound.suspend()?.catch(()=>{})
      return whole?undefined:this.before.leave(action)
    }
    const left=super.leave(action)
    // The camera is in its seat already, so this very picture goes on from the last one.
    if(whole)stage.lens.cut=false
    await left
  }
}
