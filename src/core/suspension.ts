import {approach,clamp,mix} from './route.js'
import type {Flaw,Trackbed,Unevenness} from './trackbed.js'

/** How far a body is from where the track alone would put it: metres up and to the right, and turns as in a scene, nose up, to the left and leaning left. */
export interface Offset {
  up:number;right:number;pitch:number;yaw:number;roll:number
  /** What a knock from the wheels adds for a moment, up and to the left. */
  hop:number;rock:number
}
/** One wheelset that ran over a hard place in the last step. */
export interface Jolt {
  kind:Flaw
  /** Counted from the front of the car. */
  bogie:number
  /** The front or rear wheels of that bogie. */
  axle:0|1
  /** Metres ahead of the middle of the car. */
  along:number
  /** Speed at which the wheels are thrown up, in m/s. A weld at 30 km/h gives .04 and the frog of a set of points .2. */
  force:number
  /** The rail that it is in: -1 left, 1 right, 0 both, seen from the driver. */
  rail:number
  /** Seconds since the step began. */
  after:number
}
export interface CarSpec {
  /** From the front: length of each body and how far its middle is ahead of the middle of the car. */
  bodies:readonly {length:number;at:number}[]
  /** Bogies from the front, ahead of the middle of the car. One at a joint carries both bodies. */
  bogies:readonly number[]
  /** Half the distance between the wheelsets of a bogie. */
  axle:number
  /** Radians that a body leans out for each m/s² to the side. */
  lean:number
  /** How high the weight sits over the springs, in metres. It lifts the nose of a car that pulls away. */
  weight:number
  /** Share of the push to the side that the tilt of the track leaves in a bend. */
  felt:number
  /** Share of a knock that goes through the springs and shakes the frame of the body. */
  hard:number
  /** How often a body swings in a second: up and down, from side to side, and leaning over. */
  heave:number
  sway:number
  roll:number
  /** The most that the tilt of the track leans a body into a bend, in radians. Streets have none. */
  cant:number
  /** Share of a sway that the head of the driver does not go along with, so that the desk moves in the picture. */
  aloof:number
  /** How much the floor trembles, in m/s² for each m/s, and the metres between the lumps in the rail that it answers. */
  tremble:number
  lumps:number
}
export interface Travel {
  /** Place of the middle of the car on the route and which way its first cab looks. */
  s:number
  facing:1|-1
  /** Along the route, so negative on the way back. */
  speed:number
  /** What the driver asks of the car, along the route. Without it the car follows a timetable, and the push comes from its speed. */
  acceleration?:number
}
/** The path under the bodies. A route is one. */
export interface Path {run(s:number):{curvature:number;grade:number}}
/** Somebody or something that stands on a floor, and feels how it is pushed: m/s² forward, right and up, and rad/s² to the left. */
export interface Load {body:number;along:number;high:number;push(dt:number,forward:number,right:number,up:number,tilt:number):void}

/** Seconds on the track before a car appears on it. */
const COMING=2
const STEP=1/120,TAU=2*Math.PI,GRAVITY=9.81
/** Natural speeds in rad/s and damping of what the springs carry. */
const WHEEL=TAU*7.5,LINK=TAU*6
const soft=.2,firm=.36,loose=.26
/** Height above the rails that a body leans about, in metres. */
export const PIVOT=.45
/** Half the distance between the springs of one bogie, along the car. */
const SPAN=1
/** A timetable jumps from one push to the next. A driver takes this many m/s² each second. */
const EASY=1.7
/** Curvature from which rails lie level, for trains hardly run there. */
const SHARP=1/300

class Body{
  up=0;right=0;pitch=0;yaw=0;roll=0;hop=0;rock=0
  vUp=0;vRight=0;vPitch=0;vYaw=0;vRoll=0
  // Forces for each unit of mass, and what the last ones came to.
  aUp=0;aRight=0;aPitch=0;aYaw=0;aRoll=0
  /** How far the track has tilted it by now, against the lean of its springs. */
  tilted=0
  curve=0;curve0=0;slope=0;slope0=0;crest=0;sharpen=0;jump=0;twist=0
  constructor(readonly length:number,readonly at:number){}
  rest(){this.up=this.right=this.pitch=this.yaw=this.roll=this.hop=this.rock=this.vUp=this.vRight=this.vPitch=this.vYaw=this.vRoll=this.tilted=0}
}
class Bogie{
  /** What each wheel does over its rail. */
  readonly bounce=[0,0]
  readonly speed=[0,0]
  readonly under:Unevenness={up:0,right:0,tilt:0}
  vUp=0;vRight=0;vTilt=0
  constructor(readonly at:number,readonly carries:readonly {body:Body;arm:number;share:number}[]){}
  rest(){this.bounce.fill(0);this.speed.fill(0);this.vUp=this.vRight=this.vTilt=0;Object.assign(this.under,{up:0,right:0,tilt:0})}
}

/**
 * A car on its springs. It is driven by what the car really does: how it pulls and brakes, the bends and
 * hills under each body, and the bed under each bogie, one after the other.
 *
 * It only says how the bodies move against the place that the track gives them. The game never reads it back.
 */
export class Suspension{
  readonly bodies:readonly Body[]
  readonly loads=new Set<Load>()
  jolts:Jolt[]=[]
  /** What the car does forward, as somebody in it feels it. */
  forward=0
  private readonly bogies:readonly Bogie[]
  private s=NaN
  private speed=0
  private facing=1
  private wanted=0
  private bed?:Trackbed
  /** Natural speeds in rad/s. */
  private readonly heave:number
  private readonly sway:number
  private readonly roll:number
  constructor(readonly spec:CarSpec){
    this.heave=TAU*spec.heave
    this.sway=TAU*spec.sway
    this.roll=TAU*spec.roll
    this.bodies=spec.bodies.map(b=>new Body(b.length,b.at))
    this.bogies=spec.bogies.map(at=>{
      const near=this.bodies.map(body=>({body,arm:at-body.at})).filter(({body,arm})=>Math.abs(arm)<body.length/2+.6)
      return new Bogie(at,near.map(n=>({...n,share:1/near.length})))
    })
  }
  rest(){
    for(const b of [...this.bodies,...this.bogies])b.rest()
    this.s=NaN
    this.forward=this.wanted=0
    this.jolts.length=0
  }
  /** `dt` is real time. A ride in fast motion covers more track in it, but does not shake more. */
  advance(path:Path,bed:Trackbed,{s,facing,speed,acceleration}:Travel,dt:number){
    this.jolts.length=0
    if(!(dt>0))return
    const v=speed*facing,moved=(s-this.s)*facing
    const cut=!(Math.abs(moved)<Math.abs(v)*dt*20+1.5)||facing!==this.facing||dt>.5
    if(cut||bed!==this.bed)this.look(path,s,facing,v)
    if(cut){
      this.rest()
      this.s=s;this.speed=v;this.facing=facing;this.bed=bed
      this.forward=this.wanted=(acceleration??0)*facing
      this.arrive(s,facing,v)
      return
    }
    const before=bed===this.bed?this.s:s-moved*facing
    this.bed=bed
    this.look(path,s,facing,v,moved)
    const n=Math.ceil(dt/STEP-1e-6),h=dt/n,v0=this.speed,held=this.wanted
    const asked=acceleration===undefined?undefined:acceleration*facing
    // The moment at which the wheels stop turning lies inside the step, and it is what people notice.
    const stop=asked!==undefined&&!v&&v0?Math.min(dt,Math.abs(v0)/Math.max(.05,Math.abs(held))):Infinity
    // Whoever runs to a timetable lets go of the brake before the car stands.
    const run=(v-v0)/dt,goal=asked??run*(run*v<0?clamp(Math.abs(v)/1.3,0,1):1)
    const calm=1/Math.max(1,Math.abs(moved)/Math.max(.01,Math.abs(v)*dt))
    for(let i=1;i<=n;i++){
      const t=i/n,now=mix(v0,v,t)
      if(asked===undefined)this.forward=approach(this.forward,goal,(Math.abs(v)<.05&&Math.abs(v0)<.05?3:1)*EASY*h)
      else this.forward=i*h>stop?0:stop<Infinity?held:mix(held,asked,t)
      this.move(h,t,before+moved*facing*(i-1)/n,before+moved*facing*t,now,calm,(i-1)*h)
    }
    this.wanted=asked??this.forward
    this.s=s;this.speed=v
  }
  /** The path under each body, now and before the step. */
  private look(path:Path,s:number,facing:number,v:number,moved=0){
    // The points of a track are rounded, and at speed a car would feel each of them. It takes the mean of what it covers in a moment.
    const reach=clamp(Math.abs(v)*.35,1.5,14),far=Math.abs(moved)>.004
    for(const b of this.bodies){
      let curvature=0,grade=0
      for(const part of [-1,-.5,0,.5,1]){
        const here=path.run(s+facing*b.at+part*reach)
        curvature+=here.curvature/5
        grade+=here.grade/5
      }
      b.curve0=moved?b.curve:curvature*facing
      b.slope0=moved?b.slope:grade*facing
      b.curve=curvature*facing
      b.slope=grade*facing
      b.crest=far?(b.slope-b.slope0)/moved:0
      b.sharpen=far?(b.curve-b.curve0)/moved:0
    }
  }
  private move(h:number,t:number,from:number,to:number,v:number,calm:number,after:number,felt=true){
    const {spec,facing,bodies,heave:HEAVE,sway:SWAY,roll:ROLL}=this,YAW=SWAY,v2=v*v,rolling=v2/(v2+.6)*calm
    for(const b of bodies){
      const curve=mix(b.curve0,b.curve,t),aside=v2*curve*spec.felt
      b.aUp=-v2*b.crest
      b.hop=b.rock=b.jump=b.twist=0
      b.aRight=-aside
      b.aYaw=v2*b.sharpen+this.forward*curve
      b.aPitch=this.forward*spec.weight*12/(b.length*b.length)
      // The rails tilt for the speed of the line, so most of the push goes down into the floor. In the sharp bends of points they lie level.
      const cant=clamp((1-spec.felt)*v2*curve/GRAVITY,-spec.cant,spec.cant)*clamp((SHARP-Math.abs(curve))/SHARP*4,0,1)
      b.tilted+=(cant-b.tilted)*-Math.expm1(-h*ROLL)
      b.aRoll=ROLL*ROLL*(spec.lean*aside-cant)
    }
    this.bogies.forEach((g,index)=>{
      const {under,bounce,speed}=g,{up:u0,right:r0,tilt:t0}=under,rising=speed[0]+speed[1],tipping=speed[1]-speed[0]
      this.wheels(g,index,h,from,to,v,calm,after)
      this.bed!.shape(to+facing*g.at,under)
      under.up=under.up*rolling
      under.right*=rolling*facing
      under.tilt*=rolling*facing
      const vUp=(under.up-u0)/h+(speed[0]+speed[1])/2,vRight=(under.right-r0)/h,vTilt=(under.tilt-t0)/h+speed[1]-speed[0]
      const up=under.up+(bounce[0]+bounce[1])/2,tilt=under.tilt+bounce[1]-bounce[0]
      for(const {body:b,arm,share} of g.carries){
        // Everything rests on fewer bogies than it has metres, so each one is as strong as its part of the car.
        const k=share*this.stiffness,lift=k*(HEAVE*HEAVE*(up-b.up-b.pitch*arm)+2*soft*HEAVE*(vUp-b.vUp-b.vPitch*arm))/b.length
        const pull=k*(SWAY*SWAY*(under.right-b.right+b.yaw*arm)+2*firm*SWAY*(vRight-b.vRight+b.vYaw*arm))/b.length
        const twist=k*(ROLL*ROLL*(tilt-b.roll)+2*loose*ROLL*(vTilt-b.vRoll))/b.length
        const slow=12/(b.length*b.length)
        b.aUp+=lift
        b.aPitch+=(lift*arm-k/b.length*SPAN*SPAN*(HEAVE*HEAVE*b.pitch+2*firm*HEAVE*b.vPitch))*slow
        b.aRight+=pull
        b.aYaw-=pull*arm*slow
        b.aRoll+=twist
        b.hop+=spec.hard*share*(bounce[0]+bounce[1])/2
        b.rock+=spec.hard*share*(bounce[1]-bounce[0])
        b.jump+=spec.hard*share*(speed[0]+speed[1]-rising)/2/h
        b.twist+=spec.hard*share*(speed[1]-speed[0]-tipping)/h
      }
    })
    this.join()
    for(const b of bodies){
      // The bogie also holds its body straight.
      b.aYaw-=YAW*YAW*b.yaw*2+3*firm*YAW*b.vYaw
      b.vUp+=b.aUp*h;b.vRight+=b.aRight*h;b.vPitch+=b.aPitch*h;b.vYaw+=b.aYaw*h;b.vRoll+=b.aRoll*h
      b.up+=b.vUp*h;b.right+=b.vRight*h;b.pitch+=b.vPitch*h;b.yaw+=b.vYaw*h;b.roll+=b.vRoll*h
    }
    if(!felt||!this.loads.size)return
    for(const b of bodies){
      const s=to+facing*b.at,much=spec.tremble*Math.abs(v)*calm
      b.jump+=much*this.bed!.grain(s,spec.lumps,0)
      b.twist+=much*this.bed!.grain(s,spec.lumps,1)
    }
    for(const load of this.loads){
      const b=bodies[load.body]
      if(!b)continue
      const over=load.high-PIVOT,aside=v2*mix(b.curve0,b.curve,t)*spec.felt
      load.push(h,this.forward-b.aPitch*over+GRAVITY*b.pitch,aside+b.aRight-b.aRoll*over-b.aYaw*load.along+GRAVITY*(b.roll+b.tilted),b.aUp+v2*b.crest+b.jump+b.aPitch*load.along,b.twist)
    }
  }
  /** Lets a car that is put on the track at speed `v` come from a little before, so that it already sways as it does here. */
  private arrive(s:number,facing:number,v:number){
    const steps=v?Math.round(COMING/STEP):0
    for(let i=steps;i>0;i--)this.move(STEP,1,s-facing*v*i*STEP,s-facing*v*(i-1)*STEP,v,1,0,false)
    this.jolts.length=0
  }
  private get stiffness(){return this.bodies.reduce((sum,b)=>sum+b.length,0)/this.bogies.length}
  private wheels(g:Bogie,bogie:number,h:number,from:number,to:number,v:number,calm:number,after:number){
    const {facing,spec:{axle}}=this
    for(const end of [0,1] as const){
      const along=g.at+(end?-axle:axle),a=from+facing*along,b=to+facing*along
      if(a!==b)this.bed!.visit(Math.min(a,b),Math.max(a,b),({kind,bend,rail})=>{
        const force=bend*Math.abs(v),side=rail*facing
        this.jolts.push({kind,bogie,axle:end,along,force,rail:side,after})
        // Half of the bogie goes with either wheelset, and a dip in one rail takes some of the other wheel along.
        g.speed[0]+=force*.5*calm*(side>0?.35:1)
        g.speed[1]+=force*.5*calm*(side<0?.35:1)
      })
    }
    for(const i of [0,1]){
      g.speed[i]-=(WHEEL*WHEEL*g.bounce[i]+2*soft*WHEEL*g.speed[i])*h
      g.bounce[i]+=g.speed[i]*h
    }
  }
  /** The ends of two bodies meet in one joint, and it lets each lean a little on its own. */
  private join(){
    const ROLL=this.roll
    for(let i=1;i<this.bodies.length;i++){
      const a=this.bodies[i-1],b=this.bodies[i],p=-a.length/2,q=b.length/2,m=Math.min(a.length,b.length)/8
      const gap=(x:number,v:number)=>m*(LINK*LINK*x+LINK*v)
      const up=gap(b.up+b.pitch*q-a.up-a.pitch*p,b.vUp+b.vPitch*q-a.vUp-a.vPitch*p)
      const right=gap(b.right-b.yaw*q-a.right+a.yaw*p,b.vRight-b.vYaw*q-a.vRight+a.vYaw*p)
      const roll=m*(ROLL*ROLL*16*(b.roll-a.roll)+4*ROLL*(b.vRoll-a.vRoll))
      for(const [o,arm,sign] of [[a,p,1],[b,q,-1]] as const){
        const slow=12/(o.length*o.length)
        o.aUp+=sign*up/o.length
        o.aPitch+=sign*up*arm*slow/o.length
        o.aRight+=sign*right/o.length
        o.aYaw-=sign*right*arm*slow/o.length
        o.aRoll+=sign*roll/o.length
      }
    }
  }
}
