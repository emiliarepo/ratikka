import {BLOCK,Band,Drift,Hits,Low,Noise,db,ease,wave} from './dsp.js'

/** What happens once at a place that somebody can see, the beeper of a crossing, and rails that sing before a tram is there. */
export const things=['splash','slush','arc','wings','keys','spill','strap','beeper','rush','stick','brake','leaves','rails','sign','bell','glass','pole','creak','ring','kneel','relay','drop','alarm'] as const
export type Thing=typeof things[number]
/** Loudness in dB at one metre of a strong one, to choose whom the ears hear best. */
export const strength:Record<Thing,number>={splash:86,slush:82,arc:88,wings:76,keys:62,spill:58,strap:58,beeper:62,rush:84,stick:58,brake:72,leaves:66,rails:66,sign:70,bell:68,glass:68,pole:58,creak:60,ring:84,kneel:84,relay:80,drop:118,alarm:92}
/** The same as an amplitude. Short hits and narrow bands carry less than their number says, so each is set by how far it stands out of its street or cab. */
export const loudest:Record<Thing,number>={splash:98,slush:99,arc:112,wings:91,beeper:81,keys:82,spill:82,strap:99,rush:120,stick:93,brake:84,leaves:97,rails:84,sign:114,bell:94,glass:96,pole:96,creak:93,ring:90,kneel:94,relay:97,drop:115,alarm:93}
/** Seconds until it is over. */
export const lasts:Record<Thing,number>={splash:1.1,slush:.8,arc:.9,wings:2,keys:.45,spill:.7,strap:.4,beeper:Infinity,rush:3.2,stick:.3,brake:1.4,leaves:1.2,rails:Infinity,sign:1.3,bell:1.5,glass:.9,pole:Infinity,creak:1.7,ring:1.7,kneel:2.2,relay:.6,drop:2.6,alarm:9.5}
/** Seconds in which a place fades in. Something short waits for that, or its beginning is lost. */
const LATE=.055
/** Seconds from one tick of a crossing to the next while its lamp is red, and while it is green. */
const WAIT=1.35,GO=.17

/** Pitches at which a rail in a street sings while wheels roll somewhere on it, how sharply, and how loud. */
const RAIL=[[410,9,1],[640,14,.9],[985,20,1],[1510,24,.8],[2290,26,.5],[3480,22,.24]] as const
/** Steel carries what the wheels do far ahead of them: a thin singing that swells and sinks as they roll over good and bad places, over a soft hum. */
class Rails{
  private readonly bands:readonly Band[]
  private readonly swell:readonly Drift[]
  private readonly soft:Low
  private hum=0
  private loud=0
  constructor(private readonly rate:number,private readonly noise:Noise){
    this.bands=RAIL.map(([hz,q])=>new Band(rate,hz,q))
    this.swell=RAIL.map((_,i)=>new Drift(noise,.9+.37*i))
    this.soft=new Low(rate,190)
  }
  reset(){this.loud=0}
  run(out:Float32Array,speed:number,level:number){
    const {noise,bands,swell,rate,soft}=this,dt=BLOCK/rate,v=Math.abs(speed),was=this.loud
    this.loud+=(level*Math.min(1.3,v/9)-was)*ease(dt,.12)
    if(this.loud<1e-6&&was<1e-6)return
    const slope=(this.loud-was)/BLOCK,step=53*v/rate
    for(const [k,[hz,q,share]] of RAIL.entries()){
      const wanders=swell[k].step(dt),loud=share*(1+.7*wanders)*Math.sqrt(q)
      bands[k].to(hz*(1+.004*wanders),q)
      let e=was
      for(let i=0;i<BLOCK;i++)out[i]+=(e+=slope)*loud*bands[k].run(noise.next())
    }
    let e=was
    for(let i=0;i<BLOCK;i++)out[i]+=(e+=slope)*(2.2*soft.run(noise.next())+.35*wave(this.hum+=step))
    this.hum%=1
  }
}

export class Things{
  private readonly out=new Float32Array(BLOCK)
  private readonly hits:Hits
  private begun=false
  private due=0
  private gust=0
  private rails?:Rails
  constructor(private readonly rate:number,private readonly noise:Noise){this.hits=new Hits(rate,noise,64)}
  reset(){this.hits.clear();this.begun=false;this.due=0;this.gust=0;this.rails?.reset()}
  /** A flag in the wind: the cloth beats, and its ring taps the pole, each gust in its own way. */
  private fly(wind:number){
    const {noise:n,hits}=this
    if((this.due-=BLOCK/this.rate)>0)return
    if(this.gust<=0){
      // Between two gusts it hangs still.
      this.gust=Math.round(n.between(2,5)+7*wind)
      this.due=n.between(1.2,5.5)*(1.3-wind)
      return
    }
    this.gust--
    this.due=n.between(.13,.34)*(1.25-.5*wind)
    const loud=db(loudest.pole)*(.35+.65*wind)
    this.rush(n.between(380,620),.8*loud,.07,0,.8,300,.012)
    if(n.chance(.55))for(const [ratio,share] of [[1,1],[2.74,.5],[5.1,.18]] as const)hits.add({hz:1240*ratio*n.between(.99,1.01),level:.35*share*loud*n.between(.5,1),seconds:.11/ratio**.4,delay:.01,attack:.002})
  }
  /** `long` is how many seconds an arc burns or a bird flies, and `pace` how often its wings beat. The lamp of a crossing is `pace`: 1 for green. */
  render(type:number,long:number,pace:number){
    const {out,hits}=this,thing=things[type]
    out.fill(0)
    if(thing==='beeper')this.beep(pace)
    else if(thing==='pole')this.fly(pace)
    else if(thing==='rails')(this.rails??=new Rails(this.rate,this.noise)).run(out,pace,db(loudest.rails))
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
    this.hits.add({hz:green?1180:860,level:db(loudest.beeper),seconds:.045,attack:.007})
    this.hits.add({hz:green?2360:1720,level:db(loudest.beeper-9),seconds:.03,attack:.007})
  }
  private start(thing:Exclude<Thing,'beeper'|'rails'|'pole'>,long:number,pace:number){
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
    }else if(thing==='rush'){
      // A thin thing says little for its strength, so it gets some more. Air is pressed against the glass and let go. What is wide pushes slowly and low, and what is long keeps the air busy until its end has passed.
      const first=Math.min(.5,.09+.35*long),low=Math.max(70,Math.min(330,48+20*pace))*f,push=loud*(1+pace/18)
      this.rush(low,push,first+.1,LATE,.7,low*.6,first*.42)
      this.rush(low*4.2,.3*push,first,LATE+first*.2,.6,low*2.2,first*.45)
      if(long>.55){
        for(let at=LATE+first*.6;at<long;at+=.19)this.rush(n.between(260,420),loud*n.between(.2,.34),.42,at,.5,240,.16)
        this.rush(low*.8,.7*loud,.42,LATE+long,.7,low*.45,.12)
      }
    }else if(thing==='stick'){
      hits.add({hz:1350*f,end:980,level:.5*loud,seconds:.032,delay:LATE,attack:.0016})
      hits.add({hz:390*f,end:300,level:.6*loud,seconds:.05,delay:LATE,attack:.002})
      this.rush(2600*f,.35*loud,.018,LATE,1.4,1700,.0015)
    }else if(thing==='brake'){
      // A pad sticks and slips on the rim, and the note sinks as the wheel slows down.
      for(const [ratio,share] of [[1,.6],[1.008,.35],[2.02,.18]] as const)hits.add({hz:2350*f*ratio,end:1900*f*ratio,level:share*loud,seconds:long+.15,attack:.12})
      this.rush(1500*f,.5*loud,long+.1,0,.8,900,.06)
    }else if(thing==='leaves'){
      this.rush(3300*f,.6*loud,.8,0,.5,2300,.16)
      for(let i=0;i<12;i++)this.rush(n.between(2200,6200),loud*n.between(.12,.4),n.between(.012,.035),.05+n.share()*.7,1.2,2000,.003)
    }else if(thing==='sign'){
      // The two leaves of the frame chatter against each other, ever more slowly.
      for(let i=0,at=LATE;i<13;i++){
        const force=loud*n.between(.5,1)*Math.sin(Math.PI*(i+1.5)/15)
        this.rush(n.between(760,980)*f,force,.028,at,3,700*f,.002)
        hits.add({hz:n.between(1750,2050)*f,level:.36*force,seconds:.03,delay:at,attack:.0016})
        at+=n.between(.055,.085)
      }
    }else if(thing==='creak'){
      // An iron arm swings out and back. The hinge sticks and slips, so its note is rough and never stands still.
      for(const [at,way] of [[LATE,1.12],[LATE+n.between(.7,.95),.88]] as const)for(let i=0;i<11;i++){
        const u=i/10,hz=(560+190*Math.sin(Math.PI*u))*way*f*n.between(.97,1.03),force=loud*Math.sin(Math.PI*(u*.9+.05))*n.between(.6,1)
        for(const [ratio,share] of [[1,.7],[2.03,.6],[3.1,.4]] as const)if(share>.5||i%2)hits.add({hz:hz*ratio,level:.4*share*force,seconds:.065,delay:at+u*.42*n.between(.97,1.03),attack:.006})
      }
    }else if(thing==='bell'){
      // The striker only touches the cap.
      for(const [at,touch] of [[LATE,1],[LATE+n.between(.16,.3),.4]] as const)
        for(const [ratio,share,seconds] of [[1,.7,1],[1.006,.4,.9],[2.61,.3,.5],[4.4,.1,.2]] as const)hits.add({hz:2180*f*ratio,level:touch*share*loud,seconds,delay:at,attack:.002})
    }else if(thing==='ring'){
      // A thumb on the lever, once or twice.
      const first=LATE+n.between(0,.1)
      for(const at of n.chance(.5)?[first,first+.11]:[first,first+.11,first+.52,first+.63])
        for(const [ratio,share,seconds] of [[1,1,.9],[1.006,.6,.8],[1.65,.5,.4],[2.6,.2,.2]] as const)hits.add({hz:2170*f*ratio,level:share*loud,seconds,delay:at,attack:.001})
    }else if(thing==='kneel'){
      // The bellows on the side of the kerb let their air go, and the doors follow.
      this.rush(2500*f,loud,1.1,LATE,.5,1300,.05)
      this.rush(620*f,.4*loud,.9,LATE+.03,.7,380,.08)
      this.rush(3400*f,.6*loud,.3,LATE+1.25,.6,2400,.015)
      hits.add({hz:128,end:84,level:.8*loud,seconds:.22,delay:LATE+1.55,attack:.008})
    }else if(thing==='drop'){
      // The breakers of a district fall open: springs throw a hundred kilos of iron against their stop, and the transformer beside them sighs out. `pace` says how near it is, from 0 to 1.
      const felt=.6+.4*pace
      hits.add({hz:54*f,end:33,level:.95*felt*loud,seconds:.8,delay:LATE,attack:.006})
      hits.add({hz:96*f,end:58,level:.75*loud,seconds:.5,delay:LATE,attack:.003})
      this.rush(250*f,.6*loud,.26,LATE,.8,130,.003)
      for(const [at,share] of [[0,1],[n.between(.07,.1),.5],[n.between(.17,.23),.22]] as const){
        this.rush(820*f,.42*share*loud,.075,LATE+at,1.1,520,.0015)
        this.rush(2700*f,.3*share*pace*loud,.028,LATE+at,1.4,1800,.0008)
        hits.add({hz:138*f,end:92,level:.4*share*loud,seconds:.24,delay:LATE+at,attack:.002})
      }
      // The iron rings after, and its hum sinks.
      hits.add({hz:100,end:47,level:.1*loud,seconds:1.1,delay:LATE+.03,attack:.02})
      hits.add({hz:200,end:92,level:.05*loud,seconds:.9,delay:LATE+.03,attack:.02})
    }else if(thing==='alarm'){
      // A parked car takes the silence for a thief, and is ashamed after nine seconds.
      const hz=n.between(690,840)
      for(let i=0;i<14;i++)for(const [ratio,share] of [[1,1],[2.01,.5],[3.02,.3]] as const)
        hits.add({hz:hz*(i%2?1.26:1)*ratio,level:share*loud*.5,seconds:.42,delay:LATE+i*.62,attack:.02})
    }else if(thing==='relay'){
      // The contactor of a cabinet in the street falls in, its door answers, and a smaller one follows.
      for(const [at,share] of [[LATE,1],[LATE+n.between(.014,.022),.45],[LATE+n.between(.16,.27),.4]] as const){
        hits.add({hz:1900*f,level:.5*share*loud,seconds:.022,delay:at,attack:.001})
        hits.add({hz:410*f,end:340,level:.7*share*loud,seconds:.06,delay:at,attack:.0015})
        this.rush(2900*f,.4*share*loud,.014,at,1.4,1700,.001)
      }
      hits.add({hz:100,level:.12*loud,seconds:.4,delay:LATE+.03,attack:.02})
    }else if(thing==='glass'){
      for(let i=0,at=LATE;i<4;i++){
        const hz=n.between(2600,3900)*f,force=loud*n.between(.35,1)*(1-.15*i)
        hits.add({hz,level:.7*force,seconds:.16,delay:at,attack:.0018})
        hits.add({hz:hz*2.32,level:.25*force,seconds:.07,delay:at,attack:.0018})
        at+=n.between(.06,.19)
      }
    }else{
      // The band gives, and the hard handle taps its neighbour.
      for(let i=0,at=0;i<5;i++){this.rush(n.between(520,760)*f,loud*n.between(.4,.8),.035,at,4,640*f,.006);at+=n.between(.02,.034)}
      this.rush(1500*f,.6*loud,.02,.05,2,1200,.003)
    }
  }
}
