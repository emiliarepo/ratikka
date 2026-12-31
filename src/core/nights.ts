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
export interface Aloft {
  /** The year whose moon and stars stand over a ride without a real date. */year:number
  /** How bright the northern lights are, from 0 to 1. */lights:number
  /** How far they have come from the north, up to 1 overhead. */near:number
  /** What they do. See `Display`. */fold:number;rays:number;crown:number;patches:number
  /** How bright the silver clouds are. */silver:number
  /** Seconds since the ride began, and the number of the night, from which all shapes follow. */age:number;seed:number
}
export interface Sky {season:string;/** 1 in a deep frost. */frost:number;/** 0 for January. Without one it is the middle of the season. */month?:number}
export interface Fixed {/** 0 for none, .5 for usual ones and 1 for a great night. */lights?:number;silver?:boolean;/** Seconds that they have been up when the ride begins. */age?:number;year?:number}

/** What the lights do at one moment. All but `lights` and `near` are shares from 0 to 1. */
export interface Display {lights:number;near:number;
  /** How deep the band folds. 0 is a quiet arc low in the north. */fold:number
  /** How far it breaks up into rays that run along it. */rays:number
  /** How far they stand round the zenith and meet there. */crown:number
  /** The pale patches that are left, and pulse slowly. */patches:number}
const wave=(at:number)=>.5+.5*Math.sin(at)
/** Seconds of the arc before it folds, and at which rays shoot up, the crown opens and closes again, the patches come and the last has gone. */
export const FOLDS=240,RAYS=305,CROWN=338,CLOSES=372,PATCHES=386,GONE=640,ROUND=700
const ramp=(at:number,from:number,to:number)=>smooth((at-from)/(to-from))
/** The lights of a night, over and over: an arc for minutes, folds, rays within seconds, for half a minute the whole sky, and patches that pulse and
 * go. On a usual night they stay in the north. */
export function outburst(age:number,seed:number,great:boolean):Display{
  const at=(age%ROUND+ROUND)%ROUND,ends=great?CLOSES:CROWN+8
  const fold=ramp(at,FOLDS,RAYS)*(1-ramp(at,ends,PATCHES+20)),rays=ramp(at,RAYS-6,RAYS+12)*(1-ramp(at,ends,ends+22)),crown=great?ramp(at,CROWN-6,CROWN+6)*(1-ramp(at,CLOSES-8,CLOSES+10)):0
  const patches=(great?1:.6)*ramp(at,PATCHES-12,PATCHES+30)*(1-ramp(at,GONE-120,GONE))
  // The arc breathes a little, and the more there is, the brighter it is.
  const calm=.46+.06*wave(at/31+seed),lights=mix(calm,.62,fold)+.38*rays-.14*ramp(at,ends+4,PATCHES+40)*(1-ramp(at,GONE-60,ROUND))
  return {lights:lights*(great?1:.85),near:great?.3*fold+.4*rays+.3*crown:.14*fold+.06*rays,fold,rays,crown,patches}
}

/** How far silver clouds stand out, by the sine of the height of the sun: not before it is three degrees down. */
export const silverShown=(sun:number)=>1-smooth((sun+.1)/.05)

const DARK:Display={lights:0,near:0,fold:0,rays:0,crown:0,patches:0}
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
    const {fixed}=this,seed=fixed?4:own.seed,age=this.age+(fixed?fixed.age??RAYS+20:0)
    const lit=season==='winter'&&(fixed?!!fixed.lights:own.lights<mix(LIGHTS,FROSTY,frost))
    const silver=season==='summer'&&month!==7&&(fixed?!!fixed.silver:own.silver<SILVER)
    const now=lit?outburst(age+(fixed?0:seed%FOLDS),seed,fixed?fixed.lights===1:own.great):DARK
    return {...now,silver:silver?1:0,year:fixed?.year??(fixed?USUAL:own.year),age,seed}
  }
}
