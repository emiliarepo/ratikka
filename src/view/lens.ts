import * as T from 'three'
import {cameraInCar, type makeCar} from './fleet.js'
import {clamp,mix} from '../core/route.js'

import type {Session,JourneyView,TrainView} from '../core/session.js'
import type {Ground} from '../core/spatial.js'
import type {Position} from '../interior/index.js'
import {Passenger} from './passenger.js'
import {HeadBob} from './bob.js'
import type {FlightInput} from '../lento/flight.js'
import type {Bird} from '../lento/index.js'

export interface LensSettings {fov:number; touch:boolean; reduced:boolean}
export interface FreeCamera extends Position {yaw:number; pitch:number; fov?:number}
export type CameraCar=ReturnType<typeof makeCar>
export interface CameraFleet {player:CameraCar|null}
export type CameraGame=Session & {showAvatar?:boolean}

const mobile=globalThis.matchMedia?.('(pointer:coarse)')
const target=new T.Vector3(),desired=new T.Vector3()
const damp=(a:number,b:number,k:number,dt:number)=>mix(a,b,1-Math.exp(-dt*k))
export const titleRear=(seconds:number)=>seconds>=28&&seconds<56
export const cameras:TrainView[]=['cab','saloon','aisle','chase','exterior','front']
export const names:Record<JourneyView|'free',string>={cab:'Driver',saloon:'Window seat',aisle:'Aisle',chase:'Following',exterior:'Trackside',front:'Front window',walk:'On foot',follow:'Over the shoulder',free:'Free camera'}

export class Lens{
  private passenger=new Passenger()
  private bob=new HeadBob()
  eye:T.PerspectiveCamera
  ground:Pick<Ground,'surface'>
  yaw=0; pitch=0; wheel=0
  smoothY:number|null=null
  cut=true
  horizon:boolean
  free:FreeCamera|null
  declare bird:Bird|null|undefined
  lastFov:number
  declare shift?:number
  declare shiftY?:number
  declare w?:number
  declare h?:number
  declare arm?:number

  constructor(camera:T.PerspectiveCamera,ground:Pick<Ground,'surface'>){
    this.eye=camera
    this.ground=ground
    this.horizon=false
    this.free=null
    this.lastFov=0
  }
  reset(){
    this.yaw=this.pitch=this.wheel=0
    this.smoothY=null
    this.cut=true
    this.bob.reset()
  }
  /** Another same-Stage lens has smoothly carried the eye to this
   * real walking foot. Seed only walking height and gait; preserve
   * the pose/view and never damp from the station we boarded at. */
  adoptSharedWalkFloor(foot:Pick<Position,'y'>){
    if(!Number.isFinite(foot.y))return
    this.smoothY=foot.y
    this.bob.reset()
  }
  /** A player who looks or turns during a move owns the view at once. */
  private takeGaze(game:Session){
    const turn=this.passenger.release(),p=game.walking?game.walker:game.standing?game.rider:null
    if(!turn)return
    if(p){p.bearing+=turn.bearing;p.pitch+=turn.pitch}
    else{this.yaw-=turn.bearing;this.pitch+=turn.pitch}
  }
  look(game:Session,dx:number,dy:number){
    if(!this.bird&&!this.free)this.takeGaze(game)
    if(this.bird)return this.bird.look(dx,dy)
    if(this.free){
      this.free.yaw-=dx
      this.free.pitch=clamp(this.free.pitch-dy,-1.57,1.57)
    }else if(game.walking||game.standing){
      const p=game.walking?game.walker:game.rider
      if(!p)throw Error('Missing camera subject')
      p.bearing+=dx
      p.pitch=clamp(p.pitch-dy,-1.48,1.45)
    }else{
      this.yaw-=dx
      this.pitch=clamp(this.pitch-dy,-1.42,1.38)
    }
  }
  zoom(amount:number){
    if(this.bird)return this.bird.scroll(amount)
    this.wheel=clamp(this.wheel+amount*.001,-1,.87)
  }
  choose(game:Session,v:JourneyView){
    if(this.free)this.free=null
    if(game.walking){
      game.view=v==='follow'?'follow':'walk'
    }else if(game.seated&&v==='aisle')game.stand()
    else if(cameras.some(mode=>mode===v))game.view=v
    this.reset()
  }
  next(game:Session){
    if(game.walking)this.choose(game,game.view==='walk'?'follow':'walk')
    else this.choose(game,cameras[(cameras.findIndex(mode=>mode===game.view)+1)%cameras.length])
  }
  frame(fov:number,shift=0,shiftY=0,near=.065){
    // A cabin needs the first few centimetres for the dashboard and window.
    // City views can spend that depth precision on distant masonry instead.
    const c=this.eye,w=innerWidth,h=innerHeight
    const vertical=clamp(fov,28,95)
    if(c.near===near&&this.lastFov===vertical&&this.shift===shift&&this.shiftY===shiftY&&this.w===w&&this.h===h)return
    this.lastFov=vertical
    this.shift=shift;this.shiftY=shiftY;this.w=w;this.h=h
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
    this.frame(small?62:39,small?-.016:-.093,small?.105:-.035)
  }
  walk(g:CameraGame,dt:number,opts:LensSettings){
    const p=g.walker,third=g.view==='follow'
    if(!p)throw Error('Missing walker')
    const eye=this.eye
    if(this.smoothY===null||this.cut)this.smoothY=p.y
    this.smoothY=damp(this.smoothY,p.y,15,dt)
    const height=this.smoothY+1.657
    const gait=this.bob.sample(dt,g.velocity.x,g.velocity.z,p.bearing,opts.reduced,this.cut)
    eye.position.set(p.x,height,p.z)
    eye.rotation.set(p.pitch,-p.bearing,0,'YXZ')
    if(third){
      const stop=clamp(3.8+this.wheel*2.6,1.2,5.2)
      const dir=eye.getWorldDirection(desired)
      let clear=0
      for(let d=.16;d<=stop+.16;d+=.16){
        const x=p.x-dir.x*d,z=p.z-dir.z*d
        const base=this.ground.surface(x,z)
        if((base.blocked&&base.kind!=='water')||base.y>height-dir.y*d-.16)break
        clear=d
      }
      // Respect occluders immediately. Ease back out after passing a post.
      this.arm=this.cut||opts.reduced||this.arm==null?clear:Math.min(clear,damp(this.arm,clear,9,dt))
      clear=this.arm
      eye.position.addScaledVector(dir,-clear)
      eye.position.y+=clear*.207
      eye.rotation.x-=.113
      g.showAvatar=clear>.88
    }else{
      eye.position.x+=gait.side*Math.cos(p.bearing)
      eye.position.y+=gait.y
      eye.position.z+=gait.side*Math.sin(p.bearing)
      eye.rotation.set(p.pitch+gait.pitch,-p.bearing,gait.roll,'YXZ')
    }
    this.frame(opts.fov+(third?gait.fov*.65:this.wheel*19+gait.fov),0,0,third?.35:.14)
  }
  train(g:Session,fleet:CameraFleet,dt:number,opts:LensSettings){
    const cam=this.eye,train=g.train,route=g.route,mode=g.view
    const rev=train.direction===-1,dir=rev?-1:1
    const fov=opts.fov+this.wheel*20
    const portrait=innerWidth<innerHeight
    if(mode==='cab'||mode==='saloon'||mode==='aisle'){
      if(!fleet.player)throw Error('Missing camera car')
      // Moving backwards would pass through the headrest. Raise the eye and
      // tilt toward the LCDs, then offset the frustum to keep the road ahead.
      const touch=opts.touch&&mobile?.matches
      const lift=touch&&mode==='cab'&&g.stock==='x54'?clamp((1-innerWidth/innerHeight)*.78,0,.41):0
      let vertical=fov+(mode==='cab'?0:5)+(portrait?12:0)+lift*46
      if(g.standing||mode==='saloon'&&fleet.player.seats?.[g.seat]){
        vertical=this.passenger.update(cam,g,fleet.player,dt,opts.reduced,vertical,this.yaw,this.pitch,!!touch)
        if(g.standing&&g.rider&&!opts.reduced){
          const gait=this.bob.sample(dt,g.velocity.x,g.velocity.z,g.rider.bearing,opts.reduced,this.cut,.55,false)
          cam.position.addScaledVector(desired.set(gait.side,gait.y,0).applyQuaternion(cam.quaternion),1)
          cam.rotateZ(gait.roll)
          cam.rotateX(gait.pitch)
        }
      }else{
        const turn=rev!==!!train.flip
        cameraInCar(cam,fleet.player,mode,this,turn,g.seat,touch,lift)
        if(mode==='cab')this.passenger.drive(cam,g,fleet.player,turn&&!('cabView' in fleet.player)?fleet.player.sections.length-1:0,dt,opts.reduced)
      }
      this.frame(vertical,0,-lift*.402)
    }else if(mode==='front'){
      const a=route.pose(train.s+dir*(g.stock==='sm5'?38:g.stock==='x34'?13.8:g.stock==='sparakoff'?5.393:g.stock==='valmet'?13.44:16.79))
      cam.position.set(a.x,a.y+2.01,a.z)
      cam.rotation.set(this.pitch-.119+Math.atan(a.grade)*dir,-a.bearing+this.yaw+(rev?Math.PI:0),0,'YXZ')
      this.frame(fov+1,0,0,.4)
    }else{
      const following=mode==='chase'
      const side=following?0:6.7
      const travel=dir*(following?-1:1)
      const distance=g.stock==='sm5'?54:following?30.7:32
      const zoom=Math.exp(this.wheel*.43)
      const a=route.pose(train.s+travel*(10+(distance-10)*Math.cos(this.yaw)*zoom),
        side*Math.cos(this.yaw)+travel*(distance-10)*Math.sin(this.yaw)*zoom)
      const b=route.pose(train.s+dir*(following?3:7))
      const high=clamp((following?6.56:3.64)+this.pitch*18,1.42,28)
      desired.set(a.x,a.y+high,a.z)
      const candidate=this.ground.surface(a.x,a.z)
      if(candidate.blocked&&candidate.kind!=='water'||candidate.y>desired.y-.5){
        const safe=route.pose(train.s+travel*distance*zoom,0)
        desired.set(safe.x,safe.y+Math.max(high,5.1),safe.z)
      }
      target.set(b.x,b.y+1.41,b.z)
      cam.position.lerp(desired,this.cut||opts.reduced?1:1-Math.exp(-18*dt))
      cam.lookAt(target)
      this.frame((following?fov-3:opts.fov-13)+(portrait?11:0),0,0,.5)
    }
    if(!opts.reduced){
      const pulse=Math.sin(g.elapsed*11.713)*.00186*Math.min(1,Math.abs(train.speed)/7)
      cam.position.y+=pulse
    }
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
    if(this.bird)this.bird.update(this,dt,inputs,opts)
    else if(this.free)this.inspect(dt,inputs)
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
