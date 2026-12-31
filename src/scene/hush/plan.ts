import {clamp,mix,smooth} from '../../core/route.js'
import {random} from '../../core/random.js'
import {GRID} from '../../render/mains.js'

/** Rings of districts around the place where it begins: how many, and how far out. The outermost reach to the horizon. */
const RINGS=[[1,0],[6,330],[8,820],[9,1900]] as const
/** The trams lose their wire first. So many seconds later the first district goes dark, and the last one so many after that. */
const WIRE=3,GOES=15
/** How long it is dark, and how long the light takes to come back. */
const DARK=[40,55] as const,COMES=17
/** Seconds in which a lamp goes out, and in which it comes back. */
const OUT=.14,BACK=.7
/** Seconds in which an eye gets most of the way to the dark, and back to the light. */
const OPENS=4.5,CLOSES=.8
/** Seconds after which nothing of it is left. */
const REST=12

export interface District {readonly x:number;readonly z:number;/** Seconds at which it goes dark, and at which its light is back. */readonly off:number;readonly on:number;/** Its share of the glow over the eye. */readonly share:number}

/** The night when the mains fail. All of it follows from the place, the way that the darkness comes from and a number, and nothing is kept between two
 * moments. */
export class HushPlan {
  readonly districts:readonly District[]
  /** Seconds at which the wire is dead and at which it is live again. */
  readonly wire:readonly [from:number,to:number]
  readonly end:number
  constructor(at:{x:number;z:number},/** Radians. */from:number,readonly seed:number){
    const roll=random(seed),dark=mix(...DARK,roll()),places:{x:number;z:number;away:number;far:number}[]=[]
    for(const [many,far] of RINGS){
      const turn=roll()*2*Math.PI
      for(let i=0;i<many;i++){
        const way=turn+(i+(roll()-.5)*.5)/many*2*Math.PI,d=far*mix(.85,1.15,roll()),x=Math.cos(way)*d,z=Math.sin(way)*d
        places.push({x:at.x+x,z:at.z+z,away:x*Math.cos(from)+z*Math.sin(from),far})
      }
    }
    // The one farthest that way is the first, and they go one at a time.
    const order=[...places].sort((a,b)=>b.away-a.away),last=order.length-1
    const beat=(i:number,long:number)=>clamp((i+(roll()-.5)*.8)/last,0,1)*long
    this.districts=order.map(({x,z,far},i)=>({x,z,off:WIRE+beat(i,GOES),on:WIRE+GOES+dark+beat(i,COMES),share:far>1500?.5:far>500?.8:1}))
    // The substation for the wire is the last to be switched on.
    this.end=WIRE+GOES+dark+COMES
    this.wire=[0,this.end+1.5]
    this.end+=REST
  }
  /** What is left of the current of a district. */
  power({off,on}:District,t:number){return t<off?1:t<on?1-smooth((t-off)/OUT):smooth((t-on)/BACK)}
  /** The district of a place. The shader of `src/render/mains.ts` finds the same one. */
  district(x:number,z:number){
    let least=Infinity,found=this.districts[0]
    for(const one of this.districts){
      const dx=x-one.x,dz=z-one.z,far=Math.max(Math.abs(dx*GRID[0]+dz*GRID[1]),Math.abs(dz*GRID[0]-dx*GRID[1]))
      if(far<least){least=far;found=one}
    }
    return found
  }
  mains(t:number,x:number,z:number){return this.power(this.district(x,z),t)}
  /** What is left of the current in the wire. */
  live(t:number){const [from,to]=this.wire;return t<to?1-smooth((t-from)/OUT):smooth((t-to)/BACK)}
  /** How far the glow of the city over the eye is gone. */
  gone(t:number){
    let sum=0,all=0
    for(const one of this.districts){sum+=one.share*(1-this.power(one,t));all+=one.share}
    return sum/all
  }
  /** How far the eye is used to the dark where it is. */
  eyes(t:number,x:number,z:number){
    const {off,on}=this.district(x,z),dark=(s:number)=>s<=0?0:1-Math.exp(-s/OPENS)
    return t<on?dark(t-off):dark(on-off)*Math.exp(-(t-on)/CLOSES)
  }
}

/** One clear winter night in fifteen has it, so many seconds into the ride. */
const CHANCE=1/15,AFTER=[180,900] as const
export interface When {season:string;weather:string;hour:number;/** Something else goes on. */busy:boolean}
/** Whether this ride has it, and when. */
export class HushLots {
  /** Checks and films choose it themselves: the second of it at which the ride begins, or none at all. */
  fixed?:number|false
  private drawn?:number|false
  private begun=false
  /** Never twice while the game is open. */
  private had=false
  private number=1
  constructor(private readonly roll:()=>number=Math.random){}
  reset(){this.drawn=undefined;this.begun=false}
  static dark({season,weather,hour}:When){return season==='winter'&&weather==='clear'&&(hour>21.5||hour<4.5)}
  /** Its time after `ridden` seconds of a ride, or undefined while there is none. */
  at(ridden:number,when:When){
    if(this.fixed!==undefined)return this.fixed===false?undefined:this.fixed+ridden
    this.drawn??=!this.had&&this.roll()<CHANCE?mix(...AFTER,this.roll()):false
    if(this.drawn===false||ridden<this.drawn)return
    if(!this.begun){
      if(!HushLots.dark(when)||when.busy)return this.end()
      this.begun=this.had=true
      this.number=Math.floor(this.roll()*1e5)+1
    }
    return ridden-this.drawn
  }
  end():undefined{this.drawn=false}
  get seed(){return this.fixed===undefined?this.number:4}
}
