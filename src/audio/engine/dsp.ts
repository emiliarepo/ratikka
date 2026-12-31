/** Samples that the browser asks for at a time. */
export const BLOCK=128
const TABLE=8192,SINE=Float32Array.from({length:TABLE+1},(_,i)=>Math.sin(i/TABLE*2*Math.PI))
/** The sine of a phase that counts whole turns. */
export const wave=(turns:number)=>SINE[(turns-Math.floor(turns))*TABLE|0]
export const unit=(x:number)=>x<0?0:x>1?1:x
export const ramp=(x:number,a:number,b:number)=>{const u=unit((x-a)/(b-a));return u*u*(3-2*u)}
/** Sound pressure in dB at the ear as an amplitude. 100 dB fill the scale. */
export const db=(level:number)=>10**((level-100)/20)
/** The share of the way to its goal that a value covers in `dt` seconds. */
export const ease=(dt:number,tau:number)=>1-Math.exp(-dt/tau)

/** Numbers without a pattern that anybody hears, and the same ones on every run. */
export class Noise{
  constructor(private seed:number){}
  /** From −1 to 1. */
  next(){return (this.seed=Math.imul(this.seed,1664525)+1013904223|0)*4.656612873077393e-10}
  /** From 0 to 1. */
  share(){return this.next()*.5+.5}
  between(a:number,b:number){return a+(b-a)*this.share()}
  chance(p:number){return this.share()<p}
}

/** A value that wanders between −1 and 1, about `rate` times a second. */
export class Drift{
  private from=0
  private to=0
  private at=1
  constructor(private readonly noise:Noise,public rate:number){}
  step(dt:number){
    this.at+=dt*this.rate
    if(this.at>=1){this.at%=1;this.from=this.to;this.to=this.noise.next()}
    const u=this.at
    return this.from+(this.to-this.from)*u*u*(3-2*u)
  }
}

/** Lets low sounds through. */
export class Low{
  y=0
  k=1
  constructor(private readonly rate:number,hz=1e3){this.to(hz)}
  to(hz:number){this.k=1-Math.exp(-2*Math.PI*Math.min(hz,this.rate*.45)/this.rate)}
  run(x:number){return this.y+=this.k*(x-this.y)}
}

/** A state variable filter, whose pitch can move without a click. */
export class Band{
  private s1=0
  private s2=0
  private a1=0
  private a2=0
  private a3=0
  private k=1
  constructor(private readonly rate:number,hz=1e3,q=1){this.to(hz,q)}
  to(hz:number,q:number){
    const g=Math.tan(Math.PI*Math.min(hz,this.rate*.45)/this.rate)
    this.k=1/q
    this.a1=1/(1+g*(g+this.k))
    this.a2=g*this.a1
    this.a3=g*this.a2
  }
  /** The band around the pitch, as loud there as it came in. */
  run(x:number){
    const v3=x-this.s2,v1=this.a1*this.s1+this.a2*v3,v2=this.s2+this.a2*this.s1+this.a3*v3
    this.s1=2*v1-this.s1
    this.s2=2*v2-this.s2
    return v1*this.k
  }
  /** Everything below the pitch. */
  low(x:number){
    const v3=x-this.s2,v1=this.a1*this.s1+this.a2*v3,v2=this.s2+this.a2*this.s1+this.a3*v3
    this.s1=2*v1-this.s1
    this.s2=2*v2-this.s2
    return v2
  }
  /** Everything above the pitch. */
  high(x:number){
    const v3=x-this.s2,v1=this.a1*this.s1+this.a2*v3,v2=this.s2+this.a2*this.s1+this.a3*v3
    this.s1=2*v1-this.s1
    this.s2=2*v2-this.s2
    return x-this.k*v1-v2
  }
}

/** Pitch in Hz, how long it rings, and how loud. */
export type Mode=readonly [hz:number,q:number,gain:number]
/** Things that ring when something hits or rubs them. */
export class Modes{
  private readonly c:Float64Array
  private n=0
  constructor(private readonly rate:number,private readonly most:number){this.c=new Float64Array(most*5)}
  private x1=0
  private x2=0
  set(modes:readonly Mode[]){
    this.n=Math.min(this.most,modes.length)
    for(let i=0;i<this.n;i++){
      const [hz,q,gain]=modes[i],w=2*Math.PI*hz/this.rate,r=Math.exp(-w/(2*q))
      this.c[i*5]=2*r*Math.cos(w)
      this.c[i*5+1]=-r*r
      // A band of noise comes out as loud as it went in, whatever the ring.
      this.c[i*5+2]=gain*.5*Math.sqrt(1-r)
    }
  }
  /** Adds the ring of `x` to `out`. */
  run(x:Float32Array,out:Float32Array,scale=1){
    const {c}=this,last=x.length-1
    for(let k=0;k<this.n*5;k+=5){
      const a=c[k],b=c[k+1],g=c[k+2]*scale
      let y1=c[k+3],y2=c[k+4],x1=this.x1,x2=this.x2
      for(let i=0;i<x.length;i++){
        const now=x[i],y=now-x2+a*y1+b*y2
        out[i]+=g*y
        x2=x1
        x1=now
        y2=y1
        y1=y
      }
      c[k+3]=Math.abs(y1)<1e-15?0:y1
      c[k+4]=Math.abs(y2)<1e-15?0:y2
    }
    this.x1=x[last]
    this.x2=x[last-1]
  }
}

/** Short knocks that are due later, sample by sample. */
export class Knocks{
  private readonly q:Float64Array
  private n=0
  constructor(private readonly rate:number,private readonly most=24){this.q=new Float64Array(most*3)}
  get busy(){return this.n>0}
  /** After `delay` seconds something pushes for `length` seconds. */
  add(delay:number,force:number,length:number){
    if(this.n>=this.most)return
    this.q[this.n*3]=-Math.round(Math.max(0,delay)*this.rate)
    this.q[this.n*3+1]=force
    this.q[this.n*3+2]=Math.max(2,Math.round(length*this.rate))
    this.n++
  }
  run(out:Float32Array){
    const {q}=this
    for(let j=0;j<this.n;){
      const o=j*3,force=q[o+1],length=q[o+2]
      let t=q[o]
      for(let i=Math.max(0,-t);i<out.length&&t+i<length;i++)out[i]+=force*(.5-.5*wave((t+i)/length+.25))
      t+=out.length
      q[o]=t
      if(t>=length){this.n--;q.copyWithin(o,this.n*3,this.n*3+3)}else j++
    }
  }
}

/** One short tone, or a band of noise when `q` is given. */
export interface Hit {hz:number;level:number;seconds:number;delay?:number;q?:number;end?:number;attack?:number}
const HIT=10
/** Bells, chimes and other single sounds. */
export class Hits{
  private readonly h:Float64Array
  private readonly bands:Band[]
  private n=0
  constructor(private readonly rate:number,private readonly noise:Noise,private readonly most=24){
    this.h=new Float64Array(most*HIT)
    this.bands=Array.from({length:most},()=>new Band(rate))
  }
  get busy(){return this.n>0}
  add({hz,level,seconds,delay=0,q=0,end=hz,attack=.004}:Hit){
    if(this.n>=this.most)return
    const o=this.n*HIT,{h}=this
    h[o]=-Math.round(delay*this.rate)
    h[o+1]=seconds*this.rate
    h[o+2]=Math.min(attack,seconds*.5)*this.rate
    h[o+3]=level
    h[o+4]=hz
    h[o+5]=end
    h[o+6]=q
    h[o+7]=0
    this.n++
  }
  run(out:Float32Array){
    const {h,rate}=this,m=out.length
    for(let j=0;j<this.n;){
      const o=j*HIT,length=h[o+1],attack=h[o+2],q=h[o+6]
      let t=h[o]
      if(t+m>0){
        // Pitch and level move in one line through a block.
        const u=unit(t/length),v=unit((t+m)/length)
        const bend=Math.min(1,(u+v)*.72),hz=h[o+4]*(h[o+5]/h[o+4])**bend
        const at=(t:number)=>t<=0?0:t<attack?t/attack:Math.exp(-7.5*(t-attack)/(length-attack))*(1-unit((t/length-.9)*10))
        const a=at(t),slope=(at(t+m)-a)/m,level=h[o+3]
        if(q){
          const band=this.bands[j]
          band.to(hz,q)
          for(let i=Math.max(0,-t);i<m;i++)out[i]+=level*(a+slope*i)*band.run(this.noise.next())*2
        }else{
          let phase=h[o+7]
          const step=hz/rate
          for(let i=Math.max(0,-t);i<m;i++)out[i]+=level*(a+slope*i)*wave(phase+=step)
          h[o+7]=phase%1
        }
      }
      t+=m
      h[o]=t
      if(t>=length){
        this.n--
        h.copyWithin(o,this.n*HIT,(this.n+1)*HIT)
        const last=this.bands[this.n]
        this.bands[this.n]=this.bands[j]
        this.bands[j]=last
      }else j++
    }
  }
  clear(){this.n=0}
}
