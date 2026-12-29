import {heavy,parting,Trackbed,type Meeting} from '../core/trackbed.js'
import type {Routes} from '../core/route.js'
import type {RailSharing} from './sharing/index.js'

/** The bed of every route, made when a car first runs on it. Points lie where another route leaves the track or joins it. */
export function trackbeds(routes:Routes,sharing?:RailSharing){
  const beds=new Map<string,Trackbed>()
  return (key:string)=>{
    let bed=beds.get(key)
    if(bed)return bed
    const route=routes[key],meetings:Meeting[]=[]
    for(const [other,line] of Object.entries(routes)){
      for(const knots of sharing?.ranges(key,other)??[])for(const [[s,at],way] of [[knots[0],-1],[knots[knots.length-1],1]] as const)
        meetings.push(...parting(route,s,way,line,at))
      // The rails of another track cross both of these, so every wheel meets two gaps.
      for(const [s] of sharing?.diamonds.get(key)?.get(other)??[])meetings.push({s:s-.7,kind:'crossing'},{s:s+.7,kind:'crossing'})
    }
    beds.set(key,bed=new Trackbed(key,meetings,route.vehicle?heavy:undefined))
    return bed
  }
}
