import {BLOCK,Band,Drift,Hits,Low,Noise,db,ease,ramp} from './dsp.js'

/** Seconds after which a door stands open, begins to shut, and falls into its lock. */
const OPEN=.55,SHUTS=1.7,LOCKS=3.35
/** What goes on behind a door: how loud that is, how much of it is people, and how much an empty stairwell. */
const behind=[{level:52,people:.12,hollow:1,clinks:0},{level:58,people:.45,hollow:.25,clinks:.6},{level:66,people:1,hollow:.15,clinks:3.4}] as const

/** Somebody goes through a street door. A handle, a room that one hears for two seconds, the arm of the closer that lets its air out slowly, and the lock. */
export class Doorway{
  readonly out=new Float32Array(BLOCK)
  private readonly hits:Hits
  private readonly low:Band
  private readonly mid:Band
  private readonly high:Band
  private readonly hollow:Band
  private readonly gap:Low
  private readonly arm:Band
  private readonly words:readonly [Drift,Drift,Drift]
  private at=-1
  private tone=1
  private wide=0
  constructor(private readonly rate:number,private readonly noise:Noise){
    this.hits=new Hits(rate,noise,24)
    this.low=new Band(rate,310,1.1)
    this.mid=new Band(rate,780,1.2)
    this.high=new Band(rate,1900,1)
    this.hollow=new Band(rate,170,2)
    this.gap=new Low(rate,400)
    this.arm=new Band(rate,2900,1.1)
    this.words=[new Drift(noise,4.3),new Drift(noise,5.1),new Drift(noise,3.7)]
  }
  reset(){this.at=-1;this.wide=0;this.hits.clear()}
  /** `room` counts as in `rooms` of the ears. */
  render(room:number){
    const {out,hits,noise,rate}=this,dt=BLOCK/rate,r=behind[room]??behind[0]
    out.fill(0)
    if(this.at<0){this.at=0;this.begin(room)}
    const t=this.at+=dt
    if(t<LOCKS+.2){
      const goal=ramp(t,.12,OPEN)*(1-ramp(t,SHUTS,LOCKS))**1.4,was=this.wide
      this.wide+=(goal-was)*ease(dt,.03)
      const slope=(this.wide-was)/BLOCK
      this.gap.to(260+4200*this.wide**1.5)
      const [a,b,c]=this.words,loud=db(r.level)*2.2,l=.6+.5*a.step(dt),m=Math.max(0,.5+.8*b.step(dt)),h=Math.max(0,.4+.8*c.step(dt))
      // The arm is the harder at work the closer the door is to its frame.
      const works=ramp(t,SHUTS,SHUTS+.4)*(1-ramp(t,LOCKS-.25,LOCKS)),air=db(56)*works*2
      this.arm.to((2500+900*ramp(t,SHUTS,LOCKS))*this.tone,1)
      let e=was
      for(let i=0;i<BLOCK;i++){
        const x=noise.next(),y=noise.next(),people=r.people*(l*this.low.run(x)+1.1*m*this.mid.run(y)+.6*h*this.high.run(x))
        out[i]+=(e+=slope)*loud*this.gap.run(people*1.6+r.hollow*this.hollow.run(y))+air*this.arm.run(y)
      }
      // Cups and plates.
      if(this.wide>.3&&noise.chance(dt*r.clinks))hits.add({hz:noise.between(2300,4600),level:db(r.level-3)*this.wide*noise.between(.3,1),seconds:noise.between(.05,.14),attack:.0018})
    }
    hits.run(out)
    return out
  }
  private begin(room:number){
    const {hits,noise}=this,f=this.tone=noise.between(.86,1.16),heavy=room===0?1:.6
    // The handle goes down, and the tongue comes out of the frame.
    hits.add({hz:1250*f,q:2.6,level:db(76),seconds:.035,delay:.06,attack:.0015})
    hits.add({hz:2650*f,q:3,level:db(72),seconds:.03,delay:.11,attack:.0015})
    if(room===0&&noise.chance(.4))for(let i=0;i<6;i++)hits.add({hz:noise.between(620,760)*f,level:db(68),seconds:.05,delay:.2+i*.07+noise.share()*.02,attack:.006})
    // It falls into its frame, the tongue snaps in, and the pane or the stairwell answers.
    hits.add({hz:96*f,end:62*f,level:db(97)*heavy,seconds:.22,delay:LOCKS,attack:.004})
    hits.add({hz:420*f,q:1.4,level:db(90)*heavy,seconds:.11,delay:LOCKS,attack:.003})
    hits.add({hz:1750*f,q:2.6,level:db(82),seconds:.04,delay:LOCKS+.035,attack:.0015})
    if(room)for(const [hz,share] of [[330,1],[590,.6],[1430,.25]] as const)hits.add({hz:hz*f,level:db(75)*share,seconds:.18,delay:LOCKS+.01,attack:.004})
    else hits.add({hz:210*f,q:3,level:db(83),seconds:.7,delay:LOCKS+.05,attack:.03})
  }
}
