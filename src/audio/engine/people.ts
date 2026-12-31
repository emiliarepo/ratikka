import {BLOCK,Band,Drift,Knocks,Low,Modes,Noise,db,ease,wave} from './dsp.js'
import {makes,soles} from './shoes.js'

/** What lies under a shoe. */
export const floors=['stone','asphalt','grit','snow','grass','hall','wood'] as const
export type Floor=typeof floors[number]
interface Contact {heel:number;knock:number;ring:number;sole:number;rub:number;grains:number;grain:readonly [number,number];spread:number}
const contacts:Record<Floor,Contact>={
  stone:{heel:.8,knock:1.1,ring:1750,sole:1.25,rub:3100,grains:10,grain:[2300,5600],spread:.06},
  asphalt:{heel:1,knock:.6,ring:1150,sole:1.35,rub:2300,grains:13,grain:[2000,4800],spread:.07},
  grit:{heel:.8,knock:.45,ring:1050,sole:1,rub:2600,grains:26,grain:[2400,7800],spread:.13},
  snow:{heel:.6,knock:0,ring:500,sole:.8,rub:900,grains:70,grain:[480,2600],spread:.2},
  grass:{heel:.55,knock:.05,ring:420,sole:1.2,rub:2100,grains:6,grain:[1200,3600],spread:.12},
  hall:{heel:.7,knock:1.35,ring:2050,sole:.8,rub:2700,grains:3,grain:[3000,5000],spread:.04},
  wood:{heel:1.3,knock:.7,ring:620,sole:.8,rub:1700,grains:5,grain:[1800,4000],spread:.05},
}
const GRAIN=6,SLAP=12
/** One pair of shoes. */
export class Steps{
  readonly out=new Float32Array(BLOCK)
  private readonly heel:Modes
  private readonly shoe:Modes
  private readonly beat=new Float32Array(BLOCK)
  private readonly thuds:Knocks
  private readonly knocks:Knocks
  private readonly slaps:Knocks
  private readonly palm:Band
  private readonly rub:Band
  private readonly cloth:Band
  private readonly grains:Float64Array
  private n=0
  private scuffs=new Float64Array(8)
  private side=1
  constructor(private readonly rate:number,private readonly noise:Noise,private readonly most=120){
    this.heel=new Modes(rate,3)
    this.shoe=new Modes(rate,3)
    this.thuds=new Knocks(rate,8)
    this.knocks=new Knocks(rate,8)
    this.slaps=new Knocks(rate,4)
    this.palm=new Band(rate,510,1.5)
    this.rub=new Band(rate,2000,.7)
    this.cloth=new Band(rate,2800,.6)
    this.grains=new Float64Array(most*GRAIN)
  }
  reset(){this.n=0;this.scuffs.fill(0)}
  /** One foot comes down. Heel first, then the ball of the foot, then it pushes off. `deep` is how deep a puddle it meets, from 0 to 1. */
  land(floor:number,run:number,force=1,wet=0,cold=0,sole=0,deep=0){
    const plain=contacts[floors[floor]],make=makes[soles[sole]??'leather'],{noise}=this
    const c={...plain,heel:plain.heel*make.heel,knock:plain.knock*make.knock,ring:plain.ring*make.ring,sole:plain.sole*make.rub,grains:plain.grains*make.crush}
    if(deep>.2)this.wade(deep,force)
    const f=force*(1+.8*run)*noise.between(.66,1.24),roll=.105*(1-.65*run)*noise.between(.85,1.15)
    this.heel.set([[88+noise.next()*9,3,1],[166+noise.next()*18,3.4,.6]])
    // One shoe is more worn than the other, and nobody walks like a clock.
    const ring=c.ring*noise.between(.9,1.12)*(1+.07*(this.side=-this.side)),late=noise.share()*.022
    this.shoe.set([[ring,5,1],[ring*2.37,6,.8],[ring*.46,4,.5]])
    this.thuds.add(late,c.heel*f,.011)
    this.thuds.add(late+roll,.5*c.heel*f,.013)
    this.knocks.add(late+.001,c.knock*f*noise.between(.6,1.1),.0011*make.touch)
    this.knocks.add(late+roll,.42*c.knock*f*noise.between(.4,1.3),.0014*make.touch)
    // On a wet floor the sole slaps the water and pulls some of it up again.
    this.scuff(late+roll,.075,c.sole*f*(1+.8*wet))
    // The slap is as low as a cupped hand. There the hiss of heavy rain leaves room, and a small speaker still plays it.
    if(wet&&plain.knock>.1){
      this.palm.to(noise.between(430,600),1.5)
      // Stone that is only damp hardly slaps.
      this.slaps.add(late+roll+.004,wet*wet*f*noise.between(.9,1.3),.0014)
      this.peel(late+roll+.13*(1-.5*run),wet*f*make.rub)
    }
    // Now and then the sole drags as it leaves. On a smooth floor that is what tells one step from the next.
    const drags=noise.share()<.14
    this.scuff(roll+.17*(1-.6*run),drags?.13:.05,(drags?1.1:.35)*c.sole*f*(1+wet))
    const count=Math.round(c.grains*(1+.4*run)*noise.between(.8,1.2)*(1-.3*wet)),packs=plain.grains>30,dry=packs?cold:0
    if(dry>.02)this.creak(roll,f*dry)
    for(let i=0;i<count&&this.n<this.most;i++){
      const o=this.n++*GRAIN,u=noise.share(),early=packs?u:u*u
      const at=(i%3===0?roll:0)+early*c.spread
      this.grains[o]=-at*this.rate
      this.grains[o+1]=noise.between(...c.grain)/this.rate
      this.grains[o+2]=(packs?2.6*(.25+.75*noise.share()):1.5*(.3+.7*noise.share()))*f*(1-u*.6)
      this.grains[o+3]=Math.exp(-1/(this.rate*noise.between(.0009,packs?.006:.0024)))
      this.grains[o+4]=0
      this.grains[o+5]=noise.share()
    }
  }
  /** The water under a sole lets go of the stone in many small threads, from the heel to the toes. */
  private peel(delay:number,force:number){
    const {noise,grains,rate}=this
    for(let i=0;i<9&&this.n<this.most;i++){
      const o=this.n++*GRAIN,u=i/9
      grains[o]=-(delay+.07*u*noise.between(.8,1.2))*rate
      grains[o+1]=(2100+2300*u)*noise.between(.8,1.25)/rate
      grains[o+2]=2.1*force*Math.sin(Math.PI*(u*.8+.15))*noise.between(.4,1)
      grains[o+3]=Math.exp(-1/(rate*noise.between(.0012,.003)))
      grains[o+4]=0
      grains[o+5]=noise.share()
    }
  }
  /** A shoe in a puddle: the water gives way at once and falls back in drops. */
  private wade(deep:number,force:number){
    const {noise,grains,rate}=this
    this.scuff(.004,.09,3.2*deep*force)
    for(let i=0,count=Math.round(16*deep*noise.between(.7,1.2));i<count&&this.n<this.most;i++){
      const o=this.n++*GRAIN,u=noise.share()
      grains[o]=-(.02+.24*u*u)*rate
      grains[o+1]=noise.between(1100,4300)/rate
      grains[o+2]=2.6*deep*force*noise.between(.25,1)*(1-.7*u)
      grains[o+3]=Math.exp(-1/(rate*noise.between(.002,.007)))
      grains[o+4]=0
      grains[o+5]=noise.share()
    }
  }
  /** From about ten degrees of frost a shoe melts nothing any more. The crystals stick and slip on each other, at an even pace, once as the
   * weight comes down and once more as it leaves. */
  private creak(roll:number,force:number){
    const {noise,grains,rate}=this,pitch=noise.between(1450,2100)
    for(const [from,seconds,share] of [[.012,.1,1],[roll+.1,.075,.6]] as const){
      const pace=noise.between(.0042,.0056),count=Math.floor(seconds/pace)
      for(let i=0;i<count&&this.n<this.most;i++){
        const o=this.n++*GRAIN,u=(i+.5)/count
        grains[o]=-(from+(i+noise.between(-.14,.14))*pace)*rate
        grains[o+1]=pitch*(1+.28*u)*noise.between(.96,1.04)/rate
        grains[o+2]=4.2*share*force*Math.sin(Math.PI*u)**.7*noise.between(.6,1)
        grains[o+3]=Math.exp(-1/(rate*.0021))
        grains[o+4]=0
        grains[o+5]=0
      }
    }
  }
  private scuff(delay:number,seconds:number,level:number){
    const {scuffs}=this
    for(let j=0;j<8;j+=4)if(!scuffs[j+2]){
      scuffs[j]=-delay*this.rate;scuffs[j+1]=seconds*this.rate;scuffs[j+2]=level;scuffs[j+3]=0
      return
    }
  }
  render(floor:number,loud:number){
    const {out,beat,noise,grains,scuffs}=this,c=contacts[floors[floor]]
    beat.fill(0)
    out.fill(0)
    this.thuds.run(beat)
    this.heel.run(beat,out,loud*.36)
    beat.fill(0)
    this.knocks.run(beat)
    this.shoe.run(beat,out,loud*8)
    beat.fill(0)
    this.slaps.run(beat)
    for(let i=0;i<BLOCK;i++)out[i]+=loud*SLAP*this.palm.run(beat[i])
    this.rub.to(c.rub,.7)
    for(let j=0;j<8;j+=4)if(scuffs[j+2]){
      const length=scuffs[j+1]
      let t=scuffs[j]
      for(let i=Math.max(0,Math.ceil(-t));i<BLOCK&&t+i<length;i++){
        const s=wave((t+i)/length*.5),x=noise.next()
        out[i]+=loud*scuffs[j+2]*s*s*1.1*(this.rub.run(x)+.2*this.cloth.run(x))
      }
      scuffs[j]=t+=BLOCK
      if(t>=length)scuffs[j+2]=0
    }
    for(let j=0;j<this.n;){
      const o=j*GRAIN
      let t=grains[o],e=grains[o+4],p=grains[o+5]
      const rise=1/(this.rate*.0008),step=grains[o+1],level=grains[o+2]*loud*.7,fall=grains[o+3]
      for(let i=Math.max(0,Math.ceil(-t));i<BLOCK;i++){
        if(e===0)e=1
        // A grain gives way within a millisecond, not at once, or it would crackle.
        out[i]+=level*e*Math.min(1,(t+i)*rise)*wave(p+=step)
        e*=fall
      }
      grains[o]=t+=BLOCK
      grains[o+4]=e
      grains[o+5]=p%1
      if(t>0&&e<.004){this.n--;grains.copyWithin(o,this.n*GRAIN,(this.n+1)*GRAIN)}else j++
    }
    return out
  }
}

/** Air that somebody draws in and lets out again. */
export class Breath{
  private readonly throat:Band
  private readonly mouth:Band
  private phase=.4
  private effort=0
  private readonly drift:Drift
  constructor(private readonly rate:number,private readonly noise:Noise){
    this.throat=new Band(rate,560,1.6)
    this.mouth=new Band(rate,1700,1.1)
    this.drift=new Drift(noise,.5)
  }
  run(out:Float32Array,effort:number,frost:number){
    const dt=BLOCK/this.rate
    // Out of breath comes slowly, and goes away more slowly.
    this.effort+=(effort-this.effort)*ease(dt,effort>this.effort?5:9)
    const level=Math.max(this.effort,frost*.18)
    if(level<.02)return
    const slow=this.drift.step(dt),pace=3.7-2.1*this.effort+.3*slow
    this.phase=(this.phase+dt/pace)%1
    const u=this.phase,draws=u<.4,s=draws?Math.sin(Math.PI*u/.4)**1.4:u<.48?0:Math.sin(Math.PI*((u-.48)/.52)**.6)**1.3
    this.throat.to(draws?980:520,1.4)
    this.mouth.to(draws?2700:1450+250*slow,1)
    const loud=db(37+17*level)*Math.max(0,s)
    if(loud<1e-6)return
    for(let i=0;i<BLOCK;i++){
      const x=this.noise.next()
      out[i]+=loud*(1.2*this.throat.run(x)*(draws?.5:1)+this.mouth.run(x))
    }
  }
}

const vowels=[[310,2250,2900],[400,2000,2600],[700,1150,2500],[520,900,2450],[340,700,2350],[620,1650,2500],[420,1520,2300]] as const
/** Many who wait at a stop or stand on a square. Nobody of them can be told from the others. */
export class Crowd{
  private readonly out=new Float32Array(BLOCK)
  private readonly mouths:readonly Talk[]
  private readonly soft:Low
  constructor(rate:number,noise:Noise){
    this.mouths=Array.from({length:4},()=>new Talk(rate,noise))
    this.soft=new Low(rate,1500)
  }
  reset(){for(const mouth of this.mouths)mouth.reset()}
  /** `share` is how many there are, from 0 to 1. */
  render(seed:number,share:number){
    const {out,mouths,soft}=this,n=Math.min(mouths.length,2+Math.round(share*2))
    out.fill(0)
    for(let k=0;k<n;k++){
      const one=mouths[k].render(seed+k*3,.3)
      for(let i=0;i<BLOCK;i++)out[i]+=one[i]
    }
    const loud=.34+.2*share
    for(let i=0;i<BLOCK;i++)out[i]=loud*soft.run(out[i])
    return out
  }
}
/** Somebody talks too far away for words. */
export class Talk{
  readonly out=new Float32Array(BLOCK)
  private readonly formants:Band[]
  private readonly breathy:Band
  private readonly round:Low
  private pitch=120
  private phase=0
  private at=1
  private syllable=.2
  private voiced=0
  private left=0
  private rest=1
  private stress=1
  private shape:readonly number[]=vowels[0]
  private readonly now=[500,1500,2500]
  constructor(private readonly rate:number,private readonly noise:Noise){
    this.formants=[new Band(rate,500,5),new Band(rate,1500,8),new Band(rate,2500,9)]
    this.breathy=new Band(rate,4200,.8)
    this.round=new Low(rate,1400)
  }
  reset(){this.rest=this.noise.between(.2,3);this.left=0;this.at=1;this.voiced=0}
  render(seed:number,joy:number){
    const {out,noise,rate,now}=this,dt=BLOCK/rate,high=seed%2===1,base=high?198+seed%5*9:108+seed%5*6
    out.fill(0)
    if(this.rest>0){this.rest-=dt;if(this.rest<=0){this.left=2+Math.floor(noise.share()**1.5*13);this.at=1}}
    else{
      this.at+=dt/this.syllable
      if(this.at>=1){
        if(this.left--<=0){this.rest=noise.between(.35,1.2)+noise.share()**3*5;this.voiced=0;return out}
        this.at=0
        this.syllable=noise.between(.12,.23)*(this.left?1:1.5)
        this.shape=vowels[Math.floor(noise.share()*vowels.length)]
        // Finnish leans on the first syllable and lets the voice fall.
        this.stress=this.left%3===0?1:.62
      }
    }
    const u=this.at,open=this.rest>0?0:Math.sin(Math.PI*Math.min(1,u*1.12))**.7*this.stress,was=this.voiced
    this.voiced+=(open-was)*ease(dt,.014)
    if(this.voiced<.002&&was<.002)return out
    const goal=base*(1+.07*this.left/8+.16*(this.stress-.6)*(1-u)+joy*.12)
    this.pitch+=(goal-this.pitch)*ease(dt,.05)
    for(let k=0;k<3;k++){
      now[k]+=(this.shape[k]*(high?1.14:1)-now[k])*ease(dt,.032)
      this.formants[k].to(now[k],[5,9,10][k])
    }
    const slope=(this.voiced-was)/BLOCK,loud=db(92)*4,step=this.pitch*(1+.012*noise.next())/rate
    const consonant=u<.16&&this.rest<=0?.5*(1-u/.16):0
    let e=was
    for(let i=0;i<BLOCK;i++){
      const p=this.phase+=step,q=p-Math.floor(p)
      // The folds open slowly and shut at once.
      const puff=q<.6?q*q*(3-4*q)*1.6:0,x=this.round.run(puff-.22+.05*noise.next())
      e+=slope
      out[i]=loud*(e*(this.formants[0].run(x)+1.1*this.formants[1].run(x)+.8*this.formants[2].run(x))+consonant*.05*this.breathy.run(noise.next()))
    }
    this.phase%=1
    return out
  }
}
