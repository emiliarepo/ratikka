import {BLOCK,Band,Drift,Low,Noise,db,ease,wave} from './dsp.js'

/** What hums on the mains beside a street: the lamps and the fan of a shop, the lit sign of a stop, and the transformer behind a grille. */
export const hums=['shop','stop','grille'] as const
/** Pitches and shares of what a coil or a ballast says. The mains swing fifty times a second, and iron answers twice in each. */
const TONES=[[[100,.6],[200,.22],[300,.3],[600,.12]],[[100,.7],[300,.4],[500,.22],[700,.12]],[[50,.35],[100,1],[200,.45],[300,.3],[400,.12]]] as const
/** Loudness in dB at one metre of the hum, and of the fan beside it. */
const LEVELS=[[55,60],[55,0],[64,0]] as const
/** Seconds in which a coil lets go, in which it is back, and in which a fan runs down and up. */
const STOPS=.004,STARTS=.05,DOWN=.55,UP=.8

export class Hum{
  private readonly out=new Float32Array(BLOCK)
  private readonly blows:Band
  private readonly low:Low
  private readonly drift:Drift
  private at=0
  private blade=0
  private coil=0
  private turns=0
  /** A coil pulls hard in the moment in which it gets its current back. */
  private rush=0
  private fresh=true
  constructor(private readonly rate:number,private readonly noise:Noise){
    this.blows=new Band(rate,480,.8)
    this.low=new Low(rate,210)
    this.drift=new Drift(noise,.21)
  }
  reset(){this.fresh=true;this.rush=0}
  /** `current` is what is left of the mains, from 0 to 1. */
  render(type:number,current:number,seed:number){
    const {out,rate,noise,blows,low}=this,dt=BLOCK/rate,tones=TONES[type]??TONES[0],[hum,fan]=LEVELS[type]??LEVELS[0],was=this.coil,turned=this.turns
    if(this.fresh){this.coil=this.turns=current;this.fresh=false}
    if(current>.5&&was<.1)this.rush=1
    this.rush*=Math.exp(-dt/.35)
    this.coil+=((current>.5?1:0)-was)*ease(dt,current>.5?STARTS:STOPS)
    this.turns+=((current>.5?1:0)-turned)*ease(dt,current>.5?UP:DOWN)
    const wanders=1+.12*this.drift.step(dt),loud=db(hum+seed%3)*wanders*(1+1.4*this.rush),step=50/rate,grow=(this.coil-was)/BLOCK
    out.fill(0)
    if(this.coil>1e-4||was>1e-4)for(const [hz,share] of tones){
      const times=hz/50
      let e=was
      for(let i=0;i<BLOCK;i++)out[i]+=loud*share*(e+=grow)*wave((this.at+step*(i+1))*times)
    }
    this.at=(this.at+step*BLOCK)%1
    if(fan&&(this.turns>.003||turned>.003)){
      // The air stops before the blades do, and their note sinks.
      const v=this.turns,air=db(fan+seed%4)*v**1.6,note=(74+seed%5*11)*(.25+.75*v)/rate
      blows.to(150+(330+seed%5*60)*v,.8)
      for(let i=0;i<BLOCK;i++)out[i]+=air*(1.4*blows.run(noise.next())+1.2*low.run(noise.next())+.07*wave(this.blade+=note))
      this.blade%=1
    }
    return out
  }
}
