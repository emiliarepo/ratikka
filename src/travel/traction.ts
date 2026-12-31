import {approach,clamp} from '../core/route.js'

const GRAVITY=9.81
/** How a tram pulls and brakes. All forces are for each kilogram of the whole tram, so m/s². */
export interface Drive {
  /** Metres that each bogie is ahead of the middle, from the front, and whether it has motors. The brakes of a tram are on the same wheels. */
  bogies:readonly number[]
  driven:readonly boolean[]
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
const TURNS=.13
/** Height of the weight over the rails, in metres. Each body of a jointed car leans on its own bogies, so more weight moves than in one stiff body. */
const HIGH=1.3*2.5
/** Speeds in m/s between which the motors stop to brake and the discs take over. */
const FADES=[.45,1.5] as const
/** Grip that sand gives at least, seconds that it falls once a wheel has slipped for a while, and that while. */
export const SANDED=.21,FALLS=2.2,WAITS=.55
const smooth=(a:number,b:number,x:number)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t)}

/** One bogie on its rails. Speeds count along the way that the tram goes. */
export class Bogie{
  /** Speed of the rim. It is that of the tram unless the wheels slip. */
  rim=0
  slides=false
  /** What the wheels do to the tram, and what the drive wants of them. */
  force=0
  wanted=0
  /** Share of the wish that the slip control lets through, and the share that it dares to give. */
  passes=1
  dares=1
  /** Seconds that sand still falls before these wheels, and that they have slipped lately. */
  sand=0
  slipped=0
  /** Share of the weight of the tram. */
  bears=0
  private late=0
  constructor(readonly at:number,readonly driven:boolean){}
  rest(v=0){this.rim=v;this.slides=false;this.force=this.wanted=this.sand=this.late=this.slipped=0;this.passes=this.dares=1}
  /** How far the wheels are from rolling, in m/s. More than 0 if they spin, less if they drag. */
  off(v:number){return this.slides?this.rim-v:0}
  step(dt:number,v:number,wish:number,grip:number,turns:number,{lets,takes,forgets}:Drive){
    this.sand=Math.max(0,this.sand-dt)
    this.slipped=Math.max(0,this.slipped+(this.slides?dt:-.25*dt))
    // The control sands by itself, before the wheels that need it and no others.
    if(this.slides&&this.slipped>WAITS&&!this.sand&&v>.4){this.sand=FALLS;this.slipped=0}
    this.wanted=wish*this.passes
    const holds=grip*this.bears*GRAVITY,way=Math.sign(this.wanted)
    if(!this.slides){
      this.rim=v
      if(Math.abs(this.wanted)<=holds){
        this.force=this.wanted
        this.dares=Math.min(1,this.dares+forgets*dt)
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
    if(Math.abs(next)>.2+.03*v){
      this.late+=dt
      if(this.late>lets&&this.passes>.12){
        this.dares=clamp(Math.min(this.dares,.85*holds/Math.max(.01,Math.abs(wish))),.12,1)
        this.passes=Math.max(.1,this.passes*Math.exp(-dt/lets))
      }
    }
  }
}

export interface Wish {traction:number;brake:number;emergency:boolean}

/** The motors, brakes and wheels of the tram that somebody drives. It knows nothing of the route: whoever asks gives the speed and the grip under each bogie. */
export class Traction{
  readonly bogies:readonly Bogie[]
  /** The hand as the drive has understood it, and the force that has grown out of it: more than 0 pulls. */
  private heard=0
  effort=0
  /** The discs near standstill, and the magnets on the rail. */
  discs=0
  magnets=0
  /** What all wheels and magnets together do to the tram. */
  force=0
  /** Metres driven, and the stretches of them that have sand. What falls before one bogie helps those behind it too. */
  private gone=0
  private readonly sanded:{from:number;to:number}[]=[]
  private readonly drivers:number
  private readonly spread:number
  constructor(readonly drive:Drive){
    this.bogies=drive.bogies.map((at,i)=>new Bogie(at,drive.driven[i]))
    this.drivers=drive.driven.filter(Boolean).length
    this.spread=drive.bogies.reduce((sum,at)=>sum+at*at,0)
    this.weigh(0)
  }
  rest(v=0){
    this.sanded.length=0
    this.heard=this.effort=this.discs=this.magnets=this.force=0
    for(const b of this.bogies)b.rest(v)
    this.weigh(0)
  }
  /** The weight moves to the front when the tram brakes, and to the back when it starts. */
  private weigh(push:number){
    for(const b of this.bogies)b.bears=1/this.bogies.length-push*HIGH*b.at/(GRAVITY*this.spread)
  }
  /** `grip` tells how much of its weight a bogie can push with. */
  step(dt:number,v:number,{traction,brake,emergency}:Wish,grip:(bogie:Bogie,index:number)=>number){
    const {drive,bogies,drivers}=this
    const hand=emergency?-1.15:brake>0?-brake:traction
    this.heard+=(hand-this.heard)*-Math.expm1(-dt/(emergency?.06:drive.delay))
    const asked=this.heard>0?this.heard*Math.min(drive.pull,drive.power/Math.max(v,1)):this.heard*drive.brake
    // To let go is as quick as to pull harder.
    this.effort=approach(this.effort,asked,dt*(emergency?6:drive.ease))
    const brakes=Math.max(0,-this.effort),motors=smooth(FADES[0],FADES[1],v)
    // The discs come a moment later than the motors go, and then a little too hard.
    this.discs+=(brakes*(1-motors)*drive.discs-this.discs)*-Math.expm1(-dt/.13)
    const wish=(this.effort>0?this.effort:-brakes*motors-this.discs)/drivers
    this.magnets=approach(this.magnets,emergency?drive.magnets*(1+.5/(1+v/3)):0,dt*9)
    this.weigh(this.force)
    this.force=0
    for(const [i,b] of bogies.entries()){
      const here=this.gone+b.at,last=this.sanded.at(-1)
      if(b.sand>0){
        if(last&&here>=last.from&&here<=last.to+.6)last.to=Math.max(last.to,here)
        else if(!this.sandy(here)){
          this.sanded.push({from:here,to:here})
          if(this.sanded.length>8)this.sanded.shift()
        }
      }
      b.step(dt,v,b.driven?wish:0,this.sandy(here)?Math.max(SANDED,grip(b,i)):grip(b,i),TURNS/drivers,drive)
      this.force+=b.force
    }
    this.force-=this.magnets
    this.gone+=v*dt
    return this.force
  }
  private sandy(at:number){return this.sanded.some(({from,to})=>at>=from-.05&&at<=to+.05)}
}
