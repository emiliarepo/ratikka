import {BLOCK,Band,Drift,Low,Modes,Noise,db,ease,wave} from './dsp.js'

export interface Air {
  rain:number;wind:number;snow:number
  /** How much of the city hums in the distance, and how many leaves there are to rustle. */
  city:number;leaves:number
  speed:number
  /** Where the ears are: 0 outside, 1 in a saloon, 2 behind a windscreen. */
  inside:number
  /** Seconds into the sweep of the wipers, or less than none. */
  wiper:number
}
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
  private readonly slow:Drift
  private readonly blow:Drift
  private readonly flicker:Drift
  private readonly traffic:Drift
  private drop=0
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
    this.slow=new Drift(noise,.11)
    this.blow=new Drift(noise,.31)
    this.flicker=new Drift(noise,1.3)
    this.traffic=new Drift(noise,.17)
  }
  render(out:Float32Array,{rain,wind,snow,city,leaves}:Air){
    const {noise,rate}=this,dt=BLOCK/rate
    // Gusts come and go. What whistles does so only when they are strong.
    const g=Math.max(0,.55+.38*this.slow.step(dt)+.24*this.blow.step(dt)+.09*this.flicker.step(dt)),blow=wind*g
    this.rumble.to(70+190*blow)
    this.gust.to(230+420*blow,.6)
    this.gap.to(400+470*blow,16)
    const low=db(82)*blow**1.6*2.4,mid=db(80)*blow**1.8*1.6,whistle=db(74)*Math.max(0,blow-.34)**2*9,rustle=db(76)*leaves*blow**1.4*1.7
    const pass=.75+.25*this.traffic.step(dt),hum=db(68)*city*(1-.5*snow)*pass
    const chance=Math.min(.12,1150*rain/rate),thick=db(57)*rain,near=db(78)*Math.sqrt(rain),foliage=db(74)*leaves*rain
    for(let i=0;i<BLOCK;i++){
      const x=noise.next(),y=noise.next()
      let s=low*this.rumble.run(x)+mid*this.gust.run(y)+rustle*this.rustle.run(y)+hum*(4.5*this.far.run(y)+2.2*this.farther.run(x)+.5*this.air.run(y))
      if(whistle>0)s+=whistle*this.gap.run(x)
      if(rain>0){
        // Most drops are small and far away. Now and then a heavy one falls close by.
        this.drop=noise.chance(chance)?(noise.share()**4*2.4+.05)*(noise.share()<.5?-1:1):0
        s+=near*(1.5*this.splash.run(this.drop)+1.7*this.patter.run(this.drop))+thick*this.sheet.run(x)*1.2+foliage*2*this.leaf.run(this.drop)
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
  private readonly push=new Float32Array(BLOCK)
  private readonly rush:readonly [Low,Low]
  private readonly rubber:Band
  private readonly motor:Low
  private phase=0
  private rub=0
  constructor(private readonly rate:number,private readonly noise:Noise){
    this.sides=[new Side(rate,noise),new Side(rate,noise)]
    const both=<X>(make:()=>X):readonly [X,X]=>[make(),make()]
    this.tin=both(()=>new Modes(rate,5))
    this.glass=both(()=>new Modes(rate,4))
    for(const [i,m] of this.tin.entries())m.set([[318+i*17,7,.9],[545-i*22,8,1],[930+i*31,9,.7],[1660,8,.4],[2700,7,.2]])
    for(const [i,m] of this.glass.entries())m.set([[890-i*25,6,.8],[1480+i*40,7,1],[2650,8,.6],[4300,7,.35]])
    this.rush=both(()=>new Low(rate,260))
    this.rubber=new Band(rate,1150,1.2)
    this.motor=new Low(rate,900)
  }
  /** What everybody in the street hears. */
  open(air:Air){
    this.sides[0].render(this.left,air)
    this.sides[1].render(this.right,air)
  }
  /** Drops on the roof and the windscreen right above, the wipers, and the air that a fast car pushes away. */
  sheltered(left:Float32Array,right:Float32Array,{rain,snow,speed,inside,wiper}:Air){
    const {noise,rate,push}=this,v=Math.abs(speed),cab=inside===2
    const rush=db(60)*(v/14)**2.2*2.6
    for(let ear=0;ear<2;ear++){
      const out=ear?right:left,low=this.rush[ear]
      if(rush>1e-6){low.to(150+22*v);for(let i=0;i<BLOCK;i++)out[i]+=rush*low.run(noise.next())}
      if(rain<=0)continue
      // A moving car runs into more of them.
      const chance=Math.min(.1,rain*(190+v*(cab?16:7))/rate)
      for(let i=0;i<BLOCK;i++)push[i]=noise.chance(chance)?(noise.share()**3*2.2+.08)*(noise.share()<.5?-1:1):0
      this.tin[ear].run(push,out,db(cab?69:74)*2)
      this.glass[ear].run(push,out,db(cab?74:67)*2)
    }
    if(!cab||wiper<0)return
    // One sweep out and back, with a knock where the blade turns.
    const u=wiper/1.52,sweep=u<1?Math.abs(Math.sin(2*Math.PI*u)):0,was=this.rub
    this.rub+=(sweep-this.rub)*ease(BLOCK/rate,.02)
    this.rubber.to(620+800*sweep,1.3)
    const loud=db(snow?63:60)*2,whirr=db(48)*(u<1?1:0),slope=(this.rub-was)/BLOCK
    let e=was
    for(let i=0;i<BLOCK;i++){
      const x=loud*(e+=slope)*this.rubber.run(noise.next())+this.motor.run(whirr*(.12*wave(this.phase+=64/rate)+.5*wave(this.phase*3)+.4*wave(this.phase*7)))
      left[i]+=x
      right[i]+=x*.8
    }
    this.phase%=1
  }
}
