import {createYearSound} from '../../audio/year.js'
import {clamp,smooth} from '../../core/route.js'
import type {SessionTraffic} from '../../travel/session.js'
import {now} from '../../render/standing.js'
import {Plots} from '../../town/years/plots.js'
import {fates} from '../../town/years/fates.js'
import {Works} from '../../town/years/works.js'
import {Wild} from '../../town/years/wood.js'
import {button} from '../../ui/art.js'
import {Bird,type Hours} from '../../ui/photo/index.js'
import {Film,films} from '../hours/film.js'
import type {YearPlayer} from '../year/index.js'
import {FILM,FIRST,TODAY,goneIn,takesAt,takesBy,yearAt} from './pace.js'

/** Seconds in which the street is made ready behind the picture, at least, and in which the picture comes and goes. */
const READY=1,FADE=.6
/** Seconds after everything is there until the film begins. */
const SETTLED=.4
/** Metres a second, and the metres of the way that the film needs. */
const SPEED=8,WAY=SPEED*(FILM+READY+2*FADE+1)
/** The moment at which a tram seen from outside is where the player framed it: in the middle of the landscape. */
const FRAMED=17.6
/** Metres from the tracks within which somebody on foot sees a tram of its own. */
const NEAR=70
/** Metres above the rails from which a camera goes along with the tram. */
const ALOFT=9

interface Seat {x:number;y:number;z:number;yaw:number;pitch:number;fov:number}
type Run={key:string;s0:number;entry?:SessionTraffic}

const controls=()=>`<nav aria-label="Through the years">${button('ages','Return to journey','back','text')}${films()?button('film','Save the film','share'):''}</nav>
  <footer class="ages"><input type="range" name="year" aria-label="Year" min="${FIRST}" max="${TODAY}" step="1" value="${TODAY}"><output>${TODAY}</output></footer>`

/** The city goes back house by house to the land that it stands on, and comes again. The tram stays on its way all the while, and the journey stands still. */
export class AgesFilm extends Bird {
  /** Seconds of the film. Before 0 the street is made ready. */
  t=-READY
  year=TODAY
  private readonly plots=new Plots()
  private readonly light
  private readonly clouds:number
  private readonly slider:HTMLInputElement|null
  private readonly label:Element|null
  private readonly fate=fates()
  private readonly wild:Wild
  private readonly works:Works
  /** Whether the wood around is still being made. */
  private sowing=true
  private readonly kept:{behind:unknown;screen:boolean}
  /** Set while a hand holds the years. */
  private hand?:{year:number;speed:number}
  private pace=SPEED
  private whole=false
  private rest=0
  private readonly ended=new AbortController()
  /** The slider and the buttons show for a moment whenever somebody moves. */
  private readonly wake=()=>{
    this.node.classList.add('awake')
    clearTimeout(this.rest)
    this.rest=setTimeout(()=>this.node.classList.remove('awake'),2600)
  }
  private over=0
  private reel?:Film
  private sound?:ReturnType<typeof createYearSound>
  private readonly seat:Seat|undefined
  private readonly offset?:{x:number;y:number;z:number}
  override hours:Hours&{street:number;aboard:boolean}

  /** Undefined if there is no tram near the player. */
  static at(player:YearPlayer,before?:Bird,inside=false){
    const run=AgesFilm.run(player)
    return run&&new AgesFilm(player,run,before,inside)
  }
  private static run({game,stage}:YearPlayer):Run|undefined{
    if(!game.walking)return {key:game.key,s0:game.train.s}
    const {x,z}=stage.camera.position
    let best:Run|undefined,least=NEAR
    for(const entry of stage.table.at(game.clock) as SessionTraffic[]){
      const route=stage.routes[entry.key]
      if(!/^\d/.test(entry.key)||route.beyond(entry.s,x,z,2500))continue
      const {s,distance}=route.nearest(x,z)
      if(distance<least){least=distance;best={key:entry.key,s0:s,entry}}
    }
    return best
  }
  private constructor(private readonly player:YearPlayer,private readonly run:Run,private readonly before?:Bird,private readonly inside=false){
    super(player,controls())
    const {stage,game,settings}=player,route=stage.routes[run.key],{camera}=stage
    this.node.classList.add('night')
    if(before)before.node.hidden=true
    const shown=Object.create(game) as typeof game,first=game.walking?0:route.first??0,last=route.last??route.length
    // The way before it has to be long enough. Seen from outside it comes to where the player framed it.
    const from=clamp(inside?run.s0:run.s0-SPEED*(FRAMED+READY+SETTLED),first,Math.max(first,last-WAY))
    const own=<T extends object>(from:T,over:Partial<Record<string,unknown>>)=>Object.create(from,Object.fromEntries(Object.entries(over).map(([k,value])=>[k,{value,writable:true,configurable:true,enumerable:true}]))) as T
    const train=own(game.train,{s:from,speed:SPEED,doors:0,acceleration:0})
    Object.defineProperties(shown,{train:{value:train,writable:true},traffic:{value:[],writable:true},clock:{value:game.clock,writable:true},view:{value:inside?'cab':game.view,writable:true},paused:{value:false,writable:true}})
    if(run.entry)shown.traffic=[{...run.entry,s:from,speed:SPEED,doors:0}]
    this.hours={shown,aboard:inside,inside,riding:inside,changing:true,street:0,drawn:()=>this.expose()}
    if(!inside){
      const {x,y,z}=camera.position,at=route.pose(run.s0)
      this.seat=before?{x:before.x,y:before.y,z:before.z,yaw:before.yaw,pitch:before.pitch,fov:before.fov}:{x,y,z,yaw:this.yaw,pitch:this.pitch,fov:settings.fov}
      if(this.seat.y-at.y>ALOFT)this.offset={x:this.seat.x-at.x,y:this.seat.y-at.y,z:this.seat.z-at.z}
    }
    this.clouds=stage.sky.u.cloudPhase.value
    this.light={time:stage.ctx?.time??0,hour:clamp((game.clock/3600)%24,9.5,17),season:'summer' as const,weather:'clouds' as const}
    this.slider=this.node.querySelector('input')
    this.label=this.node.querySelector('output')
    this.slider?.addEventListener('input',()=>this.hold(Number(this.slider?.value)))
    for(const kind of ['pointermove','pointerdown','keydown'])addEventListener(kind,this.wake,{signal:this.ended.signal})
    // What the houses of today hide is seen as soon as they go.
    this.kept={behind:stage.display.behind,screen:stage.screen.state.on}
    stage.display.behind=undefined
    stage.screen.state.on=false
    this.wild=new Wild(stage.city.layers.trees,stage.city.flora,stage.city.ground,stage.routes,this.plots,camera.position.x,camera.position.z)
    this.works=new Works(stage.sky.u)
    stage.scene.add(this.works.group)
    this.follow()
    this.plots.begin()
    this.plots.show(TODAY,1.5)
    stage.display.rebind()
    void this.listen().then(sound=>{
      if(films()&&(stage.lens.bird as Bird|null|undefined)===this&&this.t<0)this.reel=new Film(stage.display.domElement,['Through the years'],1920,sound)
    })
  }
  override get sky(){return this.light}
  override look(){}
  override scroll(){}
  /** The player takes the years in hand, and the film waits for them. */
  private hold(year:number){
    this.hand??={year:this.year,speed:0}
    this.hand.year=year
    void this.reel?.end()
  }
  /** Take in the houses and things that have come near. */
  private follow(){
    const {stage}=this.player,{x,z}=stage.camera.position,{city}=stage
    const fresh=this.plots.hold(city.ground.tiles,x,z)
    const {buildings,landmarks,objects,bridges,trees}=city.layers
    if(this.fate.mark({houses:[buildings,...stage.homes()],landmarks:[landmarks],things:[objects,bridges,trees,city.beds?.group,stage.track.wireLayer,stage.track.stops,...stage.kerbside()]})||fresh)stage.display.rebind()
    // Behind the closed picture there is time for more than one tile.
    const until=performance.now()+(this.t<0?14:3)
    do this.sowing=this.wild.step(city.ground.tiles,x,z)
    while(this.sowing&&performance.now()<until)
  }
  override update(lens:Parameters<Bird['update']>[0],dt:number){
    const {stage}=this.player,{shown}=this.hours,route=stage.routes[this.run.key]
    this.t=this.t<0&&!this.whole?Math.min(-1e-6,this.t+dt):this.hand?this.t:this.t+dt
    const t=clamp(this.t,0,FILM)
    let takes=takesAt(t)
    if(this.hand){
      // The houses follow the hand within a moment, and finish when it rests.
      const from=this.year,to=from+(this.hand.year-from)*-Math.expm1(-5*dt)
      this.hand.speed+=(Math.abs(to-from)/Math.max(dt,1e-3)-this.hand.speed)*-Math.expm1(-4*dt)
      this.year=Math.abs(this.hand.year-to)<.02?this.hand.year:to
      takes=takesBy(this.hand.speed)
    }else this.year=yearAt(t)
    this.follow()
    this.plots.show(this.year,takes)
    this.works.show(this.plots.busy,stage.camera.position,this.light.time)
    stage.life.blur={gone:goneIn(this.year),seconds:0}
    this.light.time+=dt
    stage.sky.u.cloudPhase.value=this.clouds+Math.max(0,this.t)*1.3
    const seen=String(Math.round(this.year))
    if(this.label&&this.label.textContent!==seen)this.label.textContent=seen
    if(this.slider&&!this.hand)this.slider.value=seen
    // The tram keeps moving, and comes to rest where its line ends or while the player looks around in a year.
    const wanted=this.hand?0:SPEED,last=route.last??route.length
    this.pace+=clamp(wanted-this.pace,-1.1*dt,1.1*dt)
    const target=this.run.entry?shown.traffic[0]:shown.train,step=Math.min(this.pace*dt,Math.max(0,last-target.s))
    Object.assign(target,{s:target.s+step,speed:dt?step/dt:0})
    shown.clock+=dt
    if(this.seat){
      const {offset}=this,p=offset&&route.pose(target.s)
      lens.eye.position.set(p?p.x+offset.x:this.seat.x,p?p.y+offset.y:this.seat.y,p?p.z+offset.z:this.seat.z)
      lens.eye.rotation.set(this.seat.pitch,-this.seat.yaw,0,'YXZ')
      lens.frame(this.seat.fov,0,0,.3)
    }
    this.hear(t)
    const shade=(this.t<0?0:smooth(this.t/FADE))*(1-smooth((this.t-FILM)/FADE))
    this.node.style.background=shade<1?`rgba(0,0,0,${(1-shade).toFixed(3)})`:''
    if(this.t>=FILM+FADE&&!this.over++)void this.leave('ages')
  }
  private async listen(){
    const {sound}=this.player.stage,{volume,muted}=this.player.settings
    if(!volume||muted)return
    await sound.resume()
    const c=sound.context()
    if(c?.state!=='running'||(this.player.stage.lens.bird as Bird|null|undefined)!==this)return
    this.sound=createYearSound(c)
    return this.sound.stream()
  }
  /** The wind in the trees and the birds come with the land. The tram is always there. */
  private hear(t:number){
    const {settings}=this.player,wild=smooth((1900-this.year)/110)
    this.sound?.frame({rain:0,snow:0,wind:.25+1.1*wild,birds:.15+.85*wild,trams:[{near:this.inside?.62:.4,fast:this.pace/9,pan:0}],
      volume:settings.muted?0:settings.volume*(settings.effects??1)*smooth(t/FADE)*(1-smooth((this.t-FILM)/FADE))})
  }
  /** The year as it stands on the page, for the film that the player keeps. */
  paint(pen:CanvasRenderingContext2D,width:number,height:number){
    const size=Math.max(22,Math.min(width,height)*.034)
    pen.save()
    pen.font=`600 ${size}px Finlandica,sans-serif`
    pen.textAlign='right'
    pen.fillStyle='#fcf9eb'
    pen.shadowColor='rgb(0 0 0/.5)'
    pen.shadowBlur=size*.4
    // In the cab the desk is below, and its buttons would shine through the number.
    pen.fillText(String(Math.round(this.year)),width-size*1.2,this.inside?size*1.9:height-size*1.2)
    pen.restore()
  }
  private expose(){
    const {stage}=this.player
    if(!this.whole&&this.t>=-1e-3&&!this.sowing&&!stage.display.missed&&!stage.hold.busy&&!stage.city.changingStreets){
      this.whole=true
      this.t=-SETTLED
    }
    if(this.t<0||this.hand)return
    if(this.t<FILM)this.reel?.take(this,1)
    else void this.reel?.end()
  }
  override action(a:string):void|Promise<void>{
    if(a==='film'&&this.reel){
      this.reel.wanted=!this.reel.wanted
      this.node.querySelector('[data-do="film"]')?.setAttribute('aria-pressed',String(this.reel.wanted))
      return
    }
    // Space lets the years run again from where they are.
    if((a==='doors'||a==='cruise')&&this.hand)return this.resume()
    if(['ages','bird','photo','escape','pause','trip'].includes(a))return this.leave(a)
  }
  /** Go on with the film at the year that the hand has left, on the way forward. */
  private resume(){
    let low=FILM*.65,high=FILM
    for(let i=0;i<30;i++){const mid=(low+high)/2;if(yearAt(mid)<this.year)low=mid;else high=mid}
    this.t=low
    this.hand=undefined
  }
  override async leave(action:string){
    const {stage}=this.player
    stage.sky.u.cloudPhase.value=this.clouds
    stage.life.blur=undefined
    stage.display.behind=this.kept.behind as typeof stage.display.behind
    stage.screen.state.on=this.kept.screen
    now.value=TODAY
    this.ended.abort()
    clearTimeout(this.rest)
    this.wild.end()
    this.works.dispose()
    this.plots.end()
    this.fate.clear()
    stage.display.rebind()
    this.sound?.leave()
    this.sound=undefined
    void this.reel?.end()
    if(this.before){
      document.removeEventListener('pointerdown',this.dismiss,true)
      this.node.remove()
      stage.lens.bird=this.before
      stage.lens.cut=true
      this.before.node.hidden=false
      return action==='ages'?undefined:this.before.leave(action)
    }
    await super.leave(action)
  }
}
