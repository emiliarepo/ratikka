import type {Routes} from '../core/route.js'
import type {DutyRun} from './duties.js'
import {shortPlatforms} from '../vehicles/compact.js'

// A rare sight on an otherwise ordinary duty. Hash the entire duty once so
// restarts, stop changes, turnarounds and distance culling cannot reroll it.
export function restaurantCandidate(id:string){
  let h=2166136261
  for(let i=0;i<id.length;i++)h=Math.imul(h^id.charCodeAt(i),16777619)
  return (h>>>0)%1000<20
}

export function assignRestaurants(runs:readonly DutyRun[],routes:Routes){
  const free=[-Infinity,-Infinity]
  for(const first of runs){
    if(first.previousId||!restaurantCandidate(first.uid))continue
    const slot=free.findIndex(t=>t<=first.start-90)
    if(slot<0)continue
    const duty:DutyRun[]=[]
    for(let r:DutyRun|undefined=first;r;r=r.next){
      if(r.flip||r.reverses||!shortPlatforms(routes[r.key]?.line))break
      duty.push(r)
    }
    const last=duty.at(-1)
    if(!last||last.next)continue
    const finish=last.depart.at(-1)!
    // Keep both slots clear through the service day boundary.
    if(finish>Math.floor(first.start/86400)*86400+86310)continue
    free[slot]=finish
    for(const run of duty)run.restaurant=true
  }
}
