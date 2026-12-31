import {BLOCK,Band,Drift,Hits,Low,Modes,Noise,db,ease,ramp,wave} from './dsp.js'

export const wheels=['car','van','lorry','artic','bus','cycle','harja','sf50','ananas','kauko','plough','pram','chair','case'] as const
export type Wheels=typeof wheels[number]
/** What a road user does now. The seed decides what drives it. */
export interface Trip {type:number;speed:number;power:number;brake:number;wet:number;snow:number;setts:number;seed:number;/** Steel in the tyres, from 0 to 1. */studs:number;/** How deep the water is that the wheels run through, from 0 to 1. */pool:number;/** Whoever cycles rests their legs now and then. */rests:boolean}

/** Tyres on the road, an engine or an electric motor, and air brakes. */
export class Road{
  readonly out=new Float32Array(BLOCK)
  readonly trip:Trip={type:0,speed:0,power:0,brake:0,wet:0,snow:0,setts:0,seed:0,studs:0,pool:0,rests:false}
  private readonly tread:Band
  private readonly belly:Band
  private readonly spray:Band
  /** Rubber is soft, so the road hums and does not hiss. */
  private readonly rubber:Low
  /** Most of what a tyre throws up is below 5 kHz. */
  private readonly mist:Low
  /** Fine drops that hiss off the tread, and the sheet of water from a puddle. */
  private readonly fine:Band
  private readonly sheet:Band
  private pool=0
  /** The pawls in the hub of a bicycle, and seconds until its rider pedals or rests again. */
  private readonly pawls:Modes
  private turns=2
  private pedals=true
  private readonly cobbles:Modes
  private readonly pipe:Modes
  private readonly clatter:Band
  private readonly crunch:Band
  private readonly steel:Band
  private readonly flutter:Drift
  private readonly stumble:Drift
  private readonly push=new Float32Array(BLOCK)
  private readonly hits:Hits
  private readonly drift:Drift
  private stone=0
  private strength=1
  private pace=1
  private fire=0
  private rev=14
  private hum=0
  private lug=0
  private click=0
  private wasFast=false
  private roll=0
  constructor(private readonly rate:number,private readonly noise:Noise){
    this.tread=new Band(rate,850,.75)
    this.belly=new Band(rate,130,.8)
    this.spray=new Band(rate,2700,.45)
    this.mist=new Low(rate,3300)
    this.fine=new Band(rate,5200,.7)
    this.sheet=new Band(rate,1700,.45)
    this.pawls=new Modes(rate,3)
    this.pawls.set([[2750,9,.9],[4350,11,1],[6900,9,.4]])
    this.rubber=new Low(rate,1500)
    this.clatter=new Band(rate,1900,.7)
    this.crunch=new Band(rate,620,.7)
    this.steel=new Band(rate,4700,.8)
    this.flutter=new Drift(noise,11)
    this.stumble=new Drift(noise,19)
    this.cobbles=new Modes(rate,4)
    this.cobbles.set([[95,2,.1],[190,2,.24],[420,1.8,.7],[850,1.6,.85]])
    this.pipe=new Modes(rate,5)
    this.hits=new Hits(rate,noise,8)
    this.drift=new Drift(noise,.7)
  }
  reset(){
    this.roll=this.pool=0
    this.wasFast=false
    this.hits.clear()
    const big=this.big
    this.pipe.set(big?[[62,2.4,.12],[124,3,.24],[260,3,.5],[540,3,.75],[1150,1.6,.65]]:[[78,3,.11],[155,3,.24],[330,3.4,.5],[720,2.4,.65],[1450,1.6,.45]])
  }
  private get kind(){return wheels[this.trip.type]}
  private get big(){return this.kind==='lorry'||this.kind==='artic'||this.kind==='bus'||this.kind==='sf50'||this.kind==='plough'}
  bell(){
    const {hits,noise}=this,pitch=noise.between(.94,1.07)
    for(const delay of [0,.11])for(const [hz,level,seconds] of [[2170,1,.7],[2183,.6,.6],[3575,.5,.35],[5630,.2,.2]])
      hits.add({hz:hz*pitch,level:db(82)*level,seconds,delay,attack:.001})
  }
  render(){
    const {out,trip:t,noise,rate}=this,v=Math.abs(t.speed),dt=BLOCK/rate
    out.fill(0)
    const slow=this.drift.step(dt)
    if(this.kind==='cycle')this.cycle(v,t)
    else if(this.kind==='kauko')this.express(v,slow)
    else if(this.kind==='pram'||this.kind==='chair'||this.kind==='case')this.pushed(v,t)
    else{
      this.tyres(v,t,slow)
      // Every third car and nearly half of the buses drink no fuel.
      const quiet=this.kind==='car'?t.seed%10<4:this.kind==='bus'?t.seed%10<6:this.kind==='van'&&t.seed%10<2
      if(quiet)this.motor(v,t)
      else this.engine(v,t,dt,slow)
      if(this.kind==='sf50'||this.kind==='harja'||this.kind==='ananas')this.tool(slow)
      if(this.kind==='plough')this.blade(v,slow)
    }
    const fast=v>1.4
    if(this.wasFast&&!fast&&this.big)this.hits.add({hz:3300,end:2300,q:.6,level:db(88),seconds:.5,delay:.35,attack:.01})
    this.wasFast=fast||this.wasFast&&v>.1
    this.hits.run(out)
    return out
  }
  private tyres(v:number,t:Trip,slow:number){
    const {out,noise,rate,push}=this
    if(v<.15&&this.roll<1e-5)return
    // Twice as fast is ten decibels louder, with a peak near 800 Hz. Water hisses above it.
    const heavy=this.big?1.9:1,goal=v<.15?0:db(99)*heavy*(v/11.1)**1.6*(1-.45*t.snow)*(1+.12*slow),step=(goal-this.roll)/BLOCK
    this.tread.to((this.big?640:860)*(1-.4*t.snow)*(.85+.15*Math.min(1.5,v/11)),.75)
    const wet=t.wet*(1-t.snow)*1.5*(1+.35*this.flutter.step(BLOCK/rate)),tone=(v/(this.big?.052:.031))/rate
    // A puddle lasts for as long as the wheels are in it. Its water flies up at once and falls slowly.
    const deep=t.pool*(1-.6*t.snow)*Math.min(1.4,v/8)*3.2,sink=(deep-this.pool)*ease(BLOCK/rate,deep>this.pool?.018:.16)/BLOCK,fine=.55*wet*Math.min(1.2,v/9)
    let level=this.roll,pool=this.pool
    this.roll=goal
    this.pool+=sink*BLOCK
    for(let i=0;i<BLOCK;i++){
      const x=noise.next()
      level+=step
      this.lug+=tone
      out[i]+=level*(2*this.rubber.run(this.tread.run(x))*(1+.25*wave(this.lug))+.9*this.belly.run(noise.next())+(.1+1.3*wet)*this.mist.run(this.spray.run(noise.next())))
      if(wet>.02){
        const y=noise.next()
        out[i]+=level*fine*this.fine.run(y)+(pool+=sink)*level*this.sheet.run(y)
      }
    }
    this.lug%=1
    this.winter(v,t,heavy)
    if(t.setts>.02&&v>.3){
      // One stone after the other under each wheel, none like the last.
      push.fill(0)
      const next=v*2/.13/rate
      for(let i=0;i<BLOCK;i++){
        this.stone+=next*this.pace
        if(this.stone>=1){this.stone-=1;this.strength=noise.between(.3,1.2);this.pace=noise.between(.6,1.6)}
        if(this.stone<.35)push[i]=this.strength*wave(this.stone/.7)
      }
      this.cobbles.run(push,out,db(92)*heavy*t.setts*Math.min(1.6,(v/8)**1.2)*3.4*(1-.7*t.snow))
    }
  }
  /** Snow packs under a tyre and breaks, and in winter most tyres here have studs, which rattle on whatever is bare. */
  private winter(v:number,t:Trip,heavy:number){
    const {out,noise,rate}=this,on=ramp(v,.2,2.5)
    if(t.snow>.05){
      const loud=db(104)*heavy*t.snow*on*(.5+.5*Math.min(1,v/9)),chance=(180+90*v)/rate
      for(let i=0;i<BLOCK;i++)out[i]+=loud*this.crunch.run(noise.chance(chance)?noise.next():0)
    }
    const bare=t.studs*(1-.85*t.snow)*(1-.35*t.wet)
    if(bare>.02){
      const loud=db(110)*heavy*bare*on*Math.min(1.5,(v/11)**.8),chance=Math.min(.12,190*v/rate)
      for(let i=0;i<BLOCK;i++)out[i]+=loud*this.steel.run(noise.chance(chance)?noise.next():0)
    }
  }
  private engine(v:number,t:Trip,dt:number,slow:number){
    const {out,noise,rate,big,push}=this,idle=big?10.5:13.2,most=big?26:41
    // Each gear takes the engine through the same climb.
    let ratio=big?9:7.2
    while(v*ratio>most*.86&&ratio>1.6)ratio*=.68
    const goal=Math.max(idle*(1+(t.seed%7-3)*.012),v*ratio*(1+.12*t.power))*(1+.05*slow)
    this.rev+=(goal-this.rev)*ease(dt,.18)
    // No two strokes take the same time, or the engine would hum a chord.
    const firing=this.rev*(big?3:2)*(1+.09*this.stumble.step(dt))/rate,load=.4+.6*Math.max(t.power,ramp(this.rev,idle*1.1,most)*.6)
    const knock=db(big?90:t.seed%10<8?76:82)*load*1.4
    push.fill(0)
    for(let i=0;i<BLOCK;i++){
      this.fire+=firing
      if(this.fire>=1){this.fire-=1;this.strength=noise.between(.78,1.1);this.click=1}
      const u=this.fire
      push[i]=this.strength*Math.exp(-u*5)*(u<.08?u/.08:1)-.17
      const rattle=(this.click*=.9965)*this.clatter.run(noise.next())
      out[i]+=rattle*knock
    }
    this.pipe.run(push,out,db(big?97:84)*load*2.4)
  }
  /** An electric drive, and the soft chord that warns people of one that crawls. */
  private motor(v:number,t:Trip){
    const {out,rate}=this,on=ramp(v,.1,.8),slow=on*(1-ramp(v,5,7.5)),whine=db(this.big?76:69)*(.3+.7*Math.max(t.power,t.brake))*ramp(v,.5,4)
    const base=(410+t.seed%5*22)*(1+.035*v)/rate,step=(this.big?58:88)*v/rate,warn=db(this.big?65:62)*slow
    if(on<=0)return
    for(let i=0;i<BLOCK;i++){
      const p=this.hum+=base,q=this.fire+=step
      out[i]+=warn*(wave(p)+.7*wave(p*1.5+.1*wave(p*.0125))+.35*wave(p*2.52))+whine*(wave(q)+.4*wave(2.02*q))
    }
    // The chord repeats after so many turns of its lowest note.
    this.hum%=400
    this.fire%=50
  }
  private cycle(v:number,t:Trip){
    const {out,noise,rate}=this
    if(v<.2)return
    const level=db(71)*Math.sqrt(v/5)*(1+.9*t.wet+t.setts),rides=this.pedalled(t)?1:0
    this.tread.to(1500*(1-.5*t.snow),.6)
    // A chain purrs. Whoever rolls lets the freewheel tick, the faster the faster it goes, and no pawl falls just like the last.
    const step=(rides?v*48/5.2:v*21/2.1)/rate,chain=db(65)*3,{push}=this
    push.fill(0)
    for(let i=0;i<BLOCK;i++){
      this.stone+=step
      if(this.stone>=1){this.stone-=noise.between(.86,1.14);this.click=noise.between(.6,1)}
      this.click*=rides?.982:.93
      if(rides)out[i]+=chain*this.click*this.clatter.run(noise.next())
      else push[i]=this.click*noise.next()
      out[i]+=level*1.6*this.tread.run(noise.next())
    }
    this.pawls.run(push,out,rides?0:db(80)*(.7+.06*v))
  }
  /** Whether the rider pedals. Your own legs say so themselves. */
  private pedalled({seed,rests}:Trip){
    if(!rests)return seed%3!==0
    this.turns-=BLOCK/this.rate
    if(this.turns<0){this.pedals=!this.pedals;this.turns=this.pedals?this.noise.between(3,9):this.noise.between(1.4,4)}
    return this.pedals
  }
  /** A long train: wheels, a wall of air and an edge of steel. */
  private express(v:number,slow:number){
    const {out,noise,rate}=this,u=Math.min(1.4,v/40)
    this.tread.to(420+700*u,.7)
    this.belly.to(90+110*u,.7)
    this.spray.to(2300+1500*u,.6)
    const beat=v/6.6/rate,roll=db(119)*u**1.5*(1+.2*slow),fan=db(94)
    for(let i=0;i<BLOCK;i++){
      const p=this.stone+=beat,x=noise.next(),thud=1+.35*Math.max(0,wave(p))
      out[i]+=roll*(1.7*this.tread.run(x)*thud+1.3*u*this.belly.run(noise.next())+.35*u*this.spray.run(x))+fan*(this.clatter.run(noise.next())*.5+.4*wave(this.fire+=98/rate))
    }
    this.stone%=1
    this.fire%=1
  }
  /** The small wheels of a pram, a wheelchair or a suitcase. They hum on asphalt, and every stone shakes the frame. */
  private pushed(v:number,t:Trip){
    const {out,noise,rate,push}=this,on=ramp(v,.1,.5),chair=this.kind==='chair',bag=this.kind==='case',loud=db(chair?55:bag?63:58)*on
    if(on<=0)return
    this.tread.to((chair?700:bag?1500:1050)*(1-.4*t.snow),.7)
    for(let i=0;i<BLOCK;i++)out[i]+=loud*Math.sqrt(v/1.4)*(1+.5*t.wet)*1.6*this.tread.run(noise.next())
    if(t.setts<.02)return
    push.fill(0)
    const next=v*2/(bag?.09:.12)/rate
    for(let i=0;i<BLOCK;i++){
      this.stone+=next*this.pace
      if(this.stone>=1){this.stone-=1;this.strength=noise.between(.25,1.1);this.pace=noise.between(.6,1.5)}
      if(this.stone<.3)push[i]=this.strength*wave(this.stone/.6)
    }
    this.cobbles.run(push,out,db(chair?74:bag?88:77)*on*t.setts*3.4*(1-.7*t.snow))
  }
  /** Steel over a street: a scrape that jumps from one bump to the next, and the plate rings with it. */
  private blade(v:number,slow:number){
    const {out,noise,rate,push}=this,on=ramp(v,.6,2.5),loud=db(84)*on
    if(on<=0)return
    this.clatter.to(1500*(1+.2*slow),.8)
    const next=v/.55/rate
    for(let i=0;i<BLOCK;i++){
      this.stone+=next*this.pace
      if(this.stone>=1){this.stone-=1;this.strength=noise.between(.5,1.2);this.pace=noise.between(.5,1.6)}
      const x=noise.next()*(.45+.55*this.strength*(.5+.5*wave(this.stone+.75)))
      push[i]=x*.2
      out[i]+=loud*1.2*this.clatter.run(x)
    }
    this.cobbles.run(push,out,loud*1.5)
  }
  /** Brushes, stones and pumps of the cars that look after the track. */
  private tool(slow:number){
    const {out,noise,trip,rate}=this,on=ramp(Math.abs(trip.speed),.3,1.2),kind=this.kind
    const grind=kind==='sf50',loud=db(kind==='ananas'?88:102)*on
    if(on<=0)return
    this.clatter.to((grind?2900:1300)*(1+.12*slow),.7)
    for(let i=0;i<BLOCK;i++){
      const p=this.hum+=(grind?96:31)/rate
      out[i]+=loud*this.clatter.run(noise.next())*(1.3+.5*wave(p))
    }
    this.hum%=1
  }
}

/** A sound that a filter shapes from noise and that anybody can have running, like a vent or a gutter. */
export class Blow{
  readonly out=new Float32Array(BLOCK)
  private readonly band:Band
  private readonly low:Low
  private readonly drift:Drift
  private blade=0
  private hum=0
  constructor(private readonly rate:number,private readonly noise:Noise){
    this.band=new Band(rate)
    this.low=new Low(rate,500)
    this.drift=new Drift(noise,.23)
  }
  private turns=-1
  /** A fan in a wall or on a roof. It runs down when its current is gone. */
  vent(seed:number,current=1){
    const {out,rate,noise}=this,dt=BLOCK/rate
    this.turns=this.turns<0?current:this.turns+(current-this.turns)*ease(dt,current>.5?.8:.5)
    const slow=this.drift.step(dt),v=this.turns,blade=(92+seed%7*13)*(1+.002*slow)*(.2+.8*v)/rate,hum=100/rate
    this.band.to((420+seed%5*95)*(.35+.65*v),.8)
    const loud=db(66+seed%4*1.6)*(1+.1*slow)*v**1.5
    for(let i=0;i<BLOCK;i++){
      const p=this.blade+=blade,h=this.hum+=hum
      out[i]=loud*(1.5*this.band.run(noise.next())+1.1*this.low.run(noise.next())+.05*(1+.3*wave(p/5))*(wave(p)+.5*wave(2*p))+.02*wave(h))
    }
    this.blade%=5
    this.hum%=1
    return out
  }
}
