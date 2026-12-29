import {BLOCK,Band,Drift,Hits,Knocks,Low,Modes,Noise,db,ease,ramp,unit,wave,type Mode} from './dsp.js'

/** How the motors get their current. The pitch of the switching stands still, or steps down each time the motor has caught up. */
interface Drive {
  /** Electric turns a second for each m/s. */
  turn:number
  /** Switching in Hz while it runs free, and up to which electric pitch. */
  free:number;until:number
  /** Then so many pulses for each turn, each up to its own electric pitch. */
  steps:readonly (readonly [pulses:number,until:number])[]
  level:number
  /** The pitch at which the housing of the motor sings along. */
  body:number
  /** How much of a plain buzz comes along, as from the choppers of old cars. */
  buzz:number
}
interface Nature {
  /** What the rail, the ground and the wheels ring at. */
  rail:readonly Mode[]
  roll:number
  /** Wheels that slip in a bend. Those of trams with rubber inside sing below 1 kHz. */
  squeal:readonly number[]
  drive?:Drive
  /** Teeth that meet in a second for each m/s. */
  mesh:number;growl:number
  fan:readonly [hum:number,air:number,level:number]
  /** Brakes and doors run on air. */
  air:boolean
  /** Loose parts, from new to worn out. */
  rattle:number
  /** Strokes of the compressor a second. */
  pump:number
  chime:'soft'|'bell'|'none'
}

const street=(hz:number,tone:number):readonly Mode[]=>[[52*hz,4,.2],[91*hz,4,.26],[170*hz,2.2,.3],[315*hz,2.4,.55],[520*hz,3,.95],[760*hz,3.4,1.05],[1080*hz,4,.95],
  [1610*hz,22,.8*tone],[2350*hz,30,.75*tone],[3280*hz,40,.6*tone]]
const artic:Nature={rail:street(1,1),roll:1,squeal:[712,1530,2610,3870],
  drive:{turn:6.3,free:1040,until:33,steps:[[21,50],[15,72],[9,112],[5,170]],level:71,body:1650,buzz:0},
  mesh:53,growl:.5,fan:[182,640,1],air:false,rattle:.35,pump:24.3,chime:'soft'}
const train:Nature={rail:[[44,4,.25],[83,4,.3],[205,2.4,.4],[410,2.6,.7],[690,3,1],[980,3.2,1.05],[1480,5,.9],[2120,40,.8],[3050,50,.6]],roll:1.25,
  squeal:[1120,2240,3600,5100],drive:{turn:3.1,free:1480,until:30,steps:[[27,52],[15,80],[9,130]],level:70,body:1900,buzz:0},
  mesh:41,growl:.4,fan:[148,520,1.3],air:true,rattle:.3,pump:21,chime:'soft'}
/** Each kind of vehicle has a voice of its own. */
export const natures={
  x54:artic,
  x34:{...artic,rail:street(1.07,1.3),roll:.92,squeal:[838,1790,2950,4210],rattle:.8,mesh:71,growl:.35,fan:[205,760,.9],pump:27,
    drive:{turn:4.2,free:1890,until:24,steps:[[45,38],[27,60],[15,95]],level:72,body:2300,buzz:0}},
  valmet:{...artic,rail:street(.92,2.4),roll:1.25,squeal:[596,1335,2310,3420],rattle:1.1,mesh:43,growl:1.1,fan:[236,900,1.25],air:true,pump:18.6,
    drive:{turn:9,free:302,until:400,steps:[],level:71,body:880,buzz:1},chime:'bell'},
  sparakoff:{...artic,rail:street(.84,3.2),roll:1.45,squeal:[548,1210,2090,3180],drive:undefined,rattle:1.6,mesh:24,growl:3.2,fan:[127,420,.8],air:true,pump:12.4,chime:'none'},
  sm2:{...train,roll:1.5,mesh:36,growl:1.3,rattle:1,fan:[100,480,1.3],drive:{turn:9,free:100,until:400,steps:[],level:68,body:300,buzz:1}},
  sm4:{...train,drive:{turn:3.4,free:640,until:18,steps:[[33,30],[21,52],[11,90],[5,170]],level:72,body:1200,buzz:.15}},
  sm5:train,
  sm7:{...train,roll:1.1,rattle:.2,fan:[163,560,1.1],drive:{turn:3.2,free:2000,until:36,steps:[[45,55],[27,85]],level:68,body:2400,buzz:0}},
} satisfies Record<string,Nature>
export type Machine=keyof typeof natures
export const machines=Object.keys(natures) as Machine[]

/** What a tram does now. */
export interface Motion {
  type:number
  speed:number
  power:number
  brake:number
  /** Turn of the track at its front, middle and end, in radians for each metre. */
  bend:[number,number,number]
  doors:number
  wet:number
  snow:number
  /** Another tram in the street, which is heard as two halves and without its smallest sounds. */
  far:boolean
}

/** The wheels of one or two bogies. */
class Truck{
  private readonly modes:Modes
  private readonly push=new Float32Array(BLOCK)
  private readonly knocks:Knocks
  private readonly smooth:Low
  private readonly hum:Low
  private readonly rough:Drift
  private readonly film:Drift
  private readonly scrape:Band
  private readonly hiss:Band
  private readonly steel:Band
  private readonly song=new Float64Array(4)
  private readonly phase=new Float64Array(4)
  private turn=0
  private roll=0
  constructor(private readonly rate:number,private readonly noise:Noise){
    this.modes=new Modes(rate,12)
    this.knocks=new Knocks(rate,16)
    this.smooth=new Low(rate)
    this.hum=new Low(rate,40)
    this.rough=new Drift(noise,1)
    this.film=new Drift(noise,1.7)
    this.scrape=new Band(rate,2900,1.1)
    this.hiss=new Band(rate,5200,.8)
    this.steel=new Band(rate,2600,.5)
  }
  become(nature:Nature){this.modes.set(nature.rail)}
  /** An axle runs over a gap in the rail. A wheel drops deeper into a wide one. */
  hit(force:number,delay:number,speed:number){
    const v=Math.min(1.6,speed/9)
    this.knocks.add(delay,2.6*force*v,.0065-.0015*Math.min(1,v))
    this.knocks.add(delay+.0004,3.4*force*v*this.noise.between(.8,1.2),.0011)
  }
  render(out:Float32Array,nature:Nature,m:Motion,bend:number){
    const {push,noise,rate}=this,v=Math.abs(m.speed),dt=BLOCK/rate
    // Rough rails and wheels shake each other. The faster it goes, the finer the bumps that reach into the audible.
    this.smooth.to(30+72*v)
    this.hum.to(10+7*v)
    this.turn=(this.turn+v*dt/1.86)%1
    this.rough.rate=.2+v*.16
    const worn=1+.3*this.rough.step(dt)+(.09+.05*nature.rattle)*wave(this.turn)+.05*wave(3*this.turn+.2)
    const goal=v<.05?0:db(83.5)*nature.roll*(v/11)**1.45*worn*(1-.25*m.snow)*2.2
    const step=(goal-this.roll)/push.length
    let level=this.roll
    this.roll=goal
    this.steel.to(1500+110*v,.5)
    for(let i=0;i<push.length;i++){
      const w=noise.next(),x=this.smooth.run(w)
      level+=step
      push[i]=(x-this.hum.run(x))*level*3
      out[i]+=level*.3*this.steel.run(w)
    }
    this.knock.fill(0)
    this.knocks.run(this.knock)
    for(let i=0;i<push.length;i++)push[i]+=this.knock[i]*db(83)
    this.modes.run(push,out)
    this.squeal(out,nature,m,Math.abs(bend),v,dt)
  }
  private readonly knock=new Float32Array(BLOCK)
  /** In a tight bend the wheels are dragged sideways. They stick and slip at the pitch of one of their modes,
   * which grows out of nothing, holds while the rail is dry and gives way to another. */
  private squeal(out:Float32Array,nature:Nature,m:Motion,bend:number,v:number,dt:number){
    const {song,phase,rate}=this,film=this.film.step(dt)
    const dry=(1-.93*m.wet)*(1-.6*m.snow),creep=unit(bend/.045)*ramp(v,.5,2.2)*(1-.35*ramp(v,7,12))
    const drag=creep*dry*(1+.55*film)
    let all=0
    for(let i=0;i<4;i++)all+=song[i]**2
    let heard=false
    for(let i=0;i<4;i++){
      const a=song[i],own=a*a,others=all-own
      // The low modes start first. A lubricated moment ends them all.
      const grow=62*(drag-.42-.07*i-.12*Math.abs(((film*3.1+i*.37)%1)))-46*own-88*others
      const next=Math.min(1.2,a*Math.exp(Math.max(-60,grow)*dt)+drag*2e-5)
      if(a>.003||next>.003){
        heard=true
        const hz=nature.squeal[i]*(1+.006*film+.0025*wave(this.turn*2+i*.3)),step=hz/rate
        const loud=db(89-3*i),slope=(next-a)/out.length
        let p=phase[i],e=a
        for(let k=0;k<out.length;k++){
          p+=step
          e+=slope
          // Slow to stick and quick to slip.
          out[k]+=loud*e*(wave(p)+e*(.42*wave(2*p+.1)+.2*wave(3*p+.2)))
        }
        phase[i]=p%1
      }
      song[i]=next
    }
    const rub=creep*(.35+.65*dry)
    if(rub>.02||heard){
      const loud=db(76)*rub*(1+.4*wave(this.turn)+.3*film)*2
      for(let k=0;k<out.length;k++){
        const x=this.noise.next()
        out[k]+=loud*(this.scrape.run(x)+.6*this.hiss.run(x))
      }
    }
  }
}

/** One tram or train with everything on it that makes a sound. It renders its front, middle and end, and its body. */
export class Tram{
  readonly parts=[0,1,2,3].map(()=>new Float32Array(BLOCK))
  readonly motion:Motion={type:0,speed:0,power:0,brake:0,bend:[0,0,0],doors:0,wet:0,snow:0,far:false}
  private readonly trucks:Truck[]
  private readonly hits:Hits
  private readonly fan:Band
  private readonly breeze:Low
  private readonly brakes:Band
  private readonly slide:Band
  private readonly vent:Band
  private readonly arc:Band
  private readonly pump:Band
  private readonly idle:Drift
  private readonly shake:Knocks
  private readonly panels:Modes
  private readonly jolt=new Float32Array(BLOCK)
  private type=-1
  private carrier=0
  private field=0
  private torque=0
  private stage=-1
  private gap=0
  private mesh=0
  private blade=0
  private hum=0
  private stroke=0
  private charge=.8
  private pumping=0
  private speedup=0
  private doors=NaN
  private sliding=0
  private engaged=false
  private held=false
  private blow=0
  private rub=0
  private creak=0
  private before=[0,0,0,0]
  private stopped=0
  constructor(private readonly rate:number,private readonly noise:Noise){
    this.trucks=[0,1,2].map(()=>new Truck(rate,noise))
    this.hits=new Hits(rate,noise,20)
    this.fan=new Band(rate)
    this.breeze=new Low(rate,900)
    this.brakes=new Band(rate,620,1.6)
    this.slide=new Band(rate,1500,.9)
    this.vent=new Band(rate,4300,.6)
    this.arc=new Band(rate,3600,.8)
    this.pump=new Band(rate,420,1.1)
    this.idle=new Drift(noise,.4)
    this.shake=new Knocks(rate,24)
    this.panels=new Modes(rate,6)
    this.panels.set([[146,9,.6],[262,11,.5],[705,16,.4],[1340,22,.38],[2230,26,.3],[3150,30,.2]])
  }
  get nature():Nature{return natures[machines[this.motion.type]]}
  /** Another vehicle took over this place. */
  reset(){this.type=-1;this.doors=NaN;this.torque=this.sliding=this.blow=this.rub=0;this.charge=.55+.45*this.noise.share();this.hits.clear()}
  impact(part:number,force:number,delay:number){
    const v=Math.abs(this.motion.speed)
    this.trucks[part]?.hit(force,delay,v)
    // Whatever is loose in the body answers.
    const loose=this.nature.rattle*force*Math.min(1.5,v/9)
    for(let i=0,at=delay+.012;i<4&&loose>.05;i++){
      at+=this.noise.between(.008,.045)
      this.shake.add(at,loose*this.noise.between(.1,.5)/(1+i*.6),.0009)
    }
  }
  bell(){
    const {hits,noise}=this,old=this.motion.type===machines.indexOf('sparakoff')
    const loud=db(old?87:86)
    hits.add({hz:2600,level:loud*.9,seconds:.05,q:.9,attack:.0008})
    for(const [hz,level,seconds] of old?[[538,1,2.6],[541.5,.55,2.2],[876,.62,1.7],[1415,.46,1.2],[2254,.27,.6],[3190,.12,.3]]:
      [[712,1,2.8],[715.4,.55,2.3],[1093,.65,1.9],[1851,.45,1.1],[2834,.24,.6],[4176,.14,.3]])
      hits.add({hz,level:loud*level*noise.between(.92,1.05),seconds,attack:.0012})
  }
  private lead(){
    const {motion:m,nature,hits,noise}=this,v=Math.abs(m.speed)
    if(this.type!==m.type){
      this.type=m.type
      for(const truck of this.trucks)truck.become(nature)
      this.doors=m.doors
      this.stage=-1
      this.stopped=0
    }
    const delta=m.doors-this.doors,way=Math.abs(delta)<1e-5?0:Math.sign(delta)
    this.doors=m.doors
    if(way&&way!==this.sliding){
      this.charge-=.09
      this.swing(way)
    }
    if(way)this.sliding=way
    else if(this.sliding&&(m.doors<=0||m.doors>=1)){
      // Rubber meets rubber, and the lock falls in behind it.
      const shut=m.doors<=0
      hits.add({hz:118,end:70,level:db(shut?72:66),seconds:.16})
      hits.add({hz:880,q:.8,level:db(shut?66:60),seconds:.07,delay:.006,attack:.002})
      if(shut)hits.add({hz:2100,q:3,level:db(60),seconds:.05,delay:.11,attack:.001})
      this.sliding=0
    }
    const engaged=m.power>(this.engaged?.04:.12)
    if(engaged!==this.engaged){
      this.engaged=engaged
      const old=nature.growl>1
      hits.add({hz:old?1350:2300,q:2.2,level:db(old?68:56),seconds:.035,attack:.0008})
      hits.add({hz:old?190:310,end:old?120:240,level:db(old?66:54),seconds:.07,delay:.002,attack:.001})
    }
    // At rest the brake grips. It lets go before the first turn of the wheels.
    const held=v<.03
    if(held!==this.held){
      this.held=held
      if(held){
        this.charge-=.14
        if(nature.air)this.blow=1
        hits.add({hz:96,end:64,level:db(64),seconds:.2,attack:.006})
      }else{
        this.blow=nature.air?.7:.28
        hits.add({hz:1240,q:2.5,level:db(58),seconds:.05,attack:.001})
        hits.add({hz:142,end:98,level:db(63),seconds:.14,delay:.03})
      }
    }
    this.stopped=held?this.stopped+1:0
    // A body that is pushed or bent creaks, one stick and slip after the other.
    const strain=Math.abs(m.power-this.before[0])+Math.abs(m.brake-this.before[1])+22*Math.abs(m.bend[0]-this.before[2])+22*Math.abs(m.bend[2]-this.before[3])
    this.before[0]=m.power;this.before[1]=m.brake;this.before[2]=m.bend[0];this.before[3]=m.bend[2]
    this.creak=Math.min(3,this.creak*.97+strain*nature.rattle)
    if(!m.far&&noise.chance(this.creak*.035)){
      const n=5+Math.floor(noise.share()*14),pace=noise.between(.004,.011)
      this.creak*=.4
      for(let i=0,at=0;i<n;i++){
        at+=pace*(1+.8*i/n)*noise.between(.85,1.15)
        this.shake.add(at,.06*nature.rattle*noise.between(.6,1)*Math.sin(Math.PI*(i+.5)/n),.0013)
      }
    }
  }
  private swing(way:number){
    const {nature,hits}=this
    if(nature.air)hits.add({hz:3900,end:2600,q:.6,level:db(66),seconds:.42,attack:.012})
    hits.add({hz:210,end:150,level:db(60),seconds:.12})
    if(nature.chime==='bell'){
      if(way<0)for(const delay of [0,.19,.38])for(const [hz,level] of [[842,1],[2290,.3]])hits.add({hz,level:db(65)*level,seconds:.3,delay,attack:.002})
    }else if(nature.chime==='soft'){
      if(way>0)for(const [hz,delay] of [[740,0],[988,.15]])hits.add({hz,level:db(63),seconds:.42,delay,attack:.012})
      else for(const delay of [0,.23,.46])hits.add({hz:1120,level:db(64),seconds:.3,delay,attack:.008})
      hits.add({hz:way>0?1480:2240,level:db(49),seconds:.18,delay:way>0?.15:0})
    }
  }
  render(){
    const {parts,motion:m,noise,rate}=this
    this.lead()
    const {nature}=this,dt=BLOCK/rate,v=Math.abs(m.speed)
    for(const part of parts)part.fill(0)
    const [front,middle,rear,body]=parts
    for(let i=0;i<3;i++)if(!(m.far&&i===1))this.trucks[i].render(parts[i],nature,m,m.bend[i])
    this.motors(m.far?front:middle,front,rear,nature,m,v,dt)
    // The fans on the roof never stop, and the air they move is most of what they say.
    const [hum,air,level]=nature.fan,lazy=this.idle.step(dt)
    this.fan.to(air*(1+.05*lazy),.7)
    const loud=db(59.5)*level*(1+.12*lazy),tone=db(46)*level
    for(let i=0;i<BLOCK;i++){
      this.blade+=hum*(1+.008*lazy)/rate
      body[i]+=loud*(this.fan.run(noise.next())*1.6+this.breeze.run(noise.next())*.8)+tone*(wave(this.blade)+.5*wave(this.blade*2)+.3*wave(this.blade/3))
    }
    this.blade%=6
    this.compressor(body,nature,m,v,dt)
    this.valves(body,middle,m,v,dt)
    this.hits.run(body)
    this.jolt.fill(0)
    this.shake.run(this.jolt)
    this.panels.run(this.jolt,middle,db(92))
    return parts
  }
  /** The switching of the current, the field that it makes and the teeth that carry it to the wheels. */
  private motors(out:Float32Array,front:Float32Array,rear:Float32Array,nature:Nature,m:Motion,v:number,dt:number){
    const {rate}=this,{drive}=nature,pull=Math.max(m.power,m.brake*.8*ramp(v,1,2.6))
    const was=this.torque
    let now=was+(pull-was)*ease(dt,.07)
    if(drive){
      const turn=drive.turn*v+(m.brake>.04?-.8:.8)
      let stage=turn<drive.until?0:drive.steps.findIndex(([,until])=>turn<until)+1
      if(turn>=drive.until&&!stage)stage=drive.steps.length
      // A step back needs a little less than the step before took.
      if(stage<this.stage&&this.stage>0){
        const edge=this.stage===1?drive.until:drive.steps[this.stage-2][1]
        if(turn>edge*.94)stage=this.stage
      }
      if(stage!==this.stage){
        if(this.stage>=0)this.gap=.05
        this.stage=stage
      }
      if(this.gap>0){this.gap-=dt;now=was+(pull*.25-was)*ease(dt,.012)}
      const pulses=stage?drive.steps[stage-1][0]:0,hz=pulses?pulses*turn:drive.free
      const sing=(hz:number)=>.35+1/(1+((hz-drive.body)/(drive.body*.28))**2)
      const loud=db(drive.level)*(m.far?1.2:1),a=loud*sing(hz)*.6,b=loud*sing(2*hz)*.8,c=loud*sing(hz)*.35
      const slope=(now-was)/BLOCK,buzz=drive.buzz*loud*.5
      if(now>.004||was>.004){
        let e=was
        for(let i=0;i<BLOCK;i++){
          const f=this.field+=turn/rate,p=pulses?pulses*f:(this.carrier+=hz/rate)
          e+=slope
          let x=a*(wave(p-2*f)+.8*wave(p+2*f))+b*(wave(2*p)*.4+wave(2*p-f)+.7*wave(2*p+f))+c*wave(6*f)
          if(buzz)x+=buzz*(wave(p)+.6*wave(2*p)+.45*wave(3*p)+.3*wave(5*p)+.2*wave(7*p))
          x*=e
          out[i]+=x*.7
          front[i]+=x*.45
          rear[i]+=x*.45
        }
      }
      this.field%=1
      this.carrier%=1
    }
    this.torque=now
    const roll=ramp(v,.2,3)*unit(v/14)
    if(roll>.001){
      const loud=db(66)*nature.growl*roll*(.35+.65*now),step=nature.mesh*v/rate,spin=v/1.86/rate
      for(let i=0;i<BLOCK;i++){
        const p=this.mesh+=step,w=this.hum+=spin
        // Worn teeth and shafts out of true make it waver with each turn.
        const x=loud*(1+.16*wave(w*6))*(wave(p+.05*wave(w*6))+.5*wave(2*p)+.24*wave(3*p)+.4*wave(p*.5))
        front[i]+=x*.6
        out[i]+=x*.6
        rear[i]+=x*.6
      }
      this.mesh%=2
      this.hum%=1
    }
  }
  /** It fills the tank at stops, until there is enough for the next doors and brakes. */
  private compressor(out:Float32Array,nature:Nature,m:Motion,v:number,dt:number){
    this.charge=Math.max(0,this.charge-dt*.0035)
    if(this.pumping?this.charge>1:this.charge<.56&&v<.05&&this.stopped*dt>1.1)this.pumping=this.pumping?0:1
    if(this.pumping)this.charge+=dt*.055
    this.speedup+=(this.pumping-this.speedup)*ease(dt,this.pumping?.35:.5)
    if(this.speedup<.01)return
    const step=nature.pump*(.25+.75*this.speedup)/this.rate,loud=db(66)*this.speedup*(m.far?.6:1)
    for(let i=0;i<BLOCK;i++){
      const p=this.stroke+=step,u=p-Math.floor(p),kick=Math.exp(-u*7)*Math.min(1,u*30)
      out[i]+=loud*(.5*wave(p)+.75*wave(2*p)+.5*wave(4*p+.1)+.25*wave(7*p)+2.6*kick*this.pump.run(this.noise.next()))
    }
    this.stroke%=1
  }
  /** Air that is let go, blocks on the discs, leaves on their rails and the shoe on the wire. */
  private valves(body:Float32Array,middle:Float32Array,m:Motion,v:number,dt:number){
    const {noise,nature}=this
    if(this.blow>.002){
      const loud=db(nature.air?78:66),next=this.blow*Math.exp(-dt/(nature.air?.3:.09)),slope=(next-this.blow)/BLOCK
      let e=this.blow
      this.vent.to(2600+2400*this.blow,.55)
      for(let i=0;i<BLOCK;i++)body[i]+=loud*(e+=slope)*this.vent.run(noise.next())*1.6
      this.blow=next
    }
    const grip=m.brake*ramp(v,.02,.5)*(1-ramp(v,2,4.2)),was=this.rub
    this.rub+=(grip-this.rub)*ease(dt,.05)
    if(this.rub>.003){
      this.brakes.to(480+190*v,2.2)
      const loud=db(69)*1.8,slope=(this.rub-was)/BLOCK
      let e=was
      for(let i=0;i<BLOCK;i++)middle[i]+=loud*(e+=slope)*this.brakes.run(noise.next())
    }
    const travel=this.sliding?Math.sin(Math.PI*Math.min(1,Math.max(.04,m.doors))):0,moves=this.moves
    this.moves+=(Math.sqrt(travel)-moves)*ease(dt,.03)
    if(this.moves>.003){
      this.slide.to(700+900*travel,.8)
      const loud=db(60)*2,whirr=db(53),step=(150+130*travel)*(nature.air?.6:1)/this.rate
      let e=moves
      const slope=(this.moves-moves)/BLOCK
      for(let i=0;i<BLOCK;i++){
        const p=this.whirr+=step
        body[i]+=(e+=slope)*(loud*this.slide.run(noise.next())+whirr*(wave(p)+.7*wave(3*p)+.5*wave(8*p)))
      }
      this.whirr%=1
    }
    const wire=ramp(v,1,14)
    if(wire>.01&&!m.far){
      const loud=db(57)*wire*1.7
      // On an icy wire the current jumps.
      const spark=m.snow*wire*.0012
      for(let i=0;i<BLOCK;i++){
        const x=noise.next(),jump=spark&&noise.chance(spark)?noise.next()*14:0
        body[i]+=loud*this.arc.run(x+jump)
      }
    }
  }
  private moves=0
  private whirr=0
}
