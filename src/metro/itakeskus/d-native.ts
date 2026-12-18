import {crossedStreetPortal,type StreetThreshold} from '../access/street-portal.js'
import {doorwayOffsets,type AccessRoute} from '../east-access/geometry.js'
import {fitsEastLeg,type EastPoseProof} from '../east-access/walk.js'
import type {Point} from '../stations/frame.js'
import {banks,doors,ITAKESKUS,itisLocal,itisWorld,streetY} from './layout.js'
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

export function stepItisDInner(inner:StreetThreshold, shape:EastPoseProof, from:Point,to:Point,inHall:boolean){
  // A walk already begun through the outer leaf may turn back in the
  // vestibule. Only a genuine second crossing changes inner ownership.
  if(!crossedStreetPortal(inner,from,to,!inHall))return inHall
  const y=shape.floor(from,to[0],to[2])
  if(y===undefined||!Number.isFinite(y)||Math.abs(y-to[1])>.09||
    shape.obstructed(from,[to[0],y,to[2]]))return inHall
  return !inHall
}

export function fitsItisDLeg(route:AccessRoute,at:Point,leg:0|1){
  if(leg!==0||route.station!==ITAKESKUS||route.id!==doors.D.id||route.deck!==0||!at.every(Number.isFinite))return false
  if(fitsEastLeg(route,at,leg))return true
  const {s,d}=doorwayOffsets(route,at),[x,y,z]=itisLocal(at)
  if(Math.abs(y-route.street[1])<=.12&&Math.abs(s)<.82&&Math.abs(d)<=.69)return true
  // The right turn, open upper landing and glass still use actual floor
  // and body rays. The unmapped Itis interior is beyond the glazed end.
  if(Math.abs(y-streetY)>.22)return false
  return x>=110.96&&x<=114.02&&z>=15.42&&z<=21.26||
    x>=106.22&&x<=112.40&&z>=18.80&&z<=21.23||
    x>=banks.eastE.top+.13&&x<=doors.D.at[0]-.24&&z>=16.68&&z<=23.30
}
