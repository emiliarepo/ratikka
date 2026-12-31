import {contains} from '../town/ground/spatial.js'
import {isTrain,trains} from '../vehicles/train-type.js'
import * as T from 'three'
import {cameraInCar, type makeCar} from './fleet.js'
import type {Car as MetroCar} from './metro-fleet.js'
import {clamp,mix,smooth,type Pose} from '../core/route.js'

import type {Session,JourneyView,TrainView} from '../travel/session.js'
import type {MetroJourney} from '../travel/metro/journey.js'
import {bodyEye,saloonEye} from '../vehicles/saloon/camera.js'
import {cabSight} from '../vehicles/m300/desk.js'
import {saloonFor} from '../vehicles/m300/saloon.js'
import {driverView,sights} from '../vehicles/desk/sight.js'
import type {Position,Rider} from '../vehicles/saloon/index.js'
import {Passenger} from './passenger.js'
import {Boom,Clearance,Corridor,Lane,type ClearGround,type View} from './clearance.js'
import {headBob,type BobOffset} from './bob.js'
import {Gait,type Floor} from '../core/gait.js'
import {glide} from '../core/glide.js'
import {driver,seated,standing} from '../core/balance.js'
import {Head} from './head.js'
import {Spring} from '../core/spring.js'
import {box,type Box} from '../town/buildings/roofs.js'
import {interior,isScenery} from '../vehicles/stock.js'
import type {FlightInput} from '../ui/photo/flight.js'
import type {Bird} from '../ui/photo/index.js'
import type {SkyTime} from '../render/weather.js'

export interface LensSettings {fov:number; touch:boolean; reduced:boolean}
export interface FreeCamera extends Position {yaw:number; pitch:number; fov?:number}
export type CameraCar=ReturnType<typeof makeCar>
export interface CameraFleet {player:CameraCar|null}
export type CameraGame=Session & {showAvatar?:boolean}
/** Films a ride from places of its own. */
export interface Operator {
  /** The light for this camera only. The journey and the settings keep theirs. */
  sky?:Pick<SkyTime,'hour'|'season'|'weather'>|null
  /** Put the camera somewhere, or answer false for the usual view. */
  place(lens:Pick<Lens,'eye'|'frame'>,dt:number):boolean
}
type Range=readonly [lo:number,hi:number]
/** How far the player can look up and down and zoom. */
interface Limits {foot:Range;seat:Range;wheel:Range}
const streetLimits:Limits={foot:[-1.48,1.45],seat:[-1.42,1.38],wheel:[-1,.87]}
const metroLimits:Limits={foot:[-1.34,1.34],seat:[-1.24,1.24],wheel:[-Math.log(2),Math.log(4/3)]}
/** Whoever turns the camera: the person on foot, else the rider in the aisle, else the eye of the seat or cab. */
interface Subject {walking:boolean;standing:boolean;walker?:Rider|null;rider?:Rider|null}
type Polygon=readonly (readonly [number,number])[]
type Way=readonly [from:T.Vector3,to:T.Vector3]
export type MetroView='cab'|'saloon'|'exterior'
/** The Metro as its lens sees it. */
export interface MetroGame extends Subject {journey:MetroJourney;view:MetroView}

const mobile=globalThis.matchMedia?.('(pointer:coarse)')
const target=new T.Vector3(),desired=new T.Vector3(),eyes=new T.Vector3(),before=new T.Vector3()
const from=new T.Vector3(),probe=new T.Vector3(),bend={} as Pose
const shoulders=[0,-.45,.45,-.9,.9]
/** Metres beside the track where the outside eye may ride, the best first: next to the car, or behind it with the wire above and to its left. */
const verges=[6.7,5.7,4.8,3.8,0,7.7,8.7],trails=[2.4,1.7,1,.4,3.1]
/** How far the horizon goes down in an upright picture from outside, in heights of the picture. The houses have more to show than the ground, and
 * the controls lie on the lowest part. */
const sink=()=>innerWidth<innerHeight?-.09:0
/** From the middle of a tram or train to just before its front. */
const nose=(stock:Session['stock'])=>isTrain(stock)?trains[stock].half+.4:stock==='x34'?13.8:stock==='sparakoff'?5.393:stock==='valmet'?13.44:16.79
/** Metres from the middle of a vehicle for the outside eye, `chase` or not: where it stands, the place that it turns around, and where it looks. An upright
 * picture counts them from the nearer end, so that a short tram and a long train look equally large. */
const orbit=(stock:Session['stock'],chase:boolean)=>{
  if(innerWidth>=innerHeight)return {stand:isTrain(stock)?trains[stock].half+16.4:chase?30.7:32,round:10,aim:chase?-3:7}
  const end=nose(stock)
  return {stand:end+9.5,round:end-6.8,aim:end-(chase?10:3.5)}
}
const glances=[-.7,-.5,-.35,-.2,-.1,0,.1,.2,.35,.5,.7]
const damp=(a:number,b:number,k:number,dt:number)=>mix(a,b,1-Math.exp(-dt*k))
export const titleRear=(seconds:number)=>seconds>=28&&seconds<56
export const cameras:TrainView[]=['cab','saloon','aisle','chase','exterior','front']

export class Lens{
  private passenger=new Passenger()
  /** How the player walks. The figure, its feet and the sound of its steps read it too. */
  readonly gait=new Gait()
  private readonly head=new Head(seated)
  /** Metres that the outside camera has fallen behind a car that pulls away. It comes closer to one that brakes. */
  private readonly drag=new Spring(2.6)
  eye:T.PerspectiveCamera
  ground:ClearGround
  readonly clearance:Clearance
  private boom=new Boom()
  private lane=new Lane()
  private corridor=new Corridor()
  private rise=0
  /** How long the way has been too narrow for an eye beside the vehicle, up to a quarter of a second. */
  private tight=0
  private ahead=false
  yaw=0; pitch=0; wheel=0
  cut=true
  /** From the eyes of somebody on foot to the camera behind them, from 0 to 1. */
  private back?:number
  /** How far the camera behind somebody on foot stays back while they set off, turn or stop. */
  private trail=new T.Vector3()
  horizon:boolean
  free:FreeCamera|null
  declare bird:Bird|null|undefined
  operator?:Operator

  private readonly floor:Floor=(x,z,y)=>{
    const q=this.ground.surface(x,z,y)
    return q.blocked?undefined:q.y
  }

  constructor(camera:T.PerspectiveCamera,ground:ClearGround,private limits=streetLimits){
    this.eye=camera
    this.ground=ground
    this.clearance=new Clearance(ground)
    this.horizon=false
    this.free=null
  }
  reset(){
    this.yaw=this.pitch=this.wheel=0
    this.cut=true
    this.back=undefined
    this.boom.reset();this.lane.reset()
    this.gait.reset()
  }
  /** Another view at once, without the walk from the old one to the new. */
  cutTo(game:Session,view:TrainView){
    this.passenger.clear()
    game.view=view
    this.reset()
  }
  /** A lens for the Metro, on the camera of the street. */
  static metro(camera:T.PerspectiveCamera,ground:ClearGround){return new Lens(camera,ground,metroLimits)}
  /** A player who looks or turns during a move owns the view at once. */
  private takeGaze(game:Subject){
    const turn=this.passenger.release(),p=game.walking?game.walker:game.standing?game.rider:null
    if(!turn)return
    if(p){p.bearing+=turn.bearing;p.pitch+=turn.pitch}
    else{this.yaw-=turn.bearing;this.pitch+=turn.pitch}
  }
  look(game:Subject,dx:number,dy:number){
    if(!this.bird&&!this.free)this.takeGaze(game)
    if(this.bird)return this.bird.look(dx,dy)
    if(this.free){
      this.free.yaw-=dx
      this.free.pitch=clamp(this.free.pitch-dy,-1.57,1.57)
    }else if(game.walking||game.standing){
      const p=game.walking?game.walker:game.rider
      if(!p)throw Error('Missing camera subject')
      p.bearing+=dx
      p.pitch=clamp(p.pitch-dy,...this.limits.foot)
    }else{
      this.yaw-=dx
      this.pitch=clamp(this.pitch-dy,...this.limits.seat)
    }
  }
  zoom(amount:number){
    if(this.bird)return this.bird.scroll(amount)
    this.wheel=clamp(this.wheel+amount*.001,...this.limits.wheel)
  }
  choose(game:Session,v:JourneyView){
    if(game.work&&v!=='chase'&&v!=='front'&&v!=='exterior')v='chase'
    if(this.free)this.free=null
    if(game.walking){
      game.view=v==='follow'?'follow':'walk'
      // The camera glides between the eyes and the place behind them, and the walk goes on.
      if(this.back!==undefined&&!this.cut)return
    }else if(game.seated&&v==='aisle')game.stand()
    else if(cameras.some(mode=>mode===v)){
      game.view=v
      game.lookAhead()
    }
    this.reset()
  }
  next(game:Session){
    if(game.walking)this.choose(game,game.view==='walk'?'follow':'walk')
    else this.choose(game,cameras[(cameras.findIndex(mode=>mode===game.view)+1)%cameras.length])
  }
  frame(fov:number,shift=0,shiftY=0,near=.065,range:Range=[28,95]){
    // A cabin needs the first few centimetres for the dashboard and window.
    // City views can spend that depth precision on distant masonry instead.
    const c=this.eye,w=innerWidth,h=innerHeight
    const vertical=clamp(fov,...range),view=c.view?.enabled?c.view:undefined
    // The street and the Metro each have a lens on this camera, so compare with what the camera has now.
    const placed=shift||shiftY?view?.offsetX===shift*w&&view.offsetY===shiftY*h&&view.fullWidth===w&&view.fullHeight===h:!view
    if(placed&&c.near===near&&c.fov===vertical&&c.aspect===w/h)return
    c.fov=vertical;c.aspect=w/h;c.near=near
    if(shift||shiftY)c.setViewOffset(w,h,shift*w,shiftY*h,w,h)
    else c.clearViewOffset()
    c.updateProjectionMatrix()
  }
  // An uninterrupted tracking move. Small differences in truck speed and
  // camera height reveal the stay cables and the island skyline in parallax.
  title(g:Session,t:number,motion:boolean){
    const k=motion?t%28:0,small=innerWidth<innerHeight
    const r=g.route,s=g.train.s
    if(motion&&t>=28){
      // Stay within the same streamed span. Look along the deck from
      // behind the car, then out across the water from high overhead.
      const high=!titleRear(t)
      const eye=r.pose(s+(high?26:-49),high?60+8*Math.sin(k*.11):-19)
      const aim=r.pose(s+(high?(small?2:-5):7),0)
      this.eye.position.set(eye.x,eye.y+(high?44+k*.43:6.7+Math.sin(k*.12)*2),eye.z)
      this.eye.lookAt(aim.x,aim.y+(high?1:4),aim.z)
      this.frame(small?61:high?34:38,small?-.016:-.093,small?.105:-.035)
      return
    }
    const a=r.pose(s+(small?46:41)+Math.sin(k*.081)*5,(small?20:22)+4.8*Math.sin(.109*k))
    const b=r.pose(s-3,0)
    this.eye.position.set(a.x,a.y+8.35+2.35*Math.sin(.114*k),a.z)
    this.eye.lookAt(b.x,b.y+4.4,b.z)
    // Match the centred cover crop of the opening still, even on a wider or narrower display.
    const aspect=innerWidth/innerHeight,photo=small?720/1560:1440/810
    const crop=1-smooth(k/5),x=1+crop*Math.max(0,photo/aspect-1),y=1+crop*Math.max(0,aspect/photo-1)
    const fov=2*Math.atan(Math.tan((small?62:39)*Math.PI/360)/y)*180/Math.PI
    this.frame(fov,(small?-.016:-.093)*x,(small?.105:-.035)*y,.065,[1,95])
  }
  /** Look through the eyes of a person who walks. */
  private stride(p:Rider,height:number,bob:BobOffset){
    const {x,z,floor}=this.gait
    const c=Math.cos(p.bearing),s=Math.sin(p.bearing)
    this.eye.position.set(x+bob.side*c+bob.ahead*s,floor+height+bob.y,z+bob.side*s-bob.ahead*c)
    this.eye.rotation.set(p.pitch+bob.pitch,-p.bearing,bob.roll,'YXZ')
  }
  /** Draw the Metro view and name it. The platform camera of `exterior` stands beside the train at a stop. */
  metro(g:MetroGame,own:MetroCar|undefined,dt:number,paused:boolean,opts:Omit<LensSettings,'touch'>):MetroView|'platform'{
    const j=g.journey,stock=own?.model.geometry.stock,aspect=innerWidth/innerHeight
    const wide=opts.fov+(aspect<.82?10:0),zoom=Math.exp(this.wheel)
    if(j.walking){
      const p=j.person,contact=j.mappedWalk?.contact
      const floor:Floor|undefined=contact&&((x,z,y)=>contact.floor([p.x,y,p.z],x,z))
      this.gait.advance(p,paused?0:dt,{velocity:j.walkVelocity,floor,look:true})
      const bob=headBob(this.gait,p.bearing,opts.reduced)
      this.stride(p,1.66,bob)
      this.frame((wide+bob.fov)*zoom,0,sink(),.14,[32,105])
      return 'platform'
    }
    this.gait.reset()
    let view:MetroView=g.standing&&own&&j.train?'saloon':g.view
    const stop=j.train&&view==='exterior'?j.route.stops.find(stop=>Math.abs(stop.s-j.train!.s)<46):undefined
    if(own&&j.train){
      const room=saloonFor(stock),{driverEye,passengerEye,sections}=own.model,at=j.settling
      const lift=(eye=room.walkEye)=>eye-room.walkEye
      if(view==='exterior'&&!stop)view='cab'
      if(g.standing&&g.rider)saloonEye(this.eye,own.model,room,room.standing(g.rider),lift(j.crossing?.eye))
      else if(stop){
        const p=j.route.pose(stop.s+43),side=stop.side==='left'?1:-1,offset=side===1?5.25:-4.68
        this.eye.position.set(p.x+offset*p.tz,p.y+2.81,p.z-offset*p.tx)
        this.eye.rotation.set(this.pitch-.07,Math.atan2(p.tx+side*.38*p.tz,p.tz-side*.38*p.tx)+this.yaw,0,'YXZ')
      }else if(view==='cab'&&g.view==='cab'&&at)
        // Only the place moves. The driver's view is already there.
        saloonEye(this.eye,own.model,room,{...room.standing(at.rider),yaw:this.yaw,pitch:driverEye.pitch+this.pitch},lift(at.movement.eye))
      else{
        const from=view==='cab'?driverEye:passengerEye
        bodyEye(this.eye,sections[0].group,from.position,from.yaw+this.yaw,from.pitch+this.pitch,true)
      }
    }
    if(own?.springs&&j.train&&view!=='exterior'&&!opts.reduced)
      this.head.ride(this.eye,own.model.sections,own.springs,view==='cab'?driver:g.standing?standing:seated,true)
    else this.head.leave()
    // The instruments stay in the picture. The view widens for them as the driver sits down.
    const cab=view==='cab',seen=cab?driverView(aspect,Math.max(opts.fov,cabSight.least),sights[stock??'M300']):undefined
    const sat=1-(j.settling?.movement.left??0)
    if(seen){
      this.eye.position.y+=seen.lift*sat
      this.eye.translateZ(seen.back*sat)
      this.eye.rotateX(-seen.tilt*sat)
    }
    this.frame((seen?mix(wide,seen.fov,sat):wide)*zoom,0,view==='exterior'?sink():(seen?.shift??0)*sat,view==='exterior'?.4:.065,[32,cab?cabSight.most:105])
    return view
  }
  walk(g:CameraGame,dt:number,opts:LensSettings){
    const p=g.walker,third=g.view==='follow'
    if(!p)throw Error('Missing walker')
    const {eye,gait}=this
    gait.advance(p,dt,{ahead:g.ahead,velocity:g.aside?.active?undefined:g.velocity,floor:this.floor,look:!third,cut:this.cut})
    const bike=g.bicycle,seat=bike?1.68-bike.drop*.94:1.657
    const height=gait.floor+seat,bob=bike?{
      y:opts.reduced?0:bike.shake+.007*bike.effort*Math.sin(2*bike.crank),
      side:opts.reduced?0:bike.lean*.38+.014*bike.effort*Math.sin(bike.crank),ahead:0,pitch:0,
      roll:opts.reduced?0:-bike.lean*.18,fov:opts.reduced?0:Math.min(7,bike.speed*.84)
    }:headBob(gait,p.bearing,opts.reduced)
    this.back=this.cut||opts.reduced||this.back===undefined?Number(third):clamp(this.back+(third?dt:-dt)/(glide*.6),0,1)
    if(this.back!==Number(third))this.wheel=damp(this.wheel,0,12,dt)
    this.stride(p,seat,bob)
    if(!this.back){
      g.showAvatar=false
      if(bike){
        eye.position.x-=.33*Math.sin(bike.heading)
        eye.position.z+=.33*Math.cos(bike.heading)
        eye.rotation.y-=bike.bar*.24
        eye.rotateX(-.12)
      }
      this.boom.reset();this.lane.reset()
      this.trail.set(0,0,0)
    }else{
      const own=eyes.copy(eye.position),pitch=eye.rotation.x,roll=eye.rotation.z,back=smooth(this.back)
      eye.rotation.set(p.pitch,-p.bearing,0,'YXZ')
      const full=clamp(3.8+this.wheel*2.6,1.2,5.2),cut=this.cut||opts.reduced
      const dir=eye.getWorldDirection(desired)
      from.set(gait.x,height,gait.z)
      if(cut)this.trail.set(0,0,0)
      else this.trail.lerp(before.set(g.velocity.x*.09,0,g.velocity.z*.09),-Math.expm1(-6*dt))
      const pivot=before.copy(from).sub(this.trail),apart=this.trail.length()
      if(apart>.01)from.lerp(pivot,Math.min(1,Math.max(0,this.clearance.reach(from,pivot)-.05)/apart))
      // Behind the walker, turned by `lead` and moved over by `aside`.
      const behind=(lead:number,aside:number)=>{
        const c=Math.cos(lead),s=Math.sin(lead),x=-dir.x*c+dir.z*s,z=-dir.z*c-dir.x*s
        return probe.set(from.x+x*full-z*aside,height+(.207-dir.y)*full,from.z+z*full+x*aside)
      }
      const bodies=this.trams(g,p)
      const aside=this.lane.step(shoulders,at=>{
        const to=behind(0,at)
        return Math.abs(at)*.25+this.clearance.crossed(from,to,.28)+.4*Math.max(0,full-this.clearance.reach(from,to,bodies))
      },dt,5,cut)
      const long=behind(0,aside).distanceTo(from)
      const views=glances.map((lead):View=>[lead,this.clearance.reach(from,behind(lead,aside))])
      // Kerbs come up in steps and a tram can arrive, so the arm eases in for them.
      views.push([1e-3,Math.min(this.open(from,behind(0,aside),p.y),this.clearance.reach(from,behind(0,aside),bodies))])
      // A tram that comes past from behind is seen a moment before it is there.
      const soon=this.trams(g,p,.4)
      if(soon.length)views.push([1e-3,this.clearance.reach(from,behind(0,aside),soon)])
      // So is a corner that the walk itself leads to.
      if(gait.speed>.3)for(const t of [.15,.35]){
        const to=behind(0,aside),x=g.velocity.x*t,z=g.velocity.z*t
        to.x+=x;to.z+=z
        views.push([1e-3,this.clearance.reach(before.set(from.x+x,from.y,from.z+z),to)])
      }
      const arm=this.boom.step(long,views,2.5,dt,cut)
      eye.position.copy(from).lerp(behind(0,aside),arm/long)
      eye.rotation.x-=.113
      // A short arm looks further down, so that the feet stay in the picture.
      const lens=Math.atan((1+2*sink())*Math.tan(opts.fov*Math.PI/360))-.05
      const feet=(d:number)=>Math.atan((1.66+(.207-dir.y)*d)/d)-lens
      const down=Math.max(0,feet(Math.max(arm,.5))-Math.max(0,feet(full)))
      eye.rotation.x-=Math.min(.5,down)*smooth((arm-.9)/.5)
      if(back<1){
        eye.position.lerpVectors(own,eye.position,back)
        eye.rotation.x=mix(pitch,eye.rotation.x,back)
        eye.rotation.z=roll*(1-back)
      }
      g.showAvatar=arm*back>(g.showAvatar===false?1:.85)
    }
    if(!third){
      const {lean}=opts.reduced||!g.aside?{lean:0}:g.aside.stumble
      eye.position.y-=.09*lean
      eye.rotation.x-=.13*lean
      eye.rotation.z+=.05*lean
    }
    this.frame(opts.fov+(third?bob.fov*.65:this.wheel*19+bob.fov),0,sink(),this.back===1?.35:.14)
  }
  train(g:Session,fleet:CameraFleet,dt:number,opts:LensSettings){
    const cam=this.eye,train=g.train,route=g.route,mode=g.view
    const rev=train.direction===-1,dir=rev?-1:1
    const fov=opts.fov+this.wheel*20
    const portrait=innerWidth<innerHeight
    if(mode==='cab'||mode==='saloon'||mode==='aisle'){
      if(!fleet.player)throw Error('Missing camera car')
      const touch=opts.touch&&mobile?.matches
      const seen=mode==='cab'?driverView(innerWidth/innerHeight,opts.fov,sights[g.stock]):undefined
      let vertical=seen?seen.fov+this.wheel*20:fov+5+(portrait?12:0)
      if(g.standing||mode==='saloon'&&fleet.player.seats?.[g.seat]){
        vertical=this.passenger.update(cam,g,fleet.player,dt,opts.reduced,vertical,this.yaw,this.pitch,!!touch)
        if(g.standing&&g.rider&&!opts.reduced){
          this.gait.advance({...g.rider,y:0},dt,{ahead:g.ahead,cut:this.cut,look:true})
          const bob=headBob(this.gait,g.rider.bearing,false,.55,false)
          cam.position.add(desired.set(bob.side,bob.y,-bob.ahead).applyQuaternion(cam.quaternion))
          cam.rotateZ(bob.roll)
          cam.rotateX(bob.pitch)
        }
      }else{
        const turn=rev!==!!train.flip
        cameraInCar(cam,fleet.player,mode,this,turn,g.seat,touch)
        if(seen){
          cam.position.y+=seen.lift
          cam.translateZ(seen.back)
          cam.rotateX(-seen.tilt)
        }
        if(mode==='cab')this.passenger.drive(cam,g,fleet.player,turn&&!('cabView' in fleet.player)?fleet.player.sections.length-1:0,dt,opts.reduced)
      }
      if(opts.reduced)this.head.leave()
      else{
        if(mode==='cab')this.head.lead(cam,s=>route.run(s,bend),train.s,train.speed,dt,this.yaw)
        this.head.ride(cam,fleet.player.sections,fleet.player.springs,mode==='cab'?driver:g.standing?standing:seated)
      }
      this.frame(vertical,0,seen?.shift)
    }else if(mode==='front'){
      const a=route.pose(g.car.s+dir*nose(g.stock))
      cam.position.set(a.x,a.y+2.01,a.z)
      cam.rotation.set(this.pitch-.119+Math.atan(a.grade)*dir,-a.bearing+this.yaw+(rev?Math.PI:0),0,'YXZ')
      if(fleet.player&&!opts.reduced)fleet.player.springs.carry(rev!==!!train.flip?fleet.player.sections.length-1:0,cam,.5)
      this.frame(fov+1,0,sink(),.4)
    }else{
      const following=mode==='chase'
      const lanes=following?trails:verges,side=lanes[0],widest=following?3.9:9.5
      const travel=dir*(following?-1:1)
      const {stand,round,aim}=orbit(g.stock,following)
      const zoom=Math.exp(this.wheel*.43),cut=this.cut||opts.reduced
      const c=Math.cos(this.yaw),turn=travel*(stand-round)*Math.sin(this.yaw)*zoom
      if(cut)this.drag.set(0)
      else this.drag.step((fleet.player?.springs.car.forward??0)*(train.flip?-.5:.5),dt)
      const at=train.s+travel*(round+(stand-round)*c*zoom)-this.drag.value
      const b=route.pose(train.s+travel*aim)
      const high=clamp((following?4.7:3.64)*(portrait?.8:1)+this.pitch*18,1.42,28)
      // The space over the track is always free, so the arm reaches out from there.
      const over=(lead:number)=>{
        const p=route.pose(at+lead)
        return from.set(p.x,p.y+high,p.z)
      }
      const beside=(lead:number,lateral:number)=>{
        const p=route.pose(at+lead,lateral*c+turn)
        return probe.set(p.x,p.y+high,p.z)
      }
      this.corridor.look(at,[route.key,mode,dir].join(),[this.ground.tiles?.size,this.yaw.toFixed(1),zoom.toFixed(1),high.toFixed(0)].join(),this.cut,s=>{
        const p=route.pose(s),above=this.ground.surface(p.x,p.z)
        const roof=above.y>p.y+2.5&&!above.missing?clamp(above.y-p.y-1.4,2.2,4.2):Infinity
        let free=this.clearance.reach(over(s-at),beside(s-at,widest))
        // Below a roof the eye cannot rise over a wall or a bank, so it stays in front of them.
        if(roof<Infinity){
          const [near,here,far]=[-1,0,1].map(l=>[over(s-at+l).clone(),beside(s-at+l,widest).clone()] as const)
          free=Math.min(free,this.between(here,[near,far],p.y,p.y+Math.min(high,roof)))
        }
        return {free,roof,
          posts:lanes.map(l=>{
            // A wall draws the eye in, so look where it really stands.
            const lateral=Math.max(0,Math.min(l,free-.6))
            return this.clearance.crossed(beside(s-at-1.5,lateral).clone(),beside(s-at+1.5,lateral),.6)
          })}
      })
      // Trackside, drift clear of the masts and trees along the next stretch.
      target.set(b.x,b.y+1.41,b.z)
      let parked:Polygon[]|undefined
      // Whether a standing vehicle is between the eye and the front of the own one, now or a little later.
      const hidden=(l:number)=>(parked??=this.parked(g,beside(0,0))).some(ring=>[0,12,24].some(ahead=>[0,.2,.4,.6].some(t=>[l-.5,l+.5].some(r=>{
        const {x,z}=beside(ahead*dir+t*(train.s+7*dir-at),r*(1-t))
        return contains(x,z,ring)
      }))))
      const verge=this.lane.step(lanes,l=>Math.abs(l-side)*.12+Math.max(0,l-this.corridor.width+.7)*.6+(this.corridor.posts[lanes.indexOf(l)]??0)+
        .6*this.clearance.crossed(target,beside(0,l),0)+
        (hidden(l)?3:0)+
        .8*this.clearance.crossed(beside(0,this.lane.value??side).clone(),beside(14*dir,l),.4),dt,1.8,cut)
      const long=beside(0,verge).distanceTo(over(0))
      const arm=long>.1?this.boom.step(long,this.corridor.views,.35,dt,cut,.6):0
      desired.copy(over(0))
      if(long>.1)desired.lerp(beside(0,verge),arm/long)
      desired.y+=this.headroom(b.y,desired,high,dt,cut)
      const ease=this.passOver(g,at-train.s,long>.1?(verge*c+turn)*arm/long:0,travel,dt)
      target.set(b.x,b.y+1.41,b.z)
      cam.position.lerp(desired,cut?1:ease)
      cam.lookAt(target)
      this.frame((following?fov-3:opts.fov-13)+(portrait?5:0),0,sink(),.5)
    }
  }
  /** Turning takes the outside eye across the track. It goes over the vehicle there. Below a roof it stays beside it, or before it where there is no room. */
  private passOver({stock,route,train}:Session,lead:number,lateral:number,travel:number,dt:number){
    const {roof,width}=this.corridor,long=nose(stock),aside=Math.abs(lateral),near=Math.abs(lead)<long+2
    // The free width is measured a little at a time, so one narrow reading says nothing yet.
    this.tight=clamp(this.tight+(width<2.6?4:-4)*(this.cut?1:dt),0,1)
    if(this.tight===0||this.tight===1)this.ahead=this.tight===1
    const p=route.pose(train.s+lead)
    if(roof===Infinity){
      if(aside<3.2&&near)desired.y=mix(desired.y,Math.max(desired.y,p.y+(isTrain(stock)?5:4.3)),smooth((3.2-aside)/1.2)*clamp((long+2-Math.abs(lead))/2,0,1))
      return this.ease(dt)
    }
    if(aside<2.3&&near){
      const q=this.ahead?route.pose(train.s+travel*(long+3),lateral):route.pose(train.s+lead,(lateral<0?-1:1)*2.3)
      desired.set(q.x,desired.y,q.z)
    }
    // Cut to the other side rather than glide through the seats.
    const x=mix(this.eye.position.x,desired.x,this.ease(dt))-p.x,z=mix(this.eye.position.z,desired.z,this.ease(dt))-p.z
    return Math.abs(z*p.tx-x*p.tz)<1.9&&Math.abs(lead+x*p.tx+z*p.tz)<long?1:this.ease(dt)
  }
  private ease(dt:number){return 1-Math.exp(-18*dt)}
  /** Trams and trains that stand near the outside eye. Those that pass by are gone too soon to make way for. */
  private parked(g:Session,p:Position):Polygon[]{
    return g.others.flatMap(t=>{
      const route=g.routes[t.key]
      if(t.uid===g.controlled||isScenery(t.stock)||Math.abs(t.speed??0)>.5||!route||route.beyond(t.s,p.x,p.z,100))return []
      const {x,y,z}=route.pose(t.s)
      if(Math.abs(y-p.y)>8||Math.hypot(x-p.x,z-p.z)>100)return []
      return interior(t.stock).outline(route,t,{x,z},1).map(({ring})=>ring)
    })
  }
  /** Trams near the walker, where they are now or a moment later. */
  private trams(g:Session,p:Position,after=0):Box[]{
    const list:Box[]=[]
    for(const t of g.others??[])if(!isScenery(t.stock))for(const {y,ring} of interior(t.stock).outline(g.routes[t.key],after?{...t,s:t.s+(t.speed??0)*after}:t,p,6))
      if(Math.abs(y-p.y)<3)list.push(box(ring,[],y+3.7))
    return list
  }
  /** Length of the way back from the walker before ground or a wall. A post is too thin to count. */
  private open(a:T.Vector3,b:T.Vector3,floor:number){
    const long=a.distanceTo(b),n=Math.ceil(long/.3)
    let wall=0
    for(let i=1;i<=n;i++){
      const t=i/n,q=this.ground.surface(mix(a.x,b.x,t),mix(a.z,b.z,t),floor)
      if(q.y>mix(a.y,b.y,t)-.2)return (i-1)*long/n
      if(!q.blocked||q.kind==='water')wall=0
      else if(++wall===3||i===n)return (i-wall)*long/n
    }
    return long
  }
  /** Length of the way out before a bank as high as the eye or a wall. The lining of a tunnel is thin, but unlike a pillar it goes on. */
  private between([a,b]:Way,beside:readonly Way[],floor:number,eye:number){
    const long=Math.hypot(b.x-a.x,b.z-a.z),n=Math.ceil(long/.3)
    const at=([a,b]:Way,i:number)=>this.ground.surface(mix(a.x,b.x,i/n),mix(a.z,b.z,i/n),floor)
    for(let i=1;i<=n;i++){
      const q=at([a,b],i)
      if(q.y>eye-.2||q.blocked&&beside.every(way=>[i,i-1,i+1].some(k=>at(way,k).blocked)))return (i-1)*long/n
    }
    return Infinity
  }
  /** How far the eye must move up from rising ground or down from a bridge or tunnel over the track. */
  private headroom(rail:number,eye:T.Vector3,high:number,dt:number,cut:boolean){
    const {roof}=this.corridor
    let goal=Math.min(0,roof-high)
    if(roof===Infinity){
      const own=this.ground.surface(eye.x,eye.z,rail)
      if(own.kind!=='water'&&!own.missing)goal=Math.max(0,own.y+1.1-eye.y)
    }
    return this.rise=cut?goal:mix(this.rise,goal,-Math.expm1(-5*dt))
  }
  fly(state?:FreeCamera|null){
    const c=this.eye
    if(!state){
      const rot=new T.Euler().setFromQuaternion(c.quaternion,'YXZ')
      this.free={...c.position,yaw:rot.y,pitch:rot.x,fov:c.fov}
    }else this.free={...state}
    this.reset()
  }
  inspect(dt:number,input:FlightInput){
    const c=this.eye,p=this.free
    if(!p)throw Error('Missing free camera')
    c.rotation.set(p.pitch,p.yaw,0,'YXZ')
    const pace=(input.run?44:input.slow?1.7:9)*dt
    const delta=desired.set(input.right||0,0,-(input.forward||0)).applyQuaternion(c.quaternion)
    delta.y+=input.lift||0
    if(delta.lengthSq()>1)delta.normalize()
    p.x+=delta.x*pace;p.y+=delta.y*pace;p.z+=delta.z*pace
    c.position.set(p.x,p.y,p.z)
    this.frame((p.fov||60)+this.wheel*24,0,0,.5)
  }
  update(game:CameraGame,fleet:CameraFleet,dt:number,opts:LensSettings,inputs:FlightInput,menuTime=0){
    if(this.bird||this.free||game.mode==='menu'||!(game.view==='walk'||game.standing||game.view==='saloon'||game.view==='cab'))
      this.passenger.clear()
    else if(inputs.turn)this.takeGaze(game)
    if(this.bird){
      const {hours}=this.bird
      if(hours?.riding)this.train(hours.shown,fleet,dt,opts)
      this.bird.update(this,dt,inputs,opts)
    }
    else if(this.free)this.inspect(dt,inputs)
    else if(this.operator?.place(this,dt)){}
    else if(game.mode==='menu')this.title(game,menuTime,!opts.reduced)
    else if(game.walking){
      this.walk(game,dt,opts)
      if(game.view==='walk'&&fleet.player)
        this.frame(this.passenger.update(this.eye,game,fleet.player,dt,opts.reduced,this.eye.fov))
    }
    else this.train(game,fleet,dt,opts)
    this.cut=false
    this.eye.updateMatrixWorld()
  }
}
