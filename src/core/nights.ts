import {mix,smooth} from './route.js'

/* What a night has high above the clouds. It is drawn once for each ride. */

/** One clear winter night in fifteen has northern lights, and one in five in a deep frost. */
export const LIGHTS=1/15,FROSTY=1/5
/** Of those nights one in four is great, and its lights climb to the zenith. */
const GREAT=1/4
/** Silver clouds shine in one clear night of June and July in six. */
export const SILVER=1/6
/** The years in which a ride without a real date can fall. In nineteen of them the moon goes through all its phases on any day. */
const YEARS=19
/** The year of checks and of the menu. On its winter evenings the moon stands in the south, and on winter nights in the south-west. */
export const USUAL=2031
/** Seconds of one rise and fall of the lights. */
const TIDE=210

export interface Aloft {
  /** The year whose moon and stars stand over a ride without a real date. */year:number
  /** How bright the northern lights are, from 0 to 1. */lights:number
  /** How far they have come from the north, up to 1 overhead. */near:number
  /** How bright the silver clouds are. */silver:number
  /** Seconds since the ride began, and the number of the night, from which all shapes follow. */age:number;seed:number
}
export interface Sky {season:string;/** 1 in a deep frost. */frost:number;/** 0 for January. Without one it is the middle of the season. */month?:number}
export interface Fixed {/** 0 for none, .5 for usual ones and 1 for a great night. */lights?:number;silver?:boolean;/** Seconds that they have been up when the ride begins. */age?:number;year?:number}

const wave=(at:number)=>.5+.5*Math.sin(at)
/** Rises and falls of the lights. Nothing in them is faster than a minute. */
export function tide(age:number,seed:number,great:boolean){
  const at=age/TIDE*Math.PI*2+seed
  const lights=mix(.5,1,wave(at)*.65+wave(at*2.7+1.3)*.35)
  // A great night begins like the others and then climbs.
  return {lights:lights*(great?1:.8),near:great?mix(.35,1,smooth((age-20)/150)*(.72+.28*wave(at*.8))):.12*wave(at*.7)}
}

/** How far silver clouds stand out, by the sine of the height of the sun: not before it is three degrees down. */
export const silverShown=(sun:number)=>1-smooth((sun+.1)/.05)

export class Nights {
  /** Checks and films choose it themselves. */
  fixed?:Fixed
  private drawn?:{lights:number;silver:number;great:boolean;year:number;seed:number}
  private age=0
  constructor(private readonly roll:()=>number=Math.random){}
  reset(){this.drawn=undefined;this.age=0}
  step(seconds:number,{season,frost,month}:Sky):Aloft{
    this.age+=seconds
    const own=this.drawn??={lights:this.roll(),silver:this.roll(),great:this.roll()<GREAT,year:2020+Math.floor(this.roll()*YEARS),seed:Math.floor(this.roll()*997)}
    const {fixed}=this,seed=fixed?4:own.seed,age=this.age+(fixed?fixed.age??170:0)
    const lit=season==='winter'&&(fixed?!!fixed.lights:own.lights<mix(LIGHTS,FROSTY,frost))
    const silver=season==='summer'&&month!==7&&(fixed?!!fixed.silver:own.silver<SILVER)
    const now=lit?tide(age,seed,fixed?fixed.lights===1:own.great):{lights:0,near:0}
    return {...now,silver:silver?1:0,year:fixed?.year??(fixed?USUAL:own.year),age,seed}
  }
}
