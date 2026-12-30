import {BLOCK,Drift,Hits,Low,Noise,db,ease,wave} from './dsp.js'

/** What a city says to a night of rockets: ships, the bells of other trams, a car that feels touched, and a dog. */
export class Answer{
  private readonly out=new Float32Array(BLOCK)
  private readonly hits:Hits
  private readonly breath:Low
  private readonly drift:Drift
  private air=0
  private phase=0
  private other=0
  private at=0
  private bark=0
  private barks=0
  private readonly tones=new Float64Array(10)
  constructor(private readonly rate:number,private readonly noise:Noise){
    this.hits=new Hits(rate,noise,28)
    this.breath=new Low(rate,900)
    this.drift=new Drift(noise,1.3)
  }
  reset(){this.hits.clear();this.air=this.at=this.phase=this.other=this.barks=0;this.bark=1}
  /** The horn of a ship, 138 dB at one metre as the rules of the sea want it. The air comes and goes slowly, and the pitch with it. */
  horn(hz:number,blows:boolean){
    const {out,rate,noise,breath}=this,dt=BLOCK/rate,from=this.air
    this.air+=((blows?1:0)-from)*ease(dt,blows?.13:.24)
    if(this.air<1e-4){out.fill(0);return out}
    const pitch=hz*(.955+.045*Math.min(1,this.air*1.1))*(1+.0015*this.drift.step(dt)),loud=db(138)
    // More air makes it brighter. Above 1.5 kHz nothing of it gets across the water.
    const parts=Math.min(9,Math.floor(1500/hz)),{tones}=this
    for(let k=1;k<=parts;k++)tones[k]=k**-.75*this.air**(k*.35)
    for(let i=0;i<BLOCK;i++){
      const a=from+(this.air-from)*i/BLOCK,p=this.phase+=pitch/rate,q=this.other+=pitch*1.0043/rate
      let y=.6*wave(q)+.3*wave(2*q)
      for(let k=1;k<=parts;k++)y+=wave(k*p)*tones[k]
      out[i]=loud*.2*a*(y+.25*breath.run(noise.next()))
    }
    this.phase%=1
    this.other%=1
    return out
  }
  /** One stroke on the bell of a tram, as it is heard in the street. */
  strike(old:boolean){
    const loud=db(101)
    for(const [hz,level,seconds] of old?[[538,1,2.6],[541.5,.55,2.2],[876,.62,1.7],[1415,.46,1.2],[2254,.27,.6]]:[[712,1,2.8],[715.4,.55,2.3],[1093,.65,1.9],[1851,.45,1.1],[2834,.24,.6]])
      this.hits.add({hz,level:loud*level*this.noise.between(.85,1.05),seconds,attack:.0012})
  }
  gong(){
    const {out}=this
    out.fill(0)
    this.hits.run(out)
    return out
  }
  /** A parked car that blows its horn, or sings through four tunes, and nobody comes. */
  alarm(seed:number){
    const {out,rate}=this,loud=db(104)
    for(let i=0;i<BLOCK;i++){
      const t=this.at+=1/rate
      let y=0
      if(seed%2){
        const u=t%1.04,e=Math.min(1,u/.012)*Math.min(1,Math.max(0,.52-u)/.02)
        this.phase+=418/rate
        this.other+=507/rate
        for(let k=1;k<7;k++)y+=(wave(k*this.phase)+wave(k*this.other))/k**.7
        y*=.3*e
      }else{
        const tune=Math.floor(t/3.2)%4,u=tune===0?t*2.2%1:tune===1?1-t*3.4%1:tune===2?Math.floor(t*5)%2:.5+.5*wave(t*.9)
        const p=this.phase+=(1250+950*u)/rate
        y=wave(p)+.4*wave(2*p)+.33*wave(3*p)
      }
      out[i]=loud*y*.6
    }
    this.phase%=1
    this.other%=1
    return out
  }
  /** A dog in some yard, that has an opinion on every bang. */
  dog(eager:number){
    const {out,hits,noise}=this
    out.fill(0)
    this.bark-=BLOCK/this.rate
    if(this.bark<0){
      if(this.barks<=0)this.barks=1+Math.floor(noise.share()*5)
      const f=noise.between(.94,1.06),loud=db(100)*noise.between(.7,1)
      for(const [hz,q,level,seconds] of [[520,5,1,.17],[1150,5,.8,.14],[2300,4,.3,.1]])hits.add({hz:hz*f,end:hz*f*.72,q,level:loud*level,seconds,attack:.012})
      hits.add({hz:430*f,end:260*f,level:loud*.5,seconds:.17,attack:.01})
      this.bark=--this.barks>0?noise.between(.27,.42):noise.between(1.4,3)+noise.share()*7*(1.2-eager)
    }
    hits.run(out)
    return out
  }
}
