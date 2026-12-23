import type {SkyTime} from './weather.js'

/** Seconds of rain that soak a dry street, and seconds that a soaked one takes to dry on a dull, calm day. */
const SOAK=120,DRY=840
/** Longer than this between two moments is a jump, not a wait. */
const JUMP=600

type Sky=Pick<SkyTime,'weather'|'wet'|'turning'>
/** How hard it rains or snows, from 0 to 1. */
export const falling=({weather,turning}:Sky)=>weather==='rain'||weather==='snow'?turning?.fall??1:0
/** How hard it rains, from 0 to 1. */
export const rainfall=(sky:Sky)=>sky.weather==='rain'?falling(sky):0
/** How wet the street is, from 0 to 1. Without a history it is wet while it rains. */
export const wetness=({weather,wet}:Sky)=>wet??(weather==='rain'?1:0)

/**
 * Remembers the rain, so that a street stays wet for a while after it.
 *
 * One number is enough. The shaders let the thin film go first, and the puddles
 * draw back to their deepest parts as it falls.
 */
export function createWetness(){
  let level:number|undefined
  const street={
    /** How wet a trip starts, when it has rained in Helsinki just before it. */
    before:()=>0,
    /** `sun` and `wind` run from 0 to 1. */
    step(seconds:number,{weather,turning,sun=0,wind=0}:Pick<SkyTime,'weather'|'turning'|'wind'>&{sun?:number}){
      const rain=rainfall({weather,turning})
      if(level===undefined)return level=rain?1:street.before()
      if(!(seconds>=0&&seconds<JUMP))return level=rain?1:0
      return level=rain?Math.min(1,level+seconds*rain/SOAK):Math.max(0,level-seconds*(1+1.4*sun+.6*wind)/DRY)
    },
    /** The next moment starts as wet as its weather. */
    reset(){level=undefined}
  }
  return street
}
