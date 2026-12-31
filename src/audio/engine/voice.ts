import {BLOCK,Band,Low,ease} from './dsp.js'
import {WALL,WALLS,WALL_AT} from './packet.js'

/** Metres in which an echo fades past the end of a wall. */
const EDGE=3
/** Metres to where an underpass begins to let a sound out. */
const VAULT=9
const SOUND=343,HEAD=.0875,JUMP=6
/** One sound at a place. What it says now is heard once it has travelled here, which also bends the pitch of whatever passes. */
export class Voice{
  /** What comes straight here, before anybody turns it to a side. */
  readonly straight=new Float32Array(BLOCK)
  private readonly line:Float32Array
  private readonly mask:number
  private at=0
  x=0;y=0;z=1
  gain=0
  cut=2e4
  /** How much stone is overhead, from 0 to 1. What is beyond its ends hardly fills it. */
  vault=0
  /** Seconds in which it ends when another needs its place. What has gone on for long must not break off. */
  ends=.03
  /** Seconds in which it comes in. */
  begins=.05
  private near=NaN
  private nearer=0
  private lag=0
  /** Where the page last said it was, how fast it was coming or going, and how long ago that was. */
  private told=NaN
  private pace=0
  private since=0
  private last=0
  private loud=0
  private readonly air:Band
  private readonly shade:readonly [Low,Low]
  private pan=0
  private back=0
  private readonly walls:{lag:number;loud:number;pan:number;low:Low}[]
  /** From 0 to 1, while it comes in or makes room for another. */
  private shown=0
  private filtered=0
  constructor(private readonly rate:number,seconds:number){
    this.line=new Float32Array(2**Math.ceil(Math.log2(seconds*rate)))
    this.mask=this.line.length-1
    this.air=new Band(rate,2e4,.7)
    this.shade=[new Low(rate,2e4),new Low(rate,2e4)]
    this.walls=Array.from({length:WALLS},()=>({lag:NaN,loud:0,pan:0,low:new Low(rate,4200)}))
  }
  get silent(){return this.shown<=0}
  /** Forget the old sound. */
  reset(){
    this.line.fill(0)
    this.near=NaN
    this.loud=this.last=0
    this.filtered=0
    for(const w of this.walls){w.lag=NaN;w.loud=0}
  }
  /** `turned` puts it to its side here, and otherwise the browser does that with `straight`. */
  run(input:Float32Array,left:Float32Array,right:Float32Array,echoLeft:Float32Array,echoRight:Float32Array,send:Float32Array,now:ArrayLike<number>,echoes:number,sounds:boolean,turned:boolean,spread:number,open:number,leaves=false){
    const {line,mask,rate,straight,at,air}=this,dt=BLOCK/rate,most=mask-BLOCK-4
    // Whoever falls silent at once leaves a step in the air, so the last sample fades.
    if(sounds||leaves){for(let i=0;i<BLOCK;i++)line[at+i&mask]=input[i];this.last=input[BLOCK-1]}
    else for(let i=0;i<BLOCK;i++)line[at+i&mask]=this.last*=.985
    const {x,y,z}=this,far=Math.sqrt(x*x+y*y+z*z)
    // Nothing in a street jumps this far. The view changed, so the sound ends here and begins again over there.
    const jumps=!(Math.abs(far-this.near)<JUMP)
    if(jumps&&!(this.loud>1e-4)){this.near=this.nearer=far;this.pace=0;this.lag=Math.min(most,far/SOUND*rate);this.shown=0}
    const wanted=sounds&&!(Math.abs(far-this.near)>=JUMP),k=ease(dt,.035)
    // The page speaks when it can. Until then everything goes on as it went.
    this.since+=dt
    if(far!==this.told){
      const pace=(far-this.told)/Math.max(.012,this.since)
      this.pace=Math.abs(pace)<60?this.pace+(pace-this.pace)*.35:0
      this.told=far
      this.since=0
    }
    if(wanted)this.near+=(far+this.pace*Math.min(.12,this.since)-this.near)*k
    this.nearer+=(this.near-this.nearer)*k
    const lag=Math.min(most,Math.max(2,this.nearer/SOUND*rate)),from=this.lag
    this.lag=lag
    this.shown=wanted?Math.min(1,this.shown+dt/this.begins):Math.max(0,this.shown-dt/this.ends)
    const was=this.loud,goal=this.gain*this.shown/Math.max(.8,this.nearer)
    const loud=this.loud=was+(goal-was)*ease(dt,this.shown<1&&!wanted?this.ends/5:.02)
    // Air swallows what is high, and a wall more than that.
    const cut=Math.min(this.cut,22e3/(1+this.nearer/42))
    this.filtered+=(cut-this.filtered)*(this.filtered?ease(dt,.06):1)
    air.to(this.filtered,.62)
    const slide=(lag-from)/BLOCK,rise=(loud-was)/BLOCK
    for(let i=0;i<BLOCK;i++){
      const d=from+slide*(i+1),p=at+i-d,n=Math.floor(p),u=p-n
      const a=line[n-1&mask],b=line[n&mask],c=line[n+1&mask],e=line[n+2&mask]
      const h=b+.5*u*(c-a+u*(2*a-5*b+4*c-e+u*(3*(b-c)+e-a)))
      straight[i]=air.low(h)*(was+rise*(i+1))
    }
    // The street answers with nearly the same strength to a sound that is near and one that is far.
    const near=Math.max(.8,this.nearer),reach=open*near/(1+near/spread+this.vault*(near/VAULT)**2)
    for(let i=0;i<BLOCK;i++)send[i]+=straight[i]*reach
    if(turned)this.turn(left,right,dt)
    for(let j=0;j<echoes;j++){
      const o=WALL_AT+j*WALL,w=this.walls[j],nx=now[o],nz=now[o+1],gap=now[o+2]-(x*nx+z*nz)
      const ix=x+2*gap*nx,iz=z+2*gap*nz,path=Math.sqrt(ix*ix+iz*iz+y*y),there=gap>0&&path<120
      // It comes back from one place on the wall. Near the end of a front it fades, and where a side street opens there is none.
      const foot=gap>0?(x*nz-z*nx)*now[o+2]/(now[o+2]+gap):0,whole=Math.min(1,Math.max(0,.5+(foot-now[o+4])/EDGE))*Math.min(1,Math.max(0,.5+(now[o+5]-foot)/EDGE))
      const goal=there?now[o+3]*whole*open*this.gain*this.shown/Math.max(1.5,path):0
      const next=w.loud+(goal-w.loud)*ease(dt,.06)
      if(next<1e-6&&w.loud<1e-6){w.loud=0;w.lag=NaN;continue}
      const aim=Math.min(most,(there?path:0)/SOUND*rate)
      if(Number.isNaN(w.lag))w.lag=aim
      const before=w.lag
      // A wall that begins or ends must not bend the pitch.
      const step=there?(aim-w.lag)*ease(dt,.12):0
      w.lag+=Math.max(-BLOCK*.06,Math.min(BLOCK*.06,step))
      w.pan+=((path?ix/path:0)-w.pan)*ease(dt,.08)
      const l=Math.sqrt(.5-.42*w.pan),r=Math.sqrt(.5+.42*w.pan),move=(w.lag-before)/BLOCK,grow=(next-w.loud)/BLOCK
      const {low}=w,kl=low.k
      let e=w.loud,heard=low.y
      for(let i=0;i<BLOCK;i++){
        const p=at+i-before-move*(i+1),n=Math.floor(p),u=p-n
        heard+=kl*(line[n&mask]*(1-u)+line[n+1&mask]*u-heard)
        const s=heard*(e+=grow)
        echoLeft[i]+=s*l
        echoRight[i]+=s*r
      }
      low.y=heard
      w.loud=next
    }
    this.at=this.at+BLOCK&mask
  }
  private delayed=new Float32Array(64)
  private hold=0
  /** Later, softer and duller at the ear on the far side, and duller behind. */
  private turn(left:Float32Array,right:Float32Array,dt:number){
    const {x,z,straight,shade,delayed,rate}=this,flat=Math.sqrt(x*x+z*z)+.15
    this.pan+=(x/flat-this.pan)*ease(dt,.04)
    this.back+=(Math.max(0,-z/flat)-this.back)*ease(dt,.06)
    const side=this.pan,far=Math.abs(side),late=HEAD/SOUND*rate*(Math.asin(Math.min(1,far))+far)
    const near=side>0?right:left,away=side>0?left:right,a=shade[0],b=shade[1]
    a.to(16e3-10e3*this.back)
    b.to(Math.max(1400,(16e3-10e3*this.back)*(1-.88*far)))
    const l=.72+.28*far,r=.72*(1-.62*far)
    const whole=Math.floor(late),u=late-whole
    const ka=a.k,kb=b.k,much=1-u
    let n=this.hold,ya=a.y,yb=b.y
    for(let i=0;i<BLOCK;i++,n=n+1&63){
      const s=straight[i]
      delayed[n]=s
      ya+=ka*(s-ya)
      yb+=kb*(delayed[n-whole&63]*much+delayed[n-whole-1&63]*u-yb)
      near[i]+=l*ya
      away[i]+=r*yb
    }
    this.hold=n
    a.y=ya
    b.y=yb
  }
}
