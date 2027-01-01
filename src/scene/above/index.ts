import {Quaternion,Vector2,Vector3,type PerspectiveCamera} from 'three'
import {clamp,mix,mod,smooth} from '../../core/route.js'
import type {Work} from '../../core/works.js'
import {INSIDE} from '../fleet.js'
import {Bird,type BirdPlayer} from '../../ui/photo/index.js'
import {createRoadLight,type RoadLight} from '../../render/trails.js'
import {peak,share} from '../../life/traffic/flow/day.js'
import type {Overlook} from '../../render/weather.js'
import type {Session,SessionTraffic} from '../../travel/session.js'
import type {LensSettings} from '../lens.js'
import type {Stage} from '../stage.js'
import {lanes} from '../hours/roads.js'
import {lightMap,compose,Way,type Frame,type View} from '../hours/way.js'
import {farSight} from '../../town/far/ground.js'
import {FarCity} from './world.js'
import {LowClouds} from './clouds.js'
import {Lights,type Vehicle} from './lights.js'
import {interior} from '../../vehicles/stock.js'
import {places} from './landing.js'

export interface AbovePlayer extends BirdPlayer {game:Session;stage:Stage;settings:LensSettings}
type Lens=Parameters<Bird['update']>[0]

/** The way up goes to this height above the street. It is the one of the night film, which ends at `ROOF`, drawn out from the moment when the roofs are below. */
const HIGH=1500,ROOF=330,GROWS=1.9
/** Moments of the way: its end, and the one above the roofs where it can wait. */
const TOP=8.4,WAITS=3.3
/** Seconds in which the vehicle melts away around the eye, and in which the eye lets go of its journey. */
const MELTS=.7
/** The vehicle is there again at this moment of the way, when the eye is above its roof and looks over it. */
const HOLLOW=1.6
/** Lit snow beside the eye rushes through the picture as light and dark. So the eye looks up at the sky as it leaves, by this angle and
 * between these moments, and it climbs at this pace until the trees are below. `qa.above` counts the flashes of the whole way. */
const SKYWARD=.45,LOOKS_UP=[0,.8] as const,LOOKS_DOWN=[2,4] as const,GENTLY=.7,GENTLE=[.9,1.8] as const
/** It falls at this pace, until the gaze is at the sky again. */
const FALLS=1.9,SLOWS=[1.8,3.4] as const
/** Seconds that the pointer rests on a light before its streets are built, and the longest that a fall waits for them. */
const RESTS=.3,PATIENCE=25
/** Metres that a vehicle may be from the place that was built for it. */
const ASTRAY=130
/** Seconds in which the houses of one place give way to those of another. */
const TURN=.7
/** How fast the eye drifts around the place below while it waits for the city, as an angle in a second. */
const DRIFTS=.075
/** Metres around a vehicle whose streets must stand before the eye goes down between them. */
const NEAR=230
/** From so high the lens is long, and looks down so far. */
const frameOf=(aspect:number):Frame=>aspect<.9?{fov:60,pitch:-.44,aspect}:{fov:46,pitch:-.33,aspect}
/** From high above one sees this many times as far, takes in so much more light of the lamps, and so much of the sun's. */
const OVER={shutter:2.6,iris:.8,dim:.8,ahead:900}
/** Pixels around a light that belong to it, for a mouse and for a finger. */
const REACH=[36,52] as const
/** Pixels around the middle of the picture, for a gamepad and for keys. */
const MIDDLE=130
/** No car drives by itself up there, only as a stream. */
const ROADS=9000
/** Lower than this the lights on a street hide behind the houses, and higher up they glow over the roofs. */
const HIDDEN=[520,1150] as const
const smoother=(x:number)=>{const t=clamp(x,0,1);return t*t*t*(t*(6*t-15)+10)}
const wrap=(a:number)=>Math.atan2(Math.sin(a),Math.cos(a))
/** How much of the way the eye goes in a second at a moment of it, near the street and above. */
const near=(seen:number,pace:number)=>mix(GENTLY,pace,smooth((seen-GENTLE[0])/(GENTLE[1]-GENTLE[0])))
const falls=(seen:number,since:number)=>mix(.3,1,smooth(since/1.2))*mix(near(seen,1),FALLS,smooth((seen-SLOWS[0])/(SLOWS[1]-SLOWS[0])))
/** How the vehicle stands at the seat: how far along its route the seat is from its middle, and how far to the right. */
interface Hull {along:number;aside:number}
/** Milliseconds of a picture for what still has to be built: as much of a second on a slow computer as on a fast one. */
const part=(dt:number)=>clamp(dt*330,5,30)

/** The view from above. The vehicle melts away around the seat, and the camera rises until the whole city lies below. It falls into any vehicle that somebody points at, to where the seat will be, and the vehicle appears around it. The journey goes on all the time. */
export class Above extends Bird {
  private readonly eye:PerspectiveCamera
  private readonly far:FarCity
  private readonly lights:Lights
  private roads?:RoadLight
  private readonly clouds:LowClouds
  private readonly making:Work<void>
  private made=false
  private phase:'rise'|'aloft'|'fall'|'board'='rise'
  /** The moment of the way at which the eye is, counted from the seat. */
  private seen=0
  private pace=0
  private way:Way
  private seat:View
  private inside:boolean
  /** How far the vehicle has carried the eye on since it left, and how far it has turned it. */
  private readonly drag={x:0,y:0,z:0,turn:0}
  private live:View
  private readonly lean=new Quaternion()
  private crop:readonly [number,number]=[0,0]
  /** The picture from which the eye falls. */
  private from?:{v:View;seen:number;since:number}
  private hull?:Hull
  /** The vehicle that is built below while the pointer rests on it, how long that has been, and whether somebody wants to go there. */
  private rest?:{id:string;own:boolean;since:number;wanted:boolean}
  /** Where the streets stand in detail, and how far their hole in the far city is open. */
  private heart:{x:number;z:number}
  private open=1
  private next?:{x:number;z:number}
  private arrived=true
  private wait=0
  private stream=0
  private readonly size=new Vector2()
  private readonly gaze=new Vector3()
  /** What the player has turned and moved up there. */
  private readonly aside={x:0,z:0,yaw:0,pitch:0,near:0}
  private readonly label=document.createElement('p')
  private readonly pointer={x:NaN,y:NaN,downX:0,downY:0,touch:false,at:0}
  /** Hands are on a gamepad or on the keys, so that the middle of the picture points. */
  private steered=false
  private aimed?:Vehicle
  private readonly gone=new AbortController()
  readonly overlook:Overlook={x:0,z:0,sight:1,shutter:1,iris:1,above:0,pools:1,dim:1,arcs:0}
  /** The journey needs no hands meanwhile. A tram without its driver stops. */
  readonly journey:{brake?:number}
  override hours:{shown:Session;aboard:boolean;inside:boolean;street:number;air:number;/** Whether the vehicle of the player is left out of the picture. */hollow:boolean;drawn():void}
  /** The last picture from the seat, or the last one without the vehicle. It fades over the ones after it. */
  private veil?:HTMLCanvasElement
  /** Seconds since it was drawn. */
  private since=0

  constructor(private readonly player:AbovePlayer){
    const {stage,game}=player,{camera:eye}=stage,inside=!game.walking&&INSIDE.includes(game.view)
    super(player,'')
    this.node.classList.add('above')
    this.label.hidden=true
    this.node.append(this.label)
    this.eye=eye
    this.inside=inside
    this.journey=game.mode==='drive'?{brake:.6}:{}
    // Nothing stands still up there: the timetable goes on, and so does the sound of the street.
    game.paused=false
    stage.sound.resume()?.catch(()=>{})
    this.hours={shown:game,aboard:inside,inside,street:1,air:0,hollow:false,drawn:()=>this.keep()}
    this.live=this.seat=this.seated(0)
    this.way=this.wayFrom(this.seat)
    const {x,z}=eye.position
    this.heart={x,z}
    stage.city.overlook({x,z},eye.getWorldDirection(this.gaze),false)
    this.far=new FarCity(stage)
    void this.far.loading.catch((error:unknown)=>console.warn('The far city could not load',error))
    this.lights=new Lights(stage)
    this.clouds=new LowClouds(stage,x,z)
    this.making=this.make()
    const {signal}=this.gone,canvas=stage.display.domElement
    canvas.addEventListener('pointermove',e=>{this.pointAt(e)},{signal})
    canvas.addEventListener('pointerdown',e=>{this.pointAt(e);this.pointer.downX=e.clientX;this.pointer.downY=e.clientY},{signal})
    canvas.addEventListener('pointerup',e=>{
      this.pointAt(e)
      if(Math.hypot(e.clientX-this.pointer.downX,e.clientY-this.pointer.downY)<8)this.pick()
    },{signal})
  }
  private pointAt({clientX,clientY,pointerType}:PointerEvent){
    Object.assign(this.pointer,{x:clientX,y:clientY,touch:pointerType!=='mouse',at:performance.now()})
    this.steered=false
  }
  /** The picture that the player's own seat has now. The tilt of the head and the crop of the picture are kept beside it. */
  private seated(dt:number):View{
    const {stage,game}=this.player,{lens}=stage,{eye}=lens
    if(dt||this.phase==='fall'||this.phase==='board'){
      lens.bird=undefined
      try{lens.update(game,stage.fleet,dt,{...this.player.settings,reduced:false},{})}
      finally{lens.bird=this}
    }
    const gaze=eye.getWorldDirection(this.gaze),yaw=Math.atan2(gaze.x,-gaze.z),pitch=Math.asin(clamp(gaze.y,-1,1)),{x,y,z}=eye.position,view=eye.view?.enabled?eye.view:undefined
    this.lean.copy(eye.quaternion).multiply(new Quaternion().setFromEuler(eye.rotation.clone().set(pitch,-yaw,0,'YXZ')).invert())
    this.crop=view?[view.offsetX/view.fullWidth,view.offsetY/view.fullHeight]:[0,0]
    return {x,y,z,yaw,pitch,fov:eye.fov}
  }
  private hullAt({x,z}:Pick<View,'x'|'z'>):Hull{
    const {route,car}=this.player.game,middle=route.pose(car.s),along=(x-middle.x)*middle.tx+(z-middle.z)*middle.tz,{tx,tz,...p}=route.pose(car.s+along)
    return {along,aside:(z-p.z)*tx-(x-p.x)*tz}
  }
  /** Where the vehicle of the player will be on its route in so many seconds. */
  private soon(seconds:number){
    const {game,stage}=this.player,{ride,route,car,train}=game
    if(game.mode!=='ride'||!ride)return car.s
    const chart=stage.table.charts[game.key],local=game.clock-ride.offset,now=chart.sample(ride.run,local),then=chart.sample(ride.run,local+seconds)
    return clamp(car.s+(now.active&&then.active?Math.max(0,then.s-now.s):train.speed*seconds),0,route.length)
  }
  /** The way from a seat to the top. `yaw` is the direction of the view from there, or the best one is found. */
  private wayFrom(eye:View,yaw?:number){
    const {stage,game}=this.player,frame=frameOf(this.eye.aspect),{table,relief,lens}=stage
    let view={yaw:yaw??eye.yaw,back:ROOF*1.3/Math.tan(frame.fov*Math.PI/360-frame.pitch)}
    if(yaw===undefined){
      const lines:number[]=[],day=mod(Math.floor(game.clock/86400),7)
      for(const [key,{points,length}] of Object.entries(table.routes)){
        const runs=table.runs[key][day].length,each=Math.max(1,Math.round(160*(points.length-1)/length))
        if(runs)for(let i=0;i<points.length;i+=each)lines.push(points.x(i),points.z(i),runs)
      }
      const {x,z}=stage.sky.u.sunDir.value,flat=Math.hypot(x,z)||1
      view=compose(eye,{light:lightMap(new Float32Array(lines)),own:()=>0,sea:(x,z)=>(relief(x,z)??1)<=.05,glow:{x:x/flat,z:z/flat}},ROOF,frame)
    }
    return new Way({eye,clearance:lens.clearance,...yaw===undefined?{}:{lamps:lens.clearance}},view,ROOF,frame,eye.y-(relief(eye.x,eye.z)??eye.y))
  }
  /** Where the way is at a moment, as if its vehicle stood still. */
  private along(t:number):View{
    const v=this.way.at(Math.min(t,TOP)),{seat}=this,grown=Math.exp(Math.log(HIGH/ROOF)*smoother((t-GROWS)/(TOP-GROWS)))
    v.x=seat.x+(v.x-seat.x)*grown
    v.y=seat.y+(v.y-seat.y)*grown
    v.z=seat.z+(v.z-seat.z)*grown
    return v
  }
  private *make():Work<void>{
    const {stage}=this.player,{x,z}=this.heart,net=stage.life.traffic?.flow.net
    if(!net)return
    yield
    this.roads=createRoadLight(lanes(net,x,z,stage.level.compact?3600:ROADS,stage.relief),stage.sky.u,[ROADS*1.3,ROADS*1.6],HIDDEN)
    yield
    stage.scene.add(this.roads.mesh)
  }
  private get inMotion(){return this.phase!=='aloft'||!!this.rest?.wanted}
  override get sky(){return null}
  override look(dx:number,dy:number){
    if(this.inMotion)return
    // A mouse that turns the view has just moved. A stick has not.
    if(performance.now()-this.pointer.at>200)this.steered=true
    this.aside.yaw+=dx*.6
    this.aside.pitch=clamp(this.aside.pitch-dy*.6,-.9,.28)
  }
  override scroll(delta:number){if(!this.inMotion)this.aside.near=clamp(this.aside.near-delta*.0015,0,1)}
  override update(lens:Lens,dt:number,input:Parameters<Bird['update']>[2]){
    const {phase}=this
    // The seat goes on through the streets, and the eye is still held by it at first.
    if(phase==='rise'&&this.inside&&!this.veil&&!this.since)return this.leaves(dt)
    const before=this.live,live=this.live=phase==='fall'||phase==='board'?this.seated(dt):this.carried()
    if(this.hull)this.hull=this.hullAt(live)
    if(phase==='rise')this.rise(dt,before,live)
    else if(phase==='fall')this.fall(dt)
    else if(phase==='board')return this.board(dt)
    else this.roam(dt,input)
    if(this.player.stage.lens.bird!==this)return
    const v=this.picture(),held=1-smooth(this.seen/1.2),{eye}=lens
    eye.position.set(v.x,v.y,v.z)
    eye.rotation.set(v.pitch,-v.yaw,0,'YXZ')
    if(held)eye.quaternion.premultiply(new Quaternion().slerp(this.lean,held))
    this.hours.aboard=this.hours.inside=false
    this.hours.hollow=this.inside&&this.seen<HOLLOW
    lens.frame(v.fov,this.crop[0]*held,this.crop[1]*held,this.seen<2?.3:1)
    const far=v.y>60?40000:8000
    if(eye.far!==far){eye.far=far;eye.updateProjectionMatrix()}
    eye.updateMatrixWorld()
    this.show(v,dt)
  }
  /** One more picture from the seat, where it is by now. */
  private leaves(dt:number){
    const {seat,drag}=this,now=this.seated(dt)
    Object.assign(drag,{x:now.x-seat.x,y:now.y-seat.y,z:now.z-seat.z,turn:wrap(now.yaw-seat.yaw)})
    this.live=this.carried()
    this.sits(now)
  }
  private sits({fov}:View){
    const {crop,eye}=this
    this.player.stage.lens.frame(fov,crop[0],crop[1],.065)
    eye.updateMatrixWorld()
  }
  /** Keeps the last picture before the vehicle goes or comes as soon as it is drawn, since a canvas forgets it with the next one. */
  private keep(){
    const {phase}=this,comes=phase==='fall'&&!this.seen
    if(this.veil||!this.inside||!comes&&(phase!=='rise'||this.since))return
    const {domElement:picture}=this.player.stage.display,veil=this.veil=document.createElement('canvas')
    veil.width=picture.width
    veil.height=picture.height
    veil.getContext('2d')?.drawImage(picture,0,0)
    veil.style.cssText='position:fixed;inset:0;width:100%;height:100%;pointer-events:none'
    this.node.prepend(veil)
    this.since=0
    if(comes)this.phase='board'
  }
  /** The kept picture melts away. */
  private melt(dt:number){
    this.since+=dt
    const {veil}=this
    if(!veil)return
    veil.style.opacity=String(1-smooth(this.since/MELTS))
    if(this.since<MELTS)return
    veil.remove()
    this.veil=undefined
  }
  /** The seat of a vehicle that the eye has left, as far as it has gone since. */
  private carried():View{
    const {game}=this.player,{x,y,z,tx,tz}=game.pose
    return {x,y,z,yaw:Math.atan2(tx,-tz),pitch:0,fov:0}
  }
  private rise(dt:number,before:View,live:View){
    // It waits above the roofs for the rest of the city, if that is not there yet.
    const free=this.far.ready||this.seen<WAITS?1:.05
    this.pace+=(free-this.pace)*(1-Math.exp(-dt*3))
    this.seen=Math.min(TOP,this.seen+dt*(this.seen<1?1:this.pace)*near(this.seen,1))
    this.melt(dt)
    if(before!==this.seat){
      const held=1-smooth(this.since/MELTS),{drag}=this
      for(const k of ['x','y','z'] as const)drag[k]+=(live[k]-before[k])*held
      drag.turn+=wrap(live.yaw-before.yaw)*held
    }
    // Nothing ever stands still: a wait is a slow look around.
    if(this.seen>=WAITS&&!this.far.ready)this.wait+=(1-this.wait)*(1-Math.exp(-dt*2))
    else this.wait*=Math.exp(-dt*2)
    this.drag.turn+=DRIFTS*this.wait*dt
    if(this.seen>=TOP)this.phase='aloft'
  }
  /** Builds the streets and the car that the pointer rests on, so that nobody waits after the click. */
  private ready(dt:number){
    const {stage,game}=this.player,{aimed}=this,goal=aimed&&(aimed.entry||aimed.own)?aimed:undefined
    let {rest}=this
    if(!rest?.wanted){
      if(!goal)return
      if(rest?.id!==goal.id){
        if(this.next)this.next=undefined
        rest=this.rest={id:goal.id,own:!!goal.own,since:0,wanted:false}
      }
    }
    rest.since+=dt
    const entry=rest.own?undefined:game.traffic.find(({uid})=>uid===rest.id)
    // It has reached its terminus and is gone.
    if(!rest.own&&!entry){this.rest=undefined;stage.fleet.forgo();return}
    if(rest.since<RESTS&&!rest.wanted)return
    const route=entry?stage.routes[entry.key]:game.route,place=entry?route.pose(clamp(entry.s+entry.speed*this.lasts(this.seen),0,route.length)):game.walking?game.pose:route.pose(this.soon(this.lasts(this.seen))),middle=this.next??this.heart
    if(Math.hypot(place.x-middle.x,place.z-middle.z)>ASTRAY){
      this.next={x:place.x,z:place.z}
      this.arrived=false
    }
    const seat=entry&&game.boards({...entry,arrived:false} as Parameters<Session['follow']>[0]),car=entry&&seat?stage.fleet.foresee(entry.key,seat.number,seat.stock,part(dt)/2):undefined
    const made=!entry||!!car&&stage.hold.ready([car.group])
    if(rest.wanted){
      this.wait+=(1-this.wait)*(1-Math.exp(-dt*2))
      if(made&&this.arrived&&this.open===1||rest.since>PATIENCE)this.enter(entry)
    }
  }
  private roam(dt:number,{forward=0,right=0,lift=0,turn=0,run}:Parameters<Bird['update']>[2]){
    if(!this.rest?.wanted)this.wait*=Math.exp(-dt*2)
    // Nothing ever stands still: whoever waits for a place looks around slowly.
    this.drag.turn+=DRIFTS*this.wait*dt
    this.moveStreets(dt)
    this.ready(dt)
    if(this.inMotion)return
    const {aside}=this,v=this.picture(),pace=(run?2.2:1)*.32*v.y*dt,sx=Math.sin(v.yaw),sz=-Math.cos(v.yaw)
    if(forward||right||turn)this.steered=true
    aside.x+=(sx*forward-sz*right)*pace
    aside.z+=(sz*forward+sx*right)*pace
    aside.yaw+=turn*dt*.5
    aside.near=clamp(aside.near-lift*dt*.3,0,1)
  }
  /** Seconds that a fall still takes. */
  private lasts(seen:number,since=0){
    let t=0
    while(seen>0){
      const pace=falls(seen,since+t),step=Math.min(1/30,seen/pace)
      seen=step<1/30?0:seen-step*pace
      t+=step
    }
    return t
  }
  /** It sets off gently and comes down slowly between the houses, to the seat or to the eyes of somebody who walks. */
  private fall(dt:number){
    const from=this.from!
    from.since+=dt
    this.moveStreets(dt)
    // Whoever sits there, and all that only a passenger sees, has its shaders before it appears.
    if(this.hull){const {fleet,hold}=this.player.stage;hold.ready([fleet.player.group,fleet.carriages.group])}
    this.seen=Math.max(0,this.seen-dt*falls(this.seen,from.since))
    if(!this.seen&&!this.inside)this.land()
  }
  /** The vehicle appears around the eye, which sits in it by now. */
  private board(dt:number){
    this.moveStreets(dt)
    Object.assign(this.hours,{aboard:true,inside:true,hollow:false})
    this.sits(this.live)
    this.show(this.live,dt)
    this.melt(dt)
    if(!this.veil)this.land()
  }
  /** The hole in the far city closes at the old place and opens at the new one, house by house, while the eye is high. */
  private moveStreets(dt:number){
    const {stage}=this.player,{city}=stage,{next}=this,share=part(dt)
    if(next){
      this.open=Math.max(0,this.open-dt/TURN)
      if(this.open)return
      this.heart=next
      this.next=undefined
      city.overlook(next,undefined,false)
    }
    city.process(share,true)
    city.raiseSkyline(share)
    const near=[...city.desired.values()].filter(({distance})=>distance<NEAR)
    if(!this.arrived&&near.length&&near.every(({key})=>city.active.has(key)||city.failed.has(key))){
      this.arrived=true
    }
    if(this.arrived)this.open=Math.min(1,this.open+dt/TURN)
  }
  /** Where the seat will be when the eye gets there. The eye falls to a place that stands still, also if the vehicle still goes. */
  private goal():View{
    const {hull,live,from,seen}=this
    if(!hull)return live
    const {route,car}=this.player.game,now=route.pose(car.s+hull.along),then=route.pose(this.soon(this.lasts(seen,from?.since))+hull.along)
    return {...live,x:then.x-then.tz*hull.aside,y:live.y+then.y-now.y,z:then.z+then.tx*hull.aside,yaw:live.yaw+wrap(Math.atan2(then.tx,-then.tz)-Math.atan2(now.tx,-now.tz))}
  }
  /** Where the eye would be on its way down if it had always been on it. */
  private falling():View{
    const {seen,seat}=this,v=this.along(seen),goal=this.goal()
    const x=v.x-seat.x,z=v.z-seat.z,off=wrap(goal.yaw-seat.yaw),turn=off*(1-smooth(seen/3)),c=Math.cos(turn),s=Math.sin(turn)
    // Down there the eye looks where a passenger does.
    const own=1-smooth(seen/1.6)
    v.x=goal.x+x*c-z*s
    v.y+=goal.y-seat.y
    v.z=goal.z+x*s+z*c
    v.yaw+=turn+wrap(off-turn)*own
    v.pitch+=(goal.pitch-seat.pitch)*own
    v.fov+=(goal.fov-seat.fov)*own
    return this.skyward(v)
  }
  /** Near the street the gaze is at the sky. */
  private skyward(v:View){
    const {seen}=this,up=smoother((seen-LOOKS_UP[0])/(LOOKS_UP[1]-LOOKS_UP[0]))*(1-smoother((seen-LOOKS_DOWN[0])/(LOOKS_DOWN[1]-LOOKS_DOWN[0])))
    v.pitch+=(SKYWARD-v.pitch)*up
    return v
  }
  /** Where the eye is and what it looks at. */
  private picture():View{
    const {seen,seat,drag,aside,from,begun}=this
    if(from&&begun){
      const v=this.falling(),{v:was,seen:top}=from,kept=1-smoother((1-seen/(top||1))*1.5)
      for(const k of ['x','y','z','pitch','fov'] as const)v[k]+=(was[k]-begun[k])*kept
      v.yaw+=wrap(was.yaw-begun.yaw)*kept
      return v
    }
    const v=this.along(seen),x=v.x-seat.x,z=v.z-seat.z,c=Math.cos(drag.turn),s=Math.sin(drag.turn)
    v.x=seat.x+x*c-z*s+drag.x
    v.y+=drag.y
    v.z=seat.z+x*s+z*c+drag.z
    this.skyward(v)
    v.yaw+=drag.turn+aside.yaw
    v.pitch+=aside.pitch
    v.x+=aside.x
    v.z+=aside.z
    const down=aside.near*.75,sx=Math.sin(v.yaw),sz=-Math.cos(v.yaw)
    v.x+=sx*down*v.y*1.6
    v.z+=sz*down*v.y*1.6
    v.y=mix(v.y,220,aside.near**.5*.9)
    return v
  }
  /** Where it would have been when it set off. */
  private begun?:View
  private show(v:View,dt:number){
    const {stage,game}=this.player,{overlook:over}=this,{y:high}=stage.display.getDrawingBufferSize(this.size),ground=v.y-(stage.relief(v.x,v.z)??0),up=smooth((ground-25)/150),climbed=smooth(Math.log(Math.max(1,ground/60))/Math.log(HIGH/60)),night=stage.sky.u.night.value
    over.x=v.x+Math.sin(v.yaw)*OVER.ahead*up
    over.z=v.z-Math.cos(v.yaw)*OVER.ahead*up
    over.sight=mix(1,farSight(stage.sky.u.haze.value*over.sight),climbed)
    over.shutter=mix(1,OVER.shutter,up)
    over.iris=mix(1,OVER.iris,up)
    over.dim=mix(1,OVER.dim,up*night)
    over.above=up
    over.calm=up*night
    over.lifted=up
    const reach=Math.min(stage.city.horizon.reach,1300)*smooth(this.open)
    this.far.slice=part(dt)
    this.far.show(this.eye,high,this.heart,reach,up,night)
    stage.city.standIn(!this.far.group.visible)
    this.lights.update(this.eye,high,up)
    this.clouds.show(this.eye,up,dt)
    // The street fades away below, and the wind and the hum of the city are left.
    this.hours.air=smooth((ground-12)/260)
    this.hours.street=mix((1-clamp(ground/110,0,1))**2,.5,this.hours.air)
    const until=performance.now()+5
    while(!this.made&&performance.now()<until)this.made=!!this.making.next().done
    this.stream+=14*dt
    this.roads?.show(this.eye,high,Math.max(.0011,up*.8),this.stream,share(game.clock)/peak)
    if(this.phase==='rise')stage.city.raiseSkyline(part(dt))
    this.name()
  }
  /** Says which vehicle the pointer is at. */
  private name(){
    const {pointer,label,eye,steered}=this,aims=this.phase==='aloft'&&!this.rest?.wanted&&(steered||Number.isFinite(pointer.x))
    const found=!aims?undefined:steered?this.lights.at(eye,0,0,innerWidth,innerHeight,MIDDLE):this.lights.at(eye,pointer.x/innerWidth*2-1,1-pointer.y/innerHeight*2,innerWidth,innerHeight,REACH[pointer.touch?1:0])
    this.aimed=found?.vehicle
    label.hidden=!found
    if(!found)return
    const {line,next,late}=found.vehicle,minutes=Math.round(late/60),text=[line,next,minutes>0?minutes+' min late':''].filter(Boolean).join('  ')
    if(label.textContent!==text)label.textContent=text
    label.style.transform=`translate(${Math.round(found.x+14)}px,${Math.round(found.y-30)}px)`
  }
  private pick(){
    const {aimed}=this
    if(this.phase==='aloft'&&aimed&&(aimed.entry||aimed.own))this.want(aimed.id,!!aimed.own)
  }
  /** Falls into this vehicle, or into the one that the player came from, as soon as its streets stand. */
  private want(id:string,own:boolean){
    if(this.rest?.wanted)return
    if(this.rest?.id!==id)this.rest={id,own,since:0,wanted:false}
    this.rest.wanted=true
    this.aimed=undefined
  }
  /** Takes the best of the free seats. */
  private sit(){
    const {game}=this.player,{seats,freeSeat}=interior(game.stock)
    game.seat=places(game.stock,seats,i=>freeSeat(game.number,i)===i)[0]??game.seat
  }
  private enter(entry?:SessionTraffic){
    if(this.from)return
    const {stage,game}=this.player,{fleet,lens}=stage,v=this.picture()
    this.label.hidden=true
    this.phase='fall'
    if(entry){
      game.follow({...entry,arrived:false} as Parameters<Session['follow']>[0],'saloon')
      game.refresh()
      fleet.setRoute(game.key,game.number,game.stock)
      const {car}=game
      fleet.player.pose(car.s,car,stage.ctx)
      this.sit()
      lens.reset()
    }
    this.inside=!game.walking&&INSIDE.includes(game.view)
    this.veil?.remove()
    this.veil=undefined
    this.live=this.seated(0)
    this.hull=this.inside?this.hullAt(this.live):undefined
    const seat=this.seat=this.goal()
    this.way=this.wayFrom(seat,v.yaw)
    this.begun=this.falling()
    this.from={v,seen:this.seen,since:0}
  }
  private tidy(){
    const {stage}=this.player,{eye}=this
    this.gone.abort()
    stage.fleet.forgo()
    this.far.dispose()
    this.lights.dispose()
    this.clouds.dispose()
    if(this.roads){stage.scene.remove(this.roads.mesh);this.roads.dispose()}
    stage.city.standIn(true)
    stage.city.overlook()
    eye.far=8000
    eye.updateProjectionMatrix()
    this.node.remove()
    stage.lens.bird=null
    this.app.hidden=this.wasHidden
  }
  /** The eye is in its seat, and this very picture goes on from the last one. */
  private land(){
    this.tidy()
    const {stage,game,hud}=this.player
    stage.lens.update(game,stage.fleet,0,this.player.settings,{})
    stage.lens.cut=false
    hud.refresh()
  }
  override action(a:string):void|Promise<void>{
    if(a==='pause'||a==='trip')return this.leave(a)
    if(a==='bird'||a==='escape'||a==='reset'){if(this.phase==='aloft')this.want('own',true);else this.enter()}
    else if(a==='doors'||a==='transfer'||a==='cruise')this.pick()
  }
  override async leave(action:string){
    const {stage}=this.player
    this.tidy()
    stage.lens.cut=true
    this.app.stale=true
    if(action==='pause'||action==='trip')this.app.open(action)
  }
}
