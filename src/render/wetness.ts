import type {SkyTime} from './weather.js'

/** Seconds of rain that soak a dry street, and seconds that a soaked one takes to dry on a dull, calm day. */
const SOAK=120,DRY=840
/** Longer than this between two moments is a jump, not a wait. */
const JUMP=600

type Sky=Pick<SkyTime,'weather'|'wet'|'shower'>
/** How hard it rains, from 0 to 1. */
export const rainfall=({weather,shower}:Sky)=>shower?.fall??(weather==='rain'?1:0)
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
  return {
    /** `sun` and `wind` run from 0 to 1. */
    step(seconds:number,{weather,shower,sun=0,wind=0}:Pick<SkyTime,'weather'|'shower'|'wind'>&{sun?:number}){
      const rain=rainfall({weather,shower})
      if(level===undefined||!(seconds>=0&&seconds<JUMP))return level=rain?1:0
      return level=rain?Math.min(1,level+seconds*rain/SOAK):Math.max(0,level-seconds*(1+1.4*sun+.6*wind)/DRY)
    },
    /** The next moment starts as wet as its weather. */
    reset(){level=undefined}
  }
}
