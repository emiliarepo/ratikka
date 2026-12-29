import {BLOCK,Low,Modes} from './dsp.js'

const LINES=8
/** Echoes of echoes, too many to tell apart. Its size stays, and what the walls swallow changes. */
export class Hall{
  readonly left=new Float32Array(BLOCK)
  readonly right=new Float32Array(BLOCK)
  private readonly lines:Float32Array[]
  private readonly at=new Int32Array(LINES)
  private readonly gain=new Float64Array(LINES)
  private readonly dull=new Float64Array(LINES)
  private readonly last=new Float64Array(LINES)
  private norm=1
  private soft=.5
  constructor(private readonly rate:number,private readonly seconds:readonly number[]){
    this.lines=seconds.map(s=>new Float32Array(Math.round(s*rate)))
    this.to(1,5e3)
  }
  /** Seconds until a sound has died away, and the pitch from which on it does so sooner. */
  to(tail:number,hz:number){
    let sum=0
    for(let i=0;i<LINES;i++){
      this.gain[i]=10**(-3*this.seconds[i]/Math.max(.05,tail))
      sum+=this.gain[i]**2
    }
    this.norm=Math.sqrt(1-sum/LINES)/Math.sqrt(LINES)*2
    this.soft=1-Math.exp(-2*Math.PI*Math.min(hz,this.rate*.45)/this.rate)
  }
  run(input:Float32Array){
    const {lines,at,gain,last,left,right,norm,soft}=this
    for(let i=0;i<BLOCK;i++){
      let sum=0
      for(let k=0;k<LINES;k++){
        const y=lines[k][at[k]]
        last[k]+=soft*(y-last[k])
        sum+=this.dull[k]=last[k]*gain[k]
      }
      sum*=2/LINES
      const x=input[i]*norm+1e-18,d=this.dull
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
/** Out in the city, and inside a car. In a room this small each echo comes back within milliseconds. Lengths that share a
 * step agree on one pitch, and then the room sings it over everything, whatever the wheels do. */
export const street=[.0231,.0297,.0371,.0419,.0479,.0563,.0679,.0793],cabin=[.003131,.00402,.004114,.005417,.006226,.00788,.009176,.010016]

/** The body of a car, which hums along with what shakes it. */
export class Shell{
  private readonly modes:readonly [Modes,Modes]
  private readonly lows:readonly Low[]
  constructor(rate:number){
    this.modes=[new Modes(rate,5),new Modes(rate,5)]
    this.modes[0].set([[43,7,.9],[71,8,1],[118,9,.7],[186,8,.5],[291,9,.15]])
    this.modes[1].set([[46,7,.9],[67,8,1],[126,9,.7],[177,8,.5],[312,9,.15]])
    this.lows=[0,1,2,3].map(()=>new Low(rate,900))
  }
  hum(input:Float32Array,left:Float32Array,right:Float32Array,scale:number){
    this.modes[0].run(input,left,scale)
    this.modes[1].run(input,right,scale)
  }
  /** Steel and glass keep out most of the street, and nearly all of what is high. */
  muffle(left:Float32Array,right:Float32Array,hz:number){
    const [a,b,c,d]=this.lows
    for(const low of this.lows)low.to(hz)
    for(let i=0;i<left.length;i++){left[i]=b.run(a.run(left[i]));right[i]=d.run(c.run(right[i]))}
  }
}
