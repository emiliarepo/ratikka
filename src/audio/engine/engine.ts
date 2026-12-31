import {Answer} from './answers.js'
import {Bed} from './bed.js'
import {BLOCK,Band,Hits,Low,Noise,db,ease,unit,type Hit} from './dsp.js'
import {Doorway} from './doors.js'
import {Driver} from './driver.js'
import {Flank} from './flank.js'
import {Hum} from './hum.js'
import {Midnight,SECTORS} from './midnight.js'
import {Bird,Event,Water,falls} from './nature.js'
import {Breath,Crowd,Steps,Talk,floors} from './people.js'
import {SHOT_AT,EVENT,EVENTS,EVENT_AT,FOOT,IMPACT,NOTCH,OWN_FOOT,RATTLE,S,TRAM_BELL,BIKE_BELL,VOICE,VOICES,VOICE_AT,W,WALL_AT,WALLS,kinds,PACKET} from './packet.js'
import {Blow,Road,wheels} from './road.js'
import {Around,Blur,Ground,Hall,Shell,beyond,cabin,street} from './room.js'
import {Things} from './things.js'
import {Tram,machines} from './tram.js'
import {Voice} from './voice.js'
import {Weather,type Air} from './weather.js'

const TRAMS=3
/** A shoe on the ground, one metre away. The ear leans towards other people, and leaves out its own shoes. */
const SHOE=73,OWN=67.5
/** Metres from which a street no longer answers a sound as strongly as one that is near. Tyres are low between the parked cars, and what they say stays there. */
const FILLS=14,ROADS=6
/** The browser makes what it turns to a side louder than the phone's own way does. */
const TURN=.7
/** The loudest moment of a bang at the ears, how strongly the street answers it, and what steel and glass let in of its lowest tones. */
const LOUDEST=.42,PLACED=1.19,ECHO=.47,SKY=11,THROUGH=.5
/** A windscreen keeps out less of a bang than the steel keeps out of the street. */
const PANE=2
/** How much of the own wheels fills the street around the car. */
const ROLLS=1.4
/** How much farther apart the two sides of the street are heard in a car, and how much the car itself surrounds the ears. */
const ASIDE=.45,AROUND=.24,HUMS=.2
/** A saloon is full of bass, which fills the scale long before the ear finds it loud. */
const SALOON=.59
/** How much of the lowest tones outside stands around the ears. */
const ROUND=.7
/** How much of the noise of the own tram an ear leaves out while it listens for the sky. */
const LEAN=.5
/** How much of a great shell comes through the wheels and the floor, and what it may reach there. */
const SHAKE=.45,SHAKEN=.3
/** What goes on without a pause. Where it has to leave its place, it ends slowly, unless something short wants to be heard there now, and what takes a place comes in slowly too. */
const LASTING:ReadonlySet<string>=new Set(['road','vent','gutter','shore','crowd','hum']),LEAVES=.35,COMES=.45
/** How far a loud place is turned down and a quiet one up, and in how many seconds. The night of the rockets needs an ear that is quicker. */
const EAR={down:-.34,up:-.3,rise:1.6,fall:4},STREET={down:-.24,up:-.14,rise:2.2,fall:4},ROCKETS={down:-.55,up:-.4,rise:.5,fall:2.2}
/** Bends whatever comes near full scale back below it. */
function soften(x:Float32Array){
  for(let i=0;i<x.length;i++){
    const a=Math.abs(x[i])
    if(a>.6)x[i]=Math.sign(x[i])*(.6+.38*Math.tanh((a-.6)/.38))
  }
}
/** One place for a sound. It keeps everything it has needed so far, so that a street full of cars asks for no memory. */
class Slot{
  id=0;kind=0
  private readonly road:Road
  private readonly steps:Steps
  private readonly talk:Talk
  private readonly bird:Bird
  private readonly water:Water
  private readonly blow:Blow
  private readonly event:Event
  private readonly door:Doorway
  /** Made when it is first needed, which most nights never do. */
  private answer?:Answer
  private readonly thing:Things
  private crowd?:Crowd
  private hum?:Hum
  readonly voice:Voice
  constructor(private readonly rate:number,private readonly noise:Noise,seconds:number){
    this.voice=new Voice(rate,seconds)
    this.road=new Road(rate,noise)
    this.steps=new Steps(rate,noise,80)
    this.talk=new Talk(rate,noise)
    this.bird=new Bird(rate,noise)
    this.water=new Water(rate,noise)
    this.blow=new Blow(rate,noise)
    this.event=new Event(rate,noise)
    this.door=new Doorway(rate,noise)
    this.thing=new Things(rate,noise)
  }
  become(id:number,kind:number){
    this.id=id
    this.kind=kind
    this.voice.reset()
    const name=kinds[kind]
    if(name==='steps')this.steps.reset()
    else if(name==='talk')this.talk.reset()
    else if(name==='bird')this.bird.reset()
    else if(name==='siren'||name==='church')this.event.reset()
    else if(name==='door')this.door.reset()
    else if(name==='horn'||name==='gong'||name==='dog')(this.answer??=new Answer(this.rate,this.noise)).reset()
    else if(name==='thing')this.thing.reset()
    else if(name==='crowd')(this.crowd??=new Crowd(this.rate,this.noise)).reset()
    else if(name==='hum')(this.hum??=new Hum(this.rate,this.noise)).reset()
    this.fresh=true
  }
  private readonly silence=new Float32Array(BLOCK)
  private fresh=true
  /** What it last heard of its sound, for the moment in which it leaves. */
  readonly kept=new Float32Array(VOICE)
  foot(floor:number,run:number,force:number,wet:number,cold:number,sole:number,deep:number){this.steps.land(floor,run,force,wet,cold,sole,deep)}
  ring(type:number){if(kinds[this.kind]==='gong')this.answer?.strike(type===machines.indexOf('sparakoff'));else this.road.bell()}
  render(p:Float32Array,o:number,w:Float32Array):Float32Array{
    const get=(k:number)=>p[o+k],name=kinds[this.kind],seed=get(S.seed)
    if(name==='road'){
      const {trip}=this.road
      trip.type=get(S.type);trip.speed=get(S.speed);trip.power=get(S.power);trip.brake=get(S.brake)
      trip.wet=w[W.soak];trip.snow=w[W.snow];trip.setts=get(S.setts);trip.seed=seed;trip.studs=get(S.amount);trip.pool=get(S.sand);trip.rests=true
      if(this.fresh)this.road.reset()
      this.fresh=false
      return this.road.render()
    }
    if(name==='steps')return this.steps.render(get(S.type),db(SHOE))
    if(name==='talk')return this.talk.render(seed,get(S.amount))
    if(name==='bird')return this.bird.render(get(S.type),get(S.amount))
    if(name==='shore')return this.water.shore(w[W.wind])
    if(name==='gutter')return falls[get(S.type)]==='drain'?this.water.drain(get(S.amount),seed):this.water.pipe(get(S.amount),seed)
    if(name==='door')return this.door.render(get(S.amount))
    if(name==='vent')return this.blow.vent(seed,get(S.amount))
    if(name==='thing')return this.thing.render(get(S.type),get(S.power),get(S.speed))
    if(name==='crowd'&&this.crowd)return this.crowd.render(seed,get(S.amount))
    if(name==='hum'&&this.hum)return this.hum.render(get(S.type),get(S.amount),seed)
    if(name==='siren')return this.event.siren(get(S.amount))
    if(name==='church')return this.event.church(get(S.amount),get(S.speed))
    const {answer}=this
    if(answer){
      if(name==='horn')return answer.horn(get(S.speed),get(S.amount)>0)
      if(name==='gong')return answer.gong()
      if(name==='dog')return answer.dog(get(S.amount))
    }
    return this.silence
  }
}

/** Makes all the sound of the street, 128 samples at a time. It knows nothing of the page, so it also runs in a plain script. */
export class Engine{
  readonly left=new Float32Array(BLOCK)
  readonly right=new Float32Array(BLOCK)
  /** One for each place, for the browser to turn to its side. */
  readonly straight:readonly Float32Array[]
  /** The sky of the night of the rockets, one for each bearing, for the browser to turn as well. */
  readonly sky=Array.from({length:SECTORS},()=>new Float32Array(BLOCK))
  private midnight?:Midnight
  private readonly skyLeft=new Float32Array(BLOCK)
  private readonly skyRight=new Float32Array(BLOCK)
  private readonly deep:readonly [Low,Low,Low,Low,Low,Low]
  private readonly boom:readonly [Low,Low]
  private readonly body:readonly [Band,Band]
  /** What the thread has left, from 0 to 1. Whoever runs it knows. */
  spare=1
  private readonly now=new Float32Array(PACKET)
  private readonly w=new Float32Array(WALL_AT)
  private readonly noise:Noise
  private readonly slots:readonly Slot[]
  private readonly trams:readonly Tram[]
  private readonly moves=new Uint8Array(TRAMS)
  private readonly self:Voice
  private readonly own=new Float32Array(BLOCK)
  private readonly shoes:Steps
  private readonly bike:Road
  private readonly breath:Breath
  private readonly driver:Driver
  private readonly flank:Flank
  /** The wheels of the car that the ears are in, as the street hears them. */
  private readonly asked=new Float32Array(BLOCK)
  private readonly under=new Float32Array(BLOCK)
  private readonly hits:Hits
  private readonly weather:Weather
  private readonly bed:Bed
  private readonly hall:Hall
  private readonly second?:Hall
  private readonly ground?:Ground
  private readonly direct=new Float32Array(BLOCK)
  private readonly room:Hall
  private readonly shell:Shell
  private readonly around:Around
  private readonly out=new Float32Array(BLOCK)
  /** What each wall sends back, before the wall has smeared it. */
  private readonly wallLeft=new Float32Array(BLOCK)
  private readonly wallRight=new Float32Array(BLOCK)
  private readonly rough:readonly (readonly Blur[])[]
  private readonly indoors=new Float32Array(BLOCK)
  private readonly openLeft=new Float32Array(BLOCK)
  private readonly openRight=new Float32Array(BLOCK)
  private readonly nowhere=new Float32Array(BLOCK)
  private readonly air:Air={rain:0,wind:0,snow:0,city:0,still:1,current:0,leaves:0,speed:0,inside:0,shut:false,floor:'stone',roof:0,drum:0,tin:0,wiper:-1,sweep:1}
  private readonly ear:readonly [Low,Low]
  private volume=0
  private heard=1e-4
  private adapt=1
  private wiper=-1
  private started=false
  private readonly voices:number
  private readonly echoes:number
  /** `turned` is for a phone: fewer places, fewer echoes, and the sides are worked out here. */
  constructor(private readonly rate:number,private readonly turned:boolean){
    const noise=this.noise=new Noise(612)
    this.voices=turned?10:VOICES
    this.echoes=turned?2:WALLS
    this.slots=Array.from({length:this.voices},(_,i)=>new Slot(rate,new Noise(7919*(i+3)),turned?.3:.6))
    this.straight=this.slots.map(({voice})=>voice.straight)
    this.trams=Array.from({length:TRAMS},(_,i)=>new Tram(rate,new Noise(104729*(i+2))))
    this.self=new Voice(rate,.3)
    this.shoes=new Steps(rate,noise)
    this.bike=new Road(rate,noise)
    this.breath=new Breath(rate,noise)
    this.hits=new Hits(rate,noise,40)
    this.driver=new Driver(rate,new Noise(3301))
    this.flank=new Flank(rate)
    this.weather=new Weather(rate,new Noise(4177))
    this.bed=new Bed(rate)
    this.hall=new Hall(rate,street,3)
    if(!turned){this.second=new Hall(rate,beyond,3);this.ground=new Ground(rate)}
    this.room=new Hall(rate,cabin)
    this.room.to(.07,3200)
    this.shell=new Shell(rate)
    this.around=new Around(rate)
    // A clean copy of a sound a moment later sweeps a comb through whatever passes. Stone has windows, ledges and joints, so it sends back many. A phone does without.
    this.rough=[[.00137,.00311,.00673],[.00151,.00287,.00719]].map(row=>row.map(s=>new Blur(s*rate)))
    this.deep=[new Low(rate,150),new Low(rate,150),new Low(rate,700),new Low(rate,700),new Low(rate,700),new Low(rate,700)]
    this.boom=[new Low(rate,80),new Low(rate,80)]
    this.body=[new Band(rate,46,1.6),new Band(rate,84,1.6)]
    this.ear=[new Low(rate,260),new Low(rate,260)]
  }
  hit(hits:readonly Hit[]){if(this.w[W.level]>0)for(const hit of hits)this.hits.add(hit)}
  /** The next step of the game. */
  take(next:Float32Array){
    this.now.set(next)
    const {now,w}=this
    if(!this.started){w.set(now.subarray(0,WALL_AT));this.started=true}
    this.wiper=now[W.wiper]
    if(now[W.rockets]>0||now[SHOT_AT]>0)(this.midnight??=new Midnight(this.rate,this.turned)).take(now)
    const count=Math.min(EVENTS,now[EVENT_AT])
    this.moves.fill(0)
    for(let i=0;i<this.voices;i++){
      const o=VOICE_AT+i*VOICE
      if(kinds[now[o+S.kind]]!=='tram')continue
      const m=now[o+S.machine],part=now[o+S.part],tram=this.trams[m]
      if(!tram)continue
      const {motion}=tram
      if(!this.moves[m]){
        if(this.running[m]!==now[o+S.seed]){tram.reset();this.running[m]=now[o+S.seed]}
        this.moves[m]=1
        motion.type=now[o+S.type]
        motion.speed=now[o+S.speed]
        motion.power=now[o+S.power]
        motion.brake=now[o+S.brake]
        motion.doors=now[o+S.doors]
        motion.wet=now[W.soak]
        motion.spin=now[o+S.spin]
        motion.sand=motion.slip=0
        motion.snow=now[W.snow]
        motion.far=now[o+S.amount]>0
        motion.indoor=now[o+S.indoor]>0
        motion.cab=motion.indoor&&now[W.inside]>1.5
        motion.dead=now[W.dead]>0
        motion.rests=motion.indoor&&now[W.hush]>0
      }
      if(part===0||part===1||part===2){
        motion.bend[part]=now[o+S.bend]
        motion.bridge[part]=now[o+S.setts]
        motion.rough[part]=now[o+S.rough]
        motion.ground[part]=now[o+S.ground]
        motion.wavy[part]=now[o+S.wavy]
        motion.filled[part]=now[o+S.filled]
        motion.keen[part]=now[o+S.keen]
        const sand=motion.sands[part]=now[o+S.sand],slip=motion.slips[part]=now[o+S.slip]
        motion.sand=Math.max(motion.sand,sand)
        motion.slip=Math.max(motion.slip,slip)
      }
    }
    for(let i=0;i<count;i++){
      const o=EVENT_AT+1+i*EVENT,what=now[o],a=now[o+1],b=now[o+2],c=now[o+3],d=now[o+4]
      if(what===IMPACT){
        const tram=this.trams[a]
        tram?.impact(b,c,d)
        if(!b&&tram?.motion.indoor&&this.w[W.inside]>1.5)this.driver.jolt(c)
      }
      else if(what===FOOT){const o=VOICE_AT+a*VOICE;this.slots[a]?.foot(b,c,d,this.soles(b),w[W.cold],now[o+S.amount],now[o+S.sand])}
      else if(what===OWN_FOOT)this.shoes.land(b,c,d,this.soles(b),w[W.cold])
      else if(what===TRAM_BELL)this.bell()
      else if(what===RATTLE)this.trams[a]?.rattle(b)
      else if(what===NOTCH)this.notch(a)
      else if(what===BIKE_BELL){if(a<0)this.bike.bell();else this.slots[a]?.ring(b)}
    }
  }
  /** How wet a floor is under a shoe. The street stays wet after the rain, and a hall is dry. */
  private soles(floor:number){const {w}=this;return floors[floor]==='hall'?w[W.rain]:Math.max(w[W.rain],w[W.soak])}
  private readonly running=new Float64Array(TRAMS).fill(NaN)
  /** The middle holds the lever fast, and the ends stop it. */
  private notch(at:number){
    this.driver.move()
    const {hits,noise}=this,firm=at===0?1:.5,f=noise.between(.92,1.08)
    hits.add({hz:1500*f,q:2.4,level:db(66)*firm*noise.between(.8,1.1),seconds:.03,attack:.0012})
    hits.add({hz:(at?430:310)*f,end:260,level:db(63)*firm,seconds:.05,attack:.002})
  }
  private bell(){
    if(this.w[W.inside]>1.5)this.driver.move(.16,.8)
    if(this.moves[0])this.trams[0].bell()
    else for(const [hz,level,seconds] of [[712,1,2.8],[1093,.6,1.9],[1851,.4,1.1]])this.hits.add({hz,level:db(82)*level,seconds,attack:.001})
  }
  render(){
    const {left,right,now,w,rate}=this,dt=BLOCK/rate,goal=now[W.level]
    left.fill(0)
    right.fill(0)
    if(goal<=0&&this.volume<1e-5){
      this.volume=0
      for(const s of this.straight)s.fill(0)
      for(const s of this.sky)s.fill(0)
      this.midnight=undefined
      this.hits.clear()
      return
    }
    const k=ease(dt,.07)
    for(let i=0;i<WALL_AT;i++)w[i]+=(now[i]-w[i])*k
    w[W.floor]=now[W.floor]
    w[W.drum]=now[W.drum]
    w[W.level]=now[W.level]
    this.places()
    this.rockets()
    this.beds(dt)
    this.finish(goal,dt)
  }
  private places(){
    const {now,w,out,indoors,openLeft,openRight,echoes,turned,nowhere,left,right,wallLeft,wallRight,rough,direct}=this
    out.fill(0)
    direct.fill(0)
    wallLeft.fill(0)
    wallRight.fill(0)
    indoors.fill(0)
    openLeft.fill(0)
    openRight.fill(0)
    for(let m=0;m<TRAMS;m++)if(this.moves[m])this.trams[m].render()
    this.aboard()
    // What the walls of the car keep out of it still fills the street.
    const open=1/Math.max(.05,w[W.shell])
    for(let i=0;i<this.voices;i++){
      const o=VOICE_AT+i*VOICE,slot=this.slots[i],{voice}=slot,id=now[o],kind=now[o+S.kind]
      if((id!==slot.id||kind!==slot.kind)&&voice.silent)slot.become(id,kind)
      if(!slot.id){voice.straight.fill(0);continue}
      const wanted=slot.id===id&&slot.kind===kind,leaves=!wanted&&LASTING.has(kinds[slot.kind])&&(!id||LASTING.has(kinds[kind])||kinds[kind]==='tram')
      let sound:Float32Array=nowhere
      if(wanted){
        sound=kinds[slot.kind]==='tram'?this.trams[now[o+S.machine]].parts[now[o+S.part]]:slot.render(now,o,w)
        voice.x=now[o+S.x];voice.y=now[o+S.y];voice.z=now[o+S.z]
        voice.gain=now[o+S.gain];voice.cut=now[o+S.cut]
        voice.vault=now[o+S.indoor]>0?0:w[W.vault]
        voice.ends=.03
        voice.begins=LASTING.has(kinds[slot.kind])?COMES:.05
        slot.kept.set(now.subarray(o,o+VOICE))
      }else if(leaves){
        voice.ends=LEAVES
        sound=slot.render(slot.kept,0,w)
      }
      const inside=wanted&&now[o+S.indoor]>0
      voice.run(sound,left,right,wallLeft,wallRight,inside?indoors:out,now,inside?0:echoes,wanted,turned,inside?4:kinds[slot.kind]==='road'?ROADS:FILLS,inside?1:open,leaves)
      if(!inside)for(let i=0;i<BLOCK;i++)direct[i]+=voice.straight[i]
    }
    if(w[W.inside]<.5)this.ground?.run(direct,left,right,ROUND)
    for(const [ear,blurs] of rough.entries()){
      const to=ear?openRight:openLeft
      let x:Float32Array=ear?wallRight:wallLeft
      if(!turned)for(const blur of blurs)x=blur.run(x)
      for(let i=0;i<BLOCK;i++)to[i]+=x[i]
    }
    this.myself()
  }
  /** The street answers the wheels of the own car as well, and its walls throw them back at the windows. */
  private aboard(){
    const {w,under,left,right,trams,moves}=this,inside=unit(w[W.inside])
    if(inside<.02)return
    under.fill(0)
    for(let m=0;m<TRAMS;m++)if(moves[m]&&trams[m].motion.indoor)for(let part=0;part<3;part++){
      const x=trams[m].parts[part]
      for(let i=0;i<BLOCK;i++)under[i]+=x[i]
    }
    this.answer(under,ROLLS*inside)
    this.flank.run(under,left,right,[w[W['near left']],w[W['near right']]],[w[W['gap left']],w[W['gap right']]],w[W.shell]*inside)
  }
  /** The one way into the echo of the street, for whatever has no place of its own: a bang in the sky, thunder, the own wheels. `strong` counts from a source at
   * one metre, and the shape of the street does the rest. It is
   * heard in the next block at the latest. */
  answer(sound:Float32Array,strong:number){
    const {asked}=this
    for(let i=0;i<BLOCK;i++)asked[i]+=sound[i]*strong
  }
  /** What goes up over the city. Out of doors each bang keeps its bearing, and a car lets in what is low. */
  private rockets(){
    const {midnight,w,now,indoors,openLeft,openRight,left,right,skyLeft,skyRight,sky,deep,boom,body}=this
    for(const s of sky)s.fill(0)
    if(!midnight)return
    const inside=unit(w[W.inside]),outdoors=1-inside,shell=inside?w[W.shell]:1,pane=Math.min(.5,shell*PANE)
    // Where the browser turns the bearings, it takes some of their peaks.
    const most=LOUDEST*(this.turned||inside?1:PLACED)/Math.max(.05,this.volume*Math.max(pane,.55))
    midnight.spare=this.spare
    midnight.render(now,most)
    // Many walls answer one bang, and all of them together must not outdo it.
    for(let i=0;i<BLOCK;i++)midnight.all[i]=ECHO*most*Math.tanh(midnight.all[i]/ECHO/most)
    if(inside){
      const lean=1-LEAN*inside*unit(w[W.rockets]*1.6)
      for(let i=0;i<BLOCK;i++){left[i]*=lean;right[i]*=lean;indoors[i]*=lean}
    }
    // The echo of the street and the rattle of its walls. The street answers as loudly as to a sound that is near.
    // The longest waves of a great shell pass over a street and do not stay in it.
    for(let i=0;i<BLOCK;i++){const x=midnight.all[i],y=x-boom[0].run(x);skyLeft[i]=y-boom[1].run(y)}
    this.answer(skyLeft,SKY*midnight.echo)
    midnight.rattle(now,openLeft,openRight)
    if(!this.turned&&!inside)for(const [i,s] of sky.entries())s.set(midnight.sectors[i])
    else{
      skyLeft.fill(0)
      skyRight.fill(0)
      midnight.turn(now[W.yaw],skyLeft,skyRight)
      if(inside)for(const low of deep.slice(2))low.to(Math.max(1100,Math.min(2600,w[W.muffle])))
      const top=SHAKEN/Math.max(.05,this.volume)
      for(let i=0;i<BLOCK;i++){
        const l=skyLeft[i],r=skyRight[i]
        if(inside){
          const x=midnight.heavy[i],felt=inside*top*Math.tanh(SHAKE*(body[0].run(x)+.7*body[1].run(x))/top)
          left[i]+=felt
          right[i]+=felt
        }
        left[i]+=l*outdoors+inside*(pane*deep[4].run(deep[2].run(l))+THROUGH*deep[0].run(l))
        right[i]+=r*outdoors+inside*(pane*deep[5].run(deep[3].run(r))+THROUGH*deep[1].run(r))
      }
    }
    if(midnight.still)this.midnight=undefined
  }
  /** Whoever listens has shoes, lungs and perhaps a bicycle. */
  private myself(){
    const {own,w,now,self,left,right,openLeft,openRight,out,indoors}=this,inside=w[W.inside]>.5
    own.fill(0)
    if(!inside){
      const s=this.shoes.render(now[W.floor],db(OWN))
      for(let i=0;i<BLOCK;i++)own[i]+=s[i]
      if(now[W.riding]>0){
        const {trip}=this.bike
        trip.type=wheels.indexOf('cycle')
        trip.speed=now[W.riding]
        trip.seed=now[W.pedalling]?1:3
        trip.wet=w[W.soak]
        trip.snow=w[W.snow]
        trip.setts=now[W.setts]
      }else this.bike.trip.speed=0
      this.bike.trip.type=wheels.indexOf('cycle')
      const b=this.bike.render()
      for(let i=0;i<BLOCK;i++)own[i]+=b[i]
      this.breath.run(own,w[W.effort],w[W.frost])
    }
    if(w[W.inside]>1.5)this.driver.run(own,w[W.speed],unit(w[W.hush]))
    this.hits.run(own)
    self.x=0;self.y=-.9;self.z=.5
    self.gain=1
    self.run(own,left,right,openLeft,openRight,inside?indoors:out,now,inside?0:this.echoes,true,true,inside?4:14,1)
  }
  private beds(dt:number){
    const {w,air,weather,openLeft,openRight,left,right,hall,out,room,indoors,shell}=this,inside=unit(w[W.inside])
    air.rain=w[W.rain]<.01?0:w[W.rain]
    air.wind=w[W.wind];air.snow=w[W.snow];air.city=w[W.city];air.leaves=w[W.leaves];air.still=w[W.still];air.current=this.now[W.current];air.speed=w[W.speed]
    air.inside=Math.round(w[W.inside])
    air.shut=inside>.98&&w[W.muffle]<900
    air.floor=floors[w[W.floor]]
    air.roof=w[W.roof];air.drum=w[W.drum];air.tin=w[W.tin]
    air.wiper=this.wiper
    air.sweep=this.now[W.sweep]
    if(this.wiper>=0)this.wiper+=dt
    weather.open(air)
    if(inside<.98&&(w[W.walk]>.01||w[W.tyres]>1e-6))this.bed.run(openLeft,openRight,w[W.walk]*(1-inside),w[W.near],w[W.tyres]*(1-inside),w[W.soak],w[W.snow])
    hall.to(w[W.tail],w[W.dull],w[W.wide])
    for(let i=0;i<BLOCK;i++)out[i]+=this.asked[i]
    this.asked.fill(0)
    hall.run(out)
    let echo=w[W.echo]
    const {second}=this
    if(second){
      second.to(w[W.tail],w[W.dull],w[W.wide])
      second.run(out)
      echo*=Math.SQRT1_2
      for(let i=0;i<BLOCK;i++){hall.left[i]+=second.left[i];hall.right[i]+=second.right[i]}
    }
    // Out in the open the two ears share less of it than in a car.
    const both=this.turned?.31:.17+.14*inside,own=Math.sqrt(1-both*both)
    for(let i=0;i<BLOCK;i++){
      const l=openLeft[i]+weather.left[i]+echo*hall.left[i],r=openRight[i]+weather.right[i]+echo*hall.right[i]
      // What comes from everywhere still reaches both ears in part.
      openLeft[i]=own*l+both*r
      openRight[i]=own*r+both*l
    }
    const loud=w[W.shell]
    if(inside>.02){
      shell.muffle(openLeft,openRight,w[W.muffle])
      // Each window faces its own side of the street.
      for(let i=0;i<BLOCK;i++){
        const apart=ASIDE*inside*(openLeft[i]-openRight[i])
        openLeft[i]+=apart
        openRight[i]-=apart
      }
    }
    for(let i=0;i<BLOCK;i++){left[i]+=openLeft[i]*loud;right[i]+=openRight[i]*loud}
    if(inside>.02){
      weather.sheltered(left,right,air)
      room.run(indoors)
      for(let i=0;i<BLOCK;i++){
        left[i]+=.34*room.left[i]*inside
        right[i]+=.34*room.right[i]*inside
      }
      // The cab is a small room in front of the first bogie, and its floor shakes less.
      shell.become(this.trams.find(({motion})=>motion.indoor)?.motion.type??0)
      shell.hum(indoors,this.around.run(indoors,left,right,AROUND*inside),left,right,HUMS*inside*(w[W.inside]>1.5?.42:1))
    }
  }
  /** The ear gets used to a loud place and strains in a quiet one, and the volume has the last word. */
  private finish(goal:number,dt:number){
    const {left,right,straight,ear}=this
    let sum=0
    for(let i=0;i<BLOCK;i+=2){
      const l=left[i]-ear[0].run(left[i]),r=right[i]-ear[1].run(right[i])
      sum+=l*l+r*r
    }
    let placed=0
    if(!this.turned)for(const s of straight)for(let i=0;i<BLOCK;i+=4)placed+=s[i]*s[i]
    if(this.midnight)for(const s of this.sky)for(let i=0;i<BLOCK;i+=4)placed+=.25*s[i]*s[i]
    const level=sum/BLOCK+placed*4*TURN**2/BLOCK
    const used=this.midnight?ROCKETS:this.w[W.inside]>.5?EAR:STREET
    this.heard+=(level-this.heard)*ease(dt,level>this.heard?used.rise:used.fall)
    const over=Math.sqrt(this.heard+1e-9)/.036,aim=Math.max(.3,Math.min(3,over**(over>1?used.down:used.up)))
    this.adapt+=(aim-this.adapt)*ease(dt,.6)
    const was=this.volume
    // Glass and steel keep the street out of the cab, and whoever drives leans in to hear the machine.
    const seat=this.w[W.inside]
    this.volume+=(goal*this.adapt*(1+.6*unit(seat-1)-(1-SALOON*this.shell.level)*Math.max(0,1-Math.abs(seat-1)))-was)*ease(dt,goal>0?.03:.006)
    if(goal<=0&&this.volume<1e-4)this.volume=0
    const step=(this.volume-was)/BLOCK
    let v=was
    for(let i=0;i<BLOCK;i++){
      v+=step
      left[i]*=v
      right[i]*=v
    }
    soften(left)
    soften(right)
    if(this.turned)return
    for(const s of straight){
      v=was
      for(let i=0;i<BLOCK;i++)s[i]*=TURN*(v+=step)
      soften(s)
    }
    if(this.midnight)for(const s of this.sky){
      v=was
      for(let i=0;i<BLOCK;i++)s[i]*=TURN*(v+=step)
      soften(s)
    }
  }
}
