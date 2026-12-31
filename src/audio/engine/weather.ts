import {BLOCK,Band,Drift,Low,Modes,Noise,db,ease,wave} from './dsp.js'
import type {Floor} from './people.js'
import {Awning,Drops} from './rain.js'
import {Beyond} from './beyond.js'

export interface Air {
  rain:number;wind:number;snow:number
  /** How much of the city hums in the distance, and how many leaves there are to rustle. */
  city:number;leaves:number
  /** How much of that is left when the city falls still, and of the hum of its mains. */
  still:number;current:number
  speed:number
  /** Where the ears are: 0 outside, 1 in a saloon, 2 behind a windscreen. */
  inside:number
  /** The doors are closed, so nothing high gets in from the street. */
  shut:boolean
  /** What the rain falls on around the ears, how much of it a roof keeps away and what that is made of, and how near a parked car stands. */
  floor:Floor;roof:number;drum:number;tin:number
  /** Seconds since the wiper left its rest, or less than none, and how many it needs out and back. */
  wiper:number;sweep:number
}
/** The hum of a whole city at the ears. It lies just under what else there is at night. */
const OVERHEAD=db(41)
/** One ear of the open air. The two never hear the same drop. */
class Side{
  private readonly splash:Band
  private readonly patter:Band
  private readonly sheet:Band
  private readonly leaf:Band
  private readonly rumble:Low
  private readonly gust:Band
  private readonly gap:Band
  private readonly rustle:Band
  private readonly far:Low
  private readonly farther:Low
  private readonly air:Low
  /** Air and corners swallow what is high in a city that nobody sees. */
  private readonly haze:Low
  private readonly slow:Drift
  private readonly blow:Drift
  private readonly flicker:Drift
  private readonly traffic:Drift
  private readonly drop:Low
  constructor(private readonly rate:number,private readonly noise:Noise){
    this.splash=new Band(rate,3400,.7)
    this.patter=new Band(rate,1250,.9)
    this.sheet=new Band(rate,5200,.5)
    this.leaf=new Band(rate,900,.8)
    this.rumble=new Low(rate,110)
    this.gust=new Band(rate,300,.6)
    this.gap=new Band(rate,520,14)
    this.rustle=new Band(rate,3600,.6)
    this.far=new Low(rate,130)
    this.farther=new Low(rate,420)
    this.air=new Low(rate,1700)
    this.haze=new Low(rate,850)
    this.slow=new Drift(noise,.11)
    this.blow=new Drift(noise,.31)
    this.flicker=new Drift(noise,1.3)
    this.traffic=new Drift(noise,.17)
    this.drop=new Low(rate,2600)
  }
  render(out:Float32Array,{wind,snow,city,still,leaves,shut,roof}:Air,rain:number){
    const {noise,rate}=this,dt=BLOCK/rate
    // Gusts come and go. What whistles does so only when they are strong.
    const g=Math.max(0,.55+.38*this.slow.step(dt)+.24*this.blow.step(dt)+.09*this.flicker.step(dt)),blow=wind*g
    this.rumble.to(70+190*blow)
    this.gust.to(230+420*blow,.6)
    this.gap.to(400+470*blow,16)
    const low=db(82)*blow**1.6*2.4,mid=db(80)*blow**1.8*1.6,whistle=db(74)*Math.max(0,blow-.34)**2*9,rustle=db(76)*leaves*blow**1.4*1.7
    const pass=.75+.25*this.traffic.step(dt),hum=db(68)*city*still*(1-.5*snow)*pass
    // Light rain has smaller drops and not fewer, for a few hard ones out of silence crackle.
    const chance=4200*Math.max(1,rain)/rate,small=Math.min(1,Math.sqrt(rain)),thick=db(57)*rain*(1-.4*roof),near=db(73)*Math.sqrt(rain)*(1-.72*roof),foliage=db(70.5)*leaves*rain
    for(let i=0;i<BLOCK;i++){
      const x=noise.next(),y=noise.next()
      let s=1.25*this.haze.run(low*this.rumble.run(x)+mid*this.gust.run(y)+hum*(4.5*this.far.run(y)+2.2*this.farther.run(x)+.5*this.air.run(y)))+rustle*this.rustle.run(y)
      if(whistle>0)s+=whistle*this.gap.run(x)
      if(rain>0){
        const drop=3*this.drop.run(noise.chance(chance)?noise.next()*1.1*small:0)
        s+=near*1.7*this.patter.run(drop)+foliage*2*this.leaf.run(drop)
        if(!shut)s+=near*1.5*this.splash.run(drop)+thick*this.sheet.run(x)*1.2
      }
      out[i]=s
    }
  }
}

export class Weather{
  readonly left=new Float32Array(BLOCK)
  readonly right=new Float32Array(BLOCK)
  private readonly sides:readonly [Side,Side]
  private readonly tin:readonly [Modes,Modes]
  private readonly glass:readonly [Modes,Modes]
  private readonly push=[new Float32Array(BLOCK),new Float32Array(BLOCK)] as const
  private readonly fall=new Float32Array(BLOCK)
  private readonly rush:readonly [Low,Low]
  private readonly rubber:Band
  private readonly motor:Low
  private readonly soft:readonly [Band,Band]
  private readonly pane:readonly [Band,Band]
  private readonly veil:Drift
  private readonly awning:Awning
  private readonly drops:Drops
  private readonly swell:readonly [Drift,Drift]
  private readonly beyond:Beyond
  private phase=0
  private beat=0
  private coils=0
  private readonly beats:readonly Drift[]
  private rub=0
  private half=0
  private grip=1
  private tone=1
  private flop=0
  private squeak=0
  private cry=0
  private thump=0
  private readonly water:Drift
  private readonly lip:Band
  constructor(private readonly rate:number,private readonly noise:Noise){
    this.sides=[new Side(rate,noise),new Side(rate,noise)]
    const both=<X>(make:()=>X):readonly [X,X]=>[make(),make()]
    this.tin=both(()=>new Modes(rate,5))
    this.glass=both(()=>new Modes(rate,4))
    for(const [i,m] of this.tin.entries())m.set([[318+i*17,7,.9],[545-i*22,8,1],[930+i*31,9,.7],[1660,8,.4],[2700,7,.2]])
    for(const [i,m] of this.glass.entries())m.set([[890-i*25,6,.8],[1480+i*40,7,1],[2650,8,.6],[4300,7,.35]])
    this.rush=both(()=>new Low(rate,260))
    this.rubber=new Band(rate,1150,1.2)
    this.water=new Drift(noise,7)
    this.lip=new Band(rate,330,1.6)
    this.motor=new Low(rate,900)
    this.soft=both(()=>new Band(rate,900,.5))
    this.pane=[new Band(rate,3100,.9),new Band(rate,3700,.9)]
    this.veil=new Drift(noise,1.1)
    this.awning=new Awning(rate,noise)
    this.drops=new Drops(rate,noise)
    this.beyond=new Beyond(rate)
    const slow=new Noise(7333)
    this.beats=[.13,.21,.17].map(hz=>new Drift(slow,hz))
    this.swell=[new Drift(noise,.17),new Drift(noise,.6)]
  }
  /** What everybody in the street hears. */
  open(air:Air){
    const {left,right,sides,swell:[slow,fast]}=this,dt=BLOCK/this.rate
    // Rain comes in curtains. It swells within seconds, and eases again.
    const rain=air.rain*10**(.21*slow.step(dt)+.15*fast.step(dt))
    sides[0].render(left,air,rain)
    sides[1].render(right,air,rain)
    if(!air.shut){
      this.beyond.run(left,right,air.city*(1-.5*air.snow),air.still)
      this.mains(left,right,air.current)
    }
    if(!rain||air.inside)return
    if(air.roof>.02)this.awning.run(left,right,air.drum,rain,air.roof)
    this.drops.run(left,right,air.floor,rain,air.roof,air.tin)
  }
  /** Thousands of coils and transformers behind the walls of a city, all in one beat. Nobody hears them before they stop. */
  private mains(left:Float32Array,right:Float32Array,current:number){
    const was=this.coils,dt=BLOCK/this.rate
    if(current<=0&&was<1e-5){this.coils=0;return}
    this.coils+=(current-was)*ease(dt,current<was?.006:.12)
    const grow=(this.coils-was)/BLOCK,step=50/this.rate,[a,b,c]=this.beats.map(beat=>.75+.25*beat.step(dt))
    let e=was
    for(let i=0;i<BLOCK;i++){
      const p=this.beat+=step,loud=OVERHEAD*(e+=grow),low=.5*wave(p)+a*wave(2*p)
      left[i]+=loud*(low+b*.4*wave(4*p)+.22*wave(6*p+.1))
      right[i]+=loud*(low+c*.4*wave(4*p+.2)+.22*wave(6*p))
    }
    this.beat%=1
  }
  /** Drops on the roof and the windscreen right above, the wipers, and the air that a fast car pushes away. */
  sheltered(left:Float32Array,right:Float32Array,{rain,speed,inside,wiper,sweep}:Air){
    const {noise,rate,push,fall}=this,v=Math.abs(speed),cab=inside===2
    const rush=db(60)*(v/14)**2.2*2.6
    for(let ear=0;ear<2;ear++){
      const out=ear?right:left,low=this.rush[ear]
      if(rush>1e-6){low.to(150+22*v);for(let i=0;i<BLOCK;i++)out[i]+=rush*low.run(noise.next())}
    }
    if(rain>0){
      // Thousands of small drops melt into one wash, and the few that stand out of it are soft and much alike.
      // Single sharp ones out of silence would crackle like a loose wire. A moving car runs into more of them.
      const many=rain*(1+v*(cab?.07:.035)),chance=Math.min(.05,90*many/rate),wash=.12*Math.sqrt(many)*(1+.2*this.veil.step(BLOCK/rate))
      for(let ear=0;ear<2;ear++){
        const soft=this.soft[ear],own=push[ear]
        for(let i=0;i<BLOCK;i++)own[i]=3.6*soft.low(wash*noise.next()+(noise.chance(chance)?noise.next()*1.6:0))
      }
      for(let ear=0;ear<2;ear++){
        // Both ears are under the same roof.
        const out=ear?right:left,own=push[ear],other=push[1-ear]
        for(let i=0;i<BLOCK;i++)fall[i]=own[i]+.5*other[i]
        this.tin[ear].run(fall,out,db(cab?69:74)*2)
        this.glass[ear].run(fall,out,db(cab?74:67)*2)
      }
    }
    if(!cab)return
    this.hiss(left,right,rain*(1+.07*v),v)
    this.wipe(left,right,wiper<0?1:wiper/sweep,rain>0?71:65)
  }
  /** Air hisses past the seams of the cab, the more the faster it goes. In the rain the glass right before the face
   * answers each drop with a small bright tick, and there are so many that they hiss as well. */
  private hiss(left:Float32Array,right:Float32Array,many:number,v:number){
    const {noise,pane:[a,b]}=this,chance=Math.min(.06,1900*many/this.rate),drops=db(71.5)*Math.sqrt(many),wash=Math.hypot(drops,db(56)+db(69)*(v/11)**1.4)*.5
    for(let i=0;i<BLOCK;i++){
      const mid=noise.next()*wash+(noise.chance(chance)?noise.next()*3*drops:0),side=noise.next()*wash
      left[i]+=a.run(mid+side)
      right[i]+=b.run(mid-side)
    }
  }
  /** One sweep out and back. No two are alike, for the water under the rubber changes. */
  private wipe(left:Float32Array,right:Float32Array,u:number,level:number){
    const {noise,rate}=this,dt=BLOCK/rate,half=u>=1?0:u<.5?1:2
    if(half!==this.half){
      // The rubber turns over where the blade turns back, and the arm knocks against its end.
      if(this.half){
        this.flop=noise.between(.6,1)
        this.thump=0
      }
      this.half=half
      this.grip=noise.between(.5,1.1)
      this.tone=noise.between(.82,1.2)
      this.squeak=half&&noise.chance(.7)?noise.between(.3,1):0
    }
    const speed=half?Math.abs(Math.sin(2*Math.PI*u)):0,was=this.rub
    if(!half&&was<1e-4&&this.flop<1e-3)return
    const water=this.water.step(dt)
    this.rub+=(speed*this.grip*(1+.6*water)-was)*ease(dt,.02)
    this.rubber.to((1100+1300*speed)*this.tone,.8)
    const loud=db(level)*2,whirr=db(47)*(half?1:0),slope=(this.rub-was)/BLOCK,fall=Math.exp(-1/(rate*.022)),turn=(58+9*speed)/rate
    // Where the glass is nearly dry the rubber sticks and slips, softly and never on one pitch.
    const cry=db(level-15)*this.squeak*Math.max(0,2*speed-1+.4*water)**2,sing=(690+330*speed+45*water)*this.tone/rate
    let e=was
    for(let i=0;i<BLOCK;i++){
      this.flop*=fall
      const c=this.cry+=sing,t=this.thump+=(74+50*this.flop)/rate
      const x=loud*((e+=slope)*this.rubber.run(noise.next())+this.flop*(1.5*this.lip.run(noise.next())+1.3*wave(t)))+cry*(wave(c)+.5*wave(2*c)+.3*wave(3*c))+
        this.motor.run(whirr*(.12*wave(this.phase+=turn)+.5*wave(this.phase*3)+.4*wave(this.phase*7)))
      left[i]+=x
      right[i]+=x*.8
    }
    this.phase%=1
    this.cry%=1
    this.thump%=1
  }
}
