import {BLOCK,Band,Drift,Low,Noise,db,ease,unit,wave} from './dsp.js'
import {SHOT,SHOT_AT,F,WALL,WALLS,WALL_AT,W,fires} from './packet.js'

/** The bearings from which the sky is heard. Each lies between two of them. */
export const SECTORS=6
/** Metres a second in frost. */
const SOUND=330
/** What a shot is: a burst, the hiss of its rise, or the thump with which it leaves its tube. */
export const BURST=0,RISE=1,LIFT=2
/** In a busy night the whole sky steps back a little, and a burst that is a sound of its own comes forward. Recordings of streets at midnight have
 * their loudest hundredth 10 to 20 dB above the middle, and with 25 rockets a second within 300 m that needs help. */
const BODY=.7,PUNCH=2.2
/** Seconds of far bangs that are written ahead, and pulses that one of them takes on its ways through the city. */
const AHEAD=.6,WAYS=5
/** Metres within which a burst can be a sound of its own, and seconds in which an ear is ready for one that is a third as loud as the last. All others
 * belong to the bed. */
const NEARBY=700,READY=3
/** What the bed keeps of far bangs in a busy night, how far it steps back after a near one, and what the echo hears of it. */
const FAR=.15,BACK=.35,DIM=.1
/** Millimetres from which a shell shakes a tram, and metres within which it does. */
const HEAVY=75,SHAKES=1800
/** Seconds in which the front of a bang rises. The more air it has gone through, the slower. */
const frontOf=(far:number)=>.00003+far*4e-7
/** The pitches above which far bangs lose what they have. */
const BANDS=[1500,800,420] as const
/** Sound pressure of a burst at one metre. A rocket of 40 mm has the 120 dB at 15 m that the European norm allows, and a shell of
 * 300 mm 20 dB more. */
export const force=(calibre:number,kind:string)=>db(104+22.5*Math.log10(calibre)+(kind==='salute'?4:kind==='comet'?-14:0))
/** The pitch above which air has taken 6 dB on the way. */
export const airCut=(far:number)=>Math.min(17e3,1000*(Math.max(20,far)/1000)**-.77)
/** Seconds for which a charge pushes. The push grows longer as it travels. */
const pushOf=(calibre:number,far:number)=>.0007*(calibre/30)**.8*(1+.22*Math.log10(Math.max(1,far/30)))
/** How many small cracks a second a burst gives after `t` seconds. Dragon eggs go all over the place, the stars of a crossette break at once, and
 * strobes spit for as long as they hang there. */
const cracks=(kind:string,t:number,long:number)=>kind==='crackle'?840*Math.exp(-(((t-.7*long-.35)/.45)**2)):kind==='crossette'?230*Math.exp(-(((t-.87)/.04)**2)):kind==='strobe'&&t>.3&&t<long?45*(1-t/long):0
/** A blast: a jump, a fall below nothing, and back. */
const blast=(u:number)=>u<0?0:(1-u)*Math.exp(-1.35*u)

/** The same as a table, for the many that are far away. */
const TABLE=Float32Array.from({length:1025},(_,i)=>blast(i/1024*5))

/** One rocket that is near enough to be heard with everything it does. */
class Fire{
  left=0
  sector=0
  share=0
  readonly out=new Float32Array(BLOCK)
  private t=0
  private readonly low:readonly [Low,Low]
  private readonly body:Band
  private readonly hiss:Band
  private what=0
  private kind=''
  private loud=0
  private push=.001
  private front=1e-4
  private long=1
  private phase=0
  private pitch=0
  private readonly at=new Float32Array(3)
  private readonly crumbs=new Float32Array(3*24)
  constructor(private readonly rate:number,private readonly noise:Noise){
    this.low=[new Low(rate),new Low(rate)]
    this.body=new Band(rate)
    this.hiss=new Band(rate)
  }
  begin(p:Float32Array,o:number,far:number,cut:number,punch:number){
    const {noise}=this,calibre=p[o+F.calibre]
    this.what=p[o+F.what]
    this.kind=fires[p[o+F.kind]]
    this.t=-p[o+F.delay]
    this.long=p[o+F.long]
    this.push=pushOf(calibre,far)
    this.front=frontOf(far)
    this.loud=force(calibre,this.kind)*p[o+F.gain]/Math.max(12,far)*punch
    for(const low of this.low)low.to(cut)
    this.phase=noise.share()
    this.pitch=noise.chance(.35)?noise.between(2100,3300):0
    // The ground gives the bang back a moment later.
    this.at.set([0,noise.between(.004,.011),noise.between(.018,.035)])
    this.crumbs.fill(0)
    if(this.what===BURST){
      this.body.to(260/(calibre/30)**.6,.8)
      this.hiss.to(this.kind==='willow'?4600:6200,.6)
      this.left=this.kind==='crackle'?this.long+1.2:this.kind==='crossette'?1.3:this.kind==='strobe'?this.long+.1:this.kind==='willow'||this.kind==='palm'||this.kind==='chrysanthemum'?this.long+.3:.9
    }else if(this.what===RISE){this.hiss.to(2600,.7);this.left=this.long+.05}
    else{this.body.to(105/(calibre/30)**.4,.9);this.left=.5}
    this.left-=this.t
  }
  render(){
    const {out,noise,rate,what,kind,loud,push,front,long,at,body,hiss,crumbs,low}=this,dt=BLOCK/rate
    let t=this.t
    this.t+=dt
    this.left-=dt
    out.fill(0)
    if(t+dt<=0)return out
    if(what===BURST){
      const crackles=kind==='crackle'||kind==='crossette'||kind==='strobe',tail=crackles?0:kind==='willow'?.02:kind==='palm'||kind==='chrysanthemum'?.013:.01,hang=tail===.01?.5:long
      if(crackles&&t>.12)for(let n=noise.share()*2*dt*cracks(kind,t,long);n>0;n--)if(noise.chance(Math.min(1,n))){
        // Tiny charges, each a sharp crack of its own.
        for(let j=0;j<crumbs.length;j+=3)if(!crumbs[j+2]){crumbs[j]=t+noise.share()*dt;crumbs[j+1]=noise.between(.00008,.00022);crumbs[j+2]=noise.between(.05,.24)*Math.sign(noise.next());break}
      }
      for(let i=0;i<BLOCK;i++,t+=1/rate){
        if(t<0)continue
        const x=noise.next()
        let y=blast((t-at[0])/push)*Math.min(1,t/front)+.55*blast((t-at[1])/push/1.2)+.25*blast((t-at[2])/push/1.6)
        y+=body.low(x)*1.5*Math.min(1,t/.003)*Math.exp(-t/(.05+18*push))
        const open=t<hang?Math.min(1,t/.12)*(1-t/hang)**.7:0
        // Stars hiss as they burn, and a willow does so until it has come all the way down.
        if(tail)y+=tail*open*hiss.run(x)*(1+.6*wave(t*7.3))
        out[i]=loud*y
      }
      if(crackles)for(let j=0;j<crumbs.length;j+=3)if(crumbs[j+2]){
        const from=this.t-dt,long=crumbs[j+1]
        for(let i=Math.max(0,Math.ceil((crumbs[j]-from)*rate));i<BLOCK;i++){const u=from+i/rate-crumbs[j];out[i]+=loud*crumbs[j+2]*blast(u/long)*Math.min(1,u/front)}
        if(this.t>crumbs[j]+long*8)crumbs[j+2]=0
      }
    }else if(what===RISE){
      const level=loud*.005,{pitch}=this
      let p=this.phase
      for(let i=0;i<BLOCK;i++,t+=1/rate){
        if(t<0||t>long)continue
        const u=t/long,e=Math.min(1,t/.012)*Math.min(1,(1-u)*9)*(1-.62*u)
        let y=2.4*hiss.run(noise.next())*(1+2*Math.exp(-t/.05))
        if(pitch)y+=.5*wave(p+=pitch*(1-.42*u)*(1+.012*wave(t*23))/rate)
        out[i]=level*e*y
      }
      this.phase=p%1
    }else for(let i=0;i<BLOCK;i++,t+=1/rate){
      if(t<0)continue
      out[i]=loud*.16*(blast(t/push/3)+2*body.low(noise.next())*Math.min(1,t/.004)*Math.exp(-t/.05))
    }
    for(let i=0;i<BLOCK;i++)out[i]=low[1].run(low[0].run(out[i]))
    return out
  }
}

/** Turns one bearing to its side by delay and shade, where no browser does it. */
class Ear{
  private readonly held=new Float32Array(64)
  private at=0
  private readonly shade:Low
  private pan=0
  constructor(private readonly rate:number){this.shade=new Low(rate)}
  run(x:Float32Array,pan:number,left:Float32Array,right:Float32Array,dt:number){
    const {held,shade,rate}=this
    this.pan+=(pan-this.pan)*ease(dt,.05)
    const side=this.pan,far=Math.abs(side),near=side>0?right:left,away=side>0?left:right,late=Math.round(.00026*rate*(Math.asin(Math.min(1,far))+far))
    shade.to(16e3*(1-.86*far))
    const l=.72+.25*far,r=.72*(1-.5*far)
    for(let i=0;i<BLOCK;i++){
      held[this.at]=x[i]
      near[i]+=l*x[i]
      away[i]+=r*shade.run(held[this.at-late&63])
      this.at=this.at+1&63
    }
  }
}

/** One way that a bang takes between walls, back to the ears. */
class Bounce{
  lag=0
  loud=0
  readonly low:Low
  constructor(rate:number){this.low=new Low(rate,3600)}
}

/** Numbers that a far bang needs while it waits. */
const WAIT=6

/** Everything that the night of the rockets adds: each bang on its bearing, its rattle between the houses, and beneath it the thunder of the whole city. */
export class Midnight{
  /** One for each bearing, for the browser to turn to its side. */
  readonly sectors=Array.from({length:SECTORS},()=>new Float32Array(BLOCK))
  /** All of it at once, for the echo of the street. */
  readonly all=new Float32Array(BLOCK)
  private readonly next=Array.from({length:SECTORS},()=>new Float32Array(BLOCK))
  private readonly fires:readonly Fire[]
  private readonly bands:readonly number[]
  /** Far bangs, written ahead, by bearing and by what the air has left of them. */
  private readonly rings:readonly Float32Array[]
  private readonly lows:readonly Low[]
  private readonly mask:number
  private at=0
  private readonly rolls:readonly {noise:Noise;swell:Drift;gust:Drift;band:Band;low:Low}[]
  private readonly thunder=new Float32Array(BLOCK)
  private busy=0
  /** How loud a burst has to be to stand out from those before it. */
  private bar=0
  private duck=1
  private back=1
  /** Far bangs that wait for their turn: loudness, push, metres, air, bearing and seconds. */
  private readonly waiting:Float32Array
  private waits=0
  /** What the ground and the floor of a tram get of great shells. */
  readonly heavy=new Float32Array(BLOCK)
  private readonly shakes:Float32Array
  private bed=new Float32Array(BLOCK)
  private nextBed=new Float32Array(BLOCK)
  private readonly most:number
  /** What the thread has left, from 0 to 1. With little left far bangs go first, and then the smaller ones. */
  spare=1
  private gain=1
  private was=1
  private readonly ears:readonly Ear[]
  private readonly line:Float32Array
  private to=0
  private readonly bounces:readonly Bounce[]
  private rest=0
  constructor(private readonly rate:number,light:boolean){
    this.fires=Array.from({length:light?6:12},(_,i)=>new Fire(rate,new Noise(6151*(i+2))))
    this.bands=light?BANDS.slice(1):BANDS
    const size=2**Math.ceil(Math.log2(AHEAD*rate))
    this.mask=size-1
    this.shakes=new Float32Array(size)
    this.most=light?1:2
    this.waiting=new Float32Array(WAIT*(light?12:32))
    this.rings=Array.from({length:SECTORS*this.bands.length},()=>new Float32Array(size))
    this.lows=this.rings.flatMap((_,i)=>[0,1].map(()=>new Low(rate,this.bands[i%this.bands.length]*1.25)))
    this.rolls=Array.from({length:SECTORS},(_,i)=>{
      const noise=new Noise(90001*(i+1))
      return {noise,swell:new Drift(noise,.55),gust:new Drift(noise,2.6),band:new Band(rate,90,.7),low:new Low(rate,420)}
    })
    this.ears=Array.from({length:SECTORS},()=>new Ear(rate))
    this.line=new Float32Array(2**Math.ceil(Math.log2(.7*rate)))
    this.bounces=Array.from({length:light?6:14},()=>new Bounce(rate))
  }
  private readonly dice=new Noise(271)
  /** What houses still throw to and fro. A lone bang keeps all of its echo, but those of a full night would fill every gap between them. */
  get echo(){return 1-.6*Math.min(1,this.busy*2)}
  /** Whether anything still sounds. */
  get still(){return this.rest<=0}
  /** The shots of one step. */
  take(p:Float32Array){
    for(let n=0;n<p[SHOT_AT];n++){
      const o=SHOT_AT+1+n*SHOT,x=p[o+F.x],y=p[o+F.y],z=p[o+F.z],flat=Math.hypot(x,z),far=Math.hypot(flat,y)
      const turn=(Math.atan2(x,-z)/(2*Math.PI)+1)%1*SECTORS,cut=Math.min(p[o+F.cut],airCut(far))
      this.rest=Math.max(this.rest,8)
      const what=p[o+F.what],calibre=p[o+F.calibre],loud=force(calibre,fires[p[o+F.kind]])*p[o+F.gain]/Math.max(12,far),burst=what===BURST
      if(burst&&calibre>=HEAVY&&far<SHAKES)this.shake(loud,p[o+F.delay])
      // Rises and tubes have a third of the places, so that a bang always finds one.
      const places=Math.max(2,Math.round(this.fires.length*(burst?1:.34)*(.5+.5*this.spare)))
      let free:Fire|undefined
      if(far<NEARBY&&(!burst||loud>=this.bar))for(let i=0;i<places&&!free;i++)if(this.fires[i].left<=0)free=this.fires[i]
      if(free){
        free.begin(p,o,far,cut,burst?1+(PUNCH-1)*Math.min(1,this.busy*2):1)
        free.sector=Math.floor(turn)%SECTORS
        free.share=turn%1
        if(burst){this.bar=loud;if(this.busy>.05)this.back=BACK}
      }else if(burst)this.wait(loud*Math.max(12,far)/far,pushOf(calibre,far),far,cut,turn,p[o+F.delay])
    }
  }
  /** The faintest gives way when there are too many. */
  private wait(...one:[loud:number,push:number,far:number,cut:number,turn:number,after:number]){
    const {waiting}=this,room=Math.max(4,Math.floor(waiting.length/WAIT*this.spare))
    let at=this.waits
    if(at<room)this.waits++
    else{
      at=0
      for(let i=1;i<this.waits;i++)if(waiting[i*WAIT]<waiting[at*WAIT])at=i
      if(waiting[at*WAIT]>=one[0])return
    }
    waiting.set(one,at*WAIT)
  }
  private shake(loud:number,after:number){
    const {rate,mask,shakes}=this,begin=Math.round(Math.min(after,AHEAD-.12)*rate),long=Math.round(.005*5*rate)
    for(let i=0;i<long;i++)shakes[this.at+begin+i&mask]+=loud*TABLE[Math.floor(i/long*1024)]*Math.min(1,i/60)
  }
  /** Far away a bang is a thud that arrives on several ways at once, the longer the farther it comes. */
  private distant(o:number){
    const {dice,rate,mask,bands,rings,waiting}=this,full=Math.min(1,this.busy*2)
    const loud=waiting[o]*(1-(1-FAR)*full),push=waiting[o+1],far=waiting[o+2],cut=waiting[o+3],turn=waiting[o+4],late=Math.max(0,waiting[o+5])
    let band=0
    while(band<bands.length-1&&cut<Math.sqrt(bands[band]*bands[band+1]))band++
    const spread=Math.min(.3,.03+far*.00007),ways=far<1000||this.most<2||this.spare<.5?3:WAYS
    for(let n=0;n<ways;n++){
      const after=late+(n?dice.share()**1.5*spread:0),level=loud*(n?dice.between(.1,.4):.7),begin=Math.round(Math.min(after,AHEAD-.12)*rate),slow=Math.min(.0055,push*(n?1.5+after*8:1)),long=Math.min(mask/8,Math.round(slow*5*rate))
      const at=turn+(n?dice.next()*.5:0)+SECTORS,sector=Math.floor(at)%SECTORS,b=level*Math.sin(at%1*Math.PI/2),a=level*Math.cos(at%1*Math.PI/2)
      const one=rings[sector*bands.length+band],two=rings[(sector+1)%SECTORS*bands.length+band],step=1024/long,rise=(n?3:20-14*full)/slow/rate
      for(let i=0,j=this.at+begin&mask;i<long;i++,j=j+1&mask){
        const y=TABLE[Math.floor(i*step)]*Math.min(1,i*rise)
        one[j]+=a*y
        two[j]+=b*y
      }
    }
  }
  /** `ceiling` is what the loudest moment may reach, and `now` says how busy the night is and where the walls are. */
  render(now:Float32Array,ceiling:number){
    const {sectors,next,all,rate,bands,rings,lows,mask,fires,rolls,thunder,heavy,shakes,waiting}=this,dt=BLOCK/rate
    this.busy+=(now[W.rockets]-this.busy)*ease(dt,1.5)
    if(this.busy>1e-4)this.rest=8
    this.rest-=dt
    all.fill(0)
    this.bar*=3**(-dt/READY)
    // An ear is busy with a near bang for a moment, and then the city comes back.
    this.back+=(1-this.back)*ease(dt,.4)
    const held=this.duck
    this.duck+=(this.back-held)*ease(dt,this.back<held?.012:.1)
    for(let n=0;n<this.most&&this.waits;n++){
      this.waits--
      this.distant(this.waits*WAIT)
    }
    for(let n=0;n<this.waits;n++)waiting[n*WAIT+5]-=dt
    for(let i=0;i<BLOCK;i++){const j=this.at+i&mask;heavy[i]=shakes[j];shakes[j]=0}
    const bed=this.nextBed
    this.nextBed=this.bed
    this.bed=bed
    this.nextBed.fill(0)
    // What was made a block ago is heard now, so that nothing loud comes as a surprise.
    let peak=0
    for(let s=0;s<SECTORS;s++){
      sectors[s].set(next[s])
      const out=next[s],{noise,swell,gust,band,low}=rolls[s]
      out.fill(0)
      for(let b=0;b<bands.length;b++){
        const k=s*bands.length+b,ring=rings[k],one=lows[k*2],two=lows[k*2+1]
        for(let i=0;i<BLOCK;i++){
          const j=this.at+i&mask
          out[i]+=two.run(one.run(ring[j]))
          ring[j]=0
        }
      }
      // From beyond three kilometres nothing stands out any more. It rolls.
      if(this.busy>1e-4){
        const roll=db(70)*this.busy**.6*(.55+.45*swell.step(dt))**1.5*(1+.5*gust.step(dt))
        band.to(80+35*swell.step(0),.6)
        for(let i=0;i<BLOCK;i++){const x=noise.next();out[i]+=roll*(.8*band.run(x)+low.run(x))}
      }
      for(let i=0;i<BLOCK;i++)this.nextBed[i]+=out[i]*=held+(this.duck-held)*(i+1)/BLOCK
    }
    this.at=this.at+BLOCK&mask
    for(const fire of fires)if(fire.left>0){
      const x=fire.render(),a=Math.cos(fire.share*Math.PI/2),b=Math.sin(fire.share*Math.PI/2),one=next[fire.sector],two=next[(fire.sector+1)%SECTORS]
      for(let i=0;i<BLOCK;i++){one[i]+=a*x[i];two[i]+=b*x[i]}
    }
    thunder.fill(0)
    for(const out of next)for(let i=0;i<BLOCK;i++)thunder[i]+=Math.abs(out[i])
    for(let i=0;i<BLOCK;i++)peak=Math.max(peak,thunder[i])
    // Both this block and the next have to fit, and it comes back slowly.
    const body=1+(BODY-1)*Math.min(1,this.busy*2)**.5,fit=Math.min(body,ceiling/Math.max(peak,1e-9)),from=this.gain,goal=Math.min(fit,this.was,from+(body-from)*ease(dt,.16))
    this.was=fit
    this.gain=goal
    // Houses answer what is near. The rest comes from everywhere already.
    const less=(1-DIM)*Math.min(1,this.busy*2)
    for(let i=0;i<BLOCK;i++){
      const g=from+(goal-from)*(i+1)/BLOCK
      for(const x of sectors)all[i]+=x[i]*=g
      all[i]-=less*g*bed[i]
    }
  }
  /** Turns every bearing to its side for ears that look towards `yaw`. */
  turn(yaw:number,left:Float32Array,right:Float32Array){
    for(let s=0;s<SECTORS;s++)this.ears[s].run(this.sectors[s],.92*Math.sin(s/SECTORS*2*Math.PI-yaw),left,right,BLOCK/this.rate)
  }
  /** Up and down between the houses. Two walls that face each other throw a bang to and fro, and a lone one sends it back once. */
  rattle(now:Float32Array,left:Float32Array,right:Float32Array){
    const {bounces,line,rate,all,echo}=this,mask=line.length-1,dt=BLOCK/rate
    for(let i=0;i<BLOCK;i++)line[this.to+i&mask]=all[i]*echo
    let n=0
    const put=(way:number,share:number,side:number,order:number)=>{
      const b=bounces[n++]
      if(!b)return
      const lag=Math.min(mask-BLOCK-2,way/SOUND*rate),jumps=Math.abs(lag-b.lag)>rate*.004,goal=jumps?0:share,from=b.loud
      b.loud+=(goal-from)*ease(dt,.02)
      const slide=jumps?0:Math.max(-3,Math.min(3,lag-b.lag))/BLOCK,l=Math.sqrt(.5-.4*side),r=Math.sqrt(.5+.4*side),rise=(b.loud-from)/BLOCK
      if(jumps&&b.loud<1e-3){b.lag=lag;b.loud=0;return}
      if(from<1e-5&&goal<1e-5)return
      b.low.to(4200/order**.8)
      for(let i=0;i<BLOCK;i++){
        const p=this.to+i-b.lag-slide*(i+1),k=Math.floor(p),u=p-k,y=b.low.run(line[k&mask]*(1-u)+line[k+1&mask]*u)*(from+rise*(i+1))
        left[i]+=l*y
        right[i]+=r*y
      }
      b.lag+=slide*BLOCK
    }
    for(let i=0;i<WALLS;i++){
      const a=WALL_AT+i*WALL,share=now[a+3]
      put(now[a+2]*1.7,.55*share,now[a],1)
      for(let j=0;j<i;j++){
        const b=WALL_AT+j*WALL,both=share*now[b+3]
        if(now[a]*now[b]+now[a+1]*now[b+1]>-.8||!both)continue
        const round=(now[a+2]+now[b+2])*1.7
        put(round,.56*both,now[a],2)
        put(round+now[b+2]*1.7,.42*both,now[b],3)
        put(2*round,.34*both,now[a],4)
        put(3*round,.21*both,now[b],6)
      }
    }
    while(n<bounces.length)put(bounces[n].lag/rate*SOUND,0,0,1)
    this.to=this.to+BLOCK&mask
  }
}
