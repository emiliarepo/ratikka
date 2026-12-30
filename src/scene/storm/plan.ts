import {clamp,mix,smooth} from '../../core/route.js'
import {random} from '../../core/random.js'
import type {Gloom,Storm,Strike} from '../../core/storm.js'

/* One thunderstorm in time and space. The sky, the light, the wind, the rain, the lamps, the thunder and the people all read it, and nothing else
 * decides when anything of it happens. Metres of the city, with x to the east and z to the south, and seconds since it began. */

/** Metres a second at which it crosses the city. */
export const SPEED=19
/** Metres that its edge is away when it begins, so that the edge is overhead some four minutes later. */
const FROM=4300
/** The edge is a wide bow. This is its radius in metres. */
export const BOW=16000
/** Metres behind the edge at which the first heavy drops fall, the wall of water stands, and the rain begins to ease. */
export const DROPS=90,WALL=420,EASES=1700
/** Metres from edge to edge where it passes over the place it was aimed at. */
const DEEP=3300
/** Metres before the edge at which the gust front runs, and over which it dies down again. */
export const GUST=620,BLOWS=1700
/** How far its back edge is turned towards the sun, so that the light comes in under the cloud and the last rain stands opposite. */
const TURNED=42*Math.PI/180
/** The way it comes, from the way to the sun: its edge passes beside the sun, and the houses before it stay lit. */
const BESIDE=97*Math.PI/180
/** Metres to the flat base of the cloud. */
export const BASE=560
/** Seconds for which a strike shines: one smooth rise and one smooth fall. Real lightning flickers, and this never does. */
export const RISE=.16,FALL=.62
/** Seconds between two strikes that light the street, and between any two at all. */
export const APART=12,GLOWS=2.6
/** The most of its light that one keeps which stays inside the cloud. */
export const FAINTEST=.3
/** Metres a second at which thunder travels through warm air. */
export const SOUND=340
/** Seconds that somebody remembers a strike. */
const SEEN=3
/** Seconds after which all of it is over, sun and steam included, and those before that in which the last of the cloud sinks away. */
export const LENGTH=860,SINKS=230
/** Metres across a district whose lamps dip together, and seconds for which they do. */
const DISTRICT=420,DIP=1.1

/** The light of one strike `age` seconds after it began. */
export const shine=(age:number)=>age<=0||age>=RISE+FALL?0:age<RISE?smooth(age/RISE):1-smooth((age-RISE)/FALL)

type Spot=Readonly<{x:number;z:number}>
interface Planned {at:number;behind:number;aside:number;power:number;great:boolean;dips:boolean}
/** One straight piece of a channel. `share` is how bright it is: 1 on the way to the ground and less on each branch. */
export interface Piece {x0:number;y0:number;z0:number;x1:number;y1:number;z1:number;share:number}

export class StormPlan {
  /** The way it moves, as a unit vector. */
  readonly way:Spot
  /** The way from its back edge into the cloud. */
  readonly inward:Spot
  readonly aside:Spot
  private readonly planned:Planned[]=[]
  private readonly struck:Strike[]=[]
  private readonly dips:{at:number;x:number;z:number}[]=[]
  private readonly channels=new Map<number,readonly Piece[]>()
  /** `aim` is the place over which it passes, and `sun` the way to the sun, where y is up. */
  constructor(readonly aim:Spot,private readonly sun:Readonly<{x:number;y:number;z:number}>,readonly seed=1){
    const roll=random(seed*7919+13),flat=Math.hypot(sun.x,sun.z)||1,sx=sun.x/flat,sz=sun.z/flat
    // Of the two ways past the sun, more storms come over the sea.
    const hand=roll()<.75?1:-1,turn=(x:number,z:number,by:number)=>({x:x*Math.cos(by)-z*Math.sin(by),z:x*Math.sin(by)+z*Math.cos(by)})
    // In the evening the sun is in the west, and a quarter turn to its left is the south.
    const from=turn(sx,sz,-hand*BESIDE)
    this.way={x:-from.x,z:-from.z}
    this.inward=turn(this.way.x,this.way.z,-hand*TURNED)
    if(this.inward.x*sx+this.inward.z*sz>this.way.x*sx+this.way.z*sz)this.inward=turn(this.way.x,this.way.z,hand*TURNED)
    this.aside={x:-this.way.z,z:this.way.x}
    this.strikes(roll)
  }
  private strikes(roll:()=>number){
    const over=FROM/SPEED,last=over+(DEEP+1500)/SPEED
    let great=over-95,count=0
    // The charge is highest where the water is thickest.
    for(let t=over-150;t<last;t+=GLOWS+roll()*4.6){
      const busy=smooth((t-over+150)/170)*(1-smooth((t-over-150)/110)),due=t>=great&&t<over+230
      if(!due&&roll()>.35+.6*busy)continue
      const near=1-smooth(Math.abs(t-over-42)/75)
      if(due){
        // Far off while the edge is far, right beside the street under the wall of water, and far again.
        const behind=mix(1900,900,near)*(.75+.5*roll()),aside=(roll()<.5?-1:1)*mix(1500,240,near)*(.5+roll())
        this.planned.push({at:t,behind,aside,power:.75+.25*roll(),great:true,dips:false})
        great=t+APART+roll()*11
        count++
        t+=1.6
      }else this.planned.push({at:t,behind:500+roll()*2600,aside:(roll()-.5)*5200,power:FAINTEST*(.4+.6*roll()),great:false,dips:false})
    }
    // One storm in four puts out the lamps of a district for a moment.
    if(roll()<.25&&count>3){
      const all=this.planned.filter(({great,at})=>great&&at>over+30)
      if(all.length)all[Math.floor(roll()*all.length)].dips=true
    }
  }
  /** Metres from the edge to a place: above zero it is under the cloud. */
  behind(t:number,x:number,z:number){
    const u=x-this.aim.x,v=z-this.aim.z,c=u*this.aside.x+v*this.aside.z
    return SPEED*t-FROM-(u*this.way.x+v*this.way.z)-c*c/(2*BOW)
  }
  /** Metres from a place to the back edge: above zero the cloud is still over it. */
  left(t:number,x:number,z:number){return (x-this.aim.x)*this.inward.x+(z-this.aim.z)*this.inward.z-this.tail(t)}
  /** Where the back edge stands along `inward`, from the place that the storm was aimed at. */
  tail(t:number){return (SPEED*t-FROM-DEEP)*(this.way.x*this.inward.x+this.way.z*this.inward.z)}
  /** Where the edge stands along its way. */
  lead(t:number){return SPEED*t-FROM}
  /** How far the cloud has grown over the horizon, from 0 to 1. */
  grown(t:number){return smooth(t/75)*(1-smooth((t-LENGTH+SINKS)/SINKS))}
  /** How strong the rainbow is: the sun has to come in below the cloud while the rain still hangs opposite. */
  bow(t:number,x:number,z:number){return (1-smooth((this.left(t,x,z)-this.under+200)/330))*this.grown(t)}
  /** Metres before the back edge at which the low sun already shines in below the base. */
  get under(){
    const {x,y,z}=this.sun,flat=Math.hypot(x,z)||1
    return Math.min(2400,BASE*flat/Math.max(.09,y))*Math.max(.2,-(x*this.inward.x+z*this.inward.z)/flat)
  }
  /** The share of the sun that reaches a place, from 0 to 1. */
  sunny(t:number,x:number,z:number){return Math.max(1-smooth((this.behind(t,x,z)+260)/330),1-smooth((this.left(t,x,z)-this.under+200)/330))}
  rain(t:number,x:number,z:number){
    const b=this.behind(t,x,z),left=this.left(t,x,z)
    if(b<DROPS||left<0)return 0
    // Heavy single drops, then a wall, then a rain like others, which thins out into the light.
    return (.07*smooth((b-DROPS)/60)+1.93*smooth((b-WALL)/170)-1.15*smooth((b-EASES)/800))*smooth(left/900)
  }
  rainIn(t:number,x:number,z:number){
    const b=this.behind(t,x,z)
    return b<DROPS?(DROPS-b)/SPEED:this.left(t,x,z)>0?(DROPS-b)/SPEED:Infinity
  }
  /** Strength and way of the wind. The air stands still first, then the cold air of the storm runs ahead of it along the ground. */
  wind(t:number,x:number,z:number){
    const b=this.behind(t,x,z),out=smooth((b+GUST)/90),still=smooth(t/60)*(1-out),after=smooth((b-DEEP)/900)
    const puff=.5+.5*Math.sin(t*.83+1.9*Math.sin(t*.31)+(x+z)*.006),peak=out*(1-smooth((b+GUST-300)/BLOWS))
    return {x:this.way.x,z:this.way.z,strength:mix(mix(.42-.3*still,.86+.34*puff*(1-after),out)+.5*peak,.34,after),share:Math.max(out*(1-after),still)}
  }
  /** Birds fall silent as the air stands still, and sing again when the sun is back. */
  hushed(t:number,x:number,z:number){return t>40&&this.behind(t,x,z)>-2600&&!(this.behind(t,x,z)>WALL&&this.sunny(t,x,z)>.6)}
  /** What the light of the street gets at a place. */
  gloom(t:number,x:number,z:number):Gloom{
    const b=this.behind(t,x,z),left=this.left(t,x,z),sunny=this.sunny(t,x,z),wet=smooth((b-WALL)/200)
    return {
      gloom:smooth((b+350)/800)*smooth((left+150)/1500),
      pour:clamp(this.rain(t,x,z)-1,0,1),
      steam:wet*sunny*smooth((this.under-left)/700)*(1-smooth((t-(FROM+DEEP)/SPEED-70)/130)),
    }
  }
  /** Fixes the place of every strike whose time has come. They keep their distance from `eye`, as the storm does not know where the tram is going. */
  strike(t:number,eye:Spot){
    while(this.planned.length&&this.planned[0].at<=t){
      const {at,behind,aside,power,great,dips}=this.planned.shift()!
      const id=this.struck.length,b=this.behind(at,eye.x,eye.z),ahead=clamp(b-behind,-6500,2600),{way}=this
      const x=eye.x+way.x*ahead+this.aside.x*aside,z=eye.z+way.z*ahead+this.aside.z*aside
      this.struck.push({id,at,x,z,top:BASE+160+(great?120:900)*power,power,great})
      // The lamps that go down are where the eye can see them, between it and the strike.
      if(dips){const k=Math.min(.5,520/Math.max(1,Math.hypot(x-eye.x,z-eye.z)));this.dips.push({at:at+.12,x:mix(eye.x,x,k),z:mix(eye.z,z,k)})}
    }
  }
  /** All strikes so far, the last one last. */
  get strikesSoFar():readonly Strike[]{return this.struck}
  /** When the great strikes and the faint ones come, for whoever checks that they keep their distance. */
  get times():readonly {at:number;great:boolean;power:number}[]{return [...this.struck,...this.planned]}
  /** The dip of the lamps that is on now: its middle, metres across, and the share of the current that is gone. */
  dip(t:number){
    for(const {at,x,z} of this.dips){
      const age=t-at
      if(age>0&&age<DIP)return {x,z,reach:DISTRICT,lost:.82*Math.sin(age/DIP*Math.PI)**2}
    }
  }
  mains(t:number,x:number,z:number){
    const dip=this.dip(t)
    return dip?1-dip.lost*(1-smooth((Math.hypot(x-dip.x,z-dip.z)/dip.reach-.7)/.3)):1
  }
  /** The channel of a great strike, from the cloud to the ground, with its branches. The picture draws these pieces, and the thunder is made of them. */
  channel(strike:Strike,ground=0):readonly Piece[]{
    let known=this.channels.get(strike.id)
    if(known)return known
    const roll=random(this.seed*104729+strike.id*31+7),out:Piece[]=[],{top}=strike
    const grow=(x:number,y:number,z:number,u:number,v:number,down:number,share:number,end:number,depth:number)=>{
      let a=u,b=v
      for(let n=0;n<90&&y>end;n++){
        // Every step has a will of its own, and the way as a whole keeps to its slope.
        const step=(12+30*roll()**2)*(depth?.8:1)
        a+=(u-a)*.35+(roll()-.5)*1.25
        b+=(v-b)*.35+(roll()-.5)*1.25
        const nx=x+a*step,nz=z+b*step,ny=Math.max(end,y-down*step*(.55+.7*roll()))
        const fade=depth?1-n/26:1
        if(fade<=.05)return
        out.push({x0:x,y0:y,z0:z,x1:nx,y1:ny,z1:nz,share:share*fade})
        x=nx;y=ny;z=nz
        if(depth<2&&y<top-60&&y>end+70&&roll()<(depth?.07:.17)){
          const side=roll()*2*Math.PI
          grow(x,y,z,Math.cos(side)*(.7+.7*roll()),Math.sin(side)*(.7+.7*roll()),.55+.35*roll(),share*(.2+.28*roll()),Math.max(end,y-90-roll()*260),depth+1)
        }
      }
    }
    // It leans on its way down and ends at the place itself.
    const lean=(roll()-.5)*260,over=(roll()-.5)*260,main=out.length
    grow(strike.x+lean,top,strike.z+over,-lean/top,-over/top,1,1,ground,0)
    // Pull it over that place, the more the lower.
    let foot=out[main]
    for(const piece of out)if(piece.share===1)foot=piece
    const dx=strike.x-foot.x1,dz=strike.z-foot.z1,shift=(y:number)=>clamp((top-y)/(top-ground),0,1)
    for(const p of out){const a=shift(p.y0),b=shift(p.y1);p.x0+=dx*a;p.z0+=dz*a;p.x1+=dx*b;p.z1+=dz*b}
    this.channels.set(strike.id,known=out)
    return known
  }
  /** What the town gets to know at a time. */
  news(t:number):Storm{
    const last=this.struck.findLast(({great})=>great)
    return {t,strike:last&&t-last.at<SEEN?last:undefined,rainIn:(x,z)=>this.rainIn(t,x,z),rain:(x,z)=>this.rain(t,x,z),
      wind:(x,z)=>this.wind(t,x,z),mains:(x,z)=>this.mains(t,x,z)}
  }
}

/** One warm summer afternoon in this many has a storm, and it begins this many seconds into the ride. */
const CHANCE=1/14,AFTER=[150,900] as const
/** The sun has to stand between these heights, as the sine of its angle, from the first sight of the cloud to the rainbow. */
const LOW=.1,HIGH=.66
export interface When {hour:number;season:string;weather:string;/** The game follows the real weather, which nobody invents. */live:boolean;sun:Readonly<{x:number;y:number;z:number}>}
/** Whether this ride has a storm, and when. */
export class StormLots {
  /** Checks and films choose it themselves: the second of the storm at which the ride begins, or none at all. */
  fixed?:number|false
  private drawn?:number|false
  private begun=false
  constructor(private readonly roll:()=>number=Math.random){}
  reset(){this.drawn=undefined;this.begun=false}
  /** Is this the air in which one can grow? */
  static warm({hour,season,weather,live,sun}:When){return season==='summer'&&!live&&(weather==='clear'||weather==='clouds')&&hour>12&&sun.y>LOW&&sun.y<HIGH}
  /** The time of the storm after `ridden` seconds of a ride, or undefined before it. */
  at(ridden:number,when:When){
    if(this.fixed!==undefined)return this.fixed===false?undefined:this.fixed+ridden
    this.drawn??=this.roll()<CHANCE?mix(AFTER[0],AFTER[1],this.roll()):false
    if(this.drawn===false||ridden<this.drawn)return
    // Whoever has another season or weather by then has none, and it does not come later either.
    if(!this.begun&&!(this.begun=StormLots.warm(when)))return this.end()
    return ridden-this.drawn
  }
  /** The player has chosen another sky. */
  end():undefined{this.drawn=false}
  get seed(){return this.fixed===undefined?Math.floor(this.roll()*1e5)+1:4}
}
