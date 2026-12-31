import {BLOCK,Band,Drift,Low,Noise,db,ease} from './dsp.js'

/** Walkers that are heard as steps from somewhere. More than these are nothing but more of the same. */
const MOST=7
interface Pair {due:number;pace:number;side:number;hard:number;on:number}
/** What is left of the street beyond the few that one hears apart: steps from somewhere, and tyres on a road that may be wet.
 * It holds as many as are really there, so a street has its own bed at every hour, and an empty one has none. */
export class Bed{
  private readonly noise=new Noise(50923)
  private readonly pairs:readonly Pair[]
  private readonly push=[new Float32Array(BLOCK),new Float32Array(BLOCK)] as const
  private readonly thud:readonly [Band,Band]
  private readonly tap:readonly [Band,Band]
  private readonly tread:readonly [Band,Band]
  private readonly soft:readonly [Low,Low]
  private readonly spray:readonly [Band,Band]
  private readonly mist:readonly [Low,Low]
  private readonly swell:readonly [Drift,Drift]
  private readonly env=[0,0]
  private readonly rise=[0,0]
  private rolls=0
  constructor(private readonly rate:number){
    const both=<X>(make:()=>X):readonly [X,X]=>[make(),make()],{noise}=this
    this.pairs=Array.from({length:MOST},()=>({due:noise.share(),pace:noise.between(.48,.62),side:noise.next(),hard:noise.between(.4,1),on:0}))
    this.thud=both(()=>new Band(rate,420,1))
    this.tap=both(()=>new Band(rate,1750,1.1))
    this.tread=both(()=>new Band(rate,720,.6))
    this.soft=both(()=>new Low(rate,1500))
    this.spray=both(()=>new Band(rate,3300,.5))
    this.mist=both(()=>new Low(rate,5200))
    this.swell=[new Drift(noise,.5),new Drift(noise,.37)]
  }
  /** `walk` is how many walk there and `near` how much of one of them gets here. `tyres` is what all the cars together leave at the ears. */
  run(left:Float32Array,right:Float32Array,walk:number,near:number,tyres:number,wet:number,snow:number){
    const {pairs,noise,rate,push,env,rise}=this,dt=BLOCK/rate
    for(const [i,p] of pairs.entries()){
      const here=walk>i+.5?1:0
      p.on+=(here-p.on)*ease(dt,.8)
      if(!here&&p.on<.02)continue
      p.due-=dt
      if(p.due>0)continue
      p.due+=p.pace*noise.between(.94,1.06)
      // Whoever walks on comes from somewhere else in a while.
      if(noise.chance(.05)){p.side=noise.next();p.hard=noise.between(.35,1);p.pace=noise.between(.48,.62)}
      const loud=p.on*p.hard*noise.between(.6,1)
      rise[0]+=loud*Math.sqrt(.5-.4*p.side)
      rise[1]+=loud*Math.sqrt(.5+.4*p.side)
    }
    const steps=db(66)*near*(1-.35*snow)*2,fall=Math.exp(-1/(rate*.014)),grow=1-Math.exp(-1/(rate*.0016))
    const was=this.rolls
    this.rolls+=(tyres-was)*ease(dt,.4)
    const slope=(this.rolls-was)/BLOCK,hiss=.12+1.5*wet*(1-snow)
    for(const [ear,out] of [left,right].entries()){
      const x=push[ear],k=1+.3*this.swell[ear].step(dt)
      let e=env[ear],r=rise[ear],rolls=was
      const thud=this.thud[ear],tap=this.tap[ear],tread=this.tread[ear],soft=this.soft[ear],spray=this.spray[ear],mist=this.mist[ear]
      if(e>1e-5||r>1e-5)for(let i=0;i<BLOCK;i++){
        const gives=r*grow
        r-=gives
        e=(e+gives)*fall
        const n=noise.next()*e
        x[i]=steps*(1.2*thud.run(n)+(.8+.5*wet)*tap.run(n))
      }else x.fill(0)
      env[ear]=e
      rise[ear]=r
      if(was>1e-7||this.rolls>1e-7)for(let i=0;i<BLOCK;i++){
        rolls+=slope
        x[i]+=rolls*k*(1.7*soft.run(tread.run(noise.next()))+hiss*mist.run(spray.run(noise.next())))
      }
      for(let i=0;i<BLOCK;i++)out[i]+=x[i]
    }
  }
}
