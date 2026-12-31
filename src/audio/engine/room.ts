import {BLOCK,Low,Modes} from './dsp.js'
import {machines,type Machine} from './tram.js'

const LINES=8,LEAST=.8
/** Metres from wall to wall in the street that `street` is made for. */
const USUAL=20
/** Echoes of echoes, too many to tell apart. The walls may move, and what they swallow changes. */
export class Hall{
  readonly left=new Float32Array(BLOCK)
  readonly right=new Float32Array(BLOCK)
  private readonly lines:Float32Array[]
  private readonly at=new Int32Array(LINES)
  /** Samples that each line lasts. */
  private readonly long=new Int32Array(LINES)
  private readonly from=new Int32Array(LINES)
  private readonly blur:readonly Blur[]
  /** The line whose walls move now, where its old end is, how loud that is, and how much of the new one is heard. */
  private moving=0
  private old=0
  private before=1
  private moved=1
  private readonly gain=new Float64Array(LINES)
  private readonly dull=new Float64Array(LINES)
  private readonly last=new Float64Array(LINES)
  private norm=0
  private goal=0
  private soft=.5
  /** It can grow to `most` times its size. */
  constructor(private readonly rate:number,private readonly seconds:readonly number[],private readonly most=1){
    this.lines=seconds.map(s=>new Float32Array(Math.round(s*rate*most)))
    this.blur=most>1?[new Blur(.0047*rate),new Blur(.0131*rate)]:[]
    for(const [i,s] of seconds.entries()){
      this.long[i]=Math.round(s*rate)
      this.from[i]=(this.lines[i].length-this.long[i])%this.lines[i].length
    }
    this.to(1,5e3)
  }
  /** Seconds until a sound has died away, the pitch from which on it does so sooner, and the metres from wall to wall. */
  to(tail:number,hz:number,wide=USUAL){
    // One line after the other, for walls that slide would bend the pitch.
    const {rate,long:longs,gain}=this,loud=(k:number)=>10**(-3*longs[k]/rate/Math.max(.05,tail))
    if(this.moved>=1){
      const k=this.moving=(this.moving+1)%LINES,long=Math.round(this.seconds[k]*rate*Math.max(LEAST,Math.min(this.most,wide/USUAL)))
      if(Math.abs(long/longs[k]-1)>.08){
        this.old=this.from[k]
        longs[k]=long
        this.from[k]=(this.at[k]-long+this.lines[k].length)%this.lines[k].length
        this.moved=0
        this.before=gain[k]/loud(k)
        this.last[k]*=this.before
      }
    }
    let sum=0
    for(let i=0;i<LINES;i++){
      gain[i]=loud(i)
      sum+=gain[i]**2
    }
    this.goal=Math.sqrt(1-sum/LINES)/Math.sqrt(LINES)*2
    this.soft=1-Math.exp(-2*Math.PI*Math.min(hz,rate*.45)/rate)
  }
  run(input:Float32Array){
    const {lines,at,from,gain,last,left,right,soft,moving,before}=this,step=1/(.03*this.rate),rise=(this.goal-this.norm)/BLOCK
    for(const blur of this.blur)input=blur.run(input)
    for(let i=0;i<BLOCK;i++){
      let sum=0
      for(let k=0;k<LINES;k++){
        const line=lines[k]
        let y=line[from[k]]
        if(++from[k]>=line.length)from[k]=0
        if(k===moving&&this.moved<1){
          y=line[this.old]*before*(1-this.moved)+y*this.moved
          if(++this.old>=line.length)this.old=0
          this.moved+=step
        }
        last[k]+=soft*(y-last[k])
        sum+=this.dull[k]=last[k]*gain[k]
      }
      sum*=2/LINES
      const x=input[i]*(this.norm+=rise)+1e-18,d=this.dull
      for(let k=0;k<LINES;k++){
        const line=lines[k]
        line[at[k]]=d[k]-sum+(k&1?-x:x)
        if(++at[k]>=line.length)at[k]=0
      }
      left[i]=d[0]-d[2]+d[4]-d[6]
      right[i]=d[1]-d[3]+d[5]-d[7]
    }
  }
}
/** Smears what comes in, so that walls far apart do not rattle like a stick along a fence. */
export class Blur{
  private readonly out=new Float32Array(BLOCK)
  private readonly line:Float32Array
  private at=0
  constructor(long:number){this.line=new Float32Array(Math.round(long))}
  run(input:Float32Array){
    const {line,out}=this
    for(let i=0;i<BLOCK;i++){
      const y=line[this.at],x=line[this.at]=input[i]+.62*y
      out[i]=y-.62*x
      if(++this.at>=line.length)this.at=0
    }
    return out
  }
}
/** How much less of the lowest tones comes from all around. The two sides of the body already hum apart. */
const DEEP=-.35
/** What fills a car comes from all of its walls and not from one point. Each ear gets the same sound with another smear of it, so nothing is lost where both are played as one. */
export class Around{
  private readonly blur:readonly Blur[]
  private readonly deep:Low
  constructor(rate:number){
    this.blur=[.0031,.0073,.0127].map(s=>new Blur(s*rate))
    this.deep=new Low(rate,260)
  }
  /** Returns the smeared sound. */
  run(input:Float32Array,left:Float32Array,right:Float32Array,much:number){
    for(const blur of this.blur)input=blur.run(input)
    const {deep}=this,k=deep.k
    let y=deep.y
    for(let i=0;i<BLOCK;i++){
      y+=k*(input[i]-y)
      // The rumble under a floor stands around the ears as well.
      const x=much*(input[i]+DEEP*y)
      left[i]+=x
      right[i]-=x
    }
    deep.y=y
    return input
  }
}
/** The lowest tones come up from the ground on all sides. Each ear gets the same with another turn of its waves, so one speaker loses nothing. */
export class Ground{
  private readonly blur:readonly Blur[]
  private readonly low:readonly [Low,Low]
  private readonly deep=new Float32Array(BLOCK)
  constructor(rate:number){
    this.blur=[.0113,.0197,.0293].map(s=>new Blur(s*rate))
    this.low=[new Low(rate,240),new Low(rate,240)]
  }
  run(input:Float32Array,left:Float32Array,right:Float32Array,much:number){
    const {deep,low:[a,b]}=this
    for(let i=0;i<BLOCK;i++)deep[i]=b.run(a.run(input[i]))
    let x:Float32Array=deep
    for(const blur of this.blur)x=blur.run(x)
    for(let i=0;i<BLOCK;i++){left[i]+=much*x[i];right[i]-=much*x[i]}
  }
}
/** Out in the city, once more in the city, and inside a car. Eight lines hold so few pitches that a long tail rings like a pipe, so a computer hears two halls at once. In a room this small each echo comes back within milliseconds. Lengths that share a
 * step agree on one pitch, and then the room sings it over everything, whatever the wheels do. */
export const street=[.0231,.0297,.0371,.0419,.0479,.0563,.0679,.0793],beyond=[.0251,.0317,.0349,.0447,.0509,.0601,.0641,.0827],cabin=[.003131,.00402,.004114,.005417,.006226,.00788,.009176,.010016]

/** How a body takes up the shaking of its wheels, near 45, 70, 125, 180 and 300 Hz. Rubber and springs keep the lowest from it. */
type Body=readonly [low:number,body:number,boom:number,drone:number,ring:number,level:number]
const usual:Body=[.06,1.8,2.5,.7,.8,1],bodies:Partial<Record<Machine,Body>>={
  x34:[.1,.8,.6,.7,1.2,1],valmet:[.1,2,1.9,.9,2.6,.69],sparakoff:[.2,.9,1.5,.8,1,.75]}
/** The body of a car, which hums along with what shakes it. */
export class Shell{
  private readonly modes:readonly [Modes,Modes]
  private readonly lows:readonly Low[]
  private type=-1
  constructor(rate:number){
    this.modes=[new Modes(rate,5),new Modes(rate,5)]
    this.lows=[0,1,2,3].map(()=>new Low(rate,900))
  }
  /** How loud it is inside. Old cars run rougher, and would drown the rest. */
  level=1
  become(type:number){
    if(type===this.type)return
    this.type=type
    const [low,body,boom,drone,ring,level]=bodies[machines[type]]??usual
    this.level=level
    this.modes[0].set([[43,7,low],[71,8,body],[130,6,boom],[186,8,drone],[291,9,ring]])
    this.modes[1].set([[46,7,low],[67,8,body],[121,6,boom],[177,8,drone],[312,9,ring]])
  }
  /** `other` is the same sound smeared, so that the two sides of the car do not shake alike. */
  hum(input:Float32Array,other:Float32Array,left:Float32Array,right:Float32Array,scale:number){
    this.modes[0].run(input,left,scale)
    this.modes[1].run(other,right,scale)
  }
  /** Steel and glass keep out most of the street, and nearly all of what is high. */
  muffle(left:Float32Array,right:Float32Array,hz:number){
    const [a,b,c,d]=this.lows
    for(const low of this.lows)low.to(hz)
    for(let i=0;i<left.length;i++){left[i]=b.run(a.run(left[i]));right[i]=d.run(c.run(right[i]))}
  }
}
