import {BLOCK,Band,Drift,Hits,Knocks,Low,Modes,Noise,db,ease,ramp,unit,wave,type Hit,type Mode} from './dsp.js'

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
  /** What a wheel sings at when it slips in a bend. */
  squeal:readonly number[]
  drive?:Drive
  /** Teeth that meet in a second for each m/s, and how loud they are. */
  mesh:number;growl:number
  fan:readonly [hum:number,air:number,level:number]
  /** Brakes and doors run on air. */
  air:boolean
  /** Loose parts, from new to worn out. */
  rattle:number
  /** Strokes of the compressor a second. */
  pump:number
  chime:'soft'|'bell'|'none'
  /** Up to how many contactors close one after the other while an old car starts. */
  notches?:number
}

// Rubber inside the wheels of a new tram keeps them from ringing. `tone` is how much of the bell is left.
const street=(hz:number,tone:number):readonly Mode[]=>[[58*hz,3,.6],[96*hz,2.6,.5],[178*hz,1.8,.44],[330*hz,1.8,.6],[540*hz,2,.95],[790*hz,2.2,1],[1130*hz,2.4,.82],
  [1640*hz,2.6+2*tone,.64],[2380*hz,2.8+3*tone,.6],[3420*hz,3+4*tone,.5],[4900*hz,3+3*tone,.38],[7100*hz,2.5,.26]]
const artic:Nature={rail:street(1,1),roll:1,squeal:[1240,1910,2740,3980],
  drive:{turn:6.3,free:1040,until:33,steps:[[21,50],[15,72],[9,112],[5,170]],level:86,body:1650,buzz:0},
  mesh:53,growl:1,fan:[182,640,1],air:false,rattle:.35,pump:24.3,chime:'soft'}
const train:Nature={rail:[[44,4,.25],[83,4,.3],[205,2.4,.4],[410,2.6,.7],[690,3,1],[980,3.2,1.05],[1480,3,1],[2120,6,1.05],[3050,8,1.1],[4400,7,1.1],[6600,3,1]],roll:1.25,
  squeal:[1120,2240,3600,5100],drive:{turn:3.1,free:1480,until:30,steps:[[27,52],[15,80],[9,130]],level:84,body:1900,buzz:0},
  mesh:41,growl:.9,fan:[148,520,1.3],air:true,rattle:.3,pump:21,chime:'soft'}
/** Each kind of vehicle has a voice of its own. */
export const natures={
  x54:artic,
  x34:{...artic,rail:street(1.07,1.3),roll:.92,squeal:[1420,2230,3150,4400],rattle:.8,mesh:71,growl:1.3,fan:[205,760,.9],pump:27,
    drive:{turn:4.2,free:1890,until:24,steps:[[45,38],[27,60],[15,95]],level:87,body:2300,buzz:0}},
  valmet:{...artic,rail:street(.92,2.4),roll:1.25,squeal:[1080,1660,2510,3720],rattle:1.1,mesh:43,growl:1.15,fan:[236,900,1.25],air:true,pump:18.6,
    drive:{turn:9,free:302,until:400,steps:[],level:82,body:880,buzz:1},chime:'bell',notches:8},
  sparakoff:{...artic,rail:street(.84,3.2),roll:1.45,squeal:[960,1490,2260,3390],drive:undefined,rattle:1.6,mesh:24,growl:3.2,fan:[127,420,.8],air:true,pump:12.4,chime:'none',notches:14},
  sm2:{...train,notches:12,roll:1.5,mesh:36,growl:1.6,rattle:1,fan:[100,480,1.3],drive:{turn:9,free:100,until:400,steps:[],level:76,body:300,buzz:1}},
  sm4:{...train,drive:{turn:3.4,free:640,until:18,steps:[[33,30],[21,52],[11,90],[5,170]],level:86,body:1200,buzz:.15}},
  sm5:train,
  sm7:{...train,roll:1.1,rattle:.2,fan:[163,560,1.1],drive:{turn:3.2,free:2000,until:36,steps:[[45,55],[27,85]],level:83,body:2400,buzz:0}},
} satisfies Record<string,Nature>
export type Machine=keyof typeof natures
export const machines=Object.keys(natures) as Machine[]
/** Older cars have hatches in the floor and folding doors, which let in the hiss of the rails that a new one keeps out. */
export const leaky:ReadonlySet<string>=new Set<Machine>(['x34','valmet','sparakoff'])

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
  /** 1 for each bogie on a bridge. */
  bridge:[number,number,number]
  /** Decibels that the rail under each bogie is rougher than others, and that the ground answers louder. */
  rough:[number,number,number]
  ground:[number,number,number]
  /** Short waves in the rail and a full groove under each bogie, and how readily its wheels sing there. */
  wavy:[number,number,number]
  filled:[number,number,number]
  keen:[number,number,number]
  /** The ears are in this one, with its roof above them. */
  indoor:boolean
  /** They are in its cab, right above the first bogie. */
  cab:boolean
  /** Sand falls, and wheels slip, from 0 to 1: the most of it, and at each bogie. */
  sand:number
  slip:number
  sands:[number,number,number]
  slips:[number,number,number]
  /** Speed of the wheels that the motors turn. It is not that of the car while they slip. */
  spin?:number
  /** How well this stretch of rail carries to the pavement, around 1. */
  carries:number
  /** It waits in the cool of the night and needs little air. */
  rests:boolean
  /** Its wire has no current. */
  dead:boolean
}

/** How far the hardest chip on a rail stands out of the others. */
const CRACK=4
/** Seconds in which wheels and rail have rung out. */
const RUNG=1.5
/** How much of the hiss of the rails is in a car that lets it in. */
const LEAK=8.4
/** How hard steel cracks on steel where a rail has a gap. */
const CLACK=14
/** The hard edge of a joint in the car. A wheel and a rail that meet with a step swing against each other between 600 and 1500 Hz for some
 * thousandths of a second. The thud alone is a mallet on a mattress. */
const EDGE={cab:44,saloon:85}
/** How much harder a crossing strikes in the car than a weld, beyond its bend. */
const BLOW=3.2
/** How far the floor lifts a small knock towards a great one while the wheels roll, or nobody would hear most welds. A crossing stays as it is. */
const LIFT={cab:6.5,saloon:4.2}
/** Loudness of a knock of 1. */
const KNOCK=db(86)
/** What is left of the even rolling under a floor, and how much more it follows the rail of the place. */
const EVEN=.61,ROUGHER=1.2
/** Metres from one wave of a worn rail to the next, how loudly a wheel roars over them, and how loudly it grinds what fills the groove. */
const WAVE=.046,ROAR=4,GRIND=5
/** How much of the note of the teeth is left in the cab while nothing pulls. */
const COASTS=.25
/** The pull of the motors comes up through the floor. */
const PULL=1.35
/** The same as heard in the street, where the thud of the axle is what carries. Even a good weld gives one there. */
const OUTSIDE={clack:8,thud:1.9}
/** Loudness in dB of what the wheels shake out of the ground at 40 km/h, and its pitches. One feels it more than one hears it. */
const RUMBLE=116.5,GROUND=[41,63] as const

/** Metres of street that sound alike, and by how many dB one stretch may differ from the middle. A tram that only gets louder sounds like a tape. */
const STRETCH=13,UNEVEN=5

/** The wheels of one or two bogies. */
class Truck{
  private readonly modes:Modes
  private readonly deck:Modes
  private readonly ground:readonly Band[]
  /** A pass of two poles still lets some hiss through, so it goes first. */
  private readonly soil:Low
  private rumble=0
  private readonly push=new Float32Array(BLOCK)
  private readonly knock=new Float32Array(BLOCK)
  private readonly knocks:Knocks
  private readonly cracks:Knocks
  private readonly smooth:Low
  /** A wheel irons out what is finer than where it rests, and the rubber in it takes the hiss off its edge. */
  private readonly worn:Low
  private readonly edge:Low
  private readonly hum:Low
  private readonly chip:Band
  private readonly rough:Drift
  private readonly patch:Drift
  private readonly steel:Band
  private readonly song:Song
  private readonly roar:Band
  /** What is under the wheels at this moment of the grit in the groove. */
  private crush=0
  private readonly fall:number
  private turn=0
  /** Metres a second. */
  private pace=0
  private roll=0
  private flat=0
  private hollow=0
  /** How many dents it still is until the next one, and seconds since anything last moved the wheels. */
  private until=0
  private hard=1
  private quiet=0
  constructor(private readonly rate:number,private readonly noise:Noise){
    this.modes=new Modes(rate,12)
    this.deck=new Modes(rate,3)
    this.soil=new Low(rate,70)
    this.ground=GROUND.map(hz=>new Band(rate,hz,1.5))
    this.deck.set([[61,5,1],[97,6,1],[158,5,.8]])
    this.knocks=new Knocks(rate,24)
    this.cracks=new Knocks(rate,48)
    this.smooth=new Low(rate)
    this.worn=new Low(rate,1100)
    this.edge=new Low(rate,1900)
    this.hum=new Low(rate,40)
    this.chip=new Band(rate)
    this.rough=new Drift(noise,1)
    this.patch=new Drift(noise,1)
    this.steel=new Band(rate,2600,.5)
    this.song=new Song(rate,noise)
    this.roar=new Band(rate,180,3)
    this.fall=Math.exp(-1/(.0035*rate))
  }
  become(nature:Nature){
    this.modes.set(nature.rail)
    // Rubber in the wheels of a new tram takes the edge off a crossing.
    this.hard=Math.min(.8,.95*nature.rattle)
    this.flat=this.noise.chance(.06+.12*nature.rattle)?this.noise.between(.02,.06):0
  }
  /** An axle is thrown up by a gap in the rail, at so many m/s, and comes down again. */
  hit(force:number,delay:number,indoor=true,carries=1,cab=false){
    const {knocks,noise}=this,full=Math.min(1.3,force*4.3),room=indoor?Math.max(0,1-full):0,small=room*room,f=full*(1+LIFT[cab?'cab':'saloon']*ramp(this.pace,2.5,8)*small*room),clack=carries*(indoor?CLACK:OUTSIDE.clack)
    // Under a floor the rolling drowns whatever is not hard. A crossing is, and the body of the car answers it a little later and lower.
    const hard=cab?.08*this.hard:this.hard,blow=indoor?1+BLOW*hard*Math.min(f,.75):1
    if(indoor)knocks.add(delay+.014,1.9*hard*Math.min(f,.75)*f*blow,.021)
    knocks.add(delay,3*blow*f*(indoor?cab?.8:.85:OUTSIDE.thud/(1+1.9*f)),indoor?.0068:.0068+.0024*Math.max(0,1-f))
    knocks.add(delay+.0004,4.2*(1+small)*blow*f*noise.between(.8,1.2),indoor?.0019:.0011)
    knocks.add(delay+.0007,1.5*(1+1.2*small)*blow*f*noise.between(.6,1.3),.0006)
    // Steel on steel: a crack that needs no mode to be heard, and that few joints have as hard as a crossing.
    this.cracks.add(delay+.0003,clack*f*noise.between(.7,1.3),.00016)
    this.cracks.add(delay+.0021,-.5*clack*f*noise.between(.5,1.2),.0003)
    if(!indoor)return
    const half=.5/noise.between(720,1240),edge=EDGE[cab?'cab':'saloon']*f*noise.between(.8,1.25)
    for(let i=0;i<5;i++)this.cracks.add(delay+.0003+i*half,edge*(-.68)**i,half)
  }
  render(out:Float32Array,nature:Nature,m:Motion,part:number){
    const {push,noise,rate}=this,bend=m.bend[part],bridge=m.bridge[part],rough=m.rough[part],ground=m.ground[part],wavy=m.wavy[part],v=Math.abs(m.speed),dt=BLOCK/rate
    // Rough rails and wheels shake each other. The faster it goes, the finer the bumps that reach into the audible.
    this.smooth.to(90+190*v)
    this.hum.to(14+9*v)
    const turned=this.turn+v*dt/1.86
    this.turn=turned%1
    this.pace=v
    // A wheel that once slid has a flat side.
    if(turned>=1&&this.flat&&v>2.5)this.hit(this.flat*Math.min(1,v/8),0,m.indoor,1,m.cab)
    this.rough.rate=.3+v*.32
    this.patch.rate=v/26
    // One rail was ground last summer and the next one was not.
    const worn=10**((3.2*this.patch.step(dt)+1.6*this.rough.step(dt))/20)*(1+(.07+.05*nature.rattle)*wave(this.turn)+.04*wave(3*this.turn+.2))
    // What stands and has rung out needs no work.
    this.quiet=v<.05&&!this.knocks.busy?this.quiet+dt:0
    if(this.quiet>RUNG)return
    const goal=v<.05?0:(m.indoor?EVEN:1)*db(81.5)*nature.roll*(v/11)**1.32*worn*m.carries*(1-.25*m.snow)*2.2*10**(((m.indoor?ROUGHER:.7)*rough+.45*ground)/20)
    const step=(goal-this.roll)/push.length
    let level=this.roll
    // An even rail takes the hiss from the wheels, and what lies under it takes the rumble.
    const open=m.indoor&&leaky.has(machines[m.type]),top=(open?LEAK:.42)*10**((.2*rough-.4*ground)/20)
    const filled=m.filled[part]*(1-.7*m.wet)*(1-.8*m.snow)
    const grit=v*(3.5+3*nature.rattle+16*filled)/rate
    // The pitch of the roar is the number of waves that pass in a second.
    const roars=wavy>.01?ROAR*wavy*ramp(v,2,6):0
    if(roars)this.roar.to(v/WAVE,2.6)
    this.roll=goal
    this.steel.to(2100+130*v,.45)
    this.edge.to(open?6200:1900)
    // A wheel rests on a centimetre of rail, so it feels no edge that is sharper.
    this.chip.to(500+110*v,.6)
    // Written out, for this is the busiest loop there is and a call for each filter costs a phone a tenth of its time.
    const {smooth,hum,worn:iron,edge,steel,chip,roar,fall}=this,grinds=GRIND*Math.min(1,3*filled),ks=smooth.k,kh=hum.k,kw=iron.k,ke=edge.k
    let ys=smooth.y,yh=hum.y,yw=iron.y,ye=edge.y,crush=this.crush
    for(let i=0;i<push.length;i++){
      const w=noise.next(),x=ys+=ks*(w-ys)
      level+=step
      // Sand, chips and dents. Most are small. Few may stand out, or a tram that draws in crackles like a loose wire and its clicks are the loudest thing at the stop.
      let dent=0
      if((this.until-=grit)<0){
        dent=noise.next()*Math.min(CRACK,3/(noise.share()+.03))
        this.until=-Math.log(noise.share()+1e-9)
      }
      yh+=kh*(x-yh)
      yw+=kw*(x-yh-yw)
      ye+=ke*(steel.run(w)-ye)
      const rolls=4*yw+7*chip.low(dent)
      push[i]=level*(roars?rolls+roars*roar.run(w):rolls)
      if(grinds){crush=crush*fall+Math.abs(dent);out[i]+=level*(top+grinds*crush)*ye}
      else out[i]+=level*top*ye
    }
    smooth.y=ys;hum.y=yh;iron.y=yw;edge.y=ye;this.crush=grinds?crush:0
    // Most of the time nothing knocks.
    if(this.knocks.busy){
      this.knock.fill(0)
      this.knocks.run(this.knock)
      for(let i=0;i<push.length;i++)push[i]+=this.knock[i]*KNOCK
    }
    this.modes.run(push,out)
    if(this.cracks.busy){
      this.knock.fill(0)
      this.cracks.run(this.knock)
      for(let i=0;i<push.length;i++)out[i]+=this.knock[i]*KNOCK
    }
    // Outside, the ground hums under the wheels. A car has that from its own floor.
    const low=m.indoor?0:db(RUMBLE)*(v/11)**1.1*worn*m.carries*(1-.35*m.snow),deeper=(low-this.rumble)/push.length
    if(low>1e-5||this.rumble>1e-5){
      const [a,b]=this.ground
      let e=this.rumble
      for(let i=0;i<push.length;i++){const w=this.soil.run(noise.next());out[i]+=(e+=deeper)*(a.run(w)+b.run(w))}
    }
    this.rumble=low
    // A deck with nothing under it drones along.
    this.hollow+=(bridge-this.hollow)*ease(dt,.12)
    if(this.hollow>.01)this.deck.run(push,out,.6*this.hollow)
    this.song.run(out,nature,m,Math.abs(bend),v,this.turn,m.keen[part])
  }
}

/** How far teeth that never meet twice alike throw their note about. More of it leaves no pitch, less of it an organ pipe. */
const SHIVER=2.2
/** Slots in a motor that pass a pole in one electric turn. */
const SLOTS=22
/** Seconds at a red light at night until the fans slow down. */
const LULL=5
/** Loudness in dB of a brake that sings before a stop. */
const HALT=90
const PARTIALS=4
/** A bogie in a bend. Its wheels are dragged sideways, and now and then one of them sticks and slips at the pitch of
 * one of its modes. The flange that rubs along the rail hisses far above that. Both come and go with every few metres
 * of rail, need some speed, and end in the rain. */
class Song{
  private readonly phase=new Float64Array(PARTIALS)
  private readonly ratio=new Float64Array(PARTIALS)
  private readonly share=new Float64Array(PARTIALS)
  private readonly flutter:Drift
  private readonly bow:Drift
  private readonly rub:Band
  private readonly edge:Band
  private readonly grit:Low
  private hz=1000
  private left=0
  private wanted=0
  private loud=0
  private near=0
  private flange=0
  private hiss=0
  constructor(private readonly rate:number,private readonly noise:Noise){
    this.flutter=new Drift(noise,17)
    this.bow=new Drift(noise,2.2)
    this.rub=new Band(rate,6100,5)
    this.edge=new Band(rate,8300,4)
    this.grit=new Low(rate,38)
  }
  private next(nature:Nature,hard:number,dry:number,v:number){
    const {noise}=this,fast=ramp(v,4.5,12),level=26*Math.log10(Math.max(.2,v/9))
    this.left=noise.between(1.2,3+.55*v)
    // It never sings two stretches of rail in a row: nobody can bear that for long.
    const sings=!this.wanted&&noise.chance(hard*dry*(.2+.75*fast))
    if(sings&&this.loud<.01){
      const i=Math.floor(noise.share()**1.5*nature.squeal.length)
      this.hz=nature.squeal[i]*noise.between(.975,1.025)
      // A wheel that sticks and slips makes overtones. Some of them are pulled to a mode of their own.
      for(let k=0;k<PARTIALS;k++){
        this.ratio[k]=k&&noise.chance(.3)?(k+1)*noise.between(.96,1.05):k+1
        this.share[k]=db(-5*k+noise.between(-5,3)+100)/(1+(this.hz*(k+1)/4200)**3)
      }
    }
    this.wanted=sings?db(noise.between(88,100)+level):0
    this.flange=noise.chance(hard*(.25+.75*dry)*(.35+.5*fast))?db(noise.between(81,91)+level*.8):0
    if(this.hiss<1e-4){
      this.rub.to(noise.between(5000,7000),noise.between(4,9))
      this.edge.to(noise.between(7200,10200),noise.between(3,7))
    }
  }
  run(out:Float32Array,nature:Nature,m:Motion,bend:number,v:number,turn:number,keen:number){
    const {noise,rate,phase,ratio,share}=this,dt=BLOCK/rate,hard=unit((bend-.0035)/.01)*ramp(v,.8,2.4)
    this.left-=v*dt
    if(!hard)this.wanted=this.flange=this.left=0
    else if(this.left<=0)this.next(nature,hard*Math.min(1.2,keen),(1-.95*m.wet)*(1-.6*m.snow),v)
    const shiver=this.flutter.step(dt),bow=this.bow.step(dt)
    const was=this.near,song=this.wanted*(1+.45*shiver)*(1+.25*wave(turn))
    // It takes hold within a few turns of the string, and lets go at once.
    this.loud+=(song-this.loud)*ease(dt,song>this.loud?.028:.011)
    this.near=this.loud<1e-5?0:this.loud
    if(was||this.near){
      const step=this.hz*(1+.007*bow+.003*wave(turn*2)+.002*shiver)/rate,slope=(this.near-was)/BLOCK
      for(let k=0;k<PARTIALS;k++){
        const d=step*ratio[k],g=share[k]
        if(d>.42)continue
        let p=phase[k],e=was
        for(let i=0;i<BLOCK;i++)out[i]+=g*(e+=slope)*wave(p+=d)
        phase[k]=p%1
      }
    }
    const before=this.hiss
    this.hiss+=(this.flange*(1+.6*shiver)-before)*ease(dt,.02)
    if(this.hiss>1e-5){
      const slope=(this.hiss-before)/BLOCK
      let e=before
      for(let i=0;i<BLOCK;i++){
        const x=noise.next(),tear=1+9*Math.abs(this.grit.run(x))
        out[i]+=(e+=slope)*tear*(2.4*this.rub.run(x)+1.7*this.edge.run(x))
      }
    }else this.hiss=0
  }
}

/** The last metres before a stop: a block sticks and slips on its disc and sings one short note, which sinks as the wheel comes to rest. Many stops go without. */
class Halt{
  private armed=false
  private from=0
  /** Seconds that are left of the note. A tram that creeps does not sing all the way. */
  private left=0
  private hz=1200
  private loud=0
  private phase=0
  /** The bogie that does it. */
  part=0
  constructor(private readonly rate:number,private readonly noise:Noise){}
  reset(){this.armed=false;this.from=this.loud=0}
  run(out:Float32Array,nature:Nature,m:Motion,v:number){
    const {noise,rate}=this,dt=BLOCK/rate,was=this.loud
    if(v>4)this.armed=true
    if(this.armed&&v<2.9&&m.brake>.08){
      this.armed=false
      this.from=noise.chance(.38+.37*m.wet-.2*m.snow)?noise.between(1.2,2.7):0
      this.left=noise.between(1.3,2.6)
      this.hz=nature.squeal[noise.chance(.7)?0:1]*noise.between(.86,1.12)
      this.part=noise.chance(.5)?0:2
    }
    const sings=this.from&&this.left>0&&v<this.from&&v>.09&&m.brake>.02
    if(sings)this.left-=dt
    if(v<.03||v>4)this.from=0
    const goal=sings?db(HALT)*Math.min(1,.35+1.3*Math.sin(Math.PI*Math.min(1,v/this.from))):0
    this.loud+=(goal-was)*ease(dt,goal>was?.07:.035)
    if(this.loud<1e-6&&was<1e-6)return
    const slope=(this.loud-was)/BLOCK,step=this.hz*(.955+.045*Math.min(1,v/.8))*(1+.004*noise.next())/rate
    let e=was
    for(let i=0;i<BLOCK;i++){
      const p=this.phase+=step
      // It grips some forty times a second, so the note is rough.
      out[i]+=(e+=slope)*(1+.3*wave(p/29))*(wave(p)+.34*wave(2*p)+.2*wave(3.01*p)+.08*wave(5*p))
    }
    this.phase%=2900
  }
}

/** One tram or train with everything on it that makes a sound. It renders its front, middle and end, and its body. */
export class Tram{
  readonly parts=[0,1,2,3].map(()=>new Float32Array(BLOCK))
  readonly motion:Motion={type:0,speed:0,power:0,brake:0,bend:[0,0,0],doors:0,wet:0,snow:0,far:false,bridge:[0,0,0],rough:[0,0,0],ground:[0,0,0],wavy:[0,0,0],filled:[0,0,0],keen:[1,1,1],indoor:false,cab:false,sand:0,slip:0,sands:[1,0,0],slips:[1,1,1],carries:1,rests:false,dead:false}
  private readonly trucks:Truck[]
  private readonly hits:Hits
  /** Relays have a chance of their own, so that the rest of a tram sounds as it did. */
  private readonly clicks:Hits
  /** What the doors at the front, in the middle and at the end say to those on the platform, each a little later than the first. */
  private readonly gates:readonly Hits[]
  private readonly late=[0,0,0]
  private readonly halt:Halt
  /** Rail, bed and joints change along a street, for all wheels alike. */
  private readonly bed:Drift
  private readonly luck=new Noise(5501)
  private readonly fan:Band
  private readonly breeze:Low
  /** The air of the fans comes through a duct, which keeps the hiss. */
  private readonly duct:Low
  private readonly brakes:Band
  private readonly slide:Band
  private readonly vent:Band
  private readonly arc:Band
  private readonly pump:Band
  private readonly grain:Band
  private readonly pipe:Band
  private readonly skid:Band
  private readonly torn:[number,number,number]=[1,1,1]
  private readonly idle:Drift
  private readonly wander:Drift
  private readonly jitter:Drift
  /** Teeth never meet twice alike, so their note is a narrow noise and no organ pipe. */
  private readonly rasp:Low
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
  private slot=0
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
  /** Whether it has driven since it last stood. A tram that was always there does not sigh. */
  private rolled=false
  private blow=0
  private rub=0
  private creak=0
  private before=[0,0,0,0]
  private stopped=0
  private notch=0
  private pouring=0
  private lull=0
  /** How far the fans turn. They run down when the wire is dead. */
  private turns=1
  private skids=0
  private chatter=0
  constructor(private readonly rate:number,private readonly noise:Noise){
    this.trucks=[0,1,2].map(()=>new Truck(rate,noise))
    this.hits=new Hits(rate,noise,30)
    this.clicks=new Hits(rate,this.luck,12)
    this.gates=[0,1,2].map(()=>new Hits(rate,noise,24))
    this.halt=new Halt(rate,noise)
    this.bed=new Drift(this.luck,1)
    this.fan=new Band(rate)
    this.breeze=new Low(rate,420)
    this.duct=new Low(rate,900)
    this.brakes=new Band(rate,620,1.6)
    this.slide=new Band(rate,1500,.9)
    this.vent=new Band(rate,4300,.6)
    this.arc=new Band(rate,3600,.8)
    this.pump=new Band(rate,420,1.1)
    this.grain=new Band(rate,5200,.6)
    this.pipe=new Band(rate,1500,1.2)
    this.skid=new Band(rate,480,1.3)
    this.idle=new Drift(noise,.4)
    this.wander=new Drift(noise,1.3)
    this.jitter=new Drift(noise,45)
    this.rasp=new Low(rate,40)
    this.shake=new Knocks(rate,24)
    this.panels=new Modes(rate,7)
    this.panels.set([[146,9,.6],[262,11,.5],[705,16,.4],[1340,22,.38],[2230,26,.3],[3150,30,.2],[5400,34,.16]])
  }
  get nature():Nature{return natures[machines[this.motion.type]]}
  /** Another vehicle took over this place. */
  reset(){this.type=-1;this.doors=NaN;this.pouring=this.skids=this.torque=this.sliding=this.blow=this.rub=0;this.charge=.55+.45*this.noise.share();this.hits.clear();this.clicks.clear();this.halt.reset();for(const gate of this.gates)gate.clear()}
  impact(part:number,force:number,delay:number){
    this.trucks[part]?.hit(force,delay,this.motion.indoor,Math.max(1,this.motion.carries),this.motion.cab)
    // Whatever is loose in the body answers.
    const loose=this.nature.rattle*Math.min(1.4,force*4.6)
    for(let i=0,at=delay+.012;i<4&&loose>.05;i++){
      at+=this.noise.between(.008,.045)
      this.shake.add(at,loose*this.noise.between(.1,.5)/(1+i*.6),.0009)
    }
  }
  bell(){
    const {hits,noise,motion:{type,indoor}}=this,old=type===machines.indexOf('sparakoff')
    // It hangs outside, under the floor of the cab, and has to be heard over a street.
    const loud=db(indoor?old?88:87:old?97:98)
    hits.add({hz:2600,level:loud*.9,seconds:.05,q:.9,attack:.0008})
    for(const [hz,level,seconds] of old?[[538,1,2.6],[541.5,.55,2.2],[876,.62,1.7],[1415,.46,1.2],[2254,.27,.6],[3190,.12,.3]]:
      [[712,1,2.8],[715.4,.55,2.3],[1093,.65,1.9],[1851,.45,1.1],[2834,.24,.6],[4176,.14,.3]])
      hits.add({hz,level:loud*level*noise.between(.92,1.05),seconds,attack:.0012})
  }
  /** A relay in the cupboard behind the driver: the armature strikes, and bounces once. */
  private relay(level=72,delay=0){
    const {clicks:hits,luck}=this,f=luck.between(.9,1.12)
    for(const [at,share] of [[0,1],[luck.between(.012,.02),.4]] as const){
      hits.add({hz:2700*f,q:2.6,level:db(level)*share,seconds:.022,delay:delay+at,attack:.0008})
      hits.add({hz:640*f,q:1.8,level:db(level-3)*share,seconds:.035,delay:delay+at,attack:.0012})
    }
  }
  private lead(){
    const {motion:m,nature,hits,noise}=this,v=Math.abs(m.speed)
    if(this.type!==m.type){
      this.type=m.type
      for(const truck of this.trucks)truck.become(nature)
      this.doors=m.doors
      this.stage=-1
      this.stopped=0
      this.rolled=false
    }
    if(v>1)this.rolled=true
    const delta=m.doors-this.doors,way=Math.abs(delta)<1e-5?0:Math.sign(delta)
    this.doors=m.doors
    if(way&&way!==this.sliding){
      if(m.indoor)this.relay(70)
      this.charge-=.09
      this.swing(way)
    }
    if(way)this.sliding=way
    else if(this.sliding&&(m.doors<=0||m.doors>=1)){
      // Rubber meets rubber, and the lock falls in behind it.
      const shut=m.doors<=0
      for(const [delay,share] of [[0,1],[this.luck.between(.06,.11),.5]] as const){
        this.gate({hz:118,end:70,level:db((shut?81:75)+(m.indoor?0:4.5))*share,seconds:1.7,delay,attack:.016})
        this.gate({hz:520,end:300,q:.8,level:db((shut?77:71)+this.near())*share,seconds:1.5,delay:delay+.004,attack:.014})
      }
      if(shut)this.gate({hz:1500,q:2,level:db(67+this.near()),seconds:.5,delay:.16,attack:.013})
      this.sliding=0
    }
    const engaged=m.power>(this.engaged?.04:.12)
    if(engaged!==this.engaged){
      this.engaged=engaged
      const old=!!nature.drive?.buzz||!nature.drive
      hits.add({hz:old?1350:2300,q:2.2,level:db(old?79:71),seconds:.035,attack:.0008})
      hits.add({hz:old?190:310,end:old?120:240,level:db(old?77:69),seconds:.07,delay:.002,attack:.001})
    }
    // An old car climbs through its resistors, one contactor after the other.
    if(nature.notches&&!m.far&&m.power>.12&&v<nature.notches*.75){
      const at=Math.floor(v/.75)
      if(at>this.notch)this.relay(m.indoor?93:95)
      this.notch=at
    }else this.notch=Math.floor(v/.75)
    // At rest the brake grips. It lets go before the first turn of the wheels.
    const held=v<.03
    if(held!==this.held){
      this.held=held
      if(m.indoor)this.relay(68,.04)
      if(held){
        this.charge-=.14
        if(nature.air)this.blow=1
        hits.add({hz:96,end:64,level:db(76),seconds:m.indoor?.2:1.2,attack:m.indoor?.006:.016})
        // Then the springs settle, and the air sighs out of them.
        if(this.rolled){
          const sigh=db((nature.air?87:83)+(m.indoor?-14:9))
          hits.add({hz:2700,end:1300,q:.5,level:sigh,seconds:2.4,delay:.25,attack:.09})
          hits.add({hz:640,end:420,q:.7,level:.5*sigh,seconds:1.6,delay:.25,attack:.12})
        }
        this.rolled=false
      }else{
        this.blow=nature.air?.7:.28
        // On the kerb that short breath, or the clunk of blocks that have none, says that it is about to leave.
        const lets=m.indoor?0:10
        if(nature.air&&!m.indoor)hits.add({hz:3300,end:2100,q:.6,level:db(93),seconds:1.3,attack:.02})
        hits.add({hz:1240,q:2.5,level:db(71+lets),seconds:m.indoor?.05:.45,attack:m.indoor?.001:.013})
        hits.add({hz:142,end:98,level:db(75+.7*lets),seconds:m.indoor?.14:1,delay:.03,attack:m.indoor?.004:.016})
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
  /** A door strikes its track, as whoever sits beside it sees, and what is loose around it answers. `hard` is from 0 to 1. */
  rattle(hard:number){
    const {luck,nature}=this,strong=(.05+.25*hard)*(.6+nature.rattle)
    for(let i=0,at=0,n=2+Math.floor(5*luck.share());i<n;i++)this.shake.add(at+=luck.between(.018,.06),strong*luck.between(.4,1)/(1+.4*i),luck.between(.00025,.0007))
  }
  /** Whoever stands on the platform is as close to the doors as the passengers, and hears them through no wall. In the car they have to be heard over rain on the roof. In dB. */
  private near(){return this.motion.indoor?7:9}
  /** In the car a door sounds from everywhere. On the platform each one has its own place. */
  private gate(hit:Hit){
    const {gates,late,motion:{indoor,far}}=this
    if(indoor)this.hits.add(hit)
    else for(const [part,gate] of gates.entries())if(!(far&&part===1))gate.add({...hit,level:hit.level*.8,delay:(hit.delay??0)+late[part]})
  }
  private swing(way:number){
    const {nature,late,luck}=this,near=this.near(),warns=this.motion.indoor?9:14.5
    for(let part=0;part<3;part++)late[part]=luck.between(0,.09)
    if(nature.air)this.gate({hz:3900,end:2600,q:.6,level:db(80+near),seconds:1.3,attack:.022})
    // The lock lets go before the leaves move.
    for(const [hz,level] of [[1240,70],[2100,64]])this.gate({hz,end:hz*.7,level:db(level+near),seconds:.45,attack:.013})
    this.gate({hz:210,end:150,level:db(74+(this.motion.indoor?0:near)),seconds:1,attack:.016})
    if(nature.chime==='bell'){
      if(way<0)for(const delay of [0,.19,.38])for(const [hz,level] of [[842,1],[2290,.3]])this.gate({hz,level:db(77+warns)*level,seconds:.9,delay,attack:.013})
    }else if(nature.chime==='soft'){
      if(way>0)for(const [hz,delay] of [[740,0],[988,.15]])this.gate({hz,level:db(78+warns),seconds:1.9,delay,attack:.018})
      else for(const delay of [0,.23,.46])this.gate({hz:1120,level:db(75+warns),seconds:1.4,delay,attack:.016})
      this.gate({hz:way>0?1480:2240,level:db(62+warns),seconds:.7,attack:.014,delay:way>0?.15:0})
    }
  }
  render(){
    const {parts,motion:m,noise,rate}=this
    this.lead()
    const {nature}=this,dt=BLOCK/rate,v=Math.abs(m.speed)
    for(const part of parts)part.fill(0)
    this.bed.rate=v/STRETCH
    m.carries=m.indoor?1:db(100+UNEVEN*(this.bed.step(dt)-.45))
    const [front,middle,rear,body]=parts
    for(let i=0;i<3;i++)if(!(m.far&&i===1))this.trucks[i].render(parts[i],nature,m,i)
    this.motors(m.far?front:middle,front,rear,body,nature,m,m.spin??v,dt)
    // The fans on the roof slow down after a while where nobody needs them. Otherwise they never stop, and the air they move is most of what they say.
    const [hum,air,level]=nature.fan,lazy=this.idle.step(dt)
    this.fan.to(air*(1+.05*lazy),.7)
    this.lull+=(Number(m.rests&&this.stopped*dt>LULL)-this.lull)*ease(dt,this.lull<.99&&m.rests?2.2:.5)
    const loud=db(m.cab?74:m.indoor?76:77)*level*(1+.12*lazy)*(1-.8*this.lull)*(this.turns+=(Number(!m.dead)-this.turns)*ease(dt,m.dead?1.1:1.8)),tone=loud*.022
    for(let i=0;i<BLOCK;i++){
      this.blade+=hum*(1+.008*lazy)*(.3+.7*this.turns)/rate
      body[i]+=loud*(this.duct.run(this.fan.run(noise.next()))*2.1+this.breeze.run(noise.next())*.8)+tone*(wave(this.blade)+.5*wave(this.blade*2)+.3*wave(this.blade/3))
    }
    this.blade%=6
    if(!m.dead)this.compressor(body,nature,m,v,dt,lazy)
    this.valves(body,parts,m,v,dt)
    this.grit(parts,m,v,dt)
    if(!m.indoor){
      this.halt.run(parts[m.far?0:this.halt.part],nature,m,v)
      for(const [part,gate] of this.gates.entries())gate.run(parts[part])
    }else this.halt.run(middle,nature,m,v)
    this.hits.run(body)
    this.clicks.run(body)
    this.jolt.fill(0)
    this.shake.run(this.jolt)
    this.panels.run(this.jolt,middle,db(92))
    return parts
  }
  /** The switching of the current, the field that it makes and the teeth that carry it to the wheels. The switching is
   * loud while the car starts. From there on teeth and motors tell the speed: their pitch climbs and falls with the wheels. */
  private motors(out:Float32Array,front:Float32Array,rear:Float32Array,body:Float32Array,nature:Nature,m:Motion,v:number,dt:number){
    const {rate,noise}=this,{drive}=nature,pull=Math.max(m.power,m.brake*.8*ramp(v,1,2.6)),drift=this.wander.step(dt)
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
      const pulses=stage?drive.steps[stage-1][0]:0,loose=1+.04*drift+.02*this.jitter.step(dt)
      // It climbs a little as the car gathers speed. A pitch that stands still for seconds wears an ear out.
      const hz=pulses?pulses*turn:drive.free*(.8+.2*Math.min(1,turn/drive.until))*loose
      const sing=(hz:number)=>.35+1/(1+((hz-drive.body)/(drive.body*.28))**2)
      const starts=1-ramp(v,4.5,8.5),loud=db(drive.level)*(m.far?1.2:m.indoor&&!m.cab?PULL:1)*starts,a=loud*sing(hz)*.6,b=loud*sing(2*hz)*.55,c=loud*sing(hz)*.35
      const slope=(now-was)/BLOCK,buzz=drive.buzz*loud*.5
      if(starts&&(now>.004||was>.004)){
        let e=was
        for(let i=0;i<BLOCK;i++){
          const f=this.field+=turn/rate,p=pulses?pulses*f:(this.carrier+=hz/rate)
          e+=slope
          let x=a*(wave(p-2*f)+.8*wave(p+2*f))+b*(.12*wave(2*p)+wave(2*p-f)+.8*wave(2*p+f))+c*wave(6*f)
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
    const roll=ramp(v,.2,3)*unit(v/14)**(m.indoor?1:.6)
    this.beside+=((m.far?84:91)-this.beside)*ease(dt,.8)
    if(roll>.001){
      // Beside the track the teeth sing over the wheels, and their note falls as the tram brakes. Behind the floor they are softer.
      const loud=db(m.indoor?76:this.beside-4)*nature.growl*roll*(m.cab?COASTS+(1-COASTS)*now**.7:.5+.5*now)*(1+.5*m.brake),pace=v*(1+.008*drift)/rate,step=nature.mesh*pace,spin=pace/1.86,notch=drive?SLOTS*drive.turn*pace:0
      // What is high whistles soon, so it stays behind.
      const dull=(step:number)=>1/(1+(step*rate/1300)**2),twice=.8*dull(2*step),thrice=.35*dull(3*step),pulled=(.3+.7*now)*dull(notch)*(drive?.9:0),steel=m.indoor?1:0
      for(let i=0;i<BLOCK;i++){
        const rasp=this.rasp.run(noise.next()),p=(this.mesh+=step)+SHIVER*rasp,w=this.hum+=spin,s=(this.slot+=notch)+SHIVER*rasp
        // Worn teeth and shafts out of true make it waver with each turn.
        const worn=wave(w*6),x=loud*(1+.16*worn+9*rasp)*(wave(p+.05*worn)+twice*wave(2*p)+thrice*wave(3*p)+.3*wave(p*.5)+pulled*wave(s+.08*worn))
        front[i]+=x*.6
        out[i]+=x*.6
        rear[i]+=x*.6
        // Steel carries it from the axles into the car.
        body[i]+=x*steel
      }
      this.mesh%=2
      this.slot%=1
      this.hum%=1
    }
  }
  private toggle(){
    this.pumping=this.pumping?0:1
    const {hits,motion:{far}}=this
    if(far)return
    // The motor jerks as it starts. When the tank is full, the valve lets the last stroke out.
    if(this.pumping)hits.add({hz:92,end:58,level:db(77),seconds:.14,attack:.006})
    else hits.add({hz:4600,end:2700,q:.6,level:db(79),seconds:.5,delay:.06,attack:.008})
    if(this.motion.indoor)this.relay(69)
  }
  /** It fills the tank at stops, until there is enough for the next doors and brakes. */
  private compressor(out:Float32Array,nature:Nature,m:Motion,v:number,dt:number,lazy:number){
    this.charge=Math.max(0,this.charge-dt*.0035)
    if(this.pumping?this.charge>1:this.charge<.56&&v<.05&&this.stopped*dt>1.1)this.toggle()
    if(this.pumping)this.charge+=dt*.055
    this.speedup+=(this.pumping-this.speedup)*ease(dt,this.pumping?.35:.5)
    if(this.speedup<.01)return
    const step=nature.pump*(.25+.75*this.speedup)*(1+.03*lazy)/this.rate,loud=db(60)*this.speedup*(m.far?.6:1)
    for(let i=0;i<BLOCK;i++){
      const p=this.stroke+=step,u=p-Math.floor(p),kick=Math.exp(-u*7)*Math.min(1,u*30)
      out[i]+=loud*(.05*wave(p)+.1*wave(2*p)+.2*wave(4*p+.1)+.2*wave(7*p)+15*kick*this.pump.run(this.noise.next()))
    }
    this.stroke%=1
  }
  /** Air blows sand through a pipe under the wheels, which grind it. Without enough grip the wheels judder over the rail. */
  private grit(parts:readonly Float32Array[],m:Motion,v:number,dt:number){
    const {noise,rate}=this,[front,middle,rear,body]=parts,was=this.pouring,skid=this.skids
    this.pouring+=(m.sand-was)*ease(dt,m.sand>was?.05:.16)
    if(this.pouring>.002){
      const loud=db(m.indoor?101:92),pipe=db(m.indoor?80:70),chance=5200/rate,slope=(this.pouring-was)/BLOCK
      let e=was
      for(let i=0;i<BLOCK;i++){
        e+=slope
        const x=noise.next()
        const grain=loud*e*this.grain.run(.4*x+(noise.chance(chance)?3*noise.next():0))
        front[i]+=grain*m.sands[0]
        middle[i]+=grain*m.sands[1]
        rear[i]+=grain*m.sands[2]
        body[i]+=pipe*e*this.pipe.run(x)
      }
    }else this.pouring=0
    this.skids+=(m.slip*ramp(v,.2,1.5)-skid)*ease(dt,.07)
    if(this.skids>.002){
      // The noise goes from one bogie to the next without a step.
      for(let i=0;i<3;i++)if(m.slip>.02)this.torn[i]+=(m.slips[i]/m.slip-this.torn[i])*ease(dt,.03)
      const loud=db(103),slope=(this.skids-skid)/BLOCK,step=(24+1.6*v)/rate
      this.skid.to(430+34*v,1.3)
      let e=skid
      for(let i=0;i<BLOCK;i++){
        // It grips and lets go some thirty times a second.
        const p=this.chatter+=step,x=loud*(e+=slope)*(.35+.65*Math.max(0,wave(p+.06*wave(p/7)))**2)*this.skid.run(noise.next())
        front[i]+=x*this.torn[0]
        middle[i]+=.6*x*this.torn[1]
        rear[i]+=x*this.torn[2]
      }
      this.chatter%=7
    }else this.skids=0
  }
  /** Air that is let go, blocks on the discs, leaves on their rails and the shoe on the wire. */
  private valves(body:Float32Array,parts:readonly Float32Array[],m:Motion,v:number,dt:number){
    const {noise,nature}=this,[front,middle,rear]=parts
    if(this.blow>.002){
      const loud=db(nature.air?84:74),next=this.blow*Math.exp(-dt/(nature.air?.3:.09)),slope=(next-this.blow)/BLOCK
      let e=this.blow
      this.vent.to(2600+2400*this.blow,.55)
      for(let i=0;i<BLOCK;i++)body[i]+=loud*(e+=slope)*this.vent.run(noise.next())*1.6
      this.blow=next
    }
    const grip=m.brake*ramp(v,.02,.5)*(1-ramp(v,2,4.2)),was=this.rub
    this.rub+=(grip-this.rub)*ease(dt,.05)
    if(this.rub>.003){
      this.brakes.to(480+190*v,2.2)
      const loud=db(73)*1.8,slope=(this.rub-was)/BLOCK
      let e=was
      for(let i=0;i<BLOCK;i++)middle[i]+=loud*(e+=slope)*this.brakes.run(noise.next())
    }
    const travel=this.sliding?Math.sin(Math.PI*Math.min(1,Math.max(.04,m.doors))):0,moves=this.moves
    this.moves+=(Math.sqrt(travel)-moves)*ease(dt,.03)
    if(this.moves>.003){
      this.slide.to(700+900*travel,.8)
      const near=this.near(),loud=db(70+near)*2,whirr=db(53+near),step=(150+130*travel)*(nature.air?.6:1)/this.rate
      let e=moves
      const slope=(this.moves-moves)/BLOCK
      for(let i=0;i<BLOCK;i++){
        const p=this.whirr+=step
        const x=(e+=slope)*(loud*this.slide.run(noise.next())+whirr*(wave(p)+.7*wave(3*p)+.5*wave(8*p)))
        if(m.indoor)body[i]+=x
        else{front[i]+=.7*x;rear[i]+=.7*x;if(!m.far)middle[i]+=.7*x}
      }
      this.whirr%=1
    }
    const wire=ramp(v,1,14)
    if(wire>.01&&!m.far){
      const loud=db(58)*wire*1.7
      // On an icy wire the current jumps.
      const spark=m.snow*wire*.0012
      for(let i=0;i<BLOCK;i++){
        const x=noise.next(),jump=spark&&noise.chance(spark)?noise.next()*14:0
        body[i]+=loud*this.arc.run(x+jump)
      }
    }
  }
  private beside=82
  private moves=0
  private whirr=0
}
