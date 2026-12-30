import {Quaternion,Vector2,type PerspectiveCamera} from 'three'
import {clamp,mix,mod,smooth} from '../../core/route.js'
import type {Work} from '../../core/works.js'
import {createRoadLight,createTrails,type RoadLight,type Trails} from '../../render/trails.js'
import {peak,share} from '../../life/traffic/flow/day.js'
import {metroService} from '../../travel/metro/service.js'
import {INSIDE} from '../fleet.js'
import {Bird,type BirdPlayer} from '../../ui/photo/index.js'
import {button} from '../../ui/art.js'
import {createNightSound,type NightSound} from '../../audio/night.js'
import {overlooked} from '../../render/levels.js'
import {fairSky,LOOKS,type Turning} from '../../render/passing.js'
import {sunPosition,type SkyTime} from '../../render/weather.js'
import {awake} from '../../render/lit-windows.js'
import {Clock} from './clock.js'
import {Film,films} from './film.js'
import type {Lapse} from '../../core/midnight.js'
import {nightOf} from '../midnight/plan.js'
import {DAY,LENGTH,nightAround,Pace,rush} from './pace.js'
import {crews,lanes} from './roads.js'
import {firstTram,Runs,shiftFrom} from './runs.js'
import {compose,framing,lightMap,roofFor,TOP,Way,type View} from './way.js'
import {around} from './window.js'

import type {Session} from '../../travel/session.js'
import type {Stage} from '../stage.js'

export interface NightPlayer extends BirdPlayer {game:Session;stage:Stage;settings:BirdPlayer['settings']&Pick<SkyTime,'season'|'weather'>&{volume:number;effects?:number;muted:boolean}}
type Settings=Parameters<Bird['update']>[3]

/** Seconds in which dusk falls around the seat, and in which the picture gets home. */
const FALL=1.2,HOME=2.6
/** So long the dusk waits at most for shaders. */
const PATIENCE=4
/** The film begins when the camera is on its way already, so its first picture moves. */
const ROLLING=.25
/** From high above the camera sees this many times as far, takes in so much more light of the lamps and so much of the sun's, and looks at a place so many metres ahead. */
const OVER={sight:2.4,shutter:3.2,iris:.7,ahead:850}
/** Snow gives back so much of the lamplight that the shutter closes sooner. */
const SNOWY=1.9
/** After dark it lets in such a share of all light, the smaller one when everybody is asleep. Then only lamps are left of the city. */
const DARK=[.26,.4] as const
/** How bright that leaves windows and lamps, and the light of street lamps on the ground, by the same two hours. */
const LAMPS=[.68,.78] as const,POOLS=[.42,.8] as const
/** The stars draw the arc of so many seconds of the picture, and at least and at most of such an angle. */
const ARC=.45,ARCS=[.03,.24] as const
/** The speed of time at which the first vehicle turns into a streak, and how much later the last one does. */
const BLUR=14,LATE=12
/** An hour at which nothing runs. */
const ASLEEP=3.2*3600
/** The player's own vehicle stands there until the camera is so many metres above it. */
const PARKED=60
/** How far the speed of time has come from one to another, counted in doublings. */
const between=(rate:number,from:number,to:number)=>smooth(Math.log(Math.max(rate,1e-3)/from)/Math.log(to/from))
const chance=(id:string)=>{let h=7;for(const c of id)h=Math.imul(h^c.charCodeAt(0),16777619);return (h>>>0)/4294967296}

const controls=`<nav aria-label="Time-lapse">${button('night','Return to journey','back','text')}${films()?button('film','Save the film','share'):''}</nav>`

/** The city from dusk to dawn in fifteen seconds, straight up from the seat of the player and back into it. The journey stands still meanwhile. */
export class Night extends Bird {
  /** Seconds since the camera left the seat. Before that, dusk falls. */
  t=-FALL
  private readonly eye:PerspectiveCamera
  private readonly from:{position:PerspectiveCamera['position'];lean:Quaternion;shift:readonly [number,number];near:number;inside:boolean}
  private readonly pace:Pace
  private readonly way:Way
  private readonly light:SkyTime
  /** The sky that the player left. */
  private readonly left:Turning
  private readonly apart:boolean
  /** The clock of the light that the player left, and the one that is shown now. */
  private readonly start:number
  private clock:number
  /** The midnight of the film, if the town sends up rockets in it, and how many seconds after it they are. */
  private readonly midnight?:number
  private since=-3
  private readonly time:number
  /** The moment at which the first tram of the morning sets out: the player's line, or whoever is first. */
  private readonly first:number
  /** The speed of time in the last picture. */
  private rate=0
  private readonly runs:Runs
  private readonly making:Work<void>
  private readonly trails:Trails[]=[]
  private roads?:RoadLight
  private made=false
  /** All of it has been drawn once, so nothing is still missing when the film begins. */
  private whole=false
  private waited=0
  private readonly clouds:number
  private stream=0
  /** The timetable at the moment when the journey stopped. */
  private then?:Map<string,ReturnType<Stage['table']['at']>[number]>
  private homeward?:{at:number;since:number;passed:number;from:View;gap:number}
  private readonly size=new Vector2()
  private readonly over=new AbortController()
  private rest=0
  /** The buttons show for a moment whenever somebody moves. */
  private readonly wake=()=>{
    this.node.classList.add('awake')
    clearTimeout(this.rest)
    this.rest=setTimeout(()=>this.node.classList.remove('awake'),2600)
  }
  private readonly dial=new Clock()
  private sound?:NightSound
  private reel?:Film
  override hours:{shown:Session;aboard:boolean;street:number;rockets?:Lapse;drawn():void}

  constructor(private readonly player:NightPlayer,private readonly before?:Bird){
    const {stage,game}=player,eye=stage.camera,{position}=eye,q=eye.quaternion.clone(),gaze=eye.getWorldDirection(position.clone())
    const yaw=Math.atan2(gaze.x,-gaze.z),pitch=Math.asin(clamp(gaze.y,-1,1)),view=eye.view?.enabled?eye.view:undefined
    const inside=!before&&!game.walking&&INSIDE.includes(game.view)
    super(player,controls)
    this.node.classList.add('night')
    this.node.append(this.dial.node)
    if(before)before.node.hidden=true
    this.wake()
    addEventListener('pointermove',this.wake,{signal:this.over.signal})
    addEventListener('pointerdown',this.wake,{signal:this.over.signal})
    this.eye=eye
    const free=new Quaternion().setFromEuler(eye.rotation.clone().set(pitch,-yaw,0,'YXZ'))
    this.from={position:position.clone(),lean:q.multiply(free.invert()),shift:view?[view.offsetX/view.fullWidth,view.offsetY/view.fullHeight]:[0,0],near:eye.near,inside}
    const {season,weather,date,wind,wet,time,turning}=stage.ctx??{season:player.settings.season,weather:player.settings.weather,time:0}
    this.time=time
    this.left=turning??{...LOOKS[weather],weather}
    // The light of a photo can be that of another hour than the journey's.
    const own=mod(game.clock/3600,24),hour=before?.sky?.hour??own,apart=Math.abs(hour-own)>.02
    this.light={season,weather,date,wind,wet,time,hour:apart?hour:own}
    this.apart=apart
    this.start=this.clock=apart?Math.floor(game.clock/DAY)*DAY+hour*3600:game.clock
    const {dusk,dawn}=nightAround(this.start,this.light),shift=game.walking?undefined:shiftFrom(stage.table,game.key,game.train.s,dusk)
    // The film begins when the player's own vehicle is where the camera leaves it.
    this.first=shift?.first??firstTram(stage.table,dusk)
    const midnight=nightOf(dusk)*DAY
    if(stage.midnight.lots.on({clock:midnight,season,date}))this.midnight=midnight
    this.pace=new Pace(shift?.clock??dusk,dawn,this.light,this.first,this.midnight!==undefined)
    this.runs=new Runs(stage.table,stage.metro?metroService(stage.metro):undefined,shift)
    this.way=this.compose({x:position.x,y:position.y,z:position.z,yaw,pitch,fov:eye.fov},dusk,dawn,shift?.keys)
    this.making=this.make()
    this.clouds=stage.sky.u.cloudPhase.value
    // The streets around the player stay as they are, so that nothing has to be built again for the way home.
    stage.city.overlook(position,gaze)
    const shown:Session=Object.create(game)
    this.hours={shown,aboard:inside,street:1,drawn:()=>this.expose()}
    void this.listen().then(sound=>{
      if(films()&&stage.lens.bird===this&&this.t<0)this.reel=new Film(stage.display.domElement,this.title(),stage.level.compact?1280:1600,sound)
    })
  }
  /** The way up and the view over the city, by what shines at night around the player. */
  private compose(eye:View,dusk:number,dawn:number,mine?:ReadonlySet<string>){
    const {stage,game}=this.player,{relief,fleet,table}=stage,lines:number[]=[],own:number[]=[],{season,date}=this.light
    for(const [key,route] of Object.entries(table.routes)){
      const runs=table.runs[key][mod(Math.floor(game.clock/DAY),7)].length
      if(!runs)continue
      const {points}=route,each=Math.max(1,Math.round(160*(points.length-1)/route.length))
      for(let i=0;i<points.length;i+=each){
        lines.push(points.x(i),points.z(i),runs)
        if(mine?.has(key))own.push(points.x(i),points.z(i),999)
      }
    }
    const [evening,morning]=[dusk,dawn].map(at=>sunPosition(mod(at/3600,24),season,undefined,date))
    const sights={light:lightMap(new Float32Array(lines)),own:lightMap(new Float32Array(own)),sea:(x:number,z:number)=>(relief(x,z)??1)<=.05,glow:{x:(evening.x+morning.x)/2,z:(evening.z+morning.z)/2}}
    const frame=framing(this.eye.aspect),above=eye.y-(relief(eye.x,eye.z)??eye.y),high=roofFor(overlooked(stage.level.tiles).coarse)
    return new Way({eye,clearance:stage.lens.clearance,...this.from.inside&&fleet.player?{walls:around(fleet.player.group,eye),people:fleet.passengers}:{}},
      compose(eye,sights,high,frame),high,frame,above)
  }
  /** The light of all lines and roads, bit by bit while dusk falls. */
  private *make():Work<void>{
    const {stage}=this.player,{x,z}=this.from.position,{runs}=this,{dusk}=this.pace
    yield* runs.lay()
    // Drawn once already, though nothing shines yet, so that the graphics card has them ready.
    for(const [exposure,gain] of [[runs.exposure,10],[runs.own,2.2]] as const)if(exposure.count){
      const trails=createTrails(exposure,stage.sky.u)
      trails.gain.value=gain
      this.trails.push(trails)
      stage.scene.add(trails.mesh)
      yield
    }
    runs.pass(dusk-1,dusk)
    const net=stage.life.traffic?.flow.net
    if(!net)return
    this.roads=createRoadLight(lanes(net,x,z,stage.level.compact?3600:6500,stage.relief),stage.sky.u)
    stage.scene.add(this.roads.mesh)
  }
  /** The street goes on sounding until it is out of hearing. */
  private async listen(){
    const {sound}=this.player.stage
    if(!this.player.settings.volume||this.player.settings.muted)return
    await sound.resume()
    const c=sound.context()
    if(c?.state!=='running'||this.player.stage.lens.bird!==this)return
    this.sound=createNightSound(c)
    return this.sound.stream()
  }
  /** What a film of this night is called: the line, the stop, and the date if the light is that of today. */
  private title(){
    const {game}=this.player,{route}=game,{s}=game.train,{date,season}=this.light
    const stop=[...route.stops].sort((a,b)=>Math.abs(a.s-s)-Math.abs(b.s-s))[0]
    return [game.walking?'Helsinki':[route.line,stop?.name].filter(Boolean).join(' '),date?date.toLocaleDateString('en-GB',{day:'numeric',month:'long',year:'numeric'}):season]
  }
  /** The clock comes in when the camera is out in the street, and goes when it falls home. */
  private get dialled(){return smooth((this.t-.5)/.7)*(1-smooth((this.homeward?.passed??0)*6))}
  /** The picture has just been drawn. */
  private expose(){
    this.whole||=this.made&&!this.player.stage.display.missed
    if(this.t>=ROLLING&&!this.homeward)this.reel?.take(this.dial,this.dialled)
  }
  private hear(rate:number,before:number){
    const {settings,stage}=this.player,{position}=this.eye,height=clamp((position.y-this.from.position.y)/90,0,1),{elements:e}=this.eye.matrixWorld
    this.hours.street=(1-height)**2*(1-between(rate,2,60)*.6)
    // It ends with the film.
    const whole=1-smooth((this.t-LENGTH+.7)/.7)
    const {rockets}=this.hours
    this.sound?.frame({height,rockets:rockets&&Number.isFinite(rockets.t)?rockets.share:0,pace:between(rate,20,1500)*height,hour:this.light.hour,light:1-stage.sky.u.night.value,busy:Math.min(1,this.runs.count/210),first:!this.homeward&&before<this.first&&this.clock>=this.first,
      volume:settings.volume*(settings.effects??1)*whole*(1-smooth((this.homeward?.passed??0)*2)),departures:this.runs.fresh.map(({line,x,z})=>{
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
    const held=1-smooth(seen/1.2)
    eye.position.set(v.x,v.y,v.z)
    eye.rotation.set(v.pitch,-v.yaw,0,'YXZ')
    if(held)eye.quaternion.premultiply(new Quaternion().slerp(lean,held))
    this.hours.aboard=this.from.inside&&!this.way.outside(seen)
    const up=smooth((v.y-this.from.position.y-25)/150)
    const {dim,lamps,pools}=this.exposed(up)
    this.light.over=up?{x:v.x+Math.sin(v.yaw)*OVER.ahead*up,z:v.z-Math.cos(v.yaw)*OVER.ahead*up,sight:mix(1,OVER.sight,up),
      shutter:mix(1,(this.light.season==='winter'?SNOWY:OVER.shutter)*lamps,up),iris:mix(1,OVER.iris,up),dim,pools,arcs:up*clamp(this.rate*ARC*2*Math.PI/DAY,...ARCS),above:up}:undefined
    lens.frame(v.fov,shift[0]*held,shift[1]*held,this.hours.aboard||!this.from.inside&&held?near:.3)
  }
  /** How the camera sees the night: the share of all light that it lets in, and what makes up for that in windows and in lamps on the ground. */
  private exposed(up:number){
    const night=this.player.stage.sky.u.night.value*up,late=awake(this.light.hour)[0],dim=mix(1,mix(...DARK,late),night)
    return {dim,lamps:mix(1,mix(...LAMPS,late)/dim,night),pools:mix(1,mix(...POOLS,late)/dim,night)}
  }
  /** Where the camera is, and the moment of its way that belongs to that. */
  private view():{seen:number;v:View}{
    const {way,homeward:home}=this,t=Math.max(0,this.t)
    if(!home)return {seen:t,v:way.at(t)}
    if(home.passed>=1)return {seen:0,v:way.at(0)}
    // It falls straight home, in one turn, whatever the hour does meanwhile.
    const {from,passed}=home,near=Math.min(home.at,TOP),seen=near*(1-passed),v=way.at(seen),begun=way.at(near),end=way.at(0),left=1-smooth(passed*2.5)
    for(const k of ['x','y','z'] as const)v[k]+=(from[k]-begun[k])*left
    for(const k of ['yaw','pitch','fov'] as const)v[k]=from[k]+(end[k]-from[k])*passed
    return {seen,v}
  }
  /** The camera falls home, and the light goes back to the hour of the journey. */
  private return(){
    if(this.homeward)return
    const gap=mod(this.clock-this.start+DAY/2,DAY)-DAY/2
    this.homeward={at:Math.max(0,this.t),since:0,passed:0,from:this.view().v,gap}
    void this.reel?.end()
  }
  private advance(dt:number,{reduced}:Settings){
    const {pace,start,runs,homeward:home}=this,before=this.clock
    let away=0
    if(home){
      home.since+=dt
      home.passed=smooth(reduced?1:home.since/HOME)
      // The dawn stays until the camera is back between the houses.
      away=rush(home.gap,1-smooth((home.since/HOME-.35)/.65))
      if(home.passed>=1)away=0
      this.clock=start+away
    }else{
      this.waited+=dt
      this.t=Math.min(LENGTH,this.whole||this.waited>PATIENCE?this.t+dt:Math.min(-1e-6,this.t+dt))
      away=this.t<0?rush(pace.dusk-start,smooth(1+this.t/FALL)):NaN
      this.clock=this.t<0?start+away:pace.at(this.t)
    }
    const rate=this.rate=dt>0?Math.abs(this.clock-before)/dt:0,{t}=this
    if(!this.made){
      const until=performance.now()+7
      while(!this.made&&performance.now()<until)this.made=!!this.making.next().done
    }
    this.player.stage.city.raiseSkyline(t<0?7:4)
    if(!home&&t>0)runs.pass(Math.max(before,pace.dusk),this.clock)
    this.shine(dt,rate)
    this.celebrate(dt)
    this.traffic(home||t<0?away:DAY/2,home||t<0?rate:Infinity)
    this.hear(rate,before)
    if(t>=0&&!home)this.dial.set(this.clock,runs.count)
    this.dial.show(this.dialled)
    const {u}=this.player.stage.sky,left=1-(home?.passed??0),out=Math.max(0,t)
    this.light.hour=mod(this.clock/3600,24)
    this.light.turning=fairSky(this.light.hour,smooth(out/3)*left,this.left)
    this.light.weather=this.light.turning.weather
    // The sea and the clouds are back where they were at the end.
    this.light.time=this.time+1.4*out*left
    u.cloudPhase.value=left===0?this.clouds:this.clouds+pace.clouds(out)/9*left
    if(home?.passed===1)void this.leave('night')
    else if(t>=LENGTH)this.return()
  }
  /** The clock runs a hundred times too fast for the eye, so the rockets go up in a time of their own while midnight goes by. */
  private celebrate(dt:number){
    const {midnight,clock}=this
    if(this.t<0||this.homeward){this.hours.rockets=undefined;return}
    const up=midnight!==undefined&&clock>midnight-60&&clock<midnight+3300
    if(up)this.since+=dt*2.2
    this.hours.rockets={t:up?this.since:-Infinity,clock:midnight??clock,share:up?1-smooth((clock-midnight-1500)/1700):0}
  }
  /** What the open shutter keeps of everything that runs. */
  private shine(dt:number,rate:number){
    const {trails,roads,eye,runs,t}=this,high=this.player.stage.display.getDrawingBufferSize(this.size).y
    if(!this.made)return
    runs.exposure.take(dt)
    runs.own.draw(dt,runs.working||!!this.homeward)
    // While dusk falls they are drawn without any light, so that nothing has to be prepared later.
    const strength=Math.max(.0011,smooth(t/1.4)*(1-smooth((this.homeward?.passed??0)*2)))
    // Lamps of vehicles stay as bright as they are, while the rest of the picture goes dark.
    const more=1/(this.light.over?.dim??1)
    for(const trail of trails)trail.show(eye,high,strength,more)
    this.stream+=Math.min(14*rate,330)*dt
    roads?.show(eye,high,strength,this.stream,share(this.clock)/peak,crews(this.light.hour,this.light.season==='winter'),more)
  }
  /** Vehicles and people near the street as long as time is slow. Each goes at another moment, so nobody sees it. */
  private traffic(seconds:number,rate:number){
    const {stage,game}=this.player,{shown}=this.hours
    stage.life.blur={gone:between(rate,3,BLUR),seconds:clamp(seconds,-12,12)}
    // A clock at which nothing runs hides the Metro before it would flicker.
    shown.clock=rate>BLUR?Math.floor(game.clock/DAY)*DAY+ASLEEP:game.clock+seconds
    // The player's own vehicle waits, and its line begins there.
    shown.mode=this.hours.aboard||this.eye.position.y-this.from.position.y<PARKED?game.mode:'walk'
    if(rate>BLUR*LATE){shown.traffic=[];return}
    const stays=(uid:string)=>rate<BLUR*LATE**chance(uid)
    // In the light of another hour the timetable has other vehicles, so these only wait for time to blur them.
    if(this.apart){shown.traffic=game.traffic.filter(({uid})=>stays(uid));return}
    const now=new Map(stage.table.at(game.clock+seconds).map(t=>[t.uid,t])),then=this.then??=new Map(stage.table.at(game.clock).map(t=>[t.uid,t]))
    // Whoever is late or early at first keeps to the timetable a minute later.
    const kept=Math.exp(-Math.abs(seconds)/60)
    shown.traffic=game.traffic.filter(({uid})=>stays(uid)).map(t=>{
      const a=now.get(t.uid),b=then.get(t.uid),{length}=stage.routes[t.key]
      return a&&b&&a.key===t.key?{...t,s:clamp(a.s+(t.s-b.s)*kept,0,length),speed:a.speed,doors:seconds?a.doors:t.doors}:t
    })
  }
  override action(a:string):void|Promise<void>{
    if(a==='pause'||a==='trip')return this.leave(a)
    if(a==='film'&&this.reel){
      this.reel.wanted=!this.reel.wanted
      const node=this.node.querySelector('[data-do="film"]')
      return void node?.setAttribute('aria-pressed',String(this.reel.wanted))
    }
    // Whatever else is pressed, the camera falls home.
    if(['night','bird','photo','escape'].includes(a))this.return()
  }
  override async leave(action:string){
    const {stage}=this.player,{x,y,z}=this.from.position,whole=action==='night'
    ;[this.x,this.y,this.z]=[x,y,z]
    stage.sky.u.cloudPhase.value=this.clouds
    stage.life.blur=undefined
    stage.city.overlook()
    this.over.abort()
    clearTimeout(this.rest)
    void this.reel?.end()
    this.sound?.leave()
    this.sound=undefined
    for(const light of [...this.trails,this.roads])if(light){stage.scene.remove(light.mesh);light.dispose()}
    this.trails.length=0
    this.roads=undefined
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
