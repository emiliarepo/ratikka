import type {Season} from './atlas.js'

// How many leaves there are in a season. Without Three, because the workers load it.

/** The share of its leaves that a grown tree has in a season, and how large they are. */
export const FULL:Record<Season,readonly [share:number,size:number]>={spring:[.8,.72],summer:[1,1],autumn:[.62,1],winter:[0,1]}
/** In autumn the top of a crown is bare first: how many times its share of leaves a tree still has low down and at the top, and between which heights. */
export const BARE_TOP={low:1.35,high:.1,from:.4,to:.98} as const
export function fullness(season:Season,height:number){
  if(season!=='autumn')return FULL[season][0]
  const {low,high,from,to}=BARE_TOP,t=Math.max(0,Math.min(1,(height-from)/(to-from)))
  return FULL.autumn[0]*(low+(high-low)*t*t*(3-2*t))
}
