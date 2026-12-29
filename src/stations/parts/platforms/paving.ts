import {contains} from '../../../core/triangles.js'
import type {Station} from './frame.js'

/** Metres of ground above or below a platform that belong to it: slabs hide what lies in them, and blades reach half a metre. */
const ABOVE=.3,BELOW=1

/** The platform laid over the ground at a place. Its floor is where it is drawn, which can be lower than the map says,
 * so ask with the stations as they are now. */
export function platformOver(stations:readonly Station[],x:number,z:number,y:number){
  for(const {id,platform,platforms=[platform]} of stations)for(const rim of platforms){
    const deck=rim[0]?.[1]
    if(deck>y-ABOVE&&deck<y+BELOW&&contains(x,z,rim,2))return {y:Math.max(deck,y),id:'platform '+id}
  }
  return null
}
