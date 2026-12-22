import type {StreetThreshold} from '../../parts/access/street-portal.js'
import type {AccessRoute} from '../admission/geometry.js'
import type {Point} from '../../parts/platforms/frame.js'
import {doors,ITAKESKUS,itisWorld,streetY} from './layout.js'
import {itisProofFoot,itisVestibule} from './street-proof.js'

type OpenLeaf={readonly id:string;readonly threshold:StreetThreshold}
type Serial={readonly outer:OpenLeaf;readonly inner:OpenLeaf}
const degrees=(from:Point,to:Point)=>Math.atan2(to[0]-from[0],from[2]-to[2])
const near=(a:Point,b:Point)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2])<.029
function foot([x,z]:readonly [number,number]):Point|undefined{
  const y=itisProofFoot([x,streetY,z],0)
  return y===undefined?undefined:itisWorld([x,y,z])
}

/** The legacy planner key is the inner Metro leaf, not the ground mouth.
 * The old query arrived at the distinct outer Tallinnanaukio door anyway.
 * Give those different identities and two real planes, never a second pin. */
export function itisDLeaves(route:AccessRoute|undefined):Serial|undefined{
  if(!route||route.station!==ITAKESKUS||route.deck!==0||route.door!=='D'||
     route.id!==doors.D.id||route.lift||route.legs.length!==1)return
  const outer=foot(itisVestibule.outer.p),join=foot(itisVestibule.join.p),inner=foot(itisVestibule.hall.p)
  if(!outer||!join||!inner||!near(outer,route.street)||!near(outer,route.legs[0][0])||
     !near(join,route.legs[0][1])||!near(inner,route.legs[0][2])||degrees(outer,route.outside)!==route.outward)return
  return {
    outer:{id:itisVestibule.outer.id,threshold:{point:outer,outward:route.outward,halfWidth:1.04}},
    inner:{id:doors.D.id,threshold:{point:inner,outward:degrees(inner,join),halfWidth:.97}},
  }
}
