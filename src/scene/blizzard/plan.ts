import {mix,smooth} from '../../core/route.js'
import {random} from '../../core/random.js'

/* One snowstorm in time. The sky, the wind, the flakes, the depth of the snow, the cars, the plough and the ears all read it, and nothing else
 * decides when anything of it happens. Seconds since it began. */

/** The sky closes, the first flakes come and it snows its hardest, it eases until the last flakes fall, and the light opens up. */
const CLOSES=[0,60],BEGINS=[20,80],EASES=[360,450],OPENS=[430,560]
/** Seconds after which all of it is over but the snow. */
export const LENGTH=OPENS[1]
/** Seconds between the beginnings of two gusts, at least and at most, and seconds for which one blows. */
const APART=[7,17] as const,BLOWS=[5,10] as const
/** The share of them that hide everything for a moment. */
const HARDEST=.27
/** The share of storms in which the trams have stood still. */
const RESTS=.35

const ramp=(t:number,[from,to]:readonly number[])=>smooth((t-from)/(to-from))
/** The sum of `ramp` from the beginning to `t`. */
const sum=(t:number,[from,to]:readonly number[])=>{
  const long=to-from,x=Math.max(0,Math.min(1,(t-from)/long))
  return long*(x**3-x**4/2)+Math.max(0,t-to)
}

export class BlizzardPlan {
  /** The way it blows, one metre long, with x to the east and z to the south. Such storms come in from the open sea. */
  readonly way:Readonly<{x:number;z:number}>
  /** In some storms no tram has run for hours when the player comes, and the snow lies untouched. */
  readonly rests:boolean
  private readonly gusts:{at:number;long:number;hard:number}[]=[]
  constructor(readonly seed=1){
    const roll=random(seed*7919+29),from=Math.PI*.19+mix(-.75,.75,roll())
    this.way={x:-Math.cos(from),z:-Math.sin(from)}
    for(let t=20;t<LENGTH;t+=mix(...APART,roll()))this.gusts.push({at:t,long:mix(...BLOWS,roll()),hard:roll()<HARDEST?1:.45+.3*roll()})
    this.rests=random(seed*104729+7)()<RESTS
  }
  /** How hard it snows, from 0 to 1. */
  hard(t:number){return ramp(t,BEGINS)*(1-ramp(t,EASES))}
  /** How far the sky is that of the storm. */
  closed(t:number){return ramp(t,CLOSES)*(1-ramp(t,OPENS))}
  /** The share of its snow that lies, from 0 to 1. */
  laid(t:number){return (sum(t,BEGINS)-sum(t,EASES))/(sum(LENGTH,BEGINS)-sum(LENGTH,EASES))}
  /** The gust that blows now, from 0 to 1. Each comes up and dies down over seconds, so that none is a flash. */
  gust(t:number,clock=t){
    let most=0
    for(const {at,long,hard} of this.gusts){
      const x=(clock-at)/long
      if(x>0&&x<1)most=Math.max(most,hard*smooth(x/.4)*(1-smooth((x-.45)/.55)))
    }
    return most*this.closed(t)
  }
  /** Strength of the wind, where 1 is a fresh one. */
  wind(t:number,clock=t){return .55+this.closed(t)*(.55+.75*this.gust(t,clock))}
}

/** One winter ride in this many has a storm, one in so many while it snows, and it begins this many seconds into the ride. */
const CHANCE=1/12,SNOWING=1/4,AFTER=[60,480] as const
export interface When {season:string;weather:string;/** The game follows the real weather, which nobody invents. */live:boolean}
/** Whether this ride has a storm, and when. */
export class BlizzardLots {
  /** Checks and films choose it themselves: the second of the storm at which the ride begins, or none at all. */
  fixed?:number|false
  /** A film can let the snow gather this many times as fast. The gusts keep their pace. */
  hurry=1
  /** And whether the snow lies untouched. */
  rests?:boolean
  private drawn?:number|false
  private begun=false
  private number?:number
  constructor(private readonly roll:()=>number=Math.random){}
  reset(){this.drawn=this.number=undefined;this.begun=false}
  /** Is this the air in which one can come up? In the real Helsinki it has to snow already. */
  static cold({season,weather,live}:When){return season==='winter'&&(!live||weather==='snow')}
  /** The time of the storm after `ridden` seconds of a ride, or undefined before it. */
  at(ridden:number,when:When){
    if(this.fixed!==undefined)return this.fixed===false?undefined:this.fixed+ridden*this.hurry
    this.drawn??=this.roll()<(when.weather==='snow'?SNOWING:CHANCE)?mix(...AFTER,this.roll()):false
    if(this.drawn===false||ridden<this.drawn)return
    if(!this.begun&&!(this.begun=BlizzardLots.cold(when)))return this.end()
    return ridden-this.drawn
  }
  /** The player has chosen another sky or another season. */
  end():undefined{this.drawn=false}
  /** The number of this storm, from which everything in it follows. */
  get seed(){return this.fixed===undefined?this.number??=Math.floor(this.roll()*1e5)+1:4}
}
