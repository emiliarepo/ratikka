import {clamp,mix,smooth} from './route.js'
import {Spring} from './spring.js'
import {waves} from './trackbed.js'
import {runSpeed,walkSpeed,type Horizontal} from './stride.js'

interface Place extends Horizontal {y:number;bearing:number}
/** Height of the floor near a level, or nothing where nobody can stand. */
export type Floor=(x:number,z:number,y:number)=>number|undefined
export interface GaitOptions {
  /** How far the walk has come since the last whole tick, in metres. */
  ahead?:Horizontal
  /** The speed the player asks for. Whoever moves without asking is carried, by a lift or an escalator. */
  velocity?:Horizontal
  floor?:Floor
  /** Somebody who stands still turns to where they look, as they do when they see through their own eyes. */
  look?:boolean
  cut?:boolean
}
/** A shoe in the world. The height is that of the floor under a flat sole. A negative pitch lifts the heel. */
export interface Shoe {x:number;y:number;z:number;yaw:number;pitch:number;swinging:boolean}
interface Foot extends Shoe {
  /** Where it stands or left the ground, and where it will come down. */
  from:{x:number;y:number;z:number;yaw:number;pitch:number}
  start:number
  goal:{x:number;y:number;z:number}
  /** How far a tread or kerb moves the goal along the way. */
  shift:number
  /** How far the shoe is lifted over the edge it passes. */
  clear:number
}

/** From the ankle to the ball of the foot, forward and down. */
const BALL=.12,ANKLE=.083
/** Half the space between the feet of somebody who stands, and the furthest a leg can reach. */
const HIP=.092,REACH=.66
/** Length of the leg above the ankle and height of the hips of the player's figure. */
const LEG=.812,HIPS=.887
/** How much lower the hips are on the way than when standing. A run carries them a little higher. */
const DROP=.045,RUN_DROP=-.015
/** Rates of the springs, per second. */
const TURN=11,CLIMB=22
/** How the upper body swings over the hips: its natural speed in rad/s, its damping, and the share of a start or stop that it is late for. */
const TRUNK=7.4,HOLD=.42,LATE=.16
/** Seconds of running until somebody is out of breath, and until they have it back. */
const PUFF=16,REST=11
const SAMPLES=9
const sides=[-1,1] as const
const wrap=(a:number)=>Math.atan2(Math.sin(a),Math.cos(a))
const damp=(a:number,b:number,k:number,dt:number)=>mix(a,b,-Math.expm1(-k*dt))

/** Metres from one footfall to the next. */
export const stepLength=(speed:number)=>speed<walkSpeed?.8*Math.sqrt(Math.max(speed,.12)/walkSpeed):
  mix(.8,1.75,Math.min(1,(speed-walkSpeed)/(runSpeed-walkSpeed)))

/**
 * How the player's body follows the walk. The head movement, the figure, its feet and
 * the sound of the steps all read this one state, so they always agree.
 *
 * It only looks at where the walk went. It never moves the player or delays the controls.
 */
export class Gait{
  /** Where the player is now, between two ticks of the walk. */
  x=0
  z=0
  /** The floor as the body feels it, with treads and kerbs eased. */
  floor=0
  speed=0
  /** Way the body faces, as a turn to the left. */
  facing=0
  /** Strides since the walk began. The left foot lands on whole numbers and the right one halfway. */
  cycle=0
  /** From standing to walking and from walking to running. */
  effort=0
  run=0
  /** Forward and sideways push in m/s², in the frame of the body. */
  push=0
  side=0
  /** The foot that came down in the last frame, -1 for left and 1 for right. */
  landed:-1|0|1=0
  /** Seconds since the walk began. */
  time=0
  /** Metres that the upper body is off its place over the hips, on the map. It stays back at a start and goes on at a stop. */
  readonly trunk={x:0,z:0}
  /** From 0 to 1 over eight seconds of standing. */
  idle=0
  /** From rested to out of breath, and where the breathing is, as an angle. */
  tired=0
  breath=0
  /** How much a kerb or stair ahead draws the eyes down, from 0 to 1. */
  get wary(){return this.edge.value}
  readonly feet:readonly [Foot,Foot]=[foot(),foot()]
  private vx=0
  private vz=0
  /** Direction of the last movement. */
  private dx=0
  private dz=-1
  private y=0
  private fresh=true
  private aim=0
  private readonly turn=new Spring(TURN)
  private readonly climb=new Spring(CLIMB)
  private tx=0
  private tz=0
  /** The knees take the weight of every step. */
  private readonly knees=new Spring(20)
  private readonly edge=new Spring(7)
  private seen=0
  /** The knees bend for a foot far away or on a lower tread. */
  private readonly crouch=new Spring(24)

  /** Height of the hips against standing upright. */
  get rise(){return this.bounce-this.effort*mix(DROP,RUN_DROP,this.run)-this.crouch.value}
  /** How far the steps lift the body. It is lowest when a foot lands in a walk, and in the middle of a step in a run. */
  get bounce(){return -Math.cos(4*Math.PI*(this.cycle-.15*this.run))*this.effort*mix(.02,.032,this.run)*this.uneven(3)+this.knees.value}
  /** No step is quite like the last one. */
  uneven(of:number){return 1+.2*waves(of,2*this.cycle)}

  reset(){this.fresh=true;this.landed=0}

  advance(p:Place,dt:number,{ahead,velocity,floor,look,cut}:GaitOptions={}){
    const x=p.x+(ahead?.x??0),z=p.z+(ahead?.z??0)
    this.landed=0
    if(this.fresh||cut||!(dt>=0&&dt<=.4)||Math.hypot(x-this.x,z-this.z)>runSpeed*1.6*dt+.15||Math.abs(p.y-this.y)>1.2)return this.place(x,z,p,floor)
    if(!dt)return
    const n=Math.ceil(dt*60-1e-6),h=dt/n,mx=(x-this.x)/n,mz=(z-this.z)/n
    const carried=velocity&&Math.hypot(velocity.x,velocity.z)<.05
    if(carried)this.carry(x-this.x,p.y-this.y,z-this.z)
    else this.y=p.y
    for(let i=0;i<n;i++){
      if(!carried){this.x+=mx;this.z+=mz}
      this.move(carried?0:mx,carried?0:mz,h,p.y,floor,look?-p.bearing:undefined)
    }
    this.x=x;this.z=z
    this.climb.step(this.ramp(floor),dt)
    this.floor=this.climb.value
    this.crouch.step(this.low(),dt)
    this.knees.step(0,dt)
    this.watch(p.y,dt,floor)
  }
  /** Look where the feet will be when the floor changes there. */
  private watch(y:number,dt:number,floor?:Floor){
    const far=.5+this.speed*.4,next=this.speed>.5?floor?.(this.x+this.dx*far,this.z+this.dz*far,y):undefined,step=next===undefined?0:Math.abs(next-y)
    this.seen=step>.07&&step<.42?.3:Math.max(0,this.seen-dt)
    this.edge.step(this.seen?1:0,dt)
  }

  private place(x:number,z:number,p:Place,floor?:Floor){
    Object.assign(this,{x,z,y:p.y,time:0,speed:0,cycle:0,effort:0,run:0,push:0,side:0,vx:0,vz:0,facing:-p.bearing,dx:Math.sin(p.bearing),dz:-Math.cos(p.bearing),fresh:false})
    this.turn.set(this.aim=this.facing)
    this.climb.set(this.ramp(floor))
    this.floor=this.climb.value
    this.crouch.set(0)
    this.knees.set(0)
    this.edge.set(0)
    this.trunk.x=this.trunk.z=this.tx=this.tz=this.tired=this.breath=this.idle=this.seen=0
    for(const [i,f] of this.feet.entries()){
      const rest=this.rest(i)
      Object.assign(f,rest,{y:floor?.(rest.x,rest.z,p.y)??p.y,yaw:this.facing,pitch:0,swinging:false,shift:0})
      Object.assign(f.from,{x:f.x,y:f.y,z:f.z,yaw:f.yaw,pitch:0})
    }
  }
  /** A lift or an escalator takes the whole body along. */
  private carry(dx:number,dy:number,dz:number){
    this.x+=dx;this.y+=dy;this.z+=dz
    this.climb.value+=dy
    for(const f of this.feet)for(const q of [f,f.from,f.goal]){q.x+=dx;q.y+=dy;q.z+=dz}
  }
  private rest(i:number){
    const c=Math.cos(this.facing)*sides[i]*HIP,s=Math.sin(this.facing)*sides[i]*HIP
    return {x:this.x+c,z:this.z-s}
  }

  private move(mx:number,mz:number,dt:number,y:number,floor:Floor|undefined,gaze:number|undefined){
    const moved=Math.hypot(mx,mz),was=this.speed
    this.time+=dt
    const vx=damp(this.vx,mx/dt,30,dt),vz=damp(this.vz,mz/dt,30,dt)
    const ax=(vx-this.vx)/dt,az=(vz-this.vz)/dt,c=Math.cos(this.facing),s=Math.sin(this.facing)
    this.vx=vx;this.vz=vz
    const {trunk}=this
    this.tx-=(ax*LATE+TRUNK*(TRUNK*trunk.x+2*HOLD*this.tx))*dt
    this.tz-=(az*LATE+TRUNK*(TRUNK*trunk.z+2*HOLD*this.tz))*dt
    trunk.x+=this.tx*dt
    trunk.z+=this.tz*dt
    const speed=this.speed=Math.hypot(vx,vz),walking=speed>.25
    this.push=damp(this.push,-ax*s-az*c,12,dt)
    this.side=damp(this.side,ax*c-az*s,12,dt)
    this.effort=damp(this.effort,Math.min(1,speed/1.45),12,dt)
    this.run=damp(this.run,clamp((speed-walkSpeed)/(runSpeed-walkSpeed),0,1),10,dt)
    this.tired=this.run>.4?damp(this.tired,1,1/PUFF,dt):damp(this.tired,0,1/REST,dt)
    this.breath+=mix(1.45,4.3,this.tired)*dt
    this.idle=speed>.05?damp(this.idle,0,8,dt):Math.min(1,this.idle+dt/8)
    if(walking){this.dx=vx/speed;this.dz=vz/speed}
    // The body turns the short way to where it goes.
    const goal=walking?Math.atan2(-vx,-vz):gaze
    if(goal!==undefined)this.aim=this.turn.value+wrap(goal-this.turn.value)
    this.turn.step(this.aim,dt)
    this.facing=this.turn.value

    // Shorter steps up and down, so that each shoe finds a tread.
    const grade=clamp(this.climb.speed/Math.max(speed,.5),-.7,.7)
    const stride=2*stepLength(speed)/(1+.5*Math.abs(grade)),stance=mix(.52,.22,this.run)
    const swinging=this.feet.some(f=>f.swinging)
    if(!swinging){
      if(walking&&was<=.25)this.begin(this.behind(),stance)
      else if(!walking){
        const i=this.astray()
        if(i>=0)this.begin(i,stance)
      }
    }
    // Nobody stops with a foot in the air.
    const last=walking?undefined:this.feet.find(f=>f.swinging),least=last?(1-last.start)*dt/.27:0
    this.cycle+=Math.max(walking?moved/stride:0,least)
    for(const [i,f] of this.feet.entries()){
      const at=(this.cycle+i/2)%1
      if(f.swinging&&at<f.start)this.land(i,f,y,floor)
      else if(!f.swinging&&at>=stance&&at<.94&&walking)this.lift(f,at)
      if(f.swinging)this.swing(i,f,(at-f.start)/(1-f.start),(1-at)*stride+Math.min(.42,stance*stride/2)-mix(.09,.1,this.run)+.15*grade,y,dt,floor)
      else this.stand(i,f,at/stance,dt)
    }
  }

  /** Lift this foot with the body over the other one, in the middle of its step. */
  private begin(i:number,stance:number){
    const start=(1+stance)/2
    this.cycle=Math.ceil(this.cycle)+start-i/2+1e-6
    this.lift(this.feet[i],start)
  }
  private lift(f:Foot,start:number){
    Object.assign(f.from,{x:f.x,y:f.y,z:f.z,yaw:f.yaw,pitch:f.pitch})
    f.swinging=true
    f.start=start
    f.shift=0
    f.clear=0
    f.goal.y=NaN
  }
  /** The foot that has fallen behind starts a walk. */
  private behind(){
    const along=(f:Foot)=>(f.x-this.x)*this.dx+(f.z-this.z)*this.dz
    return along(this.feet[0])<along(this.feet[1])?0:1
  }
  /** The foot that stands worst for somebody who has stopped, or -1. */
  private astray(){
    let worst=1,found=-1
    for(const [i,f] of this.feet.entries()){
      const rest=this.rest(i),off=Math.hypot(f.x-rest.x,f.z-rest.z)/.1+Math.abs(wrap(f.from.yaw-this.facing))/.55
      if(off>worst){worst=off;found=i}
    }
    return found
  }
  private land(i:number,f:Foot,y:number,floor?:Floor){
    // A step down comes harder.
    this.knees.speed-=mix(.2,.34,this.run)*this.effort*this.uneven(5)+1.6*clamp(f.from.y-f.goal.y,0,.2)
    f.x=f.goal.x;f.z=f.goal.z
    f.y=floor?this.under(f,floor(f.x,f.z,y)??y,floor):y
    f.yaw=this.facing
    Object.assign(f.from,{x:f.x,y:f.y,z:f.z,yaw:f.yaw,pitch:0})
    f.swinging=false
    this.landed=sides[i]
  }
  /** A shoe rests on the highest tread below its heel or toe. */
  private under(f:Foot,y:number,floor:Floor,early=0){
    let top=y
    for(const k of [BALL+.04+early,-.05]){
      const h=floor(f.x-Math.sin(this.facing)*k,f.z-Math.cos(this.facing)*k,y)
      if(h!==undefined&&h>top&&h-y<.2)top=h
    }
    return top
  }
  private swing(i:number,f:Foot,u:number,far:number,y:number,dt:number,floor?:Floor){
    const {goal,from}=f,rest=this.rest(i),way=smooth(this.speed/.8)*far
    const x=rest.x+this.dx*way,z=rest.z+this.dz*way
    // Treads: the whole sole wants one height.
    const fx=-Math.sin(this.facing),fz=-Math.cos(this.facing)
    let best=y,cost=Infinity,shift=0
    if(floor)for(const s of [0,.06,-.06,.12,-.12]){
      const [a,b]=[BALL+.04,-.05].map(k=>floor(x+fx*(s+k),z+fz*(s+k),y)),c=Math.abs((a??9)-(b??9))+Math.abs(s)*.1
      if(c<cost-1e-9){cost=c;shift=s;best=Math.max(a??y,b??y)}
      if(cost<.02)break
    }
    const h=Math.min(1,.02+u*.25)
    f.shift=mix(f.shift,shift,h)
    goal.x=x+fx*f.shift;goal.z=z+fz*f.shift
    goal.y=Number.isNaN(goal.y)?best:mix(goal.y,best,.3)
    // The foot leaves with the body, or the leg would be too short for it.
    const e=mix(smooth(u),u,mix(.4,.85,this.run))
    f.x=mix(from.x,goal.x,e);f.z=mix(from.z,goal.z,e)
    // Up first and then over, or over and then down.
    const climb=goal.y>from.y?smooth(u*1.7):smooth(u*2.2-1.2)
    f.y=mix(from.y,goal.y,climb)+mix(.045,mix(.075,.24,this.run),this.effort)*Math.sin(Math.PI*Math.min(1,u)**.75)
    // The edge of a tread between the two is in the way of the heel or the toe, which rise before they reach it.
    if(floor&&Math.abs(goal.y-from.y)>.05)f.clear=damp(f.clear,this.under(f,f.y,floor,.16)-f.y,24,dt)
    else f.clear=damp(f.clear,0,24,dt)
    f.y+=f.clear
    f.yaw=from.yaw+wrap(this.facing-from.yaw)*e
    f.pitch=from.pitch*(1-smooth(u*2))+.24*this.effort*(1-this.run)*smooth(u*2-1)
  }
  private stand(i:number,f:Foot,u:number,dt:number){
    const {from}=f,walking=this.speed>.25
    // The heel lands first, and it comes up before the foot leaves, about the ball of the foot.
    const heel=walking?smooth((u-.5)/.5)*mix(.62,.8,this.run)*this.effort:0
    const toe=walking?.24*this.effort*(1-this.run)*(1-smooth(u/.2)):0
    f.pitch=damp(f.pitch,toe-heel,40,dt)
    const up=Math.max(0,-f.pitch),forward=BALL*(1-Math.cos(up))+ANKLE*Math.sin(up)
    f.x=from.x-Math.sin(from.yaw)*forward
    f.z=from.z-Math.cos(from.yaw)*forward
    f.y=from.y+BALL*Math.sin(up)+ANKLE*(Math.cos(up)-1)
    f.yaw=from.yaw
    // A leg that cannot reach any further takes its shoe along.
    const rest=this.rest(i),dx=f.x-rest.x,dz=f.z-rest.z,far=Math.hypot(dx,dz)
    if(far>REACH){
      const back=REACH/far-1
      for(const q of [f,from]){q.x+=dx*back;q.z+=dz*back}
    }
  }

  private low(){
    const hips=this.floor+HIPS+this.bounce-this.effort*mix(DROP,RUN_DROP,this.run)
    let low=0
    for(const [i,f] of this.feet.entries()){
      if(f.swinging&&(this.cycle+i/2)%1<.85)continue
      const rest=this.rest(i)
      low=Math.max(low,hips-f.y-ANKLE-Math.sqrt(Math.max(.1,LEG**2-(f.x-rest.x)**2-(f.z-rest.z)**2)))
    }
    return low
  }

  /** The floor around the body and a little ahead, so that a stair feels like a ramp and a kerb begins before it is there. */
  private ramp(floor?:Floor){
    if(!floor)return this.y
    const half=.32*(1+clamp((this.speed-walkSpeed)/(runSpeed-walkSpeed),0,1)),lead=this.speed*2/CLIMB
    const at=(k:number,y:number)=>{
      const along=lead+k*2*half/SAMPLES,q=floor(this.x+this.dx*along,this.z+this.dz*along,y)
      return q!==undefined&&Math.abs(q-y)<=.41?q:y
    }
    const middle=at(0,this.y)
    let sum=middle
    for(const way of [-1,1])for(let k=1,y=middle;k<=(SAMPLES-1)/2;k++)sum+=y=at(way*k,y)
    return sum/SAMPLES
  }
}
function foot():Foot{
  return {x:0,y:0,z:0,yaw:0,pitch:0,swinging:false,start:0,shift:0,clear:0,from:{x:0,y:0,z:0,yaw:0,pitch:0},goal:{x:0,y:0,z:0}}
}
