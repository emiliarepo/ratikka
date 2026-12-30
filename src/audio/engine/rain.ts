import {BLOCK,Band,Modes,Noise,db,wave,type Mode} from './dsp.js'
import type {Floor} from './people.js'

/** What the rain drums on overhead. */
export const drums=['stone','glass','cloth','leaves','metal'] as const
export type Drum=typeof drums[number]
interface Skin {modes:readonly Mode[];level:number}
const skins:Record<Drum,Skin>={
  // Nothing drums through half a metre of concrete.
  stone:{modes:[[130,2,.5],[310,2,.3]],level:52},
  glass:{modes:[[390,6,.8],[720,7,1],[1290,8,.9],[2350,8,.6],[3900,7,.35]],level:73},
  cloth:{modes:[[150,2.2,.9],[270,2.4,1],[520,2.2,.7],[1100,1.8,.3]],level:77},
  metal:{modes:[[210,4,.7],[390,5,1],[690,6,.9],[1240,6,.55],[2300,5,.2]],level:73},
  leaves:{modes:[[620,1.6,.6],[1250,1.6,1],[2400,1.6,.8]],level:66},
}
/** The roof above the ears in the rain. */
export class Awning{
  private readonly skins:readonly [Modes,Modes]
  private readonly soft:readonly [Band,Band]
  private readonly push=[new Float32Array(BLOCK),new Float32Array(BLOCK)] as const
  private kind=-1
  constructor(private readonly rate:number,private readonly noise:Noise){
    this.skins=[new Modes(rate,5),new Modes(rate,5)]
    this.soft=[new Band(rate,1500,.6),new Band(rate,1500,.6)]
  }
  run(left:Float32Array,right:Float32Array,kind:number,rain:number,share:number){
    const {noise,push}=this,{modes,level}=skins[drums[kind]]
    if(kind!==this.kind){
      this.kind=kind
      for(const skin of this.skins)skin.set(modes)
    }
    const chance=240*Math.max(1,rain)/this.rate,small=1.5*Math.min(1,Math.sqrt(rain)),wash=.08*Math.sqrt(rain),loud=db(level)*2*share
    for(const [ear,x] of push.entries()){
      const soft=this.soft[ear]
      for(let i=0;i<BLOCK;i++)x[i]=4*soft.low(wash*noise.next()+(noise.chance(chance)?noise.next()*small:0))
    }
    // Both ears are under the same roof.
    for(let i=0;i<BLOCK;i++){
      const [a,b]=push,l=a[i],r=b[i]
      a[i]=l+.5*r
      b[i]=r+.5*l
    }
    this.skins[0].run(push[0],left,loud)
    this.skins[1].run(push[1],right,loud)
  }
}

const MOST=24,DROP=9
/** Drops that fall within a few steps, one by one. Each is a splat of a few milliseconds, or a bubble that closes and
 * sings. None begins at full strength, for that would tick like a loose wire. */
export class Drops{
  private readonly d=new Float64Array(MOST*DROP)
  private n=0
  constructor(private readonly rate:number,private readonly noise:Noise){}
  /** `rough` is 0 for a clear tone and 1 for a splash around that pitch. */
  private add(hz:number,rough:number,seconds:number,level:number,side:number,delay=0){
    if(this.n>=MOST)return
    const {d,rate}=this,o=this.n++*DROP
    d[o]=-delay*rate
    d[o+1]=hz/rate
    d[o+2]=rough
    d[o+3]=Math.exp(-1/(seconds*rate))
    d[o+4]=db(level)*(1-.7*Math.max(0,side))
    d[o+5]=db(level)*(1+.7*Math.min(0,side))
    d[o+6]=this.noise.share()
    d[o+7]=1
    d[o+8]=1/(rate*Math.min(.0025,seconds*.35))
  }
  private splash(level:number,side:number,wet:boolean){
    const {noise}=this
    this.add(noise.between(1400,3000),.35,noise.between(.005,.01),level-4,side)
    if(wet)this.add(noise.between(800,2500),.01,noise.between(.009,.02),level-3,side,noise.between(.003,.009))
  }
  /** One block of rain on `floor`, with a car `tin` near and a roof that keeps `share` of it away. */
  run(left:Float32Array,right:Float32Array,floor:Floor,rain:number,share:number,tin:number){
    const {noise}=this,dt=BLOCK/this.rate,side=noise.next(),level=noise.between(74,79)+9*Math.log10(rain)
    if(noise.chance(26*rain*(1-share)*dt)){
      if(noise.chance(tin*.6)){
        const hz=noise.between(560,1350)
        this.add(hz,.04,noise.between(.014,.03),level,side)
        this.add(hz*2.76,.1,noise.between(.006,.012),level-4,side)
      }else if(floor==='grass'||floor==='grit'||floor==='snow')this.add(noise.between(500,1500),.7,noise.between(.005,.009),level,side)
      else this.splash(level,side,noise.chance(.6))
    }
    // Along the edge of a roof the water gathers, and falls in fat drops.
    if(share>.5&&noise.chance(5*rain*share*dt)){
      this.splash(level-5,side,false)
      this.add(noise.between(480,1250),.008,noise.between(.02,.042),level-3,side,.005)
    }
    if(this.n)this.sound(left,right)
  }
  private sound(left:Float32Array,right:Float32Array){
    const {d,noise}=this
    for(let j=0;j<this.n;){
      const o=j*DROP,step=d[o+1],rough=d[o+2],fall=d[o+3],a=d[o+4],b=d[o+5],rise=d[o+8]
      let t=d[o],p=d[o+6],e=d[o+7]
      for(let i=Math.max(0,Math.ceil(-t));i<BLOCK;i++){
        p+=step*(1+rough*3*noise.next()+(rough<.02?.12*(1-e):0))
        const x=e*Math.min(1,(t+i)*rise)*wave(p)
        e*=fall
        left[i]+=a*x
        right[i]+=b*x
      }
      d[o]=t+=BLOCK
      d[o+6]=p%1
      d[o+7]=e
      if(e<.003){this.n--;d.copyWithin(o,this.n*DROP,(this.n+1)*DROP)}else j++
    }
  }
}
