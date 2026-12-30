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

const POINTS=[[EARLY,0],[-1500,.012],[-600,.022],[-90,.05],[-12,.1],[-2,.32],[3,1],[70,1],[180,.8],[420,.5],[900,.2],[1500,.07],[2100,.02],[OVER,.008],[3000,0]] as const
/** After the first wall of them it comes in waves, with room to breathe between. */
const WALL=55,WAVE=38
/** The wall of the first minute ends in gold: willows larger than all else open side by side over the whole town, one after another. When the first one
 * opens, how many moments they share, the seconds between two of these, and the size of the shells in millimetres. */
export const GOLD={from:57.2,moments:7,apart:.6,calibre:340} as const
/** Whether a rocket is one of these. */
export const golden=({calibre}:Pick<Rocket,'calibre'>)=>calibre>=GOLD.calibre
/** The seconds in which all others hold back for them, and for a moment of dark after them: from when they get fewer, until when there are none, and when it is as before. */
export const BREATH=[55,57.8,67.2,70.8] as const
/** What it leaves of the rockets that burst at a time, from 0 to 1. */
export const breath=(t:number)=>1-.96*smooth((t-BREATH[0])/(BREATH[1]-BREATH[0]))*(1-smooth((t-BREATH[2])/(BREATH[3]-BREATH[2])))
/** How full the hour is, from 0 to 1. Clocks in kitchens do not agree, so it takes a few seconds to go off. */
export function fullness(t:number){
  for(let i=1;i<POINTS.length;i++){
    const [a,from]=POINTS[i-1],[b,to]=POINTS[i]
    if(t<b)return t<a?0:mix(from,to,smooth((t-a)/(b-a)))*(t<WALL?1:1-.25*(1-Math.cos((t-WALL)/WAVE*Math.PI*2)))
  }
  return 0
}

/** How busy the sky is, from 0 to 1. */
export const busy=(t:number)=>fullness(t)*breath(t)

/** What burns. The colour is that of the light it gives. */
export const SALTS={
  strontium:[1,.09,.05],calcium:[1,.38,.07],sodium:[1,.68,.16],barium:[.22,1,.26],copper:[.16,.34,1],violet:[.62,.2,1],
  titanium:[.95,.97,1],charcoal:[1,.47,.13],
} as const satisfies Record<string,readonly [number,number,number]>
export type Salt=keyof typeof SALTS
export type Kind='peony'|'chrysanthemum'|'willow'|'palm'|'ring'|'crackle'|'comet'|'salute'|'crossette'|'strobe'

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
export interface Ground {
  water(x:number,z:number):boolean
  homes(x:number,z:number):number|undefined
  /** A pavement in the block of a place, where people stand with their rockets under an open sky. `roll` picks one. */
  street?(x:number,z:number,roll:number):readonly [x:number,z:number]|undefined
}

/** Metres along a block, and along a square of the sea that may have a raft with shells. */
const BLOCK=192,BAY=576
/** The same for the great willows at the end of the first minute. */
const FIELD=384
/** Metres along a square of the town whose neighbours put their money together, for boxes that go high above the roofs. */
const QUARTER=192
/** Seconds in which a block sends up single rockets, a battery burns, and a raft shows one picture. */
const BEAT=2,BATTERY=32,ACT=12
/** Metres from which on the lower half of a show hides behind the shore. */
const LOW=2400
/** Seconds before midnight at which the first great shells leave, so that they burst with the first stroke. */
const RISE=5
/** From this many people around the water on, the town itself pays for the show. It has the great shells, and in the first minute three times as many. */
const TOWN=.4
/** Seconds after the first shell of an act at which its crown leaves, and between the three of it. */
const CROWN=9.6,NEXT=.8
/** Places in the streets of a block from which rockets go up. */
const STREETS=8
/** How many of each a busy block sends up in that time. */
const SINGLE=5,BATTERIES=1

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

const LIT:readonly Salt[]=['strontium','strontium','strontium','barium','barium','barium','copper','copper','violet','violet','titanium','sodium','calcium','charcoal']
const HOME:readonly Kind[]=['peony','peony','peony','chrysanthemum','chrysanthemum','crackle','crackle','palm','willow','ring','salute']
const SHELLS:readonly Kind[]=['peony','peony','peony','chrysanthemum','chrysanthemum','willow','willow','crossette','crackle']
const LOWER:readonly Kind[]=['peony','peony','peony','chrysanthemum','ring','crackle','crossette','palm']
const SHOTS:readonly Kind[]=['comet','peony','crackle','palm','peony','salute']

type Start=Pick<Rocket,'id'|'at'|'x'|'z'>
function made(start:Start,kind:Kind,calibre:number,salt:Salt,second:Salt,up:number,across:number,lean:number,way:number,rise:number,roll:number):Rocket{
  const burn=kind==='willow'?mix(4,5,roll):kind==='strobe'?mix(3.4,4.6,roll):kind==='palm'?mix(2.2,3.2,roll):kind==='chrysanthemum'?mix(1.9,3.1,roll):kind==='salute'?.25:kind==='comet'?.5:mix(1.5,2.4,roll)
  const gold=kind==='willow'?'charcoal':kind==='salute'||kind==='strobe'?'titanium':salt
  return {...start,burst:start.at+rise,dx:Math.cos(way)*lean*up,up,dz:Math.sin(way)*lean*up,kind,salt:gold,second,size:kind==='comet'||kind==='salute'?across*.25:across,burn,seed:roll,calibre}
}
/** A rocket from a shop burns for a second and coasts on, to between 30 and 70 metres. */
function rocket(start:Start,next:()=>number){
  const calibre=mix(24,40,next()),up=mix(30,70,.65*(calibre-24)/16+.35*next()),kind=pick(HOME,next())
  return made(start,kind,calibre,pick(LIT,next()),pick(LIT,next()),up,mix(15,30,(up-30)/40),next()*.15,next()*Math.PI*2,.9+up/42,next())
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

/** Its place, the largest shell for which the water is wide enough, and how many people live around it, from 0 to 1. */
type Raft=readonly [x:number,z:number,limit:number,crowd:number]
type Place=readonly [x:number,z:number]
interface Block {readonly i:number;readonly k:number;readonly homes:number;/** Places in yards and parks, on land. Found when the first rocket goes up. */yards?:readonly Place[]}
/** A number for a square of the town, up to 4096 of them from the middle. */
const cell=(i:number,k:number)=>(i+4096)*8192+k+4096

export class Plan {
  private readonly blocks=new Map<number,Block>()
  private readonly corners=new Map<number,Place|undefined>()
  private readonly stands=new Map<number,Place|undefined>()
  private readonly bays=new Map<number,Raft|undefined>()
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
    // The first ones are in streets where there are any, so that a street full of houses has some of its own above it.
    const streets=Array.from({length:STREETS},()=>this.ground.street?.((i+.5)*BLOCK,(k+.5)*BLOCK,next())).filter(place=>place!==undefined)
    return block.yards=[...streets,...Array.from({length:2},()=>[(i+next())*BLOCK,(k+next())*BLOCK] as const)].filter(([x,z])=>!this.ground.water(x,z))
  }
  /** The raft of a bay: a place with water all round it, and people on a shore who look. The wider the water, the greater its shells. */
  private raft(i:number,k:number){
    const key=cell(i,k)
    if(this.bays.has(key))return this.bays.get(key)
    const {ground}=this,next=random(hash(i,k,5)),ring=(x:number,z:number,far:number)=>Array.from({length:12},(_,n)=>[x+Math.cos(n*Math.PI/6)*far,z+Math.sin(n*Math.PI/6)*far] as const)
    let found:Raft|undefined,unknown=false
    // First look for a place that is wide enough for the greatest.
    for(let n=0;n<24&&!found;n++){
      const x=(i+next())*BAY,z=(k+next())*BAY,wide=n<14,far=wide?170:80
      if(!ground.water(x,z)||!ring(x,z,far).every(p=>ground.water(...p)))continue
      // Lamps over the water stand on a bridge.
      if(wide&&[[x,z] as const,...ring(x,z,far)].some(p=>ground.homes(...p)))continue
      const homes=[250,500,900,1300].flatMap(far=>ring(x,z,far).map(p=>ground.homes(...p)))
      unknown||=homes.includes(undefined)
      if(homes.filter(h=>(h??0)>.1).length>=5)found=[x,z,wide?300:125,clamp(homes.reduce<number>((sum,h)=>sum+(h??0),0)/20,0,1)]
    }
    if(!unknown)this.bays.set(key,found)
    return found
  }

  /** Look for the rafts around a place, one bay at a call, so that midnight itself has nothing to look for. */
  prepare(x:number,z:number,sea:number){
    for(let i=Math.floor((x-sea)/BAY);i<=(x+sea)/BAY;i++)for(let k=Math.floor((z-sea)/BAY);k<=(z+sea)/BAY;k++)if(!this.bays.has(cell(i,k))){this.raft(i,k);return}
  }

  /** All rockets that leave the ground from `from` until before `to`, within `reach` metres of a place, in the order in which they do.
   * `sea` is another reach for the great shells over the water, which are seen from afar. The same ones come out for every eye and every step of the clock. */
  launched(from:number,to:number,x:number,z:number,reach:number,sea=reach){
    const out:Rocket[]=[]
    if(to<=EARLY||from>GONE||to<=from)return out
    // Nothing competes with the gold.
    const quiet=(r:Rocket)=>r.burst>BREATH[0]&&r.burst<BREATH[3]&&!golden(r)&&first(hash(r.id,8))>breath(r.burst)
    const add=(r:Rocket)=>{if(r.at>=from&&r.at<to&&(r.x-x)**2+(r.z-z)**2<=(r.calibre<75?reach:r.calibre<140?Math.min(sea,Math.max(reach,LOW)):sea)**2)if(!quiet(r))out.push(r)}
    if(from<OVER+600){
      const wide=(reach+BLOCK)**2
      // A battery that burned before may still go on.
      const beats:(readonly [b:number,mean:number])[]=[],rows:(readonly [b:number,chance:number])[]=[]
      for(let b=Math.floor(from/BEAT);b*BEAT<to;b++)if(fullness((b+.5)*BEAT))beats.push([b,SINGLE*fullness((b+.5)*BEAT)])
      for(let b=Math.floor(from/BATTERY)-1;b*BATTERY<to;b++)if(fullness((b+.5)*BATTERY))rows.push([b,BATTERIES*fullness((b+.5)*BATTERY)])
      if(beats.length+rows.length)
        for(let i=Math.floor((x-reach)/BLOCK);i<=(x+reach)/BLOCK;i++)for(let k=Math.floor((z-reach)/BLOCK);k<=(z+reach)/BLOCK;k++){
          if(((i+.5)*BLOCK-x)**2+((k+.5)*BLOCK-z)**2>wide)continue
          const block=this.blockAt(i,k),{homes}=block
          if(homes<=.02)continue
          for(const [b,mean] of beats)this.singles(block,b,mean*homes,from,to,add)
          for(const [b,chance] of rows)for(let n=0;n<2;n++)this.battery(block,b,n,chance*homes,from,to,add)
        }
    }
    if(from<OVER&&to>EARLY)for(let i=Math.floor((x-reach)/QUARTER);i<=(x+reach)/QUARTER;i++)for(let k=Math.floor((z-reach)/QUARTER);k<=(z+reach)/QUARTER;k++)this.neighbours(i,k,from,to,add)
    if(from<900&&to>-ACT)for(let i=Math.floor((x-sea)/BAY);i<=(x+sea)/BAY;i++)for(let k=Math.floor((z-sea)/BAY);k<=(z+sea)/BAY;k++)this.show(i,k,from,to,x,z,sea,add)
    if(from<GOLD.from&&to>GOLD.from-10)this.gold(from,to,x,z,sea,add)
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

  private battery(block:Block,b:number,which:number,chance:number,from:number,to:number,add:(r:Rocket)=>void){
    const id=hash(this.night,block.i,block.k,b,2+which*4)
    if(first(id)>=chance)return
    const next=random(id)
    next()
    const start=(b+next())*BATTERY,shots=8+Math.floor(next()*18),every=mix(.45,1.3,next())
    if(start>=to||start+shots*every+.1<from)return
    const yards=this.yardsOf(block)
    if(!yards.length)return
    // A box of shots needs a firm and open place.
    const [x,z]=yards[Math.floor(next()*Math.min(STREETS,yards.length))],kind=pick(SHOTS,next()),salt=pick(LIT,next()),second=pick(LIT,next()),fan=next()*Math.PI,wide=next()<.5?.42:.1
    for(let n=0;n<shots;n++){
      // A fan goes from side to side. The last five go at once.
      const begun=start+Math.min(n,shots-5)*every
      if(begun-start>=BATTERY||begun>=to||begun+.06<from)continue
      const own=hash(id,n),roll=random(own),side=wide*Math.sin(n*1.1),up=mix(30,54,roll()),tint=n%2?second:salt
      add(made({id:own,at:begun+roll()*.06,x:x+n%5*.12,z},kind,20,tint,salt,up,mix(12,22,roll()),Math.abs(side),side<0?fan+Math.PI:fan,.55+up/44,roll()))
    }
  }

  /** The place in a street where the people of a quarter meet. */
  private corner(i:number,k:number){
    const key=cell(i,k)
    if(this.corners.has(key))return this.corners.get(key)
    const {ground}=this,next=random(hash(i,k,6)),x=(i+.5)*QUARTER,z=(k+.5)*QUARTER,homes=ground.homes(x,z)
    let found:Place|undefined
    for(let n=0;n<6&&!found&&(homes??0)>.3;n++){
      const a=x+(next()-.5)*QUARTER,b=z+(next()-.5)*QUARTER,place=ground.street?ground.street(a,b,next()):[a,b] as const
      if(place&&!ground.water(...place))found=place
    }
    if(homes!==undefined)this.corners.set(key,found)
    return found
  }
  /** Shells of 50 to 70 mm from boxes in the middle of a street, one after another, that open wide above the roofs. */
  private neighbours(i:number,k:number,from:number,to:number,add:(r:Rocket)=>void){
    let place:Place|undefined
    for(let b=Math.floor(from/BATTERY)-1;b*BATTERY<to;b++){
      const id=hash(this.night,i,k,b,7)
      if(first(id)>=.95*fullness((b+.5)*BATTERY)**1.5)continue
      place??=this.corner(i,k)
      if(!place)return
      const next=random(id)
      next()
      const every=mix(1.1,2,next()),salt=pick(LIT,next()),other=pick(LIT,next())
      for(let n=0;(n+1)*every<BATTERY;n++){
        const own=hash(id,n),at=b*BATTERY+(n+first(own)*.8)*every
        if(at<from||at>=to)continue
        const roll=random(own)
        roll()
        const calibre=mix(50,70,roll()),up=mix(72,118,(calibre-50)/20*.6+roll()*.4)
        add(made({id:own,at,x:place[0]+n%5*.4,z:place[1]},pick(LOWER,roll()),calibre,n%3?n%3>1?other:salt:pick(LIT,roll()),pick(LIT,roll()),up,mix(50,90,(calibre-50)/20),roll()*.1,roll()*Math.PI*2,.86*Math.sqrt(2*up/9.81),roll()))
      }
    }
  }

  private show(i:number,k:number,from:number,to:number,x:number,z:number,reach:number,add:(r:Rocket)=>void){
    const raft=this.raft(i,k)
    if(!raft||(raft[0]-x)**2+(raft[1]-z)**2>(reach+100)**2)return
    const [mx,mz,room,crowd]=raft,town=crowd>=TOWN,limit=town?Math.max(room,250):room,wide=limit>200
    // The last shell of an act leaves before the next act is over.
    for(let b=Math.max(0,Math.floor((from+RISE)/ACT)-1);b*ACT-RISE<to;b++){
      const id=hash(this.night,i,k,b,4),next=random(id)
      if(next()>=.95*fullness((b+.5)*ACT))continue
      const largest=Math.min(limit,pick([200,250,300,300],next())),salt=pick(LIT,next()),other=pick(LIT,next()),way=next()*Math.PI,low=next()
      const send=(n:number,after:number,make:(start:Start,roll:()=>number)=>Rocket)=>{
        const begun=b*ACT-RISE+after,own=hash(id,n)
        if(begun<to&&begun>=from)add(make({id:own,at:begun,x:mx,z:mz},random(own)))
      }
      const beside=(start:Start,along:number)=>({...start,x:mx+Math.cos(way)*along,z:mz+Math.sin(way)*along})
      // Great ones, high above all others. Each opens at a time, a height and in a colour of its own.
      const great=town?(b*ACT<WALL?18:9):6
      for(let n=0;n<great;n++){
        // The first act has a willow, as high as the water allows. It hangs there long after the others.
        const willow=town&&!b&&n===7+id%5
        send(100+n,(n+first(hash(id,n,1))*.65)*ACT/great,(start,roll)=>shell(beside(start,(roll()-.5)*(town?260:60)),willow?limit:largest*mix(town?.5:.78,1,roll()),willow?'willow':pick(SHELLS,roll()),n%2?other:salt,pick(LIT,roll()),roll))
      }
      // The first act closes with a crown: three of the greatest, one after another, higher and wider than all before.
      if(town&&!b)for(let n=0;n<3;n++)
        send(140+n,CROWN+n*NEXT+first(id)*.5,(start,roll)=>shell(beside(start,(n-1)*(120+roll()*30)),mix(302,322,roll()),n>1?'willow':n?'chrysanthemum':'peony',n?other:salt,'titanium',roll))
      // Smaller ones to all sides under them. The more people look, the more there are.
      for(let n=0;n<15+Math.round(13*crowd);n++)send(10+n,first(hash(id,n,2))*ACT,(start,roll)=>shell(beside(start,(roll()*2-1)*(wide?165:70)),mix(75,wide?200:115,roll()),pick(LOWER,roll()),n%3?n%2?salt:other:pick(LIT,roll()),n%2?other:salt,roll))
      // And low over the water a fan of comets, or strobes that hang there.
      if(low<.45)for(let n=0;n<9;n++)send(50+n,2+low*8+Math.abs(n-4)*.09,(start,roll)=>made(start,'comet',75,n%2?salt:other,salt,mix(76,96,1-Math.abs(n-4)/4),40,Math.abs(n-4)*.2,n<4?way+Math.PI:way,3.1,roll()))
      else if(low<.8)for(let n=0;n<6;n++)send(50+n,3+n*.5,(start,roll)=>shell(beside(start,(n-2.5)*(wide?48:22)),75,'strobe','titanium','titanium',roll))
    }
  }

  /** The place of a field for the gold: open water that people look at, or a street or a park among them. */
  private stand(i:number,k:number):Place|undefined{
    const key=cell(i,k)
    if(this.stands.has(key))return this.stands.get(key)
    const {ground}=this,next=random(hash(i,k,10)),ring=(x:number,z:number,far:number)=>Array.from({length:8},(_,n)=>[x+Math.cos(n*Math.PI/4)*far,z+Math.sin(n*Math.PI/4)*far] as const)
    let found:Place|undefined,unknown=false
    for(let n=0;n<8&&!found;n++){
      const x=(i+.2+next()*.6)*FIELD,z=(k+.2+next()*.6)*FIELD,homes=ground.homes(x,z)
      unknown||=homes===undefined
      // Lamps over the water stand on a bridge.
      if(ground.water(x,z)?!homes&&ring(x,z,80).every(p=>ground.water(...p))&&[500,900].some(far=>ring(x,z,far).some(p=>(ground.homes(...p)??0)>.12)):(homes??0)>.12)found=[x,z]
    }
    if(!unknown)this.stands.set(key,found)
    return found
  }
  private gold(from:number,to:number,x:number,z:number,reach:number,add:(r:Rocket)=>void){
    for(let i=Math.floor((x-reach)/FIELD);i<=(x+reach)/FIELD;i++)for(let k=Math.floor((z-reach)/FIELD);k<=(z+reach)/FIELD;k++){
      const id=hash(this.night,i,k,11),next=random(id),place=this.stand(i,k)
      if(!place)continue
      // Highest over the open water, where nothing stands under them.
      const up=this.ground.water(...place)?mix(325,370,next()):mix(240,315,next()),rise=.86*Math.sqrt(2*up/9.81)
      // No two fields side by side share a moment.
      const at=GOLD.from+(mod(i+3*k,GOLD.moments)+next()*.3)*GOLD.apart-rise
      if(at<from||at>=to)continue
      add({...made({id,at,x:place[0],z:place[1]},'willow',GOLD.calibre,'charcoal','charcoal',up,mix(310,350,next()),next()*.03,next()*Math.PI*2,rise,next()),burn:mix(6.4,7,next())})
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
