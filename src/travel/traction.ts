import {approach,clamp} from '../core/route.js'

const GRAVITY=9.81
/** How a tram pulls and brakes. All forces are for each kilogram of the whole tram, so m/s². */
export interface Drive {
  /** Metres that each bogie is ahead of the middle, from the front, and whether it has motors. The brakes of a tram are on the same wheels. */
  bogies:readonly number[]
  driven:readonly boolean[]
  /** Share of the weight that each bogie bears at rest. */
  bears:readonly number[]
  /** How gently the lever begins. With 1, half a lever is half the force. */
  lever:number
  /** Rated watts for each kilogram, the hardest pull and the hardest service brake. */
  power:number
  pull:number
  brake:number
  /** Seconds until the drive answers the hand, and by how many m/s² each second its force then grows. */
  delay:number
  ease:number
  /** Seconds that the slip control takes to let go of a wheel, and to take hold of it again. */
  lets:number
  takes:number
  /** How soon it dares to give a wheel its full share again, per second. A new control remembers where the grip ended, and an old one runs into it time after time. */
  forgets:number
  /** Share of the brake that the discs hold near standstill. */
  discs:number
  /** What the magnets on the rail add, which need no wheel. */
  magnets:number
}
/** Weight of a tram that turns with its wheels, as a share of the whole. On oiled rails the wheels of a braking Valmet lost 14 km/h in a second. */
const TURNS=.12
/** Height of the weight over the rails, in metres. Each body of a jointed car leans on its own bogies, so more weight moves than in one stiff body. */
const HIGH=1.3*2.5
/** Speeds in m/s between which the motors stop to brake and the discs take over. */
const FADES=[.45,1.5] as const
/** Sand makes a rail this much better, but no better than that. It falls for some seconds once a wheel has slipped for a while. */
export const SANDS=2.15,SANDED=.24,FALLS=4,WAITS=.7
/** Each bogie rolls the rail a little cleaner for the next one. So the first one slips first. */
const CLEANS=.05
/** With sand under the wheels the control tries for more grip this soon, per second. */
const TRIES=1
/** What one bogie has learnt about the rail, the control tells the others: they may try this much more. */
const TELLS=1.12
/** A bogie pulls on its body through rubber, which takes the edge off all that its wheels do, in seconds. */
const RUBBER=.09
/** Below this speed in m/s the brake lets go at once, so that a driver can take the nod out of a stop, and the drive then holds the tram by itself, softly. */
const CREEPS=.9,HOLDS=.3
/** Grip of a rail with sand on it. */
export const sanded=(grip:number)=>Math.max(grip,Math.min(SANDED,grip*SANDS))
/** Metres that a locked wheel slides until its flat is as bad as it gets, and metres that wear it off. */
const GRINDS=25,ROUNDS=500
const smooth=(a:number,b:number,x:number)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t)}

/** One bogie on its rails. Speeds count along the way that the tram goes. */
export class Bogie{
  /** Speed of the rim. It is that of the tram unless the wheels slip. */
  rim=0
  slides=false
  /** Whether the control has just found out that these wheels slip. */
  learns=false
  /** What the wheels do to the rail, what of it has come through to the tram, and what the drive wants of them. */
  force=0
  felt=0
  wanted=0
  /** Share of the wish that the slip control lets through, and the share that it dares to give. */
  passes=1
  dares=1
  /** Seconds that sand still falls before these wheels, and that they have slipped lately. */
  sand=0
  slipped=0
  /** How flat a locked wheel has ground itself, from 0 to 1. It rolls round again after some streets. */
  flat=0
  /** The stretch of rail that it sands now. */
  strip?:{from:number;to:number}
  /** Share of the weight of the tram. */
  bears=0
  private late=0
  constructor(readonly at:number,readonly driven:boolean){}
  rest(v=0,force=0){this.rim=v;this.slides=false;this.force=this.felt=this.wanted=force;this.sand=this.late=this.slipped=0;this.passes=this.dares=1;this.strip=undefined}
  save(){return [this.rim,this.force,this.felt,this.wanted,this.passes,this.dares,this.sand,this.slipped,this.flat,this.late,Number(this.slides)]}
  load([rim,force,felt,wanted,passes,dares,sand,slipped,flat,late,slides]:readonly number[]){
    Object.assign(this,{rim,force,felt,wanted,passes,dares,sand,slipped,flat,slides:slides===1})
    this.late=late
  }
  /** How far the wheels are from rolling, in m/s. More than 0 if they spin, less if they drag. */
  off(v:number){return this.slides?this.rim-v:0}
  step(dt:number,v:number,wish:number,grip:number,turns:number,{lets,takes,forgets}:Drive){
    this.learns=false
    this.sand=Math.max(0,this.sand-dt)
    this.slipped=Math.max(0,this.slipped+(this.slides?dt:-.25*dt))
    // The control sands by itself, before the wheels that need it and no others.
    if(this.slides&&this.slipped>WAITS&&!this.sand&&v>.4){this.sand=FALLS;this.slipped=0}
    this.flat=this.slides&&this.rim<.05&&v>1.5?Math.min(1,this.flat+v*dt/GRINDS):this.flat*Math.exp(-v*dt/ROUNDS)
    this.wanted=wish*this.passes
    const holds=grip*this.bears*GRAVITY,way=Math.sign(this.wanted)
    if(!this.slides){
      this.rim=v
      if(Math.abs(this.wanted)<=holds){
        this.force=this.wanted
        this.dares=Math.min(1,this.dares+(this.sand>0?Math.max(TRIES,forgets):forgets)*dt)
        this.passes=approach(this.passes,this.dares,dt/takes)
        this.late=0
        return
      }
      this.slides=true
    }
    // The faster it slips the less it holds.
    const gap=this.rim-v,side=gap?Math.sign(gap):way,rub=holds*(.8+.2*Math.exp(-Math.abs(gap)/1.1))*side
    this.force=rub
    const rim=Math.max(0,this.rim+(this.wanted-rub)*dt/turns),next=rim-v
    // It has caught up with the tram, and the wheels roll.
    if(gap&&next*gap<=0&&Math.abs(this.wanted)<=holds){
      this.slides=false
      this.rim=v
      this.force=this.wanted
      return
    }
    this.rim=rim
    if(Math.abs(next)>.2+.02*v){
      this.late+=dt
      if(this.late>lets&&this.passes>.12){
        this.learns=true
        this.dares=clamp(Math.min(this.dares,.8*holds/Math.max(.01,Math.abs(wish))),.12,1)
        this.passes=Math.max(.1,this.passes*Math.exp(-dt/.22))
      }
    }
  }
}

export interface Wish {traction:number;brake:number;emergency:boolean}

/** The motors, brakes and wheels of the tram that somebody drives. It knows nothing of the route: whoever asks gives the speed and the grip under each bogie. */
export class Traction{
  readonly bogies:readonly Bogie[]
  /** The hand as the drive has understood it, and the force that has grown out of it: more than 0 pulls. */
  heard=0
  effort=0
  /** The discs near standstill, and the magnets on the rail. */
  discs=0
  magnets=0
  /** How often the discs have taken over from the motors, and how hard the last time. */
  handed=0
  blow=0
  /** What all wheels and magnets together do to the tram. */
  force=0
  /** Metres driven, and the stretches of them that have sand. What falls before one bogie helps those behind it too. */
  private gone=0
  private electric=false
  private readonly sanded:{from:number;to:number}[]=[]
  private readonly drivers:number
  private readonly spread:number
  constructor(readonly drive:Drive){
    this.bogies=drive.bogies.map((at,i)=>new Bogie(at,drive.driven[i]))
    this.drivers=drive.driven.filter(Boolean).length
    this.spread=drive.bogies.reduce((sum,at)=>sum+at*at,0)
    this.weigh(0)
  }
  /** Start with a speed, and with a force that already works. */
  rest(v=0,force=0){
    const {drive}=this,part=force<0?force/drive.brake:force/Math.min(drive.pull,drive.power/Math.max(v,1))
    this.sanded.length=0
    this.discs=this.magnets=0
    this.effort=this.force=force
    this.heard=clamp(part,-1,1)
    for(const b of this.bogies)b.rest(v,b.driven?force/this.drivers:0)
    this.weigh(0)
  }
  /** All that works at this moment, so that a ride goes on as it was left. */
  save(){return [this.heard,this.effort,this.discs,this.magnets,this.force,Number(this.electric),...this.bogies.flatMap(b=>b.save())]}
  load(saved:readonly number[]){
    const own=6,each=(saved.length-own)/this.bogies.length
    // Another vehicle has other bogies.
    if(saved.length!==this.save().length)return
    const [heard,effort,discs,magnets,force,electric]=saved
    Object.assign(this,{heard,effort,discs,magnets,force})
    this.electric=electric===1
    for(const [i,b] of this.bogies.entries())b.load(saved.slice(own+i*each,own+(i+1)*each))
  }
  /** The weight moves to the front when the tram brakes, and to the back when it starts. */
  private weigh(push:number){
    for(const [i,b] of this.bogies.entries())b.bears=this.drive.bears[i]-push*HIGH*b.at/(GRAVITY*this.spread)
  }
  /** `grip` tells how much of its weight a bogie can push with. */
  step(dt:number,v:number,{traction,brake,emergency}:Wish,grip:(bogie:Bogie,index:number)=>number){
    const {drive,bogies,drivers}=this
    const hand=emergency?-1.15:brake>0?-(brake**drive.lever):traction**drive.lever
    this.heard+=(hand-this.heard)*-Math.expm1(-dt/(emergency?.06:drive.delay))
    const asked=this.heard>0?this.heard*Math.min(drive.pull,drive.power/Math.max(v,1)):this.heard*drive.brake
    // To let go is as quick as to pull harder.
    const lets=this.effort<0&&asked>this.effort&&v<CREEPS
    this.effort=approach(this.effort,asked,dt*(emergency?5:lets?7:drive.ease))
    const brakes=Math.max(0,-this.effort),motors=smooth(FADES[0],FADES[1],v)
    if(motors>.9)this.electric=brakes>.2
    else if(this.electric&&motors<.5){
      this.electric=false
      this.blow=brakes/drive.brake
      if(this.blow>.15)this.handed++
    }
    // The discs come a moment later than the motors go, and then a little too hard.
    this.discs+=(brakes*(1-motors)*drive.discs-this.discs)*-Math.expm1(-dt/(lets?.05:.13))
    const wish=(this.effort>0?this.effort:-brakes*motors-this.discs)/drivers
    this.magnets=approach(this.magnets,emergency?drive.magnets*(1+.3/(1+v/3)):0,dt*3)
    this.weigh(this.force)
    this.force=0
    let told=1
    for(const [i,b] of bogies.entries()){
      const here=this.gone+b.at
      if(b.sand<=0)b.strip=undefined
      else if(b.strip)b.strip.to=here
      else{
        this.sanded.push(b.strip={from:here,to:here})
        if(this.sanded.length>8)this.sanded.shift()
      }
      b.step(dt,v,b.driven?wish:0,(this.sandy(here)?sanded(grip(b,i)):grip(b,i))*(1+CLEANS*i),TURNS/drivers,drive)
      b.felt+=(b.force-b.felt)*-Math.expm1(-dt/RUBBER)
      this.force+=b.felt
      if(b.slides&&b.learns)told=Math.min(told,b.dares)
    }
    if(told<1)for(const b of bogies)if(!b.slides)b.dares=Math.min(b.dares,Math.max(.12,told*TELLS))
    this.force-=this.magnets
    if(this.heard>-.02&&this.heard<.02&&v<HOLDS)this.force-=.35
    this.gone+=v*dt
    return this.force
  }
  /** How far the worst wheels are from rolling, in m/s. */
  worst(v:number){return this.bogies.reduce((most,b)=>Math.max(most,Math.abs(b.off(v))),0)}
  /** The least that the service brake holds on a rail that is no better than this, in m/s². Its own sand helps after the first slip. */
  surely(grip:number){
    const {brake,bears,driven}=this.drive
    return .92*Math.min(brake,sanded(grip)*.8*GRAVITY*bears.reduce((sum,share,i)=>driven[i]?sum+share:sum,0))
  }
  private sandy(at:number){return this.sanded.some(({from,to})=>at>=from-.05&&at<=to+.05)}
}
