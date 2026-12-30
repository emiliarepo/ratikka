import {BLOCK,Band,Drift,Hits,Knocks,Modes,Noise,db,ease,ramp} from './dsp.js'

/** Seconds between two times that the driver shifts in the seat, and between two sighs. */
const SHIFT=[24,80] as const,SIGH=[150,480] as const
/** Seconds that the seat stays quiet after it has creaked. */
const REST=7
/** Loudness in dB of a sleeve, a creak of the seat, its air spring and a breath, and how much more of that breath one hears when everything else is quiet, at the ears of whoever has them. */
const CLOTH=57,SEAT=55,CUSHION=62,BREATH=50,HUSH=15

/** Whoever drives wears a jacket, sits on a sprung seat and breathes. All of it is soft, and only a tram that waits at night lets one hear the breath. */
export class Driver{
  private readonly sleeve:Band
  private readonly folds:Band
  private readonly throat:Band
  private readonly nose:Band
  private readonly seat:Modes
  private readonly creaks:Knocks
  private readonly hits:Hits
  private readonly push=new Float32Array(BLOCK)
  private readonly crumple:Drift
  private rub=0
  private wanted=0
  private left=0
  private phase=0
  private pace=4.2
  private deep=0
  private shift:number
  private sigh:number
  private rested=REST
  /** How hard the last jolts were, for one gets used to them. */
  private used=.12
  constructor(private readonly rate:number,private readonly noise:Noise){
    this.sleeve=new Band(rate,2300,.6)
    this.folds=new Band(rate,950,.8)
    this.throat=new Band(rate,620,1.3)
    this.nose=new Band(rate,2300,1)
    this.seat=new Modes(rate,4)
    this.seat.set([[205,8,.8],[418,11,1],[733,13,.6],[1210,14,.3]])
    this.creaks=new Knocks(rate,20)
    this.hits=new Hits(rate,noise,4)
    this.crumple=new Drift(noise,15)
    this.shift=noise.between(8,40)
    this.sigh=noise.between(...SIGH)
  }
  /** An arm moves, for so many seconds. */
  move(seconds=.22,strong=1){
    this.left=Math.max(this.left,seconds*this.noise.between(.8,1.3))
    this.wanted=Math.max(this.left>0?this.wanted:0,strong*this.noise.between(.6,1.1))
  }
  /** The front wheels meet something. Only what is harder than usual moves the seat. */
  jolt(force:number){
    const hard=force>1.7*this.used&&force>.12
    this.used+=(force-this.used)*.08
    if(!hard||this.rested<REST||!this.noise.chance(.55))return
    this.creak(Math.min(1,.5+force))
    // The air spring gives way.
    this.hits.add({hz:1500,end:900,q:.7,level:db(CUSHION)*Math.min(1,.4+force),seconds:.34,delay:.05,attack:.05})
  }
  private creak(strong:number){
    const {noise}=this,n=4+Math.floor(noise.share()*7),pace=noise.between(.011,.021)
    this.rested=0
    for(let i=0,at=.01;i<n;i++){
      at+=pace*(1+.7*i/n)*noise.between(.8,1.2)
      this.creaks.add(at,strong*noise.between(.5,1)*Math.sin(Math.PI*(i+.6)/n),.0022)
    }
  }
  /** `hush` is 1 where a tram waits at night with its doors shut. */
  run(out:Float32Array,speed:number,hush=0){
    const {noise,rate,push}=this,dt=BLOCK/rate,v=Math.abs(speed)
    this.rested+=dt
    this.shift-=dt
    if(this.shift<0){
      this.shift=noise.between(...SHIFT)
      this.move(.7,1.25)
      if(this.rested>REST)this.creak(.6)
    }
    this.left-=dt
    const was=this.rub,goal=this.left>0?this.wanted*(.55+.45*this.crumple.step(dt)):0
    // Cloth slides and never starts at once.
    this.rub+=(goal-was)*ease(dt,goal>was?.09:.14)
    if(this.rub>1e-3||was>1e-3){
      const loud=db(CLOTH)*2,slope=(this.rub-was)/BLOCK
      let e=was
      for(let i=0;i<BLOCK;i++){const x=noise.next();out[i]+=loud*(e+=slope)*(this.sleeve.run(x)+.8*this.folds.run(x))}
    }
    push.fill(0)
    this.creaks.run(push)
    this.seat.run(push,out,db(SEAT)*6)
    this.hits.run(out)
    this.breathe(out,dt,1-ramp(v,0,.3),hush)
  }
  private breathe(out:Float32Array,dt:number,still:number,hush:number){
    const {noise}=this
    this.sigh-=dt
    this.phase+=dt/this.pace
    if(this.phase>=1){
      this.phase=0
      this.pace=noise.between(3.6,4.8)
      this.deep=0
      // A long wait at a red light.
      if(this.sigh<0&&still>.9){this.sigh=noise.between(...SIGH);this.deep=1;this.pace=5.4}
    }
    const u=this.phase,draws=u<.38,s=draws?Math.sin(Math.PI*u/.38)**1.5:u<.46?0:Math.sin(Math.PI*((u-.46)/.54)**.55)**1.4
    const loud=db(BREATH+HUSH*hush+6*this.deep)*still*Math.max(0,s)
    if(loud<1e-6)return
    // One's own breath reaches the ear through the head, which keeps the hiss.
    this.throat.to(draws?1050:560,1.3)
    this.nose.to(draws?1350:950,1.2)
    for(let i=0;i<BLOCK;i++){const x=noise.next();out[i]+=loud*((draws?.4:1.1)*this.throat.run(x)+this.nose.run(x))}
  }
}
