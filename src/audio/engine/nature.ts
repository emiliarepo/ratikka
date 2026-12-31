import {BLOCK,Band,Drift,Hits,Low,Noise,db,ease,wave} from './dsp.js'

export const calls=['gull','sparrow','crow','magpie','pigeon','tit','goose','duck','blackbird'] as const
export type Call=typeof calls[number]
/** One note: where it starts and ends, its highest point, how long, how rough and how rich. */
interface Note {at:number;long:number;from:number;top:number;to:number;level:number;rough:number;rich:number}
/** Calls that come out a little different each time. */
function notes(call:Call,n:Noise):Note[]{
  const list:Note[]=[],k=n.between(.93,1.08)
  const add=(at:number,long:number,from:number,top:number,to:number,level=1,rough=0,rich=0)=>list.push({at,long,from:from*k,top:top*k,to:to*k,level,rough,rich})
  if(call==='gull'){
    // The long call: one drawn note, then a laugh that slows down. Or just a mew.
    if(n.chance(.45)){
      add(0,.55,690,1010,760,.8,.1,.8)
      for(let i=0,at=.68,m=4+Math.floor(n.share()*5);i<m;i++){add(at,.2+i*.012,820,1290-i*22,900,1-.06*i,.12,.9);at+=.25+i*.018}
    }else for(let i=0,at=0;i<1+Math.floor(n.share()*3);i++){add(at,.46,780,1120,700,.7,.05,.6);at+=.62+n.share()*.5}
  }else if(call==='sparrow')for(let i=0,at=0,m=3+Math.floor(n.share()*9);i<m;i++){
    const f=n.between(3300,4700);add(at,n.between(.045,.085),f,f*1.32,f*.8,n.between(.5,1),.1,.15);at+=n.between(.12,.42)
  }else if(call==='crow')for(let i=0,at=0,m=2+Math.floor(n.share()*3);i<m;i++){add(at,.27,480,610,470,1,.75,1);at+=.44}
  else if(call==='magpie')for(let i=0,at=0,m=5+Math.floor(n.share()*7);i<m;i++){add(at,.055,1500,2100,1300,.8,.9,.7);at+=.092}
  else if(call==='pigeon')for(let i=0,at=0;i<2+Math.floor(n.share()*2);i++){add(at,.32,265,330,280,.7,.25,.1);add(at+.42,.7,300,390,285,1,.3,.1);at+=1.5}
  else if(call==='tit')for(let i=0,at=0,m=4+Math.floor(n.share()*4);i<m;i++){add(at,.11,4600,4700,4550,1);add(at+.17,.15,3350,3420,3300,.8);at+=.41}
  else if(call==='goose')for(let i=0,at=0,m=1+Math.floor(n.share()*3);i<m;i++){add(at,.13,360,430,380,.8,.5,1);add(at+.15,.24,560,680,520,1,.45,1);at+=.75}
  else if(call==='duck')for(let i=0,at=0,m=3+Math.floor(n.share()*4);i<m;i++){add(at,.15,420,520,360,1-.12*i,.7,1);at+=.22}
  else for(let i=0,at=0,m=4+Math.floor(n.share()*5);i<m;i++){
    // A blackbird: slow flutes, and a quick twitter at the end.
    const f=n.between(1700,2700);add(at,n.between(.14,.34),f,f*n.between(.9,1.25),f*n.between(.8,1.15),1,.02,.05);at+=n.between(.2,.42)
    if(i===m-1)for(let j=0;j<5;j++){add(at,.04,n.between(4200,6800),7000,4300,.35);at+=.055}
  }
  return list
}
const loudness:Record<Call,number>={gull:94,sparrow:71,crow:82,magpie:78,pigeon:62,tit:74,goose:80,duck:76,blackbird:78}

/** A bird that calls when it feels like it. */
export class Bird{
  readonly out=new Float32Array(BLOCK)
  private song:Note[]=[]
  private at=0
  private rest=2
  private phase=0
  private readonly grit:Low
  constructor(private readonly rate:number,private readonly noise:Noise){this.grit=new Low(rate,180)}
  reset(){this.song=[];this.rest=this.noise.between(.3,6)}
  /** `soon` is how eager it is, from 0 to 1. */
  render(type:number,soon:number){
    const {out,noise,rate}=this,call=calls[type],dt=BLOCK/rate
    out.fill(0)
    if(!this.song.length){
      this.rest-=dt*soon
      if(this.rest>0)return out
      this.song=notes(call,noise)
      this.at=0
    }
    const from=this.at,to=this.at+=dt
    let done=true
    for(const {at,long,from:a,top,to:b,level,rough,rich} of this.song){
      if(to<=at){done=false;continue}
      if(from>=at+long)continue
      done=false
      const loud=db(loudness[call])*level*1.6
      let p=this.phase
      for(let i=0;i<BLOCK;i++){
        const u=(from+i/rate-at)/long
        if(u<=0||u>=1)continue
        const hz=u<.35?a+(top-a)*Math.sin(u/.35*Math.PI/2):top+(b-top)*((u-.35)/.65)**1.6
        const g=this.grit.run(noise.next())*rough*5,e=Math.min(1,u*9)*Math.min(1,(1-u)*4)
        p+=hz*(1+.05*g)/rate
        out[i]+=loud*e*(1+g)*(wave(p)+rich*(.75*wave(2*p+.1)+.6*wave(3*p)+.35*wave(4*p+.3)+.2*wave(5*p)))/(1+rich)
      }
      this.phase=p%1
    }
    if(done){
      this.song=[]
      this.rest=noise.between(3,8)+noise.share()**2*26
    }
    return out
  }
}

/** Bubbles that close in water, each with a pitch that rises as it shrinks. */
class Bubbles{
  private readonly b=new Float64Array(14*5)
  constructor(private readonly rate:number,private readonly noise:Noise){}
  add(low:number,high:number,level:number){
    const {b,noise}=this
    for(let j=0;j<b.length;j+=5)if(b[j+1]<.004){
      const hz=low*(high/low)**noise.share()
      b[j]=hz/this.rate
      b[j+1]=1
      b[j+2]=0
      b[j+3]=level
      b[j+4]=0
      return
    }
  }
  run(out:Float32Array){
    const {b}=this
    for(let j=0;j<b.length;j+=5){
      let e=b[j+1],p=b[j+2],hz=b[j],risen=b[j+4]
      if(e<.004)continue
      // Small ones are higher and die sooner.
      const fall=Math.exp(-(.02+hz*.9)*hz*3),level=b[j+3],swell=hz*.6
      // One that is there at once is a tick, and a sea of them crackles like a loose wire.
      for(let i=0;i<out.length;i++){out[i]+=level*risen*e*wave(p+=hz);risen+=(1-risen)*swell;e*=fall;hz*=1.00006}
      b[j]=hz
      b[j+1]=e
      b[j+2]=p%1
      b[j+4]=risen
    }
  }
}

/** Where the water of a street falls: out of a rain pipe, or through a grate into the well below it. */
export const falls=['pipe','drain'] as const
export type Fall=typeof falls[number]

/** Water: waves against a quay, or a pipe that brings the rain down from a roof. */
export class Water{
  readonly out=new Float32Array(BLOCK)
  private readonly bubbles:Bubbles
  private readonly wash:Band
  private readonly slap:Band
  private readonly swell:Drift
  private readonly small:Drift
  private last=0
  private readonly falls:Hits
  private due=.4
  constructor(private readonly rate:number,private readonly noise:Noise){
    this.falls=new Hits(rate,noise,16)
    this.bubbles=new Bubbles(rate,noise)
    this.wash=new Band(rate,700,.6)
    this.slap=new Band(rate,240,1)
    this.swell=new Drift(noise,.42)
    this.small=new Drift(noise,1.9)
  }
  shore(wind:number){
    const {out,noise,rate}=this,dt=BLOCK/rate
    // A wave comes in, breaks on the stone and runs out between the gaps.
    const s=.5+.5*this.swell.step(dt),k=.5+.5*this.small.step(dt),a=(s*s*.8+.25*k*k)*(.6+wind),up=Math.max(0,a-this.last)
    this.last+=(a-this.last)*ease(dt,.25)
    this.wash.to(480+900*a,.55)
    const loud=db(76)
    for(let i=0;i<BLOCK;i++)out[i]=loud*(a*1.5*this.wash.run(noise.next())+2.6*up*this.slap.run(noise.next()))
    // They gurgle under a wave that breaks, softer than its wash. Between the waves the stone is quiet.
    if(noise.chance(dt*90*up))this.bubbles.add(210,760,loud*noise.between(.1,.4)*a)
    this.bubbles.run(out)
    return out
  }
  /** A drain: a deep gurgle in a well of stone, and after the rain a drop that falls a long way. */
  drain(flow:number,seed:number){
    const {out,noise,rate}=this,dt=BLOCK/rate,f=.85+seed%7*.06
    out.fill(0)
    if(flow>.1){
      const k=Math.max(.2,1+.6*this.small.step(dt)+.3*this.swell.step(dt)),loud=db(71)*Math.sqrt(flow)*k
      this.slap.to(215*f,3)
      this.wash.to(620*f,1.3)
      for(let i=0;i<BLOCK;i++)out[i]=loud*(1.3*this.slap.run(noise.next())+.5*this.wash.run(noise.next()))
      if(noise.chance(dt*26*flow*k))this.bubbles.add(170*f,820,loud*noise.between(.5,1.5))
      if(noise.chance(dt*16*flow))this.falls.add({hz:noise.between(1500,3400),q:1.3,level:loud*noise.between(.3,.8),seconds:.03,attack:.003})
    }else if((this.due-=dt)<0){
      this.due=noise.between(1.2,5)
      const loud=db(82)*noise.between(.4,1),hz=noise.between(620,980)*f
      for(const [delay,share] of [[0,1],[.045,.4],[.1,.22],[.17,.1]] as const)this.falls.add({hz,end:hz*1.35,level:share*loud,seconds:.07,delay,attack:.005})
    }
    this.falls.run(out)
    this.bubbles.run(out)
    return out
  }
  /** A rain pipe: water that tumbles down inside the tin, and breaks on the stone below its mouth. When the rain is over it drips, ever more seldom. */
  pipe(flow:number,seed:number){
    const {out,noise,rate}=this,dt=BLOCK/rate,f=.8+seed%9*.05
    out.fill(0)
    if(flow>.1){
      const k=1+.35*this.small.step(dt)+.2*this.swell.step(dt),loud=db(75)*Math.sqrt(flow)*k
      this.slap.to(340*f,3.4)
      this.wash.to(1050*f,1.6)
      for(let i=0;i<BLOCK;i++)out[i]=loud*(1.1*this.slap.run(noise.next())+.35*this.wash.run(noise.next()))
      for(let i=0;i<2;i++)if(noise.chance(dt*34*flow))this.bubbles.add(420*f,1900,loud*noise.between(.2,.8))
      if(noise.chance(dt*70*flow))this.falls.add({hz:noise.between(2300,6400),q:1.2,level:loud*noise.between(.25,.8),seconds:noise.between(.008,.022),attack:.002})
    }else if((this.due-=dt)<0){
      this.due=noise.between(.35,.9)*(1+seed%5*.45)*(.12/Math.max(.02,flow))**.6
      const loud=db(87)*noise.between(.5,1)
      this.falls.add({hz:noise.between(3000,5200),q:1.1,level:.7*loud,seconds:.014,attack:.002})
      this.falls.add({hz:noise.between(880,1500)*f,end:1900*f,level:.5*loud,seconds:.045,delay:.007,attack:.004})
      // It rings in the shoe of the pipe.
      this.falls.add({hz:410*f,level:.3*loud,seconds:.09,delay:.003,attack:.004})
    }
    this.falls.run(out)
    this.bubbles.run(out)
    return out
  }
}

/** What happens once and somewhere else: a siren or a tower. */
export class Event{
  readonly out=new Float32Array(BLOCK)
  private readonly hits:Hits
  private phase=0
  private turn=0
  private due=0
  private left=0
  constructor(private readonly rate:number,private readonly noise:Noise){this.hits=new Hits(rate,noise,28)}
  reset(){this.hits.clear();this.due=0;this.left=-1;this.turn=0}
  /** It wails up and down, and hurries before a crossing. */
  siren(hurry:number){
    const {out,rate}=this,dt=BLOCK/rate
    this.turn=(this.turn+dt*(hurry>.5?1/.42:1/4.6))%1
    const u=this.turn,sweep=u<.42?u/.42:1-(u-.42)/.58,step=(640+860*sweep**.8)/rate,loud=db(115)
    for(let i=0;i<BLOCK;i++){
      const p=this.phase+=step
      out[i]=loud*(wave(p)+.5*wave(2*p)+.42*wave(3*p)+.2*wave(5*p))*.55
    }
    this.phase%=1
    return out
  }
  /** A bell in a tower: the hum, the prime, a minor third, a fifth and the note it is known by. */
  church(strokes:number,pitch:number){
    const {out,hits,noise}=this
    out.fill(0)
    if(this.left<0)this.left=strokes
    this.due-=BLOCK/this.rate
    if(this.left>0&&this.due<=0){
      this.left--
      this.due=2.55+noise.next()*.02
      const loud=db(119)*noise.between(.88,1)
      for(const [ratio,level,seconds] of [[.5,.5,9],[1,.75,6.5],[1.2,.8,5],[1.503,.4,3.4],[2,1,4],[2.52,.3,1.8],[3.01,.36,1.6],[4.16,.24,1]])
        hits.add({hz:pitch*ratio*(1+noise.next()*.0004),level:loud*level,seconds,attack:.004})
    }
    hits.run(out)
    return out
  }
}
