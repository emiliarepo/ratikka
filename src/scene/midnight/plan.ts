import {clamp,mix,mod,smooth} from '../../core/route.js'
import {random} from '../../core/random.js'

/** The night when the whole town sends up rockets. Picture and sound both read this plan, so that every bang belongs to a flash.
 * Every `t` is in seconds after midnight, and below zero before it. */

const DAY=86400
/** The first impatient ones, the end of the big hour, and the end of all of it. */
export const EARLY=-1800,OVER=2400,GONE=3*3600

/** Seconds from the midnight that is nearest to a clock. */
export const sinceMidnight=(clock:number)=>mod(clock+DAY/2,DAY)-DAY/2
/** The number of the night that a clock is in. It changes at noon. */
export const nightOf=(clock:number)=>Math.floor((clock+DAY/2)/DAY)

const POINTS=[[EARLY,0],[-1500,.012],[-600,.022],[-90,.05],[-12,.1],[-2,.32],[3,1],[150,1],[420,.72],[900,.34],[1500,.12],[2100,.03],[OVER,.008],[3000,0]] as const
/** How busy the night is, from 0 to 1. Clocks in kitchens do not agree, so it takes a few seconds to go off. */
export function busy(t:number){
  for(let i=1;i<POINTS.length;i++){
    const [a,from]=POINTS[i-1],[b,to]=POINTS[i]
    if(t<b)return t<a?0:mix(from,to,smooth((t-a)/(b-a)))
  }
  return 0
}

/** What burns. The colour is that of the light it gives. */
export const SALTS={
  strontium:[1,.09,.05],calcium:[1,.38,.07],sodium:[1,.68,.16],barium:[.22,1,.26],copper:[.16,.34,1],violet:[.62,.2,1],
  titanium:[.95,.97,1],charcoal:[1,.47,.13],
} as const satisfies Record<string,readonly [number,number,number]>
export type Salt=keyof typeof SALTS
export type Kind='peony'|'chrysanthemum'|'willow'|'palm'|'ring'|'crackle'|'comet'|'salute'

export interface Rocket {
  readonly id:number
  /** When it leaves the ground, and when it bursts. */
  readonly at:number;readonly burst:number
  /** The place it leaves. */
  readonly x:number;readonly z:number
  /** From there to the burst, in metres. */
  readonly dx:number;readonly up:number;readonly dz:number
  readonly kind:Kind
  readonly salt:Salt
  /** The colour that its stars change to, or that of its heart. */
  readonly second:Salt
  /** Metres across when it is open, and seconds for which its stars burn. */
  readonly size:number;readonly burn:number
  /** From 0 to 1, its own. */
  readonly seed:number
  /** The size of the shell in millimetres. A rocket from a shop has 25 to 40, a shot of a battery less. */
  readonly calibre:number
}

/** What the town has at a place. `homes` is how densely people live there, from 0 to 1, or undefined while nobody knows. */
export interface Ground {water(x:number,z:number):boolean;homes(x:number,z:number):number|undefined}

/** Metres along a block, and along a square of the sea that may have a raft with shells. */
const BLOCK=192,BAY=768
/** Seconds in which a block sends up single rockets, a battery burns, and a raft shows one picture. */
const BEAT=2,BATTERY=32,ACT=12
/** How many of each a busy block sends up in that time. */
const SINGLE=.72,BATTERIES=.62

const stir=(h:number,p:number)=>{
  h=Math.imul(h^p,0x85ebca6b)
  h=Math.imul(h^h>>>13,0xc2b2ae35)
  return h^h>>>16
}
// Written out, as it is asked tens of thousands of times a second.
const hash=(a:number,b:number,c=0,d=0,e=0)=>stir(stir(stir(stir(stir(0x9e3779b9,a),b),c),d),e)>>>0
/** A whole number that is `mean` on average. */
const some=(mean:number,roll:number)=>Math.floor(mean)+(roll<mean%1?1:0)
const pick=<T>(from:readonly T[],roll:number)=>from[Math.min(from.length-1,Math.floor(roll*from.length))]

const LIT:readonly Salt[]=['strontium','strontium','barium','barium','titanium','titanium','calcium','sodium','copper','violet','charcoal','charcoal']
const HOME:readonly Kind[]=['peony','peony','peony','chrysanthemum','chrysanthemum','crackle','crackle','palm','willow','ring','salute']
const SHELLS:readonly Kind[]=['peony','chrysanthemum','chrysanthemum','willow','willow','palm','ring','crackle']
const SHOTS:readonly Kind[]=['comet','peony','crackle','palm','peony','salute']

type Start=Pick<Rocket,'id'|'at'|'x'|'z'>
function made(start:Start,kind:Kind,calibre:number,salt:Salt,second:Salt,up:number,across:number,lean:number,way:number,rise:number,roll:number):Rocket{
  const burn=kind==='willow'?mix(3.6,5,roll):kind==='palm'?mix(2.2,3.2,roll):kind==='chrysanthemum'?mix(1.9,3.1,roll):kind==='salute'?.25:kind==='comet'?.5:mix(1.5,2.4,roll)
  const gold=kind==='willow'?'charcoal':kind==='salute'?'titanium':salt
  return {...start,burst:start.at+rise,dx:Math.cos(way)*lean*up,up,dz:Math.sin(way)*lean*up,kind,salt:gold,second,size:kind==='comet'||kind==='salute'?across*.25:across,burn,seed:roll,calibre}
}
/** A rocket from a shop burns for a second and coasts on, to between 30 and 70 metres. */
function rocket(start:Start,next:()=>number){
  const calibre=mix(24,40,next()),up=mix(30,70,.65*(calibre-24)/16+.35*next()),kind=pick(HOME,next())
  return made(start,kind,calibre,pick(LIT,next()),pick(LIT,next()),up,mix(15,30,(up-30)/40),next()*.24,next()*Math.PI*2,.9+up/42,next())
}
/** A shell leaves a mortar at a speed that takes it just to its height: 75 to 300 mm, 80 to 300 m up, 50 to 300 m across. */
function shell(start:Start,calibre:number,kind:Kind,salt:Salt,second:Salt,next:()=>number){
  const share=(calibre-75)/225,up=mix(80,300,share)*mix(.94,1.06,next())
  return made(start,kind,calibre,salt,second,up,mix(50,300,share),next()*.07,next()*Math.PI*2,.86*Math.sqrt(2*up/9.81),next())
}

/** The last lonely one. */
const lonely=(night:number)=>mix(4400,9600,random(hash(night,77))())
/** The first number of `random(seed)`, without making one. Most blocks have nothing to say in most seconds. */
const first=(seed:number)=>((Math.imul(seed,1664525)+1013904223>>>0)/4294967296)

interface Block {readonly i:number;readonly k:number;readonly homes:number;/** Places in yards and parks, on land. Found when the first rocket goes up. */yards?:readonly (readonly [x:number,z:number])[]}
/** A number for a square of the town, up to 4096 of them from the middle. */
const cell=(i:number,k:number)=>(i+4096)*8192+k+4096

export class Plan {
  private readonly blocks=new Map<number,Block>()
  private readonly bays=new Map<number,readonly [x:number,z:number]|undefined>()
  constructor(private readonly ground:Ground,readonly night=0){}

  private blockAt(i:number,k:number):Block{
    const key=cell(i,k),known=this.blocks.get(key)
    if(known)return known
    const homes=this.ground.homes((i+.5)*BLOCK,(k+.5)*BLOCK),block={i,k,homes:homes??.25}
    // Ask again while nobody knows.
    if(homes!==undefined)this.blocks.set(key,block)
    return block
  }
  private yardsOf(block:Block){
    if(block.yards)return block.yards
    const {i,k}=block,next=random(hash(i,k,3))
    return block.yards=Array.from({length:4},()=>[(i+next())*BLOCK,(k+next())*BLOCK] as const).filter(([x,z])=>!this.ground.water(x,z))
  }
  /** The raft of a bay: a place with open water all round it, and people on a shore who look. */
  private raft(i:number,k:number){
    const key=cell(i,k)
    if(this.bays.has(key))return this.bays.get(key)
    const {ground}=this,next=random(hash(i,k,5)),ring=(x:number,z:number,far:number)=>Array.from({length:12},(_,n)=>[x+Math.cos(n*Math.PI/6)*far,z+Math.sin(n*Math.PI/6)*far] as const)
    let found:readonly [number,number]|undefined,unknown=false
    for(let n=0;n<6&&!found;n++){
      const x=(i+next())*BAY,z=(k+next())*BAY
      if(!ground.water(x,z)||!ring(x,z,170).every(p=>ground.water(...p)))continue
      const homes=[500,900].flatMap(far=>ring(x,z,far).map(p=>ground.homes(...p)))
      unknown||=homes.includes(undefined)
      if(homes.filter(h=>(h??0)>.35).length>=5)found=[x,z]
    }
    if(!unknown)this.bays.set(key,found)
    return found
  }

  /** All rockets that leave the ground from `from` until before `to`, within `reach` metres of a place, in the order in which they do.
   * `sea` is another reach for the great shells over the water, which are seen from afar. The same ones come out for every eye and every step of the clock. */
  launched(from:number,to:number,x:number,z:number,reach:number,sea=reach){
    const out:Rocket[]=[]
    if(to<=EARLY||from>GONE||to<=from)return out
    const add=(r:Rocket)=>{if(r.at>=from&&r.at<to&&(r.x-x)**2+(r.z-z)**2<=(r.calibre<75?reach:sea)**2)out.push(r)}
    if(from<OVER+600){
      const wide=(reach+BLOCK)**2
      // A battery that burned before may still go on.
      const beats:(readonly [b:number,mean:number])[]=[],rows:(readonly [b:number,chance:number])[]=[]
      for(let b=Math.floor(from/BEAT);b*BEAT<to;b++)if(busy((b+.5)*BEAT))beats.push([b,SINGLE*busy((b+.5)*BEAT)])
      for(let b=Math.floor(from/BATTERY)-1;b*BATTERY<to;b++)if(busy((b+.5)*BATTERY))rows.push([b,BATTERIES*busy((b+.5)*BATTERY)])
      if(beats.length+rows.length)
        for(let i=Math.floor((x-reach)/BLOCK);i<=(x+reach)/BLOCK;i++)for(let k=Math.floor((z-reach)/BLOCK);k<=(z+reach)/BLOCK;k++){
          if(((i+.5)*BLOCK-x)**2+((k+.5)*BLOCK-z)**2>wide)continue
          const block=this.blockAt(i,k),{homes}=block
          if(homes<=.02)continue
          for(const [b,mean] of beats)this.singles(block,b,mean*homes,from,to,add)
          for(const [b,chance] of rows)this.battery(block,b,chance*homes,from,to,add)
        }
    }
    if(from<900&&to>-ACT)for(let i=Math.floor((x-sea)/BAY);i<=(x+sea)/BAY;i++)for(let k=Math.floor((z-sea)/BAY);k<=(z+sea)/BAY;k++)this.show(i,k,from,to,x,z,sea,add)
    this.last(x,z,reach,add)
    return out.sort((a,b)=>a.at-b.at||a.id-b.id)
  }

  private singles(block:Block,b:number,mean:number,from:number,to:number,add:(r:Rocket)=>void){
    const id=hash(this.night,block.i,block.k,b,1),count=some(mean,first(id))
    if(!count)return
    for(let n=0;n<count;n++){
      const own=hash(id,n),at=(b+first(own))*BEAT
      if(at<from||at>=to)continue
      const yards=this.yardsOf(block)
      if(!yards.length)return
      const next=random(own)
      next()
      const [x,z]=pick(yards,next())
      add(rocket({id:own,at,x:x+next()*4,z:z+next()*4},next))
    }
  }

  private battery(block:Block,b:number,chance:number,from:number,to:number,add:(r:Rocket)=>void){
    const id=hash(this.night,block.i,block.k,b,2)
    if(first(id)>=chance)return
    const next=random(id)
    next()
    const start=(b+next())*BATTERY,shots=8+Math.floor(next()*18),every=mix(.45,1.3,next())
    if(start>=to||start+shots*every+.1<from)return
    const yards=this.yardsOf(block)
    if(!yards.length)return
    const [x,z]=pick(yards,next()),kind=pick(SHOTS,next()),salt=pick(LIT,next()),second=pick(LIT,next()),fan=next()*Math.PI,wide=next()<.5?.42:.1
    for(let n=0;n<shots;n++){
      // A fan goes from side to side. The last five go at once.
      const begun=start+Math.min(n,shots-5)*every
      if(begun-start>=BATTERY||begun>=to||begun+.06<from)continue
      const own=hash(id,n),roll=random(own),side=wide*Math.sin(n*1.1),up=mix(24,42,roll()),tint=n%2?second:salt
      add(made({id:own,at:begun+roll()*.06,x:x+n%5*.12,z},kind,20,tint,salt,up,mix(9,17,roll()),Math.abs(side),side<0?fan+Math.PI:fan,.55+up/44,roll()))
    }
  }

  private show(i:number,k:number,from:number,to:number,x:number,z:number,reach:number,add:(r:Rocket)=>void){
    const raft=this.raft(i,k)
    if(!raft||(raft[0]-x)**2+(raft[1]-z)**2>(reach+100)**2)return
    // The last shell of an act leaves before the next act is over.
    for(let b=Math.max(0,Math.floor(from/ACT)-1);b*ACT<to;b++){
      const id=hash(this.night,i,k,b,4),next=random(id)
      if(next()>=.9*busy((b+.5)*ACT)**1.5)continue
      const largest=pick([125,150,200,200,250,300],next()),act=next(),kind=pick(SHELLS,next()),salt=pick(LIT,next()),second=pick(LIT,next()),way=next()*Math.PI,count=act<.4?3:act<.8?7:13
      for(let n=0;n<count;n++){
        // One great shell after the other, a row at once, or a wall that climbs.
        const begun=b*ACT+(count===3?n*3.1:count===7?0:n*.32)
        if(begun>=to||begun+.12<from)continue
        const own=hash(id,n),roll=random(own),along=(n-(count-1)/2)*(count>7?13:22),calibre=count===3?largest:count===7?Math.min(150,largest):mix(75,125,n%3/2)
        add(shell({id:own,at:begun+(count===7?roll()*.12:0),x:raft[0]+Math.cos(way)*along,z:raft[1]+Math.sin(way)*along},calibre,kind,count===13&&n%2?second:salt,second,roll))
      }
    }
  }

  /** Somebody found one more behind the sofa. */
  private last(x:number,z:number,reach:number,add:(r:Rocket)=>void){
    const {night}=this,at=lonely(night)
    // It goes up wherever the player is, a few streets away.
    const step=1200,i=Math.round(x/step),k=Math.round(z/step)
    for(let a=i-1;a<=i+1;a++)for(let b=k-1;b<=k+1;b++){
      const id=hash(night,a,b,9),next=random(id),place={x:(a+next()*.4-.2)*step,z:(b+next()*.4-.2)*step}
      if(a!==i||b!==k||reach<300||this.ground.water(place.x,place.z))continue
      add(rocket({id,at:at+next()*3,...place},next))
    }
  }

  /** The burst that somebody at a place would look at now, if there is one: large, near and fresh. */
  brightest(t:number,x:number,z:number,reach=900):Rocket|undefined{
    let best:Rocket|undefined,most=0
    for(const r of this.launched(t-9,t,x,z,reach)){
      const age=t-r.burst
      if(age<0||age>r.burn)continue
      const seen=r.size*(1-age/r.burn)/Math.max(40,Math.hypot(r.x+r.dx-x,r.z+r.dz-z,r.up))
      if(seen>most){most=seen;best=r}
    }
    return best
  }
}

const helsinki=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Helsinki',month:'numeric',day:'numeric',hour:'numeric',hourCycle:'h23'})
/** Whether a date is in the night from 31 December to 1 January. */
export function newYearsNight(date:Date){
  const at=Object.fromEntries(helsinki.formatToParts(date).map(({type,value})=>[type,Number(value)]))
  return at.month===12&&at.day===31&&at.hour>=12||at.month===1&&at.day===1&&at.hour<12
}

/** What the browser remembers: whether the night was ever seen, and how many winter nights stay dark after it. */
interface Memory {seen:boolean;rest:number}
const memory=(value:unknown):Memory=>{
  const {seen,rest}=value&&typeof value==='object'?value as Partial<Record<keyof Memory,unknown>>:{}
  return {seen:seen===true,rest:typeof rest==='number'?clamp(Math.floor(rest),0,NIGHTS_OFF):0}
}
const NIGHTS_OFF=3
export interface When {clock:number;season:string;/** Today, with the live clock. */date?:Date}

/** Which winter nights have rockets. One in three does, and every second one for whoever has never seen it. The lot of a night is drawn once and
 * stays, so that nothing begins or ends in front of the player. */
export class Lots {
  private readonly drawn=new Map<number,boolean>()
  private memory:Memory
  constructor(history:unknown,private readonly save:(memory:Memory)=>void,private readonly random:()=>number=Math.random){this.memory=memory(history)}
  /** A new ride or walk has nights of its own. */
  reset(){this.drawn.clear()}
  /** Whether the night around a clock has rockets. */
  on({clock,season,date}:When){
    if(date&&newYearsNight(date))return true
    if(season!=='winter')return false
    const t=sinceMidnight(clock),night=nightOf(clock),known=this.drawn.get(night)
    if(known!==undefined)return known
    // By day nobody needs to know.
    if(t<EARLY-600||t>GONE)return false
    const {seen,rest}=this.memory,on=!rest&&this.random()<(seen?1/3:1/2)
    if(rest){this.memory={seen,rest:rest-1};this.save(this.memory)}
    this.drawn.set(night,on)
    return on
  }
  /** Somebody stood under it. */
  saw(){
    if(this.memory.seen&&this.memory.rest===NIGHTS_OFF)return
    this.memory={seen:true,rest:NIGHTS_OFF}
    this.save(this.memory)
  }
}
