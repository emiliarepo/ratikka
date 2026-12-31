import {heavy,parting,Trackbed,type Meeting} from '../core/trackbed.js'
import type {Routes} from '../core/route.js'
import type {RailSharing} from './sharing/index.js'
import {switches,type Mapped} from './switches.js'

/** Metres within which our own lines and the map mean the same switch. */
const ALIKE=30

/** The bed of every route, made when a car first runs on it. Points lie where another route leaves the track or joins it,
 * and a train also runs over those of `railway` that lead to tracks where nothing of ours goes. */
export function trackbeds(routes:Routes,sharing?:RailSharing,railway:readonly Mapped[]=[]){
  const beds=new Map<string,Trackbed>(),mapped=switches(railway)
  return (key:string)=>{
    let bed=beds.get(key)
    if(bed)return bed
    const route=routes[key],yard=route.vehicle?mapped(route):[],meetings:Meeting[]=[...yard]
    for(const [other,line] of Object.entries(routes)){
      for(const knots of sharing?.ranges(key,other)??[])for(const [[s,at],way] of [[knots[0],-1],[knots[knots.length-1],1]] as const)
        meetings.push(...parting(route,s,way,line,at).filter(own=>!yard.some(({s})=>Math.abs(s-own.s)<ALIKE)))
      // The rails of another track cross both of these, so every wheel meets two gaps.
      for(const [s] of sharing?.diamonds.get(key)?.get(other)??[])meetings.push({s:s-.7,kind:'crossing'},{s:s+.7,kind:'crossing'})
    }
    beds.set(key,bed=new Trackbed(key,meetings,route.vehicle?heavy:undefined))
    return bed
  }
}
