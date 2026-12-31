import {partAt} from './axles.js'
import {calls,falls} from './engine/nature.js'
import {F,SHOT,SHOTS,SHOT_AT,fires,BIKE_BELL,EVENT,EVENTS,EVENT_AT,FOOT,IMPACT,NOTCH,OWN_FOOT,PACKET,RATTLE,S,TRAM_BELL,VOICE,VOICE_AT,W,WALL,WALLS,WALL_AT,kinds} from './engine/packet.js'
import {hums} from './engine/hum.js'
import {floors} from './engine/people.js'
import {drums} from './engine/rain.js'
import {wheels} from './engine/road.js'
import {soles} from './engine/shoes.js'
import {strength,things,type Thing} from './engine/things.js'
import {leaky,machines} from './engine/tram.js'
import type {Placed,Room,SoundFrame,TramVoice} from './frame.js'
import {seeded,unit} from './voices.js'

const types:Partial<Record<Placed['kind'],readonly string[]>>={tram:machines,gong:machines,road:wheels,bird:calls,steps:floors,thing:things,gutter:falls,hum:hums}
/** Loudness in dB at one metre, to choose whom the ears hear best. */
const loudness:Record<Placed['kind'],number>={tram:94,road:84,steps:66,talk:64,bird:80,shore:64,vent:64,gutter:64,siren:108,church:119,door:78,horn:138,gong:101,dog:98,thing:70,crowd:66,hum:60}
/** Small wheels that somebody pushes are far below a car. */
const PUSHED=60
const loudnessOf=({kind,type,speed=0}:Placed)=>kind==='thing'?strength[type as Thing]:type==='pram'||type==='chair'||type==='case'?PUSHED:
  loudness[kind]+(kind==='road'||kind==='tram'?26*Math.log10(.12+Math.abs(speed)/11):0)
/** How much of the street comes into a car, and up to which pitch, as its doors open. */
export function shellOf(view:SoundFrame['view'],doors:number){
  const cab=view==='cab'
  if(!cab&&view!=='saloon')return {gain:1,cut:2e4}
  const open=unit(doors)
  return {gain:(cab?.085:.1)+open*(cab?.2:.5),cut:(cab?640:720)*(1+open*(cab?4:9))}
}
/** What the floor and the walls of a car let in of its own wheels, and of what stands on its roof. */
export const floorOf=(view:SoundFrame['view'],part:number,stock:TramVoice='x54')=>part===3?{gain:view==='cab'?.75:.95,cut:7000}:
  view==='cab'?{gain:.12,cut:2900}:{gain:.14,cut:leaky.has(stock)?4600:1300}

/** The player's own tram when nobody says what else there is. */
export function ownTram({stock='x54',view='cab',distance=0,speed=0,traction=0,brake=0,curvature=0,doors=0}:SoundFrame):Placed[]{
  const inside=view==='cab'||view==='saloon',eye=view==='cab'?partAt(stock,0)+2:0
  return [0,1,2,3].map(part=>{
    const along=part===3?0:partAt(stock,part)-eye,{gain,cut}=inside?floorOf(view,part,stock):{gain:1,cut:2e4}
    return {id:part+1,kind:'tram',type:stock,machine:0,part,seed:1,indoor:inside,gain,cut,speed,power:unit(traction*Math.sign(speed||1)),brake:unit(brake),bend:curvature,doors,
      ...inside?{x:part===3&&view==='saloon'?1:0,y:part===3?.9:-1.7,z:part===3?-1:along*.35-.4}:{x:part===3?0:along,y:part===3?1.6:-1.2,z:2.2+distance}}
  })
}

/** Over a frozen street the air is warmer the higher it is, which bends sound back down: what is far away is heard as if it were close. */
const carried=({x,y,z}:Placed,cold:number)=>1+1.3*cold*unit((Math.hypot(x,y,z)-35)/220)

/** Fresh snow swallows what passes over it, and the high notes first, so the city is near and dull. */
const laid=({x,y,z}:Placed,snow:number)=>snow*unit(Math.hypot(x,y,z)/60)
/** Half the size in metres of what is close to the ears. A car sounds from four wheels, so beside it nobody hears all of it from a hand's breadth away. */
const sizeOf=({kind,type}:Placed)=>kind==='road'?type==='car'||type==='van'?1.9:type==='cycle'||type==='pram'||type==='chair'||type==='case'?.4:3:type==='beeper'?.9:0
/** Beyond twice its size a sound is a point like any other. Closer than that the distance bends gently, and stops at its size. */
const spread=(sound:Placed)=>{const size=sizeOf(sound),r=Math.max(.3,Math.hypot(sound.x,sound.y,sound.z));return r<2*size?r/(size+r*r/(4*size)):1}

/** Half the length in metres of a wall that nobody has measured. */
const ENDLESS=1e3
/** Metres from a wall that is too far to throw the wheels back at a car. */
const FREE=26
/** Clicks of the lever from its middle to either end. The lever of a tram has no steps: one feels its middle and its two ends. */
const NOTCHES=5,trams:readonly unknown[]=['x54','x34','valmet','sparakoff']

/** Puts one step of the game into a row of numbers, and gives every sound a place among the few that there are. */
export class Packer{
  readonly packet=new Float32Array(PACKET)
  /** Which sound has which place. */
  readonly held:(Placed|undefined)[]
  private readonly ids:number[]
  private readonly names=new Map<number,number>()
  private readonly random=seeded(612)
  private named=0
  private effort=0
  private lever=0
  private notch=0
  private hits=0
  private count=0
  private readonly rank:{sound:Placed;loud:number}[]=[]
  constructor(private readonly voices:number){
    this.held=Array.from({length:voices},()=>undefined)
    this.ids=this.held.map(()=>0)
  }
  /** A float holds whole numbers up to 16 million, so everything gets a short one of its own. */
  private name(id:number){
    let short=this.names.get(id)
    if(short===undefined){
      if(this.names.size>4000)this.names.clear()
      this.names.set(id,short=++this.named%1e6+1)
    }
    return short
  }
  private event(what:number,a=0,b=0,c=0,d=0){
    if(this.count>=EVENTS)return
    const o=EVENT_AT+1+this.count++*EVENT,{packet}=this
    packet[o]=what;packet[o+1]=a;packet[o+2]=b;packet[o+3]=c;packet[o+4]=d
  }
  private place(placed:readonly Placed[]){
    const {rank,held,ids,voices}=this
    rank.length=0
    for(const sound of placed){
      const r=Math.max(1,Math.hypot(sound.x,sound.y,sound.z)),id=this.name(sound.id)
      const loud=sound.machine===0&&!sound.other?200:loudnessOf(sound)-
        20*Math.log10(r)+20*Math.log10(Math.max(1e-4,sound.gain))+(ids.includes(id)?4:0)
      rank.push({sound,loud})
    }
    rank.sort((a,b)=>b.loud-a.loud)
    if(rank.length>voices)rank.length=voices
    held.fill(undefined)
    for(const {sound} of rank){const at=ids.indexOf(this.name(sound.id));if(at>=0)held[at]=sound}
    for(const {sound} of rank){
      const id=this.name(sound.id)
      if(ids.includes(id))continue
      const at=held.indexOf(undefined)
      held[at]=sound
      ids[at]=id
    }
  }
  /** The lever before the driver follows the effort as a hand would push it, and clicks from notch to notch. */
  private handle(own:Placed|undefined,step:number){
    if(!own||!step)return
    this.lever+=((own.brake?-own.brake:own.power??0)-this.lever)*(1-Math.exp(-step/.11))
    // Whoever rests between two notches stays in the one before.
    const notches=trams.includes(own.type)?1:NOTCHES
    if(Math.abs(this.lever*notches-this.notch)<(notches===1?.95:.7))return
    this.notch=Math.round(this.lever*notches)
    this.event(NOTCH,this.notch)
  }
  /** How much of a wall there is beside the car, and how near. */
  private beside(walls:readonly number[]){
    const {packet}=this
    packet[W['gap left']]=packet[W['gap right']]=FREE
    for(let i=0;i+3<walls.length;i+=4){
      const x=walls[i],gap=walls[i+2],much=Math.abs(x)*walls[i+3]*unit((FREE-gap)/(FREE-4)),side=x<0?'left':'right'
      if(much<=packet[W[`near ${side}`]])continue
      packet[W[`near ${side}`]]=much
      packet[W[`gap ${side}`]]=gap
    }
  }
  pack(frame:SoundFrame):Float32Array{
    const {packet}=this,{view='cab',speed=0,doors=0,dt=0,weather='clear',volume=1,muted=false,hour=12,footfall=0,running=0,cycling}=frame
    const inside=view==='cab'?2:view==='saloon'?1:0,walk=view==='walk',step=dt>0&&dt<.5?dt:0,shell=shellOf(view,doors)
    const placed=frame.placed??ownTram(frame),room:Room=frame.room??{tail:.8,echo:.09,dull:4200,wide:20,walls:[],leaves:0}
    packet.fill(0)
    this.count=0
    packet[W.level]=muted||volume<=0?0:1
    packet[W.inside]=inside
    packet[W.shell]=shell.gain
    packet[W.muffle]=shell.cut
    packet[W.rain]=Math.max(weather==='rain'?Math.max(.06,frame.fall??1):0,view==='cab'||view==='saloon'?frame.patter??0:0)
    packet[W.soak]=unit(frame.wet??(packet[W.rain]?1:0))
    // At night a tram that waits with its doors shut is a quiet place.
    packet[W.hush]=view==='cab'&&!speed&&!doors&&!packet[W.rain]&&!frame.rockets&&(hour<6||hour>=21.5)?1:0
    packet[W.wind]=unit(frame.wind??0)
    const snow=packet[W.snow]=Math.max(frame.lying??0,weather==='snow'?.85:0),deep=unit(frame.deep??0)
    const day=.42+.58*Math.max(0,Math.sin((hour-5)/18*Math.PI))**.5
    packet[W.city]=unit(frame.city??0)*(hour>5&&hour<23?day:.42)*(1-.55*deep)
    packet[W.leaves]=room.leaves
    packet[W.dead]=Number(!!frame.dead)
    packet[W.still]=unit(frame.still??1)
    packet[W.current]=unit(frame.current??0)
    if(!inside){
      packet[W.roof]=unit(room.roof??0)
      packet[W.drum]=drums.indexOf(room.drum??'stone')
      packet[W.tin]=unit(room.tin??0)
    }
    if(frame.rest&&!inside){
      packet[W.walk]=frame.rest.walk
      packet[W.near]=frame.rest.near
      packet[W.tyres]=frame.rest.tyres
    }
    packet[W.speed]=inside?speed:cycling?.speed??0
    const wiper=view==='cab'?frame.wiper:undefined
    packet[W.wiper]=wiper?.at??-1
    packet[W.sweep]=wiper?.sweep??1
    packet[W.tail]=room.tail
    packet[W.echo]=room.echo*(1-.45*snow)*(1-.6*deep)
    packet[W.dull]=room.dull*(1-.4*snow)*(1-.35*deep)
    packet[W.wide]=room.wide
    packet[W.vault]=inside?0:unit(room.vault??0)
    const floor=snow>.4&&frame.floor!=='hall'?'snow':frame.floor??'stone'
    packet[W.floor]=floors.indexOf(floor)
    this.effort+=((walk&&!cycling?running:cycling?.pedalling?.25:0)-this.effort)*(1-Math.exp(-step/8))
    packet[W.effort]=walk?unit(this.effort*1.15):0
    packet[W.frost]=walk&&snow>.4?1:0
    const cold=packet[W.cold]=unit(frame.cold??0)
    if(cycling&&walk){
      packet[W.riding]=cycling.speed
      packet[W.pedalling]=cycling.pedalling?1:0
      packet[W.setts]=cycling.surface==='setts'?.5:0
    }
    if(walk&&footfall&&step&&!cycling)this.event(OWN_FOOT,footfall,packet[W.floor],running,1)
    if(cycling&&cycling.railHits>this.hits)this.event(OWN_FOOT,1,floors.indexOf('stone'),1,1.4)
    this.hits=cycling?.railHits??0
    for(let i=0;i<Math.min(room.walls.length/4,WALLS);i++){
      const o=WALL_AT+i*WALL,{spans}=room
      for(let k=0;k<4;k++)packet[o+k]=room.walls[i*4+k]
      packet[o+4]=spans?.[i*2]??-ENDLESS
      packet[o+5]=spans?.[i*2+1]??ENDLESS
    }
    if(inside)this.beside(room.walls)
    const {rockets}=frame
    if(rockets&&!muted){
      packet[W.rockets]=rockets.busy
      packet[W.yaw]=rockets.yaw
      const count=packet[SHOT_AT]=step?Math.min(SHOTS,rockets.shots.length):0
      for(let i=0;i<count;i++){
        const o=SHOT_AT+1+i*SHOT,shot=rockets.shots[i]
        for(const key of ['what','x','y','z','calibre','long','gain','cut','delay'] as const)packet[o+F[key]]=shot[key]
        packet[o+F.kind]=fires.indexOf(shot.kind)
      }
    }
    this.handle(view==='cab'?placed.find(sound=>sound.machine===0&&!sound.other):undefined,step)
    this.place(placed)
    for(let i=0;i<this.voices;i++){
      const sound=this.held[i],o=VOICE_AT+i*VOICE
      if(!sound){this.ids[i]=0;continue}
      const {kind,type,seed=0,machine=-1,part=0}=sound
      packet[o+S.id]=this.ids[i]
      packet[o+S.kind]=kinds.indexOf(kind)
      // Snow lies under everybody's shoes, but not in a hall or on a step.
      packet[o+S.type]=kind==='steps'&&snow>.4&&type!=='hall'&&type!=='wood'?floors.indexOf('snow'):type?Math.max(0,types[kind]?.indexOf(type)??0):0
      packet[o+S.part]=part
      packet[o+S.machine]=machine
      packet[o+S.x]=sound.x;packet[o+S.y]=sound.y;packet[o+S.z]=sound.z
      const lost=sound.indoor||inside?0:laid(sound,snow)
      packet[o+S.gain]=sound.gain*carried(sound,cold)*spread(sound)*(1-.45*lost*(1-.8*cold))
      packet[o+S.cut]=Math.min(sound.cut,lost?7000/(.35+2.2*lost):2e4)
      packet[o+S.indoor]=sound.indoor?1:0
      packet[o+S.speed]=sound.speed??sound.pace??0
      packet[o+S.power]=sound.power??sound.long??0
      packet[o+S.brake]=sound.brake??0
      packet[o+S.bend]=sound.bend??0
      packet[o+S.doors]=sound.doors??0
      packet[o+S.seed]=seed
      packet[o+S.amount]=kind==='tram'?+!!sound.other:kind==='steps'?Math.max(0,soles.indexOf(sound.sole??'leather')):sound.amount??(kind==='vent'?1:0)
      packet[o+S.setts]=sound.setts??0
      packet[o+S.sand]=unit(sound.sand??sound.deep??0)
      packet[o+S.slip]=unit(sound.slip??0)
      packet[o+S.spin]=sound.spin??Math.abs(sound.speed??0)
      packet[o+S.rough]=sound.rough??0
      packet[o+S.ground]=sound.ground??0
      packet[o+S.wavy]=sound.wavy??0
      packet[o+S.filled]=sound.filled??0
      packet[o+S.keen]=sound.keen??1
      if(!step||muted)continue
      const {knocks}=sound
      if(knocks)for(let j=0;j<knocks.length;j+=2)this.event(IMPACT,machine,part,knocks[j],knocks[j+1])
      if(sound.rattle)this.event(RATTLE,machine,sound.rattle)
      if(sound.foot!==undefined)this.event(FOOT,i,packet[o+S.type],sound.foot,.8+.4*this.random())
      if(sound.ring)this.event(BIKE_BELL,i,packet[o+S.type])
    }
    packet[EVENT_AT]=this.count
    return packet
  }
  /** The same step once more, with nothing in it but a bell. */
  ring(bicycle:boolean){
    this.count=0
    this.event(bicycle?BIKE_BELL:TRAM_BELL,-1)
    this.packet[EVENT_AT]=1
    this.packet[SHOT_AT]=0
    return this.packet
  }
}
