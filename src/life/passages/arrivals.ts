import type {Point} from '../../stations/parts/platforms/frame.js'

/** People who have walked out of the part of the station that moved them so far. A passage there takes them on. */
interface Arrival {id:number;at:Point}
const waiting:Arrival[]=[]
export const arrivals={
  add(id:number,at:Point){
    waiting.push({id,at})
    if(waiting.length>12)waiting.shift()
  },
  take(centre:Point,reach:number){
    const mine=waiting.filter(({at})=>Math.hypot(at[0]-centre[0],at[2]-centre[2])<reach)
    waiting.length=0
    return mine
  }
}
