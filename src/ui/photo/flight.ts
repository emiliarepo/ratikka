import {roof,type RoofTile} from '../../town/buildings/roofs.js'
import {clamp} from '../../core/route.js'

import {Boom,Fan,Lane,type Clearance} from '../../scene/clearance.js'
import type {GroundMeta,Surface} from '../../town/ground/spatial.js'
import type {WalkInput} from '../../core/stride.js'
import type {Position} from '../../vehicles/saloon/index.js'

export interface FlightInput extends WalkInput {lift?:number; slow?:boolean}
export interface LaunchPose extends Position {tx:number; tz:number}
export interface FlightGround {
  meta:Pick<GroundMeta,'bounds'|'sea'>
  tiles:ReadonlyMap<string,RoofTile>
  surface(x:number,z:number,y?:number):Pick<Surface,'y'|'missing'>&{object?:object}
}

const ease=(a:number,b:number,k:number,dt:number)=>a+(b-a)*-Math.expm1(-k*dt)
const wrap=(a:number)=>Math.atan2(Math.sin(a),Math.cos(a))
const speeds={Slow:2.4,Glide:14,Fast:64}

// Heading is clockwise from north. Separate horizontal travel and gaze so a
// long look down at the city never costs altitude.
export class Flight{
  ground:FlightGround
  speed:keyof typeof speeds
  normal:number; fov:number; zoom:number
  cruise:boolean; sunset:boolean
  heading:number; yaw:number; pitch:number; tilt:number
  x:number; y:number; z:number
  vx=0; vy=0; vz=0
  declare floor?:number
  home:Position
  orbit:Position|null=null
  radius=0; armPitch=0; armYaw=0

  private boom=new Boom()
  private lane=new Lane()
  private fan=new Fan(.04,25)
  private arm?:number

  constructor(p:LaunchPose,ground:FlightGround,fov:number,private readonly clear?:Clearance){
    this.ground=ground
    this.speed='Glide'
    this.normal=fov
    this.fov=this.zoom=fov
    this.cruise=this.sunset=false
    this.heading=this.yaw=Math.atan2(p.tx,-p.tz)
    this.pitch=this.tilt=-.48
    this.x=p.x
    this.z=p.z
    this.y=p.y+20
    this.place(p.x-p.tx*35,p.z-p.tz*35,this.y,true)
    this.home={x:p.x,y:p.y+1.8,z:p.z}
    this.aim(this.home)
    this.pitch=this.tilt
    this.yaw=this.heading
  }
  hover(){
    this.cruise=false
    this.orbit=null
    this.vx=this.vy=this.vz=0
  }
  place(x:number,z:number,y:number,launch=false){
    const {bounds,sea}=this.ground.meta
    if(!bounds||sea===undefined)throw Error("Missing flight bounds or sea level")
    x=clamp(x,bounds[0]+1,bounds[2]-1)
    z=clamp(z,bounds[1]+1,bounds[3]-1)
    // A deck counts from close by, so the eye can pass under a bridge.
    const s=launch?this.ground.surface(x,z):this.ground.surface(x,z,y-.4)
    // Wait at an unloaded cell edge. Streaming follows the actual eye.
    if(!s.missing){
      // An orbit has already drawn its arm in from the walls.
      const top=this.orbit?-Infinity:roof(this.ground.tiles,x,z)+1,deck=s.object?s.y+1.2:-Infinity
      // Stop lateral travel at a wall, but allow a climb out of the street.
      if(!launch&&(x!==this.x||z!==this.z)&&(top>y&&top>this.y||deck>this.y+.3)&&!this.orbit){
        this.y=clamp(y,this.floor??this.y,400)
        return
      }
      this.x=x
      this.z=z
      this.floor=Math.max(Math.max(s.y,sea)+1.2,top)
    }
    this.y=clamp(y,this.floor??this.y,400)
  }
  /** Fly on round poles, trees and wires instead of through them. */
  private glide(x:number,z:number,y:number){
    const p={x,y,z}
    this.clear?.slide(p,2*Math.hypot(x-this.x,z-this.z))
    this.clear?.duck(p)
    this.place(p.x,p.z,p.y)
  }
  look(dx:number,dy:number){
    this.heading+=dx
    this.tilt=clamp(this.tilt-dy,-1.568,this.orbit?-.025:1.45)
  }
  aim(p:Position){
    const dx=p.x-this.x,dz=p.z-this.z
    this.heading=this.yaw+wrap(Math.atan2(dx,-dz)-this.yaw)
    this.tilt=clamp(Math.atan2(p.y-this.y,Math.hypot(dx,dz)),-1.568,1.45)
  }
  centre(){
    this.zoom=this.normal
    if(this.orbit)this.aim(this.orbit)
    else if(Math.hypot(this.x-this.home.x,this.z-this.home.z)<180)this.aim(this.home)
    else this.tilt=-.18
  }
  circle(){
    if(this.orbit){this.hover();return}
    this.hover()
    // Intersect the centre ray with the street, or use the tram when framed.
    const dx=Math.sin(this.yaw),dz=-Math.cos(this.yaw)
    const h=this.home,x=h.x-this.x,z=h.z-this.z,d=x*dx+z*dz
    let at:Position|undefined
    if(d>2&&d<180&&Math.hypot(x*dz-z*dx,h.y-this.y-d*Math.tan(this.pitch))<8&&this.y>h.y)at=h
    else{
      const {sea}=this.ground.meta
      if(sea===undefined)throw Error("Missing flight sea level")
      const slope=Math.tan(Math.min(-.24,this.pitch))
      for(let r=3;r<=220;r+=2){
        const x=this.x+dx*r,z=this.z+dz*r,s=this.ground.surface(x,z)
        if(s.missing)break
        const y=this.y+slope*r,top=roof(this.ground.tiles,x,z)
        if(top>y){
          // Circle the roof in view, or a point in front of the wall.
          const back=Math.max(2,r-4.5)
          at=top<y-2*slope+.5?{x,z,y:top}:{x:this.x+dx*back,z:this.z+dz*back,y}
          break
        }
        at={x,z,y:Math.max(sea,s.y)}
        if(at.y>=this.y+slope*r)break
      }
    }
    if(!at)return
    this.orbit=at
    this.radius=clamp(Math.hypot(at.x-this.x,at.z-this.z,this.y-at.y),3,450)
    this.aim(at)
    this.tilt=Math.min(-.025,this.tilt)
    this.armPitch=this.tilt
    this.armYaw=this.heading
    this.arm=undefined
    this.boom.reset();this.lane.reset()
  }
  step(dt:number,input:FlightInput,reduced=false){
    // Integrate steering and acceleration together at <= 1/120 s per step.
    const n=Math.ceil(dt*120)
    for(let i=0;i<n;i++)this.move(dt/n,input,reduced)
    if(this.orbit&&this.clear&&dt>0)this.shorten(this.orbit,this.clear,dt,reduced)
  }
  // Draw the arm in from walls and roofs, and round poles and trees.
  private shorten(centre:Position,clear:Clearance,dt:number,reduced:boolean){
    const start={x:centre.x,y:centre.y+.6,z:centre.z},cut=reduced||this.arm===undefined
    const at=(turn:number,radius:number)=>{
      const r=radius*Math.cos(this.armPitch),yaw=this.armYaw+turn
      return {x:centre.x-Math.sin(yaw)*r,y:centre.y-radius*Math.sin(this.armPitch),z:centre.z+Math.cos(yaw)*r}
    }
    const step=Math.min(.12,3/this.radius)
    const spare=this.lane.step([0,-.08,.08,-.16,.16,-.26],k=>{
      const radius=Math.max(3,this.radius*(1+k))
      let cost=Math.abs(k)*2
      for(let i=-1;i<5;i++)cost+=clear.crossed(at(i*step,radius),at((i+1)*step,radius),.5)/(1+Math.abs(i)*.4)
      return cost
    },dt,1.8,cut)
    const full=Math.max(3,this.radius*(1+spare))
    // Measured past the lane, so that each direction is asked once per circle.
    const long=this.radius*1.25,key=[centre.x,centre.y,centre.z,this.radius.toFixed(1),this.armPitch.toFixed(2),this.ground.tiles.size].join()
    const views=this.fan.look(this.armYaw,key,yaw=>clear.reach(start,at(yaw-this.armYaw,long)))
    views.push([0,clear.reach(start,at(0,full))])
    this.arm=Math.max(3,this.boom.step(full,views,full*.6,dt,cut,1))
    this.swing(centre)
  }
  private swing(p:Position){
    const arm=this.arm??this.radius,r=arm*Math.cos(this.armPitch)
    this.place(p.x-Math.sin(this.armYaw)*r,p.z+Math.cos(this.armYaw)*r,p.y-arm*Math.sin(this.armPitch))
  }
  move(dt:number,{forward=0,right=0,lift=0,run,slow,turn=0}:FlightInput,reduced:boolean){
    if(forward<0)this.cruise=false
    const speed=slow?speeds.Slow:run?speeds.Fast:speeds[this.speed]
    this.heading+=dt*turn
    if(this.orbit){
      this.heading+=dt*(right*1.1+speed*.016)
      this.look(0,-lift*dt)
      this.radius=clamp(this.radius-forward*speed*dt,3,450)
    }
    this.yaw=reduced?this.heading:ease(this.yaw,this.heading,19,dt)
    this.pitch=reduced?this.tilt:ease(this.pitch,this.tilt,19,dt)
    this.fov=reduced?this.zoom:ease(this.fov,this.zoom,15,dt)
    const dx=Math.sin(this.yaw),dz=-Math.cos(this.yaw)
    if(this.orbit){
      // Start rotating from the current offset while the gaze catches up.
      this.armYaw=reduced?this.heading:ease(this.armYaw,this.heading,19,dt)
      this.armPitch=reduced?this.tilt:ease(this.armPitch,this.tilt,19,dt)
      if(!this.clear)this.swing(this.orbit)
      return
    }
    if(this.cruise)forward=1
    const k=speed/Math.max(1,Math.hypot(forward,right,lift))
    const smooth=(v:number,t:number)=>reduced?t:ease(v,t,forward||right||lift?7:12,dt)
    this.vx=smooth(this.vx,(dx*forward-dz*right)*k)
    this.vz=smooth(this.vz,(dz*forward+dx*right)*k)
    this.vy=smooth(this.vy,lift*k)
    if(Math.hypot(this.vx,this.vy,this.vz)<.0001)return
    this.glide(this.x+this.vx*dt,this.z+this.vz*dt,this.y+this.vy*dt)
  }
}
