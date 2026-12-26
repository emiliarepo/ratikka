import type {Group} from 'three'
import type {Point} from '../../render/mesh.js'
import {createEscalator,escalatorHeight,escalatorSpeed} from '../parts/escalator/index.js'
import type {Escalator} from './coast-plan.js'
import {wellPose} from './stairwell.js'

/** Across an escalator, and across its opening in the paving. */
export const BELT=1.42,SLOT=1.9
/** Between the middles of two escalators that stand side by side. */
const PITCH=1.6
export type Walker={x:number,y:number,z:number}
/** A moving stair that carries whoever stands on it. In a pair people ride on the right, up and down. */
export function moving({id,up,open}:Pick<Escalator,'id'|'open'>&{up:boolean|'pair'},foot:Point,head:Point,root:Group){
  const {pose,length:run}=wellPose({points:[foot,head]}),rise=head[1]-foot[1],pair=up==='pair'
  const bank=createEscalator({run,rise,width:pair?2*PITCH:BELT,quality:'light',lanes:pair?2:1,singleDirection:up?1:-1})
  const speed=escalatorSpeed(run,rise),lanes=pair?[{r:-PITCH/2,way:-1},{r:PITCH/2,way:1}]:[{r:0,way:up?1:-1}]
  bank.group.position.set(...foot)
  bank.group.rotation.y=Math.atan2(-pose.tz,pose.tx)
  root.add(bank.group)
  const frame=(x:number,z:number)=>({s:(x-foot[0])*pose.tx+(z-foot[2])*pose.tz,r:(z-foot[2])*pose.tx-(x-foot[0])*pose.tz})
  const on=({x,y,z}:Walker)=>{
    const {s,r}=frame(x,z),lane=lanes.find(l=>Math.abs(r-l.r)<=(pair?PITCH:BELT)/2)
    return lane&&s>=0&&s<=run&&Math.abs(foot[1]+escalatorHeight(s,run,rise)-y)<.62?{s,way:lane.way,side:Math.abs(r-lane.r)}:undefined
  }
  return {bank,
    surface(x:number,z:number,y:number){
      const step=on({x,y,z})
      if(step)return {x,z,y:foot[1]+escalatorHeight(step.s,run,rise),blocked:step.side>BELT/2-.14,kind:'steps',id,object:pose}
      // Railings stand around the opening above.
      const q=frame(x,z),r=Math.abs(q.r)
      if(open&&Math.abs(y-head[1])<.6&&r<SLOT/2+.25&&q.s>run-open-.25&&q.s<run-.05)return {x,z,y:head[1],blocked:true,kind:'steps',id}
      return undefined
    },
    ride(w:Walker,dt:number){
      const step=on(w)
      if(!step)return
      const by=speed*step.way*dt
      w.x+=pose.tx*by
      w.z+=pose.tz*by
      w.y=foot[1]+escalatorHeight(Math.max(0,Math.min(run,step.s+by)),run,rise)
    }}
}
