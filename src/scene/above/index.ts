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
import {around} from '../hours/window.js'
import {farSight} from '../../town/far/ground.js'
import {FarCity} from './world.js'
import {LowClouds} from './clouds.js'
import {Lights,type Vehicle} from './lights.js'
import {interior} from '../../vehicles/stock.js'
import {unitLength,unitsAt} from '../../vehicles/commuter/coupling.js'
import {ALONG,BOARD,Landing,places,smoother,STEP,wallAt,type Hulk,type Hull} from './landing.js'

export interface AbovePlayer extends BirdPlayer {game:Session;stage:Stage;settings:LensSettings}
type Lens=Parameters<Bird['update']>[0]

/** The way up goes to this height above the street. It is the one of the night film, which ends at `ROOF`, drawn out from the moment when the roofs are below. */
const HIGH=1500,ROOF=330,GROWS=1.9
/** Moments of the way: its end, the one until which the eye still moves with its vehicle, and the one above the roofs where it can wait. */
const TOP=8.4,LOOSE=[1.1,3.2] as const,WAITS=3.3
/** Seconds of the fall to a place beside a vehicle, or into the shoes of somebody who walks. */
const FALL=6.2
/** Seconds of it until the eye sets off for the pane of a vehicle. */
const SETS=4.3
/** Metres around the seat within which another tram or train can come beside it meanwhile, and how long the longest tram is. */
const AFAR=250,TRAM=32
/** Seconds that the pointer rests on a light before its streets are built, and the longest that a fall waits after the click for its shaders and for its streets. */
const RESTS=.3,PATIENT=2.5,PATIENCE=25
/** Metres that a vehicle may be from the place that was built for it. */
const ASTRAY=130
/** The moment of the way below which it hardly comes down any more. */
const CREEPS=.7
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
const NOTHING=new Float32Array()
const wrap=(a:number)=>Math.atan2(Math.sin(a),Math.cos(a))
/** Milliseconds of a picture for what still has to be built: as much of a second on a slow computer as on a fast one. */
const part=(dt:number)=>clamp(dt*330,5,30)

/** The view from above. The camera leaves the seat through the window, rises until the whole city lies below, and falls into any vehicle that somebody points at. The journey goes on all the time. */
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
  /** Seconds in the seat before the cut to the top, with reduced motion. */
  private waited=0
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
  /** The way from beside the vehicle into the seat, and the seconds since the eye has been on it. */
  private landing?:Landing
  private boarded=0
  private hull?:Hull
  /** The vehicle that is built below while the pointer rests on it, how long that has been, and whether somebody wants to go there. */
  private rest?:{id:string;own:boolean;since:number;wanted:boolean;clicked:number}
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
  override hours:{shown:Session;aboard:boolean;inside:boolean;street:number;air:number}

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
    this.hours={shown:game,aboard:inside,inside,street:1,air:0}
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
  /** How the vehicle stands around an eye in it. */
  private hullAt({x,z}:Pick<View,'x'|'z'>):Hull&{along:number}{
    const {game,stage}=this.player,{route,car}=game,middle=route.pose(car.s),along=(x-middle.x)*middle.tx+(z-middle.z)*middle.tz,{tx,tz,...p}=route.pose(car.s+along)
    return {tx,tz,aside:(z-p.z)*tx-(x-p.x)*tz,half:stage.fleet.player.halfWidth,along}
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
    const {stage,game}=this.player,frame=frameOf(this.eye.aspect),{fleet,table,relief,lens}=stage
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
    const hull=this.hullAt(eye)
    return new Way({eye,clearance:lens.clearance,...this.inside&&!this.landing&&fleet.player?{walls:around(fleet.player.group,eye),people:fleet.passengers,side:(dx:number,dz:number)=>wallAt(hull,dx,dz)}:{},...this.landing?{lamps:lens.clearance}:{}},view,ROOF,frame,eye.y-(relief(eye.x,eye.z)??eye.y))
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
    const before=this.live,live=this.live=phase==='fall'||phase==='board'?this.seated(dt):this.carried()
    if(this.landing)this.hull=this.hullAt(live)
    if(phase==='rise')this.rise(dt,before,live)
    else if(phase==='fall')this.fall(dt)
    else if(phase==='board')this.board(dt)
    else this.roam(dt,input)
    if(this.player.stage.lens.bird!==this)return
    const v=this.picture(),boards=this.phase==='board',held=boards?this.landing!.seated(this.boarded):this.landing?0:1-smooth(this.seen/1.2),{eye}=lens
    eye.position.set(v.x,v.y,v.z)
    eye.rotation.set(v.pitch,-v.yaw,0,'YXZ')
    if(held)eye.quaternion.premultiply(new Quaternion().slerp(this.lean,held))
    this.hours.aboard=boards||this.inside&&!this.landing&&!this.way.outside(this.seen)
    // At the pane, where the glass itself goes out of the picture, the tram changes into the one that a passenger sees.
    this.hours.inside=boards?this.landing!.left(this.boarded)<this.landing!.pane:this.hours.aboard
    lens.frame(v.fov,this.crop[0]*held,this.crop[1]*held,this.hours.aboard?.065:this.seen<2?.3:1)
    const far=v.y>60?40000:8000
    if(eye.far!==far){eye.far=far;eye.updateProjectionMatrix()}
    eye.updateMatrixWorld()
    this.show(v,dt)
  }
  /** The seat of a vehicle that the eye has left, as far as it has gone since. */
  private carried():View{
    const {game}=this.player,{x,y,z,tx,tz}=game.pose
    return {x,y,z,yaw:Math.atan2(tx,-tz),pitch:0,fov:0}
  }
  private rise(dt:number,before:View,live:View){
    if(this.player.settings.reduced){
      // Whoever asked for less motion stays in the seat until the city is there, and then sees it from above in one cut.
      this.waited+=dt
      if(!this.far.ready&&this.waited<PATIENCE)return
      this.seen=TOP
      this.phase='aloft'
      return
    }
    // It waits above the roofs for the rest of the city, if that is not there yet.
    const free=this.far.ready||this.seen<WAITS?1:.05
    this.pace+=(free-this.pace)*(1-Math.exp(-dt*3))
    this.seen=Math.min(TOP,this.seen+dt*(this.seen<1?1:this.pace))
    if(before!==this.seat){
      const held=1-smooth((this.seen-LOOSE[0])/(LOOSE[1]-LOOSE[0])),{drag}=this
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
        rest=this.rest={id:goal.id,own:!!goal.own,since:0,wanted:false,clicked:0}
      }
    }
    rest.since+=dt
    const entry=rest.own?undefined:game.traffic.find(({uid})=>uid===rest.id)
    // It has reached its terminus and is gone.
    if(!rest.own&&!entry){this.rest=undefined;stage.fleet.forgo();return}
    if(rest.since<RESTS&&!rest.wanted)return
    const route=entry?stage.routes[entry.key]:game.route,place=entry?route.pose(clamp(entry.s+entry.speed*FALL,0,route.length)):game.walking?game.pose:route.pose(this.soon(FALL)),middle=this.next??this.heart
    if(Math.hypot(place.x-middle.x,place.z-middle.z)>ASTRAY){
      this.next={x:place.x,z:place.z}
      this.arrived=false
    }
    const seat=entry&&game.boards({...entry,arrived:false} as Parameters<Session['follow']>[0]),car=entry&&seat?stage.fleet.foresee(entry.key,seat.number,seat.stock,part(dt)/2):undefined
    const made=!entry||!!car&&stage.hold.ready([car.group])
    if(rest.wanted){
      this.wait+=(1-this.wait)*(1-Math.exp(-dt*2))
      rest.clicked+=dt
      // What its shaders still lack has time on the way down. A street that is not there has not.
      if(this.arrived&&this.open===1&&(made||rest.clicked>PATIENT)||rest.clicked>PATIENCE)this.enter(entry)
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
  /** It sets off gently and comes to rest beside the vehicle, or in the place of whoever walks. */
  private sink(dt:number){
    const from=this.from!,left=this.seen/from.seen
    from.since+=dt
    this.moveStreets(dt)
    // Whoever sits there, and all that only a passenger sees, has its shaders before the eye comes to the pane.
    if(this.landing){const {fleet,hold}=this.player.stage;hold.ready([fleet.player.group,fleet.carriages.group])}
    this.seen=Math.max(0,this.seen-dt*from.seen/FALL*mix(.3,1.6,smooth(from.since/1.2)*Math.min(1,left*3.2+.12)))
  }
  private fall(dt:number){
    if(this.player.settings.reduced){this.land();return}
    this.sink(dt)
    // From here on it hardly comes down any more, and drifts to the pane meanwhile.
    if(this.landing){if(this.seen<CREEPS)this.phase='board'}
    else if(this.seen<=.004)this.land()
  }
  private board(dt:number){
    this.sink(dt)
    this.boarded+=dt
    if(this.boarded>=BOARD)this.land()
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
  /** Where the eye would be on its way down if it had always been on it. The place that it falls to moves on meanwhile. */
  private falling():View{
    const {seen,seat,landing,hull,live}=this,v=this.along(seen),goal=landing&&hull?landing.at(this.boarded,live,hull,frameOf(this.eye.aspect).fov):live
    const x=v.x-seat.x,z=v.z-seat.z,off=wrap(goal.yaw-seat.yaw),turn=off*(1-smooth(seen/3)),c=Math.cos(turn),s=Math.sin(turn)
    // Down there the eye looks where a passenger does.
    const own=1-smooth(seen/1.6)
    v.x=goal.x+x*c-z*s
    v.y+=goal.y-seat.y
    v.z=goal.z+x*s+z*c
    v.yaw+=turn+wrap(off-turn)*own
    v.pitch+=(goal.pitch-seat.pitch)*own
    v.fov+=(goal.fov-seat.fov)*own
    return v
  }
  /** Where the eye is and what it looks at. */
  private picture():View{
    const {seen,seat,drag,aside,from,begun}=this
    if(from&&begun){
      const v=this.falling(),{v:was,seen:top}=from,kept=1-smoother((1-seen/top)*1.5)
      for(const k of ['x','y','z','pitch','fov'] as const)v[k]+=(was[k]-begun[k])*kept
      v.yaw+=wrap(was.yaw-begun.yaw)*kept
      return v
    }
    const v=this.along(seen),x=v.x-seat.x,z=v.z-seat.z,c=Math.cos(drag.turn),s=Math.sin(drag.turn)
    v.x=seat.x+x*c-z*s+drag.x
    v.y+=drag.y
    v.z=seat.z+x*s+z*c+drag.z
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
    if(this.rest?.id!==id)this.rest={id,own,since:0,wanted:false,clicked:0}
    this.rest.wanted=true
    this.aimed=undefined
  }
  /** How far the seat goes in so many seconds, and how far it turns. */
  private after({along}:{along:number},seconds:number){
    const {route,car}=this.player.game,start=route.pose(car.s+along),{x,y,z,tx,tz}=route.pose(this.soon(seconds)+along)
    return {x:x-start.x,y:y-start.y,z:z-start.z,turn:wrap(Math.atan2(tx,-tz)-Math.atan2(start.tx,-start.tz)),tx,tz}
  }
  private later(hull:{along:number}){return Array.from({length:Math.round((BOARD+1)/STEP)+1},(_,i)=>this.after(hull,SETS-1+i*STEP))}
  /** Where the other trams and trains near the seat will be at the moments of `later`. */
  private others({x,z}:View):Hulk[][]{
    const {stage:{routes,table},game}=this.player,near=game.traffic.flatMap(t=>{
      const route=routes[t.key],at=route.pose(t.s)
      if(t.uid===game.controlled||t.uid===game.displaced||Math.hypot(at.x-x,at.z-z)>AFAR)return []
      const train=route.vehicle==='sm5'
      return [{t,route,chart:table.charts[t.key],long:train?unitLength('sm5')/2:TRAM/2,half:train?1.6:1.22}]
    })
    return Array.from({length:Math.round((BOARD+1)/STEP)+1},(_,i)=>near.flatMap(({t,route,chart,long,half})=>{
      let gone=0
      if(!t.parked){
        const local=game.clock-t.offset,now=chart.sample(t.run,local),then=chart.sample(t.run,local+SETS-1+i*STEP)
        if(now.active&&then.active)gone=Math.max(0,then.s-now.s)
      }
      return unitsAt(route,t).flatMap(({s})=>{
        const pieces:Hulk[]=[]
        for(let along=ALONG-long;along<long;along+=2*ALONG){
          const at=s+gone+along
          if(at>0&&at<route.length)pieces.push({...route.pose(at),half})
        }
        return pieces
      })
    }))
  }
  /** Takes the best seat whose way in stays clear of the signs and lamps of a stop. A stop is shorter than a tram. */
  private sit(){
    const {game,stage}=this.player,{seats,freeSeat}=interior(game.stock)
    let best=game.seat,least=Infinity,others:Hulk[][]|undefined
    for(const i of places(game.stock,seats,i=>freeSeat(game.number,i)===i&&!game.boardingSeats.has(i)).slice(0,8)){
      game.seat=i
      stage.lens.reset()
      const seat=this.seated(0),hull=this.hullAt(seat)
      others??=this.others(seat)
      const {glare,struck}=new Landing(seat,hull,{walls:NOTHING,people:[],clearance:stage.lens.clearance,later:this.later(hull),others}),amiss=glare+2*struck
      if(amiss<least-.05){least=amiss;best=i}
      if(!least)break
    }
    game.seat=best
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
    this.boarded=0
    let seat=this.live=this.seated(0)
    if(this.inside){
      const hull=this.hull=this.hullAt(seat),fov=frameOf(this.eye.aspect).fov
      fleet.passengers.length=0
      fleet.addPassengers(fleet.player,game.view==='saloon'?game.seat:null)
      this.landing=new Landing(seat,hull,{walls:around(fleet.player.group,seat),people:fleet.passengers,clearance:lens.clearance,later:this.later(hull),others:this.others(seat)})
      // The way down leads to where it will be.
      const there=this.after(hull,FALL)
      seat=this.landing.at(0,{...seat,x:seat.x+there.x,y:seat.y+there.y,z:seat.z+there.z},there,fov)
    }
    this.seat=seat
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
