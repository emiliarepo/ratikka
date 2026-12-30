import {BLOCK,Hits,Noise,db} from './dsp.js'

/** What happens once at a place that somebody can see, and the beeper of a crossing. */
export const things=['splash','slush','arc','wings','keys','spill','strap','beeper'] as const
export type Thing=typeof things[number]
/** Loudness in dB at one metre of a strong one, to choose whom the ears hear best. */
export const strength:Record<Thing,number>={splash:86,slush:82,arc:88,wings:76,keys:62,spill:58,strap:58,beeper:62}
/** The same as an amplitude. Short hits and narrow bands carry less than their number says, so each is set by how far it stands out of its street or cab. */
export const loudest:Record<Thing,number>={splash:98,slush:99,arc:112,wings:100,beeper:96,keys:82,spill:82,strap:99}
/** Seconds until it is over. */
export const lasts:Record<Thing,number>={splash:1.1,slush:.8,arc:.9,wings:2,keys:.45,spill:.7,strap:.4,beeper:Infinity}
/** Seconds from one tick of a crossing to the next while its lamp is red, and while it is green. */
const WAIT=1.35,GO=.17

export class Things{
  private readonly out=new Float32Array(BLOCK)
  private readonly hits:Hits
  private begun=false
  private due=0
  constructor(private readonly rate:number,private readonly noise:Noise){this.hits=new Hits(rate,noise,26)}
  reset(){this.hits.clear();this.begun=false;this.due=0}
  /** `long` is how many seconds an arc burns or a bird flies, and `pace` how often its wings beat. The lamp of a crossing is `pace`: 1 for green. */
  render(type:number,long:number,pace:number){
    const {out,hits}=this,thing=things[type]
    out.fill(0)
    if(thing==='beeper')this.beep(pace)
    else if(!this.begun)this.start(thing,long,pace)
    this.begun=true
    hits.run(out)
    return out
  }
  private rush(hz:number,level:number,seconds:number,delay=0,q=.6,end=hz,attack=.01){this.hits.add({hz,level,seconds,delay,q,end,attack})}
  private beep(green:number){
    this.due-=BLOCK/this.rate
    if(this.due>0)return
    this.due=green?GO:WAIT
    this.hits.add({hz:green?1180:860,level:db(loudest.beeper),seconds:.045,attack:.004})
    this.hits.add({hz:green?2360:1720,level:db(loudest.beeper-9),seconds:.03,attack:.004})
  }
  private start(thing:Exclude<Thing,'beeper'>,long:number,pace:number){
    const {noise:n,hits}=this,f=n.between(.88,1.14),loud=db(loudest[thing])
    if(thing==='splash'){
      // A sheet of water leaves the wheel, and falls on the street in drops.
      this.rush(640*f,loud,.34,0,.5,380,.022)
      this.rush(3000*f,.75*loud,.55,.015,.45,1900,.05)
      for(let i=0;i<9;i++)this.rush(n.between(1500,4200),loud*n.between(.1,.26),n.between(.03,.07),n.between(.22,.75),1.3,1300,.004)
    }else if(thing==='slush'){
      // Heavier and duller than water, and it lands in lumps.
      this.rush(330*f,loud,.24,0,.7,210,.018)
      this.rush(1250*f,.6*loud,.34,.01,.5,700,.035)
      for(let i=0;i<5;i++)this.rush(n.between(380,900),loud*n.between(.15,.35),n.between(.05,.09),n.between(.2,.5),1.1,300,.006)
    }else if(thing==='arc'){
      // Dry snaps over a rough hum, for as long as it burns.
      this.rush(410*f,.3*loud,long+.05,0,1.1,240,.004)
      for(let i=Math.ceil(Math.min(22,long*70));i>0;i--)this.rush(n.between(2100,5400),loud*n.between(.3,1),n.between(.008,.026),n.share()*long,1.3,1700,.0018)
    }else if(thing==='wings'){
      // Every stroke pushes air down. The first ones are the hardest, and a small bird only whirrs.
      const small=pace>8,big=pace<4,most=Math.min(12,Math.floor(Math.min(long,lasts.wings-.2)*pace))
      for(let i=0;i<most;i++){
        const at=(i+.5)/pace,force=loud*Math.max(.25,.86**i)*n.between(.8,1.1)
        this.rush((small?2300:big?520:900)*f,force*(small?.3:1),small?.04:big?.17:.085,at,.7,small?1700:big?330:560,big?.03:.012)
        // Pigeons clap their wings together as they leave the ground.
        if(!small&&!big&&i<5)this.rush(2100*f,.5*force,.025,at+.01,1.2,1500,.003)
      }
    }else if(thing==='keys')for(let i=0;i<5;i++)
      hits.add({hz:n.between(3100,6900),level:loud*n.between(.25,.7),seconds:n.between(.05,.16),delay:n.share()*.1,attack:.002})
    else if(thing==='spill'){
      this.rush(900*f,.8*loud,.1,0,.8,520,.01)
      for(let i=0;i<4;i++)hits.add({hz:n.between(500,900),end:1250,level:loud*n.between(.15,.4),seconds:.045,delay:.12+i*.1+n.share()*.05,attack:.005})
    }else{
      // The band gives, and the hard handle taps its neighbour.
      for(let i=0,at=0;i<5;i++){this.rush(n.between(520,760)*f,loud*n.between(.4,.8),.035,at,4,640*f,.006);at+=n.between(.02,.034)}
      this.rush(1500*f,.6*loud,.02,.05,2,1200,.003)
    }
  }
}
